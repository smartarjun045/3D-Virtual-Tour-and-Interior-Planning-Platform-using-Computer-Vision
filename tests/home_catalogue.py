"""Check the public catalogue against the product links in the sample home."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page()
    page.route('https://**/*', lambda route: route.fulfill(body=''))
    page.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
    page.wait_for_selector('.tour-stock-grid button')
    for i, count in enumerate([22,9,3,3,3,4]):
        page.locator('.room-filter button').nth(i).click()
        assert page.locator('.tour-stock-grid button').count() == count
    for width in [1440, 768, 390, 320]:
        page.set_viewport_size({'width':width, 'height':844})
        for _ in range(5):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            for pin in page.locator('.pin:visible').all():
                box = pin.bounding_box()
                assert 0 <= box['x'] <= width-box['width']
            page.get_by_label('Next view').click()
    page.get_by_label('Next view').click()
    page.get_by_label('Customise Full Bed').click()
    page.wait_for_selector('.piece h3')
    assert page.locator('.piece h3').inner_text() == 'Full Bed'
    assert page.locator('.piece select').first.input_value() != '0'
    browser.close()
    print('Catalogue filters, five views and bedroom placement passed')
