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
