from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 p=b.new_page(viewport={'width':1366,'height':830})
 p.add_init_script("""(() => {
  const createObjectURL = URL.createObjectURL.bind(URL)
  URL.createObjectURL = (value) => {
   if (value instanceof Blob && value.type.startsWith('video/'))
    window.recordedVideoBlob = value
   return createObjectURL(value)
  }
 })()""")
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:220]) if m.type in ['warning','error'] else None)
 p.set_default_timeout(180000)
 p.route("https://**/*",lambda r:r.fulfill(body=''))
 p.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
 def snap(name):
  p.screenshot(path=name+'.jpg',quality=87)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name+' overflow'
  print(name,'passed')
 def btn(name):p.get_by_role('button',name=name,exact=True).click()
 def menu(name):p.get_by_role('menuitem',name=name).click()
 snap('homepage')
 assert p.locator('.uhd').count()==0
 btn('Pause slideshow')
 p.locator('.room-reel button').first.click()
 btn('Next view')
 assert p.locator('.room-label h1').inner_text()=='Primary suite'
 p.set_viewport_size({'width':390,'height':844})
 snap('phonehome')
 p.get_by_text('Sign in',exact=True).click()
 p.get_by_label('Close',exact=True).wait_for()
 snap('authmobile')
 btn('Close')
 p.set_viewport_size({'width':1280,'height':820})
 assert p.locator('.tour-stock,.pin,a[href="#collection"]').count()==0
 from access_check import enter_home
 enter_home(p)
 btn('Catalogue')
 p.locator('.coll-grid button').first.wait_for()
 assert p.locator('.coll-grid button').count()==40
 p.wait_for_selector('canvas[data-materials=ready]')
 room_count=p.locator('select[aria-label="Viewpoint"] option').count()-1
 assert room_count>0
 snap('catalogue')
 stage=p.locator('.home3d')
 box=stage.bounding_box()
 p.locator('.coll-grid button').filter(has_text='Potted palm').drag_to(
  stage,
  target_position={'x':box['width']*0.28,'y':box['height']*0.7}
 )
 p.wait_for_function("JSON.parse(localStorage.getItem('home3d:v1:guided-sample')).items.some(i=>i.name==='Potted palm')")
 print('Drag placement passed')
 btn('Export')
 with p.expect_download() as shot:
  menu('Download image')
 with Image.open(shot.value.path()) as pic:
  assert pic.size==(1920,1080)
  assert pic.convert('L').getextrema()[1]-pic.convert('L').getextrema()[0]>75
 print('Image export passed')
 btn('Export')
 with p.expect_download(timeout=1800000) as clip:
  menu('Download video')
 assert clip.value.suggested_filename.endswith(('.webm','.mp4'))
 assert Path(clip.value.path()).stat().st_size>10000
 duration=p.evaluate("""async () => {
  const video=document.createElement('video')
  video.muted=true
  const metadata=new Promise((resolve,reject) => {
   video.onloadedmetadata=resolve
   video.onerror=()=>reject(Error('Downloaded video could not be decoded.'))
  })
  video.src=URL.createObjectURL(window.recordedVideoBlob)
  await metadata
  const dimensions=[video.videoWidth,video.videoHeight]
  video.playbackRate=8
  await video.play()
  await Promise.race([new Promise(resolve=>video.onended=resolve),new Promise(resolve=>setTimeout(resolve,60000))])
  return {
   dimensions,
   currentTime:video.currentTime,
   duration:video.duration,
   playbackRate:video.playbackRate,
   ended:video.ended,
   readyState:video.readyState,
   networkState:video.networkState
  }
 }""")
 assert duration['dimensions']==[1920,1080],duration
 assert duration['ended'] and abs(duration['currentTime']-duration['duration'])<0.1,duration
 # The default plan has 5 area-weighted shots and four 350 ms cuts.
 assert room_count==5 and abs(duration['duration']-44.443)<1/30,duration
 print(f'Video export passed ({room_count} rooms, {duration["currentTime"]:.1f}s)')
 p.get_by_label('Search furniture').fill('Full Bed')
 assert p.locator('.coll-grid button').count()==1
 p.locator('.coll-grid button').first.click()
 p.wait_for_selector('.product-view small')
 snap('product')
 p.locator('.piece select').nth(1).select_option('Single')
 p.locator('.piece .place').click()
 p.wait_for_selector('.home3d-panel')
 def draft():return p.evaluate("JSON.parse(localStorage.getItem('home3d:v1:guided-sample'))")
 p.wait_for_function("JSON.parse(localStorage.getItem('home3d:v1:guided-sample')).items.at(-1).name==='Full Bed'")
 data=draft()
 assert data['palette'][data['items'][-1]['id']]['style']=='Single'
 btn('↶ Undo')
 assert len(draft()['items'])==len(data['items'])-1
 btn('↷ Redo')
 assert len(draft()['items'])==len(data['items'])
 btn('Style advisor')
 p.locator('.scheme button').filter(has_text='Japandi').first.click()
 snap('advisor')
 btn('Apply Japandi finishes')
 assert draft()['items']==data['items']
 assert draft()['palette']['wall0']['color']=='#eee2d3'
 btn('2D plan')
 p.locator('.plan-surface select').select_option(index=1)
 p.locator('.plan-surface polygon').first.click(position={'x':35,'y':25})
 assert draft()['items'][0]['position']!=data['items'][0]['position']
 snap('planview')
 btn('3D tour')
 p.set_viewport_size({'width':390,'height':844})
 snap('tourmobile')
 btn('Catalogue')
 snap('cataloguemobile')
 assert not errors,errors
 print('all passed')
