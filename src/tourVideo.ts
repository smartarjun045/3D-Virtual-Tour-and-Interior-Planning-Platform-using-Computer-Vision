import * as T from 'three'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  Output,
  canEncodeVideo,
} from 'mediabunny'

const fps = 30
const width = 1920,
  height = 1080
type Shot = { x: number; z: number; yaw: number; duration: number }

// Each shot pans around one fixed optical centre. Sample three overlapping
// perspective views of the actual scene, then project each output ray onto
// its nearest view. This avoids redrawing all the furniture for every frame.
function makePan() {
  const side = 1536
  const views = [-1, 0, 1].map(() => {
    const tex = new T.FramebufferTexture(side, side)
    tex.magFilter = tex.minFilter = T.LinearFilter
    return tex
  })
  const uniforms = {
    leftView: { value: views[0] },
    frontView: { value: views[1] },
    rightView: { value: views[2] },
    pan: { value: new T.Vector2() },
    gain: { value: 1 },
  }
  const geometry = new T.PlaneGeometry(2, 2)
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 screen;
 void main(){screen=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 screen;
 uniform sampler2D leftView,frontView,rightView;
 uniform vec2 pan;
 uniform float gain;
 void main(){
   vec2 ray=screen*vec2(1.77777778,1.)*0.55430905; // vertical field of view 58 degrees
   float x=ray.x*pan.x-pan.y;
   float depth=pan.x+ray.x*pan.y;
   float face=abs(x)>depth*0.57735027?sign(x):0.;
   if(face!=0.){
     float s=face*0.8660254;
     float u=0.5*x-depth*s;
     depth=0.5*depth+x*s;
     x=u;
   }
   vec2 uv=0.5+vec2(x,ray.y)*(0.5/(0.72654253*depth)); // 72 degree tiles
   vec3 c=face<0.?texture2D(leftView,uv).rgb:
     face>0.?texture2D(rightView,uv).rgb:texture2D(frontView,uv).rgb;
   gl_FragColor=vec4(c*gain,1.);
 }`,
  })
  const screen = new T.Mesh(geometry, material)
  screen.frustumCulled = false
  const camera = new T.OrthographicCamera()
  return {
    side,
    views,
    draw(renderer: T.WebGLRenderer, angle: number, gain: number) {
      uniforms.pan.value.set(Math.cos(angle), Math.sin(angle))
      uniforms.gain.value = gain
      renderer.render(screen, camera)
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      views.forEach((t) => t.dispose())
    },
  }
}

export async function encodeTour(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  shots: Shot[],
  eyeHeight: number,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const config = { width, height, frameRate: fps, bitrate: 8_000_000 }
  const codec = (await canEncodeVideo('avc', config))
    ? 'avc'
    : (await canEncodeVideo('vp8', config))
      ? 'vp8'
      : null
  if (!codec)
    throw Error(
      'Full HD video export requires WebCodecs in a supported browser over HTTPS or localhost.',
    )
  signal.throwIfAborted()
  const target = new BufferTarget()
  const output = new Output({
    target,
    format: codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat(),
  })
  const source = new CanvasSource(renderer.domElement, {
    codec,
    bitrate: config.bitrate,
  })
  output.addVideoTrack(source, { frameRate: fps })
  const pan = makePan()
  const lens = new T.PerspectiveCamera(72, 1, 0.035, 500)
  const total =
    shots.reduce((sum, s) => sum + s.duration, 0) + (shots.length - 1) * 350
  let elapsed = 0,
    frame = 0
  const frameAt = (ms: number) => Math.round((ms * fps) / 1000)
  async function write(angle: number, gain = 1) {
    signal.throwIfAborted()
    pan.draw(renderer, angle, gain)
    await source.add(frame / fps, 1 / fps)
    frame++
    if (frame % 15 === 0) {
      progress(Math.floor((frame * 100) / frameAt(total)))
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }
  try {
    await output.start()
    for (const [index, shot] of shots.entries()) {
      signal.throwIfAborted()
      renderer.setSize(pan.side, pan.side, false)
      lens.position.set(shot.x, eyeHeight, shot.z)
      for (const [i, tex] of pan.views.entries()) {
        lens.rotation.set(0, shot.yaw + ((1 - i) * Math.PI) / 3, 0, 'YXZ')
        renderer.render(scene, lens)
        renderer.copyFramebufferToTexture(tex)
      }
      renderer.setSize(width, height, false)
      if (
        renderer.domElement.width !== width ||
        renderer.domElement.height !== height
      )
        throw Error('Full HD capture unavailable.')
      // Round cumulative boundaries so fractional frames never build up drift.
      const start = frame
      elapsed += shot.duration
      const end = frameAt(elapsed)
      while (frame < end) {
        const t = (frame - start) / (end - start - 1)
        await write(-0.75 + 1.5 * t * t * (3 - 2 * t))
      }
      if (index < shots.length - 1) {
        elapsed += 350
        const cutEnd = frameAt(elapsed)
        while (frame < cutEnd)
          await write(0.75, 1 - (frame - end + 1) / (cutEnd - end))
      }
    }
    await output.finalize()
    if (!target.buffer) throw Error('No video was produced.')
    return new Blob([target.buffer], {
      type: codec === 'avc' ? 'video/mp4' : 'video/webm',
    })
  } catch (error) {
    if (output.state === 'started') await output.cancel()
    throw error
  } finally {
    pan.dispose()
  }
}
