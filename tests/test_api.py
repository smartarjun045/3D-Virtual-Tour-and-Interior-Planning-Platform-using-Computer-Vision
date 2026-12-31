import io
import unittest
from fastapi.testclient import TestClient
from unittest.mock import patch
from main import app
from workspace_api import current_user
from PIL import Image


class TestFloorplanApi(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides[current_user] = lambda: object()
        self.addCleanup(app.dependency_overrides.pop, current_user)

    def test_status_endpoint(self):
        response = self.client.get("/api/floorplan/status")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "online")
        self.assertIn("gemini", data["providers"])
        self.assertIn("openai", data["providers"])
        self.assertIsInstance(data["providers"]["gemini"]["configured"], bool)
        self.assertIsInstance(data["providers"]["openai"]["configured"], bool)

    def test_deployed_frontend_origin_is_allowed_by_cors(self):
        response = self.client.options(
            "/api/floorplan/analyze",
            headers={
                "Origin": "https://smartarjun045.github.io",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.headers["access-control-allow-origin"],
            "https://smartarjun045.github.io",
        )

    def test_analyze_unsupported_format(self):
        response = self.client.post(
            "/api/floorplan/analyze",
            files={"file": ("plan.exe", b"binary content", "application/octet-stream")},
        )
        self.assertEqual(response.status_code, 400)

    def test_pdf_is_rendered_before_recognition(self):
        try:
            import pymupdf as fitz
        except ImportError:
            self.skipTest("PyMuPDF is not installed in this Python environment")

        with fitz.open() as document:
            document.new_page(width=200, height=200)
            pdf = document.tobytes()
        with patch("floorplan.router.analyze_floorplan", return_value={"walls": [], "rooms": []}) as recognize:
            response = self.client.post(
                "/api/floorplan/analyze",
                files={"file": ("plan.pdf", pdf, "application/pdf")},
                data={"provider": "auto"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(recognize.call_args.args[0].startswith(b"\x89PNG"))
        self.assertEqual(recognize.call_args.args[1], "image/png")

    def test_analyze_conversion_required_format(self):
        response = self.client.post(
            "/api/floorplan/analyze",
            files={"file": ("building.rvt", b"rvt content", "application/octet-stream")},
        )
        self.assertEqual(response.status_code, 422)

    def test_analyze_with_mock_ai(self):
        mock_blueprint = {
            "walls": [{"start": [0, 0], "end": [500, 0], "thickness": 0.15}],
            "rooms": [{"name": "Living Room", "polygon": [[0, 0], [500, 0], [500, 400], [0, 400], [0, 0]]}],
            "doors": [],
            "windows": [],
            "ai_provider": "Google Gemini",
            "ai_model": "gemini-3.8-flash",
        }
        with patch("floorplan.router.analyze_floorplan", return_value=mock_blueprint):
            image = io.BytesIO()
            Image.new("RGB", (32, 32), "white").save(image, format="JPEG")
            response = self.client.post(
                "/api/floorplan/analyze",
                files={"file": ("plan.jpg", image.getvalue(), "image/jpeg")},
                data={"provider": "auto"},
            )
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertEqual(data["ai_provider"], "Google Gemini")
            self.assertEqual(len(data["walls"]), 1)
            self.assertEqual(len(data["rooms"]), 1)

    def test_pdf_without_renderer_reports_dependency_error(self):
        from unittest.mock import patch
        import builtins
        original_import = builtins.__import__

        def missing_fitz(name, *args, **kwargs):
            if name == "pymupdf":
                raise ImportError("not installed")
            return original_import(name, *args, **kwargs)

        with patch("builtins.__import__", side_effect=missing_fitz):
            response = self.client.post(
                "/api/floorplan/analyze",
                files={"file": ("plan.pdf", b"%PDF-1.4", "application/pdf")},
                data={"provider": "local"},
            )
        self.assertEqual(response.status_code, 503)
        self.assertIn("PyMuPDF", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
