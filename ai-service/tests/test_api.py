import unittest
from pathlib import Path
from unittest.mock import patch

import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.detection import ROOT


class ServiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app).__enter__()
        cls.photo = (ROOT.parent / "frontend/public/hero-bg.jpg").read_bytes()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def request(self, data, mime="image/jpeg", route="/predict"):
        return self.client.post(route, files={"image": ("road", data, mime)})

    def test_health_and_docs(self):
        health = self.client.get("/health").json()
        self.assertTrue(health["modelLoaded"])
        self.assertEqual(health["classes"], ["pothole"])
        self.assertEqual(self.client.get("/docs").status_code, 200)
        self.assertIn("/predict/image", self.client.get("/openapi.json").json()["paths"])

    def test_invalid(self):
        self.assertEqual(self.request(b"bad").status_code, 400)
        self.assertEqual(self.request(self.photo, "image/png").status_code, 400)
        self.assertEqual(self.request(self.photo, "text/plain").status_code, 415)
        self.assertEqual(self.request(bytes(5242881)).status_code, 413)

    def test_zero_and_formats(self):
        frame = cv2.imdecode(np.frombuffer(self.photo, np.uint8), cv2.IMREAD_COLOR)
        for ext in ("jpeg", "png", "webp"):
            data = cv2.imencode("." + ext, frame)[1].tobytes()
            result = self.request(data, "image/" + ext).json()
            self.assertEqual(result["potholeCount"], 0)
            self.assertEqual(result["detections"], [])
            self.assertFalse(result["potholeDetected"])

    def test_photos(self):
        photos = ROOT.parent / ".cache/roads"
        if not (photos / "4.jpg").exists():
            self.skipTest("Optional road samples unavailable")
        for filename, expected in [("4.jpg", 1), ("3.jpg", 2)]:
            data = (photos / filename).read_bytes()
            result = self.request(data).json()
            self.assertEqual(result["potholeCount"], expected)
            self.assertTrue(result["assessment"]["requiresVerification"])
            self.assertEqual(result["assessment"]["overallSeverity"], "MODERATE")
            if not app.state.detector.config.rates:
                self.assertEqual(result["repairCost"]["costStatus"], "AWAITING_RATE_CONFIGURATION")
                self.assertIsNone(result["repairCost"]["maximum"])
            for d in result["detections"]:
                self.assertAlmostEqual(d["widthPx"] * d["heightPx"], d["areaPx"])
                self.assertAlmostEqual(d["areaPx"] * 100 / result["imageWidth"] /
                                       result["imageHeight"], d["relativeAreaPercentage"])
            jpg = self.request(data, route="/predict/image")
            out = cv2.imdecode(np.frombuffer(jpg.content, np.uint8), cv2.IMREAD_COLOR)
            self.assertEqual(out.shape[:2], (result["imageHeight"], result["imageWidth"]))


class MissingCheckpoint(unittest.TestCase):
    def test_unavailable(self):
        with patch("app.detection.ROOT", Path("nonexistent-checkpoint-directory")):
            with TestClient(app) as client:
                self.assertFalse(client.get("/health").json()["modelLoaded"])
                self.assertEqual(client.post("/predict", files={"image": b"test"}).status_code, 503)
