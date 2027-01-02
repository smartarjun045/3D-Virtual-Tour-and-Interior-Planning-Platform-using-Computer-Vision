"""Check the intro and in-editor catalogue."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page()
    page.route('https://**/*', lambda route: route.fulfill(body=''))
    page.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
    page.set_default_timeout(240000)
    for width in [1440, 768, 390, 320]:
        page.set_viewport_size({'width':width, 'height':844})
        assert page.locator('#collection,.pin,.tour-stock').count()==0
        for _ in range(5):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_label('Next view').click()
    page.set_viewport_size({'width':1100,'height':780})
    from access_check import enter_home, track_drafts
    draft=track_drafts(page)
    enter_home(page)
    page.get_by_role('button',name='Catalogue',exact=True).click()
    for room,count in [('',76),('living',29),('master',12),('guest',12),('kitchen',13),('bathroom',10)]:
        page.get_by_label('Category',exact=True).select_option(value=room)
        expect(page.locator('.coll-grid button')).to_have_count(count,timeout=90000)
    page.get_by_role('button',name='Reset',exact=True).click()
    page.get_by_role('button',name='Studio 3D',exact=True).click()
    expect(page.locator('.coll-grid button')).to_have_count(48)
    page.get_by_label('Product type').select_option(value='Seating')
    page.locator('.coll-grid button').filter(has_text='Armchair').first.click()
    page.wait_for_selector('.product-view small')
    page.locator('.piece select').nth(1).select_option('Original')
    page.get_by_text('Back to selection',exact=False).click()
    page.get_by_role('button',name='Reset',exact=True).click()
    page.locator('.coll-grid button').filter(has_text='Front-load washer').click()
    assert page.locator('.piece h3').inner_text()=='Front-load washer'
    page.wait_for_selector('.product-view small')
    page.get_by_role('button',name='Add to room +').click()
    draft(lambda d:d['items'] and d['items'][-1]['name']=='Front-load washer')
    page.get_by_role('button',name='Catalogue',exact=True).click()
    page.get_by_label('Product type').select_option(value='Appliances')
    page.locator('.coll-grid button').filter(has_text='Electric cooker').click()
    expect(page.locator('.product-view small')).to_contain_text('50 × 65 × 86',timeout=60000)
    page.get_by_role('button',name='Add to room +').click()
    draft(lambda d:d['items'] and d['items'][-1]['name']=='Electric cooker')
    browser.close()
    print('Intro, filters, washer preview and placement passed')
