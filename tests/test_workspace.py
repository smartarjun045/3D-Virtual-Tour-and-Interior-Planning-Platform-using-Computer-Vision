from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import os

from fastapi.testclient import TestClient
from main import app
from workspace_api import social_session, database

example = dict(
    title="Sunny home",
    city="Mumbai",
    locality="East",
    price=2000000,
    area=920,
    beds=2,
    baths=1,
    type="Flat",
    image="Sunny",
    description="A home",
)
original = dict(items=[], palette={"wall0": {"color": "#112233"}})
changed = dict(items=[], palette={"wall0": {"color": "#eeeeee"}})


class TestWorkspace(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        env = patch.dict(
            os.environ,
            DATABASE_URL="sqlite:///" + directory.name + "/db",
            RENDER="",
            ADMIN_GITHUB_ID="456",
            ADMIN_GOOGLE_EMAILS="admin@example.test,second@example.test",
        )
        env.start()
        self.addCleanup(env.stop)
        self.addCleanup(database.cache_clear)
        self.client = TestClient(app)
        self.owner = self.register("owner")
        self.buyer = self.register("buyer")
        self.admin = self.headers(
            social_session("github", 456, "Verified", "verified@example.test", "buyer")
        )

    def headers(self, result):
        return {"Authorization": "Bearer " + result["token"]}

    def register(self, role):
        res = self.client.post(
            "/api/workspace/register",
            json={
                "email": role + "@example.test",
                "role": role,
                "name": "Same Name",
                "password": "Example-Login-123",
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        return self.headers(res.json())

    def read(self, user):
        result = self.client.get("/api/workspace", headers=user)
        self.assertEqual(result.status_code, 200)
        return result.json()

    def submit(self, user, path, data, code=200):
        res = self.client.post(
            "/api/workspace/properties" + path, headers=user, json=data
        )
        self.assertEqual(res.status_code, code, res.text)
        return res.json()

    def test_isolation_and_review(self):
        self.assertEqual(
            self.client.post(
                "/api/floorplan/analyze", files={"file": ("test.png", b"test")}
            ).status_code,
            401,
        )
        self.submit(self.owner, "", {**example, "rawBlueprint": {"rooms": [{}]}}, 422)
        self.assertEqual(self.client.get("/api/workspace").status_code, 401)
        self.submit(
            self.buyer, "", {**example, "verified": True, "status": "published"}, 422
        )
        prop = self.submit(self.owner, "", example)
        pid = prop["id"]
        path = "/" + pid + "/"
        self.assertTrue(prop["owned"])
        self.assertEqual(prop["status"], "draft")
        self.assertNotIn(pid, [p["id"] for p in self.read(self.buyer)["properties"]])
        self.assertIn(pid, [p["id"] for p in self.read(self.admin)["properties"]])
        self.submit(self.buyer, path + "draft", changed, 404)
        self.submit(self.buyer, path + "request", changed, 404)
        pending = self.submit(self.owner, path + "request", original)
        admin_view = next(p for p in self.read(self.admin)["properties"] if p["id"]==pid)
        self.assertGreater(admin_view["submittedAt"],0)
        self.submit(self.owner, path + "request", changed, 409)
        self.submit(self.owner, path + "draft", changed)
        self.assertNotIn(pid, self.read(self.admin)["drafts"])
        decision = dict(action="approve", reviewId=pending["reviewId"])
        self.submit(self.owner, path + "decision", decision, 403)
        self.submit(self.buyer, path + "decision", decision, 403)
        approved = self.submit(self.admin, path + "decision", decision)
        self.assertEqual(approved["approvedLayout"], original)
        self.submit(self.admin, path + "decision", decision, 409)
        self.submit(self.buyer, path + "draft", original)
        self.submit(self.buyer, path + "designs", dict(name="Private", layout=original))
        self.assertEqual(len(self.read(self.buyer)["designs"]), 1)
        self.assertEqual(self.read(self.owner)["designs"], [])
        self.assertEqual(self.read(self.admin)["designs"], [])
        self.assertEqual(self.read(self.owner)["drafts"][pid], changed)
        self.submit(self.buyer, path + "request", changed, 403)
        new = self.submit(self.owner, path + "request", changed)
        visible = next(p for p in self.read(self.buyer)["properties"] if p["id"] == pid)
        self.assertNotIn("pendingLayout", visible)
        self.assertNotIn("reviewId", visible)
        self.assertEqual(visible["approvedLayout"], original)
        self.submit(self.admin, path + "decision", decision, 409)
        result = self.submit(
            self.admin,
            path + "decision",
            dict(action="reject", reviewId=new["reviewId"]),
        )
        self.assertEqual(result["approvedLayout"], original)
        url = "/api/workspace/admin/activity"
        self.assertEqual(self.client.get(url,headers=self.buyer).status_code,403)
        self.assertEqual(self.client.get(url,headers=self.owner).status_code,403)
        events = self.client.get(url,headers=self.admin).json()
        self.assertEqual([e["action"] for e in events], ["reject","request","approve","request"])
        self.assertEqual({e["propertyId"] for e in events}, {pid})

    def test_identity_and_logout(self):
        reg = {
            "email": "admin@example.test",
            "name": "Admin",
            "password": "Example-Login-123",
        }
        self.assertEqual(
            self.client.post(
                "/api/workspace/register", json={**reg, "role": "admin"}
            ).status_code,
            422,
        )
        res = self.client.post("/api/workspace/register", json=reg)
        self.assertEqual(res.json()["user"]["role"], "buyer")
        for index, email in enumerate(["admin@example.test", "second@example.test"]):
            self.assertEqual(
                social_session("google", index, "Provider", email, "buyer")["user"][
                    "role"
                ],
                "admin",
            )
        self.assertEqual(
            social_session("github", 555, "Not Admin", reg["email"], "buyer")["user"][
                "role"
            ],
            "buyer",
        )
        self.client.post("/api/workspace/logout", headers=self.admin)
        self.assertEqual(
            self.client.get("/api/workspace", headers=self.admin).status_code, 401
        )

    def test_google_verification(self):
        with (
            patch.dict(os.environ, GOOGLE_CLIENT_ID="client"),
            patch("workspace_api.httpx.Client") as factory,
        ):
            client = factory.return_value.__enter__.return_value
            info = {"aud": "other", "expires_in": 3600}
            profile = {
                "sub": "google-id",
                "email": "admin@example.test",
                "email_verified": False,
            }
            client.post.return_value.json.return_value = info
            client.get.return_value.json.return_value = profile

            def sign_in():
                return self.client.post(
                    "/api/workspace/google", json={"access_token": "test"}
                )

            self.assertEqual(sign_in().status_code, 401)
            info["aud"] = "client"
            self.assertEqual(sign_in().status_code, 401)
            profile["email_verified"] = True
            self.assertEqual(sign_in().json()["user"]["role"], "admin")

    def test_admin_password(self):
        setup = "/api/workspace/admin/password"
        password = "51839627"
        body = {"username": "Test.Owner-7", "password": password}

        def save(headers, code, **changes):
            res = self.client.post(setup, json={**body, **changes}, headers=headers)
            self.assertEqual(res.status_code, code, res.text)

        def login(key, code=200, secret=password):
            res = self.client.post("/api/workspace/login",
                                   json={"email": key, "password": secret})
            self.assertEqual(res.status_code, code, res.text)
            if code == 200:
                self.assertEqual(res.json()["user"]["role"], "admin")
                self.assertEqual(res.json()["user"]["id"], owner_id)
                return self.headers(res.json())

        owner_id = self.read(self.admin)["user"]["id"]
        save({}, 401)
        save(self.buyer, 403)
        save(self.admin, 400, password="1234567")
        save(self.admin, 422, username="wrong@email")
        save(self.admin, 200)
        save(self.admin, 403)
        first = login("TEST.OWNER-7")
        login("VERIFIED@example.test")
        save(first, 403)
        self.assertFalse(self.client.get(setup, headers=first).json()["verified"])
        with patch.dict(os.environ, ADMIN_GITHUB_ID="99"):
            login("test.owner-7", 401)
        for _ in range(5):
            login("test.owner-7", 401, "wrong password")
        login("verified@example.test", 401)
        fresh = self.headers(social_session("github", 456, "Verified", "verified@example.test", "buyer"))
        save(fresh, 200, password=password + " changed")
        self.assertEqual(self.client.get("/api/workspace", headers=first).status_code, 401)
        login("test.owner-7", 401)
        login("test.owner-7", 200, password + " changed")

    def test_google_setup_and_conflicts(self):
        url = "/api/workspace/admin/password"
        email = "admin@example.test"
        body = dict(username="TestAdmin", password="Separate passphrase 1234")
        ordinary = self.client.post("/api/workspace/register",
            json=dict(name="Owner",email=email,password="Ordinary example pass")).json()
        self.assertEqual(self.client.post(url, headers=self.headers(ordinary), json=body).status_code, 403)
        headers = self.headers(social_session("google", 77, "Admin", email, "buyer"))
        import time
        with patch("workspace_api.time.time", return_value=time.time() + 605):
            self.assertEqual(self.client.post(url, headers=headers, json=body).status_code, 403)
        fresh = self.headers(social_session("google", 77, "Admin", email, "buyer"))
        self.assertEqual(self.client.post(url, headers=headers, json=body).status_code, 403)
        self.assertEqual(self.client.post(url, headers=fresh, json=body).status_code, 200)
        for password, role in [(body["password"], "admin"), ("Ordinary example pass", "buyer")]:
            result = self.client.post("/api/workspace/login", json=dict(email=email,password=password))
            self.assertEqual(result.json()["user"]["role"], role)
        other = self.headers(social_session("github", 456, "Other", email, "buyer"))
        self.assertEqual(self.client.get(url, headers=other).json()["linkedProvider"], "google")
        self.assertEqual(self.client.post(url, headers=other, json={**body, "username":"Other"}).status_code, 409)
        second = self.headers(social_session("google", 78, "Second", "second@example.test", "buyer"))
        self.assertEqual(self.client.post(url, headers=second, json=body).status_code, 409)
        self.assertEqual(self.client.post(url, headers=second, json={**body, "username":"Other"}).status_code, 200)

    def test_paired_owner_sign_ins(self):
        from contextlib import contextmanager
        from workspace_api import AdminLink, session
        email = "admin@example.test"

        def oauth(provider):
            return social_session(provider, 456 if provider == "github" else 123,
                                  provider.title(), email, "buyer")

        google = oauth("google")
        github = oauth("github")
        owner_id = github["user"]["id"]
        self.assertNotEqual(owner_id, google["user"]["id"])
        with contextmanager(session)() as db:
            db.add(AdminLink(google_id=google["user"]["id"], github_id=owner_id))
            db.commit()

        gh = self.headers(github)
        g = self.headers(oauth("google"))
        self.assertEqual(self.read(g)["user"]["provider"], "google")
        self.assertEqual(self.read(gh)["user"]["provider"], "github")
        home = self.submit(g, "", example)
        path = "/" + home["id"]
        self.submit(gh, path + "/draft", changed)
        design = self.submit(g, path + "/designs", {"name": "Study", "layout": original})
        url = "/api/workspace/admin/password"
        body = {"username": "one-owner", "password": "Fresh workspace passphrase"}
        self.assertEqual(self.client.post(url, headers=g, json=body).status_code, 200)
        self.assertEqual(self.client.get("/api/workspace", headers=gh).status_code, 401)

        def password(key):
            result = self.client.post("/api/workspace/login",
                                      json=dict(email=key, password=body["password"]))
            self.assertEqual(result.status_code, 200)
            return self.headers(result.json())

        gh = self.headers(oauth("github"))
        self.assertTrue(self.client.get(url, headers=gh).json()["verified"])
        for headers in (g, gh, password("One-Owner"), password(email)):
            data = self.read(headers)
            self.assertEqual(data["user"]["id"], owner_id)
            self.assertTrue(data["user"]["linkedAdmin"])
            self.assertEqual(data["user"]["role"], "admin")
            self.assertEqual(data["designs"], [design])
            self.assertEqual(data["drafts"][home["id"]], changed)
            self.assertTrue(next(p for p in data["properties"] if p["id"] == home["id"])["owned"])
            self.assertEqual(self.client.get("/api/workspace/admin/activity", headers=headers).status_code, 200)
        body["password"] += " rotated"
        self.assertEqual(self.client.post(url, headers=gh, json=body).status_code, 200)
        self.assertEqual(self.client.get("/api/workspace", headers=g).status_code, 401)
        self.assertEqual(self.read(password(email))["user"]["id"], owner_id)
        with patch.dict(os.environ, ADMIN_GOOGLE_EMAILS=""):
            removed = oauth("google")["user"]
            self.assertFalse(removed["linkedAdmin"])
            self.assertNotEqual(removed["id"], owner_id)
            self.assertEqual(removed["role"], "buyer")

    def test_gmail_recovery_is_bound_to_verified_session(self):
        url = "/api/workspace"
        email = "recover@gmail.com"
        old = dict(email=email, password="Old personal password")
        initial = self.client.post(url+"/register", json=dict(old, name="Personal")).json()
        replacement = dict(password="NewPass8")
        def reset(headers):
            return self.client.post(url+"/recover", headers=headers, json=replacement).status_code

        self.assertEqual(reset({}), 401)
        self.assertEqual(reset(self.headers(initial)), 403)
        self.assertEqual(reset(self.admin), 403)
        self.assertEqual(reset(self.headers(social_session("github", 100, "A", email, "buyer"))), 403)
        def verify():
            return self.headers(social_session("google", 101, "A", email, "buyer"))
        previous, current = verify(), verify()
        self.assertEqual(reset(previous), 403)
        self.assertEqual(reset(current), 200)
        self.assertEqual(reset(current), 403)
        self.assertEqual(self.client.get(url, headers=self.headers(initial)).status_code, 401)
        self.assertEqual(self.client.post(url+"/login", json=old).status_code, 401)
        login = self.client.post(url+"/login", json=dict(replacement, email=email)).json()
        self.assertEqual(login["user"]["id"], initial["user"]["id"])

    @patch.dict(os.environ, RECOVERY_AUTH_URL="https://auth.test")
    @patch("workspace_api.otp_provider")
    def test_email_otp(self, provider):
        import secrets
        from workspace_api import EmailReset, digest, session
        from contextlib import contextmanager
        email = "owner@example.test"
        otp = f"{secrets.randbelow(1000000):06}"
        provider.side_effect = lambda address, code=None: code is None or code == otp

        def post(path, **body):
            return self.client.post("/api/workspace/reset/" + path, json=body)

        unknown = post("request", email="unknown@example.test")
        provider.assert_not_called()
        self.assertEqual(unknown.json(), post("request", email=email.upper()).json())
        post("request", email=email)
        provider.assert_called_once_with(email)
        invalid = str((int(otp)+1) % 1000000).zfill(6)
        for _ in range(3):
            self.assertEqual(post("verify", email=email, code=invalid).status_code, 400)
        self.assertEqual(post("verify", email=email, code=otp).status_code, 400)
        with contextmanager(session)() as db:
            row = db.get(EmailReset, digest(email))
            row.sent, row.expires, row.attempts = 0, 0, 3
            db.commit()
        self.assertEqual(post("verify", email=email, code=otp).status_code, 400)
        post("request", email=email)
        proof = post("verify", email=email, code=otp).json()
        self.assertEqual(post("verify", email=email, code=otp).status_code, 400)
        secret = "58163074"
        args = dict(ticket=proof["ticket"], password=secret)
        self.assertEqual(post("finish", account=self.read(self.buyer)["user"]["id"], **args).status_code, 400)
        args["account"] = proof["choices"][0]["id"]
        self.assertEqual(post("finish", **dict(args, password=secret[:7])).status_code, 422)
        self.assertEqual(post("finish", **args).status_code, 200)
        self.assertEqual(post("finish", **args).status_code, 400)
        self.assertEqual(self.client.get("/api/workspace", headers=self.owner).status_code, 401)
        for password, status in [("Example-Login-123", 401), (secret, 200)]:
            response = self.client.post("/api/workspace/login", json=dict(email=email, password=password))
            self.assertEqual(response.status_code, status)
        self.assertEqual(response.json()["user"]["role"], "owner")

    @patch.dict(os.environ, RECOVERY_AUTH_URL="https://auth.test")
    @patch("workspace_api.otp_provider", return_value=True)
    def test_otp_keeps_accounts_separate(self, provider):
        import secrets
        url = "/api/workspace/"
        email = "verified@example.test"
        ordinary = dict(email=email, password=secrets.token_urlsafe(24))
        self.client.post(url+"register", json=dict(ordinary, name="Buyer"))
        self.client.post(url+"reset/request", json=dict(email=email))
        proof = self.client.post(url+"reset/verify", json=dict(email=email, code="123456")).json()
        choices = {c["kind"]: c["id"] for c in proof["choices"]}
        self.assertEqual(set(choices), {"email", "admin"})
        new = dict(email=email, password=secrets.token_urlsafe(24))
        response = self.client.post(url+"reset/finish", json=dict(
            account=choices["admin"], ticket=proof["ticket"], password=new["password"]))
        self.assertEqual(response.status_code, 200)
        for login, kind in [(ordinary, "email"), (new, "admin")]:
            user = self.client.post(url+"login", json=login).json()["user"]
            self.assertEqual(user["id"], choices[kind])

    def test_registration_password_minimum(self):
        for role in ("buyer", "builder", "owner"):
            with self.subTest(role=role):
                data = dict(name="Tester", email=f"minimum-{role}@example.test", role=role)
                for password, status in [("7326510", 422), ("73265104", 200)]:
                    result = self.client.post("/api/workspace/register", json=dict(data, password=password))
                    self.assertEqual(result.status_code, status)
                login = self.client.post("/api/workspace/login", json=dict(email=data["email"], password=password))
                self.assertEqual(login.json()["user"]["role"], role)

    @patch.dict(os.environ, RECOVERY_AUTH_URL="https://auth.test")
    @patch("workspace_api.otp_provider", return_value=True)
    def test_resend_after_verification_preserves_workspaces(self, provider):
        from contextlib import contextmanager
        from workspace_api import EmailReset, digest, session

        base = "/api/workspace/"
        roles = {"builder": self.register("builder"), "buyer": self.buyer,
                 "owner": self.owner, "admin": self.admin}
        for role, headers in roles.items():
            with self.subTest(role=role):
                home = self.submit(headers, "", {**example, "title": role + " home"})
                path = "/" + home["id"]
                self.submit(headers, path + "/draft", changed)
                self.submit(headers, path + "/designs", dict(name="Private", layout=original))
                before = self.read(headers)
                email = before["user"]["email"]
                address = {"email": email}

                def request_code():
                    res = self.client.post(base + "reset/request", json=address)
                    self.assertEqual(res.status_code, 200)

                def verify():
                    res = self.client.post(base + "reset/verify", json=dict(address, code="123456"))
                    self.assertEqual(res.status_code, 200, res.text)
                    return res.json()["ticket"]

                def finish(ticket, expected):
                    result = self.client.post(base + "reset/finish", json=dict(
                        ticket=ticket, account=before["user"]["id"], password="58704326"))
                    self.assertEqual(result.status_code, expected, result.text)

                request_code()
                first = verify()
                provider.reset_mock()
                request_code()
                provider.assert_not_called()
                with contextmanager(session)() as db:
                    row = db.get(EmailReset, digest(email))
                    row.sent -= 61
                    db.commit()
                request_code()
                provider.assert_called_once_with(email)
                if role in ("buyer", "builder"):
                    second = verify()
                    finish(first, 400)
                    finish(second, 200)
                else:
                    finish(first, 200)
                finish(first, 400)
                self.assertEqual(self.client.get(base.rstrip("/"), headers=headers).status_code, 401)
                result = self.client.post(base + "login", json=dict(address, password="58704326"))
                self.assertEqual(result.status_code, 200, result.text)
                after = self.read(self.headers(result.json()))
                self.assertEqual(after["user"]["id"], before["user"]["id"])
                self.assertEqual(after["user"]["role"], role)
                for key in ("designs", "drafts", "properties"):
                    self.assertTrue(before[key])
                    self.assertEqual(before[key], after[key])
