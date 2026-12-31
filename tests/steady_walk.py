"""Exercise a released drag and vertical motion on the live walkthrough."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    p=browser.new_page(viewport={'width':1024,'height':740})
    p.route('https://**/*', lambda r:r.fulfill(body=''))
    p.set_default_timeout(180000)
    p.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
    from access_check import enter_home
    enter_home(p)
    canvas=p.locator('canvas[data-materials=ready]')
    canvas.wait_for()
    p.get_by_text('Hide controls',exact=True).click()
    def frame():
        p.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
        return canvas.screenshot()
    box=canvas.bounding_box()
    x,y=box['x']+box['width']/2,box['y']+box['height']/2
    p.mouse.move(x,y)
    before=frame()
    p.mouse.down()
    p.mouse.move(x,y-110)
    p.mouse.up()
    p.mouse.move(x+130,y)
    p.mouse.wheel(0,120)
    assert before==frame(), 'Vertical drag, wheel or uncaptured movement changed the view'
    p.mouse.down()
    p.mouse.move(x,y)
    p.mouse.up()
    turned=frame()
    assert before!=turned, 'Horizontal drag failed to turn'
    p.mouse.move(x-100,y-60)
    assert turned==frame(), 'Turn continued after release'
    print('Stable walk passed')
    browser.close()
