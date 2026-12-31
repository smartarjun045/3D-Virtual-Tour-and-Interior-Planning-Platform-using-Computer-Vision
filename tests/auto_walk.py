"""Verify playback, pause, resume and two paths back to manual control."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    p=b.new_page(viewport={'width':900,'height':680})
    p.set_default_timeout(240000)
    p.route('https://**/*',lambda r:r.fulfill(body=''))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
    def press(name):
        p.get_by_role('button', name=name,exact=True).click()
    p.get_by_text('Enter 3D home',exact=False).click()
    p.wait_for_selector('canvas[data-materials=ready]')
    print('Loaded')
    press('▶ Auto tour')
    p.wait_for_selector('.cinema-controls')
    print('Playing',p.locator('.cinema-controls span').inner_text())
    press('Pause tour')
    press('Resume tour')
    press('Manual walk')
    press('▶ Auto tour')
    p.wait_for_selector('.cinema-controls')
    p.keyboard.press('ArrowRight')
    p.wait_for_selector('.home3d-pad')
    assert not errors,errors
    print('Pause, resume and manual handoff passed')
    b.close()
