"""Checks for the public landing page and authenticated navigation."""
import os, uuid
from playwright.sync_api import sync_playwright


def track_drafts(page):
    drafts = []
    def capture(response):
        if response.ok and response.url.endswith('/api/workspace/properties/guided-sample/draft'):
            drafts.append(response.request.post_data_json)
    page.on('response', capture)
    def wait(predicate=lambda d: True):
        for _ in range(300):
            if drafts and predicate(drafts[-1]):
                return drafts[-1]
            page.wait_for_timeout(50)
        raise AssertionError('Expected private draft was not saved')
    return wait

def enter_home(page):
    page.locator('.tour-go').click()
    page.get_by_role('button', name='Register', exact=True).click()
    page.locator('form input[type=text]').fill('Sample Buyer')
    page.locator('form input[type=email]').fill(uuid.uuid4().hex+'@example.test')
    assert not page.locator('.demo-space, .home3d').count()
    page.locator('form input[type=password]').fill('Password@123')
    page.locator('form button[type=submit]').click()
    page.locator('.demo-space').wait_for()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=["--disable-webgl"])
        email = uuid.uuid4().hex+'@example.test'
        page = browser.new_context(viewport={'width': 390, 'height': 844}).new_page()
        page.set_default_timeout(120000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://accounts.google.com/**', lambda route: route.fulfill(body=''))
        page.goto(os.getenv('BASE_URL','http://127.0.0.1:5195/'))
        page.evaluate("""localStorage.setItem('smartestate-session-v1', '{"role":"buyer"}')""")
        page.reload()
        for button in ['.tour-go', '.import-plan', '.mast .solid', '.guide-cta']:
            page.locator(button).click()
            page.locator('.account-wrap').wait_for()
            assert not page.locator('.demo-space, .home3d, .floorplan-importer, .residence').count()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.get_by_label('Close', exact=True).click()
        assert not page.evaluate("performance.getEntriesByType('resource').some(r=>/BlueprintEditor-|FloorPlanImporter-/.test(r.name))")
        print('Mobile guest gates and close passed')
        page.locator('.import-plan').click()
        page.get_by_role('button', name='Register', exact=True).click()
        page.locator('form input[type=text]').fill('Test Planner')
        page.locator('form input[type=email]').fill(email)
        page.locator('form input[type=password]').fill('StudioTest123')
        page.locator('form button[type=submit]').click()
        page.locator('.floorplan-importer').wait_for()
        page.locator('button.mobile-exit').click()
        page.locator('.tour-go').click()
        page.get_by_label('Email or admin username').fill(email)
        page.locator('form input[type=password]').fill('Incorrect')
        page.locator('form button[type=submit]').click()
        page.get_by_text('Incorrect username, email or password',exact=False).wait_for()
        assert not page.locator('.demo-space').count()
        page.locator('form input[type=password]').fill('StudioTest123')
        page.locator('form button[type=submit]').click()
        page.locator('.demo-space').wait_for()
        print('Registration, import return, logout, invalid and valid login passed')
        other = page.context.new_page()
        other.goto(page.url)
        other.evaluate("localStorage.removeItem('planner-session-v2')")
        page.locator('.tour-go').wait_for()
        assert not page.locator('.demo-space').count()
        assert not errors, errors
        print('Cross-tab sign-out passed')
        browser.close()
