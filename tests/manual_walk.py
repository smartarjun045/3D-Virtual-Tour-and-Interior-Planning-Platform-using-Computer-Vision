"""Verify room selection and manual movement remain available without a tour control."""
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
    from access_check import enter_home
    enter_home(p)
    p.wait_for_selector('canvas[data-materials=ready]')
    assert p.get_by_role('button',name='Auto tour',exact=True).count()==0
    p.get_by_label('Viewpoint').select_option('0')
    p.wait_for_selector('.home3d-pad')
    p.keyboard.down('KeyD')
    p.wait_for_timeout(300)
    p.keyboard.up('KeyD')
    press('Export')
    assert p.get_by_role('menuitem',name='Download image').is_visible()
    assert p.get_by_role('menuitem',name='Download video').is_visible()
    assert not errors,errors
    print('Manual room navigation and export menu passed')
    b.close()
