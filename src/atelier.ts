import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { markFinishRole } from './finishMaterials'
export { isAtelier } from './additions'
import type { Finish } from './furnish'

export function atelier(
  name: string,
  finish: Finish,
  fabric: T.Texture,
  grain: T.Texture,
  stone?: T.Texture,
) {
  const group = new T.Group()
  const mat = (
    color: string,
    roughness = 0.65,
    metalness = 0,
    map?: T.Texture,
  ) =>
    new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      map: map || null,
    })
  const wood = markFinishRole(
      mat(finish.color || '#b98960', 0.55, 0, grain),
      'color',
    ),
    metal = markFinishRole(
      mat(finish.accent || '#c09963', 0.26, 0.84),
      'accent',
    ),
    ink = mat('#29272a', 0.36, 0.52)
  const cloth = markFinishRole(
      mat(finish.color || '#a75539', 0.89, 0, fabric),
      'color',
    ),
    trim = markFinishRole(
      mat(finish.accent || '#f2ddba', 0.8, 0, fabric),
      'accent',
    )
  const enamel = markFinishRole(
      mat(finish.color || '#ccd0c8', 0.31, 0.42),
      'color',
    ),
    glass = mat('#16252c', 0.1, 0.57),
    porcelain = mat('#eee7d0', 0.17)
  const stoneTop = markFinishRole(
    mat(finish.accent || '#fcf3e3', 0.25, 0, stone),
    'accent',
  )
  type M = T.Material
  function add(geo: T.BufferGeometry, m: M, x: number, y: number, z: number) {
    const obj = new T.Mesh(geo, m)
    obj.position.set(x, y, z)
    group.add(obj)
    return obj
  }
  function box(
    m: M,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    r = 0.01,
  ) {
    return add(new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
  }
  function disc(
    m: M,
    r: number,
    h: number,
    x: number,
    y: number,
    z: number,
    base = r,
  ) {
    return add(new T.CylinderGeometry(r, base, h, 48), m, x, y, z)
  }
  function ball(m: M, r: number, x: number, y: number, z: number) {
    return add(new T.SphereGeometry(r, 32, 20), m, x, y, z)
  }
  function ring(m: M, r: number, t: number, x: number, y: number, z: number) {
    const a = add(new T.TorusGeometry(r, t, 10, 64), m, x, y, z)
    a.rotation.x = Math.PI / 2
    return a
  }
  function feet(x: number, z: number, h: number, m: M) {
    for (const a of [-x, x])
      for (const b of [-z, z]) disc(m, 0.032, h, a, h / 2, b, 0.019)
  }
  const bulb = mat('#ffedd2', 0.28)
  bulb.emissive.set('#ffcc88')
  bulb.emissiveIntensity = 0.85
  const sides = [-1, 1]
  switch (name) {
    case 'Barrel chair':
    case 'Channel ottoman': {
      const chair = name === 'Barrel chair'
      disc(metal, 0.315, 0.065, 0, 0.04, 0)
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16
        box(
          cloth,
          0.104,
          0.32,
          0.12,
          0.316 * Math.sin(a),
          0.22,
          0.316 * Math.cos(a),
          0.05,
        ).rotation.y = a
      }
      disc(cloth, 0.351, 0.32, 0, 0.22, 0)
      ball(cloth, 0.39, 0, 0.39, 0).scale.y = 0.26
      ring(trim, 0.388, 0.005, 0, 0.395, 0)
      if (chair)
        for (let i = -10; i <= 10; i++) {
          const a = i * 0.174
          const h = 0.61 - 0.002 * i * i
          box(
            cloth,
            0.092,
            h,
            0.146,
            0.384 * Math.sin(a),
            0.33 + h / 2,
            -0.384 * Math.cos(a),
            0.043,
          ).rotation.y = -a
        }
      break
    }
    case 'Arched floor lamp': {
      disc(stoneTop, 0.235, 0.065, -0.47, 0.035, 0)
      const path = new T.CatmullRomCurve3(
        [
          [-0.47, 0.06],
          [-0.47, 1.25],
          [-0.37, 1.76],
          [0, 1.94],
          [0.45, 1.76],
          [0.5, 1.59],
        ].map(([x, y]) => new T.Vector3(x, y, 0)),
      )
      add(new T.TubeGeometry(path, 64, 0.016, 12, false), metal, 0, 0, 0)
      enamel.side = T.DoubleSide
      add(
        new T.SphereGeometry(0.24, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
        enamel,
        0.5,
        1.36,
        0,
      )
      ring(metal, 0.24, 0.008, 0.5, 1.36, 0)
      ball(bulb, 0.09, 0.5, 1.39, 0)
      break
    }
    case 'Globe floor light':
      disc(enamel, 0.225, 0.06, 0, 0.033, 0)
      for (const i of [-1, 0, 1]) {
        const h = 1.42 + i * 0.27
        disc(metal, 0.014, h, i * 0.112, h / 2, 0)
        ball(bulb, 0.134, i * 0.112, h, 0)
      }
      break
    case 'Drawer chest':
    case 'Record sideboard': {
      const wide = name === 'Record sideboard',
        w = wide ? 1.74 : 0.92,
        h = wide ? 0.61 : 0.9
      feet(w / 2 - 0.08, 0.16, 0.16, metal)
      box(wood, w, h, 0.46, 0, 0.16 + h / 2, 0, 0.023)
      for (let i = 0; i < 4; i++) {
        const x = wide ? ((i - 1.5) * w) / 4 : 0,
          y = 0.16 + (wide ? h / 2 : (h * (i + 0.5)) / 4)
        box(
          wood,
          wide ? w / 4 - 0.009 : w - 0.028,
          wide ? h - 0.03 : h / 4 - 0.01,
          0.04,
          x,
          y,
          0.244,
        )
        if (wide)
          for (let k = -6; k <= 6; k++)
            disc(wood, 0.015, h - 0.045, x + k * 0.032, y, 0.266)
        for (const s of sides)
          ball(metal, 0.019, x + s * (wide ? 0.12 : 0.26), y, 0.294)
      }
      break
    }
    case 'Reading shelves':
      for (const s of sides) box(wood, 0.045, 1.84, 0.36, s * 0.48, 0.92, 0)
      for (let i = 0; i < 6; i++) {
        const y = 0.07 + i * 0.35
        box(wood, 0.96, 0.034, 0.35, 0, y, 0)
        if (i === 5) break
        const spine = ['#7e4836', '#e6d3ae', '#2e4d49', '#af7d45'].map((c) =>
          mat(c),
        )
        for (let j = 0; j < 7; j++) {
          const h = 0.19 + 0.08 * Math.sin(j * 9 + i) ** 2,
            x = (i % 2 ? -1 : 1) * (0.4 - j * 0.051)
          box(spine[j % 4], 0.048, h, 0.19, x, y + 0.018 + h / 2, 0, 0.003)
          box(metal, 0.04, 0.005, 0.002, x, y + 0.055, 0.096)
        }
        const x = i % 2 ? 0.24 : -0.24
        ball(porcelain, 0.095, x, y + 0.11, 0)
        disc(porcelain, 0.036, 0.082, x, y + 0.218, 0, 0.048)
      }
      break
    case 'Dressing bench':
      feet(0.51, 0.158, 0.35, wood)
      box(wood, 1.19, 0.065, 0.43, 0, 0.35, 0)
      for (let i = -5; i <= 5; i++)
        box(cloth, 0.112, 0.141, 0.46, i * 0.108, 0.439, 0, 0.051)
      break
    case 'Cheval mirror':
      for (const s of sides) {
        box(wood, 0.055, 1.12, 0.058, s * 0.38, 0.56, 0)
        box(wood, 0.08, 0.052, 0.49, s * 0.38, 0.03, 0)
        ball(metal, 0.035, s * 0.358, 0.96, 0)
      }
      ring(wood, 0.332, 0.023, 0, 0.96, 0).rotation.x = 0
      group.children.at(-1)!.scale.y = 2.45
      glass.metalness = 1
      glass.roughness = 0.055
      glass.color.set('#dce5e7')
      ball(glass, 0.33, 0, 0.96, 0).scale.set(1, 2.45, 0.045)
      break
    case 'Breakfast stool':
      feet(0.14, 0.14, 0.72, wood)
      ring(metal, 0.195, 0.014, 0, 0.24, 0)
      ball(cloth, 0.222, 0, 0.742, 0).scale.y = 0.32
      break
    case 'Island cart':
      feet(0.46, 0.24, 0.9, wood)
      for (const s of sides)
        for (const t of sides) ball(ink, 0.055, s * 0.46, 0.06, t * 0.24)
      for (const y of [0.16, 0.52, 0.852]) box(wood, 1, 0.045, 0.55, 0, y, 0)
      box(stoneTop, 1.1, 0.068, 0.64, 0, 0.91, 0, 0.02)
      for (const i of [-1, 0, 1])
        disc(porcelain, 0.087, 0.154, i * 0.2, 0.62, 0)
      break
    case 'Double-door fridge':
      box(ink, 0.89, 1.81, 0.64, 0, 0.91, 0, 0.035)
      for (const s of sides) {
        box(enamel, 0.44, 1.76, 0.1, s * 0.224, 0.93, 0.36, 0.02)
        box(metal, 0.021, 0.8, 0.067, s * 0.044, 1.05, 0.424)
      }
      box(ink, 0.254, 0.365, 0.021, -0.247, 1.08, 0.415)
      box(glass, 0.22, 0.07, 0.012, -0.247, 1.21, 0.429)
      box(metal, 0.229, 0.017, 0.075, -0.247, 0.925, 0.44)
      break
    case 'Front-load washer':
      box(enamel, 0.64, 0.87, 0.62, 0, 0.44, 0, 0.028)
      ball(glass, 0.213, 0, 0.393, 0.311).scale.z = 0.26
      ring(ink, 0.217, 0.036, 0, 0.393, 0.331).rotation.x = 0
      ring(metal, 0.24, 0.009, 0, 0.393, 0.346).rotation.x = 0
      box(glass, 0.213, 0.089, 0.028, 0.174, 0.768, 0.314)
      disc(metal, 0.048, 0.05, 0, 0.768, 0.317).rotation.x = Math.PI / 2
      box(enamel, 0.2, 0.078, 0.04, -0.169, 0.768, 0.315)
      break
    case 'Towel ladder':
      for (const s of sides) {
        disc(wood, 0.023, 1.64, s * 0.298, 0.8, 0).rotation.x = -0.19
        box(wood, 0.048, 0.03, 0.4, s * 0.298, 0.017, 0.08)
      }
      for (let i = 0; i < 5; i++) {
        const y = 0.29 + i * 0.293,
          z = (0.8 - y) * 0.19
        disc(wood, 0.017, 0.59, 0, y, z).rotation.z = Math.PI / 2
        if (i % 2 === 0) {
          box(
            i === 2 ? trim : cloth,
            0.395,
            0.36,
            0.055,
            0,
            y - 0.144,
            z + 0.035,
            0.026,
          )
          box(trim, 0.39, 0.015, 0.004, 0, y - 0.26, z + 0.063)
        }
      }
      break
    case 'Laundry hamper':
      disc(wood, 0.249, 0.61, 0, 0.31, 0, 0.208)
      for (let i = 0; i < 27; i++)
        ring(wood, 0.211 + i * 0.00155, 0.009, 0, 0.02 + i * 0.0225, 0)
      disc(trim, 0.261, 0.043, 0, 0.633, 0)
      ball(wood, 0.039, 0, 0.668, 0)
      break
    case 'Writing chair':
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4
        box(
          ink,
          0.046,
          0.036,
          0.32,
          0.15 * Math.sin(a),
          0.087,
          0.15 * Math.cos(a),
        ).rotation.y = a
        ball(ink, 0.046, 0.29 * Math.sin(a), 0.045, 0.29 * Math.cos(a))
      }
      disc(metal, 0.036, 0.37, 0, 0.26, 0)
      box(cloth, 0.56, 0.124, 0.5, 0, 0.47, 0, 0.06)
      box(cloth, 0.53, 0.49, 0.118, 0, 0.74, -0.22, 0.058).rotation.x = -0.14
      break
    case 'Round kilim':
      disc(cloth, 1, 0.018, 0, 0.014, 0)
      for (const r of [0.19, 0.24, 0.69, 0.74, 0.92, 0.96])
        ring(trim, r, 0.009, 0, 0.023, 0)
      break
    case 'Pedestal planter':
      disc(enamel, 0.103, 0.39, 0, 0.2, 0, 0.19)
      disc(enamel, 0.248, 0.32, 0, 0.538, 0, 0.164)
      disc(ink, 0.233, 0.009, 0, 0.698, 0)
      for (let i = 0; i < 17; i++) {
        const leaf = ball(
          mat(i % 2 ? '#48643b' : '#789457'),
          0.091,
          0,
          0.713,
          0,
        )
        leaf.geometry.translate(0, 0.091, 0)
        leaf.scale.set(1, 2.3 + (i % 3), 0.18)
        leaf.rotation.order = 'YXZ'
        leaf.rotation.set(0.23 + i * 0.062, i * 2.4, 0)
      }
      break
  }
  return group
}
