import copy
import unittest
from unittest.mock import patch
from floorplan.structure import validate_structure
from floorplan.ai_scan import analyze_floorplan, FloorplanTemporarilyUnavailable


class StructureTests(unittest.TestCase):
    def setUp(self):
        self.plan = {"walls": [{"start": [0, 0], "end": [100, 0]}], "rooms": [],
                     "doors": [{"position": [50, 0], "wall_index": 0, "width": 0.9}], "windows": []}

    def test_nonfinite_coordinate_rejected(self):
        self.plan["walls"][0]["end"][0] = float("nan")
        with self.assertRaises(ValueError):
            validate_structure(self.plan)

    def test_opening_reference_rejected(self):
        self.plan["doors"][0]["wall_index"] = 2
        with self.assertRaises(ValueError):
            validate_structure(self.plan)

    def test_provider_failure_never_fabricates_geometry(self):
        with patch("floorplan.ai_scan.analyze_with_gemini", side_effect=RuntimeError()), \
             patch("floorplan.ai_scan.analyze_with_openai", side_effect=RuntimeError()):
            for provider in ("auto", "gemini", "openai"):
                with self.assertRaises(FloorplanTemporarilyUnavailable):
                    analyze_floorplan(b"image", "image/png", provider)
