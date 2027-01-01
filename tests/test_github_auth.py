from tempfile import TemporaryDirectory
import os
import unittest
from unittest.mock import AsyncMock, Mock, patch
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from main import app


class TestGitHubAuth(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.client = TestClient(
            app, base_url="https://testserver", follow_redirects=False
        )
        self.oauth_env = patch.dict(
            os.environ,
            {
                "DATABASE_URL": "sqlite:///" + temp.name + "/oauth.db",
                "RENDER": "",
                "GITHUB_CLIENT_ID": "test-client-id",
                "GITHUB_CLIENT_SECRET": "test-client-secret",
                "GITHUB_REDIRECT_URI": "https://api.example.test/api/auth/github/callback",
                "FRONTEND_ORIGIN": "https://smartarjun045.github.io",
            },
        )
        self.oauth_env.start()
        self.addCleanup(self.oauth_env.stop)

    def test_start_returns_actionable_error_when_server_oauth_is_unconfigured(self):
        with patch.dict(
            os.environ,
            {
                "GITHUB_CLIENT_ID": "",
                "GITHUB_CLIENT_SECRET": "",
                "GITHUB_REDIRECT_URI": "",
            },
        ):
            response = self.client.get("/api/auth/github/start")

        self.assertEqual(response.status_code, 503)
        self.assertIn("GitHub OAuth is not configured", response.text)

    def test_start_redirects_to_github_and_sets_state_cookie(self):
        response = self.client.get("/api/auth/github/start?role=buyer")

        self.assertEqual(response.status_code, 302)
        location = urlparse(response.headers["location"])
        self.assertEqual(location.netloc, "github.com")
        self.assertEqual(location.path, "/login/oauth/authorize")
        self.assertTrue(parse_qs(location.query)["state"][0])
        self.assertIn("HttpOnly", response.headers["set-cookie"])
        self.assertIn("Secure", response.headers["set-cookie"])

    def test_admin_role_cannot_be_requested_through_oauth(self):
        response = self.client.get("/api/auth/github/start?role=admin")

        self.assertEqual(response.status_code, 422)

    def test_callback_rejects_mismatched_state(self):
        self.client.cookies.set(
            "github_oauth_state", "expected-state.buyer", path="/api/auth/github"
        )
        response = self.client.get(
            "/api/auth/github/callback?code=unused&state=attacker-state"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("could not be verified", response.text)

    def test_callback_exchanges_code_and_posts_verified_profile(self):
        self.check_callback("owner")

    def test_verified_project_owner_overrides_buyer_selection(self):
        with patch.dict(os.environ, ADMIN_GITHUB_ID="123"):
            self.check_callback("admin", "buyer")

    def check_callback(self, expected_role, selected_role="owner"):
        self.client.get("/api/auth/github/start?role=" + selected_role)
        state_cookie = self.client.cookies.get("github_oauth_state")
        state = state_cookie.split(".", 1)[0]

        token_response = Mock()
        token_response.json.return_value = {"access_token": "server-only-token"}
        profile_response = Mock()
        profile_response.json.return_value = {
            "id": 123,
            "login": "planner",
            "name": "Interior Planner",
            "email": None,
            "avatar_url": "https://avatars.githubusercontent.com/u/123",
        }
        emails_response = Mock()
        emails_response.json.return_value = [
            {"email": "planner@example.test", "primary": True, "verified": True},
            {"email": "unverified@example.test", "primary": False, "verified": False},
        ]
        client = AsyncMock()
        client.post.return_value = token_response
        client.get.side_effect = [profile_response, emails_response]
        context = AsyncMock()
        context.__aenter__.return_value = client

        with patch("github_auth.httpx.AsyncClient", return_value=context):
            response = self.client.get(
                f"/api/auth/github/callback?code=one-time-code&state={state}"
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn('"token":', response.text)
        self.assertIn('"provider":"github"', response.text)
        self.assertIn('"email":"planner@example.test"', response.text)
        self.assertIn(f'"role":"{expected_role}"', response.text)
        self.assertIn("smartestate:github-auth", response.text)
        self.assertNotIn("server-only-token", response.text)
        client.post.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
