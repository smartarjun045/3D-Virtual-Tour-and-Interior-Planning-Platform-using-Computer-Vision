import os, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from playwright.sync_api import sync_playwright
from fastapi.testclient import TestClient
from main import app
from workspace_api import social_session

with (
    tempfile.TemporaryDirectory() as temp,
    TestClient(app) as client,
    sync_playwright() as pw,
):
    os.environ["DATABASE_URL"] = "sqlite:///" + temp + "/ui.db"
    os.environ["ADMIN_GITHUB_ID"] = "999999"
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--disable-webgl"]
    )

    submissions = []

    def route(r):
        path = r.request.url.split("https://workspace.test/")[-1]
        if path.startswith("api/"):
            if "/properties/" in path and path.endswith("/request"):
                submissions.append(("/" + path, r.request.post_data_json, r.request.headers["authorization"]))
            res = client.request(
                r.request.method,
                "/" + path,
                content=r.request.post_data,
                headers={
                    "Authorization": r.request.headers.get("authorization", ""),
                    "Content-Type": "application/json",
                },
            )
            print(r.request.method, path, res.status_code)
            if res.status_code >= 400:
                print(res.text[:140])
            r.fulfill(
                status=res.status_code,
                body=res.content,
                content_type="application/json",
            )
        elif path.startswith("https://"):
            r.fulfill(body="")
        else:
            r.fulfill(path="dist/" + (path or "index.html"))

    def tab():
        p = b.new_page(viewport={"width": 1400, "height": 860})
        p.set_default_timeout(12000)
        p.route("**/*", route)
        p.on("pageerror", lambda e: print(str(e)[:150]))
        p.goto("https://workspace.test/")
        return p

    def click(p, name):
        p.get_by_role("button", name=name, exact=False).first.click()

    def register(p, role):
        p.locator(".mast .solid").click()
        p.locator("form input[type=text]").fill("Private Tester")
        p.locator("form input[type=email]").fill(role + "@example.test")
        p.locator("form input[type=password]").fill("TestPass1000")
        click(p, role)
        click(p, "Create Account")
        p.locator(".dashboard").wait_for()

    import secrets, workspace_api
    from unittest.mock import patch
    with patch.object(workspace_api, "otp_provider"):
        os.environ["RECOVERY_AUTH_URL"]="https://auth.test"
        otp = f"{secrets.randbelow(1000000):06}"
        workspace_api.otp_provider=lambda email,code=None: code is None or code==otp
        email="qa@example.test"
        client.post("/api/workspace/register",json=dict(name="Demo",email=email,password=secrets.token_urlsafe(24)))
        page=tab()
        page.set_viewport_size({"width":360,"height":800})
        page.get_by_role("button", name="Sign in", exact=True).first.click()
        click(page,"Forgot password?")
        page.get_by_label("Registered email").fill(email)
        click(page,"Send email code")
        page.get_by_label("Email verification code").fill(otp)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        click(page,"Verify code")
        secret=secrets.token_urlsafe(24)
        page.get_by_label("New password").fill(secret)
        page.get_by_label("Confirm password").fill(secret)
        click(page,"Save new password")
        page.get_by_text("Password saved.",exact=False).wait_for()
        page.locator('input[autocomplete="current-password"]').fill(secret)
        click(page,"Sign In to Workspace")
        page.locator(".dashboard").wait_for()
        print("PASS")
        page.close()

    owner = tab()
    register(owner, "Builder")
    click(owner, "Add a property")
    owner.get_by_placeholder("e.g. Garden View Residency").fill("Test Estate")
    click(owner, "Save private property")
    click(owner, "Open 3D CAD studio")
    click(owner, "Save design")
    owner.get_by_text("Private design saved.", exact=False).wait_for()
    click(owner, "Request admin approval")
    owner.get_by_text("Awaiting admin review", exact=False).wait_for()
    buyer = tab()
    register(buyer, "Buyer")
    click(buyer, "Explore homes")
    buyer.locator(".explore").wait_for()
    assert not buyer.get_by_text("Test Estate").count()
    admin = tab()
    admin.evaluate(
        "key=>sessionStorage.setItem('planner-session-v2',key)",
        social_session("github", 999999, "QA Admin", "qa@example.test", "buyer")[
            "token"
        ],
    )
    admin.reload()
    admin.set_viewport_size({"width":390,"height":844})
    admin.locator(".mast .solid", has_text="Admin").click()
    admin.locator(".topbar .admin-link",has_text="Admin · Project owner").wait_for()
    assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
    admin.locator(".adminops-list article").first.wait_for()
    assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
    import secrets
    secret = secrets.token_urlsafe(24)
    click(admin, "Admin password")
    admin.get_by_label("Username").fill("qa-owner")
    admin.locator('input[name="new-password"]').fill(secret)
    admin.locator('input[name="confirm"]').fill(secret)
    assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth')
    click(admin, "Save password")
    admin.get_by_text("Password saved.", exact=False).wait_for()
    click(admin, "Admin password")
    for identifier in ["qa-owner", "qa@example.test"]:
        signed = tab()
        signed.get_by_role("button", name="Sign in", exact=True).first.click()
        signed.get_by_label("Email or admin username").fill(identifier)
        signed.locator('input[autocomplete="current-password"]').fill(secret)
        click(signed, "Sign In to Workspace")
        signed.locator(".topbar .admin-link",has_text="Admin · Project owner").wait_for()
        click(signed, "Admin password")
        signed.get_by_text("Verification expired",exact=False).wait_for()
        signed.close()
    print("PASS: verified setup and username/email admin login")
    admin.set_viewport_size({"width":1400,"height":860})
    admin.locator(".profile-mini",has_text="Admin · Project owner").wait_for()
    admin.locator(".adminops-event").first.wait_for()
    admin.get_by_label("Search properties").fill("test estate")
    assert admin.locator(".adminops-list article").count() == 1
    admin.locator(".adminops-stats button",has_text="Published").click()
    assert admin.locator(".adminops-list article").count() == 0
    click(admin,"Clear filters")
    admin.locator("article", has_text="Test Estate").get_by_text(
        "Review submission"
    ).click()
    click(admin,"Reject")
    click(admin,"Cancel")
    click(admin, "Approve and publish")
    click(admin, "Confirm publication")
    admin.get_by_text("Reviewed version published.", exact=False).wait_for()
    admin.locator(".adminops-event.approve",has_text="Test Estate").wait_for()
    buyer.reload()
    buyer.locator(".mast .solid", has_text="Workspace").click()
    click(buyer, "Explore homes")
    buyer.get_by_role("button", name="Open Test Estate", exact=True).click()
    click(buyer, "Open 3D CAD studio")
    buyer.get_by_text("My private design").wait_for()
    assert buyer.get_by_text("Request admin approval").count() == 0
    assert buyer.get_by_label("Restore a saved design").count() == 0
    print(
        "PASS: private creation > snapshot submission > admin approval > buyer private copy"
    )
    path, design, auth = submissions[0]
    assert client.post(path, json=design, headers={"Authorization": auth}).is_success
    admin.reload()
    admin.locator(".mast .solid", has_text="Admin").click()
    admin.locator("article", has_text="Test Estate").get_by_text("Review submission").click()
    click(admin, "Current live version")
    assert admin.get_by_role("button", name="Reject", exact=True).is_disabled()
    click(admin, "Submitted version")
    click(admin, "Reject")
    click(admin, "Confirm rejection")
    admin.locator(".adminops-event.reject", has_text="Test Estate").wait_for()
    admin.locator("article", has_text="Test Estate").get_by_text("View live").wait_for()
    print("PASS: live comparison > reject revision > original remains live")
    b.close()
