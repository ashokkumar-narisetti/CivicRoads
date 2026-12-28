import unittest
from unittest.mock import patch
from decimal import Decimal
from pathlib import Path
from pydantic import ValidationError

from app.assessment_config import Settings, load_settings
from app.geometry import geometry, union_percentage
from app.schemas import Box
from app.severity import assess, classify
from app.cost import Area, Volume, measurement_cost, category_cost

DEMO = Settings.model_validate_json((Path(__file__).resolve().parents[1]/"demo.json").read_text())


def sample(i, size, confidence=0.9):
    return geometry(i, [0, 0, size, 1], confidence, 800, 600)


class AssessmentTests(unittest.TestCase):
    def test_coordinates(self):
        box = geometry(1, [0.1, 0.2, 0.35, 0.45], .6, 800, 600)
        for actual, expected in zip((box.widthPx, box.heightPx, box.areaPx, box.relativeAreaPercentage),
                                    (200, 150, 30000, 6.25)):
            self.assertAlmostEqual(actual, expected)
        for coords in ([0, 0, 0, 1], [-1, 0, 1, 1], [0, .8, 1, .4], [0, 0, 1.1, 1]):
            with self.assertRaises(ValueError):
                geometry(1, coords, .8, 800, 600)

    def test_union(self):
        a = Box(x1=0, y1=0, x2=.5, y2=.5)
        b = Box(x1=.25, y1=.25, x2=.75, y2=.75)
        self.assertEqual(union_percentage([a, b, a]), 43.75)
        self.assertEqual(union_percentage([]), 0)

    def test_thresholds(self):
        for value, level in [(2.99, "LOW"), (3, "MODERATE"), (6.25, "MODERATE"),
                             (9.99, "MODERATE"), (10, "SEVERE"), (20, "SEVERE")]:
            self.assertEqual(classify(value, DEMO), level)

    def test_endpoints_at_threshold(self):
        box = geometry(1, [.2, 0, .3, 1], .7, 640, 640)
        self.assertEqual(assess([box], DEMO)[1].overallSeverity, "SEVERE")

    def test_profile_guard(self):
        with patch.dict("os.environ", {"AI_ASSESSMENT_CONFIG": "demo.json", "AI_ENV": "production"}):
            with self.assertRaises(ValueError):
                load_settings()

    def test_totals(self):
        rows, result = assess([sample(1,.01), sample(2,.05), sample(3,.2)], DEMO)
        self.assertEqual(result.overallSeverity, "SEVERE")
        self.assertEqual((result.lowCount, result.moderateCount, result.severeCount), (1,1,1))
        self.assertAlmostEqual(result.combinedCoveragePercentage, 20)
        self.assertTrue(result.requiresManualReview)
        cost = category_cost(rows, DEMO)
        self.assertEqual((cost.minimum, cost.maximum), (5500, 12000))
        self.assertEqual(category_cost(rows, DEMO.model_copy(update={"mobilisation": Decimal(20)})).minimum, 5520)

    def test_no_rates(self):
        rows, result = assess([sample(1,.02)], Settings())
        self.assertEqual(result.overallSeverity, "LOW")
        cost = category_cost(rows, Settings())
        self.assertEqual(cost.costStatus, "AWAITING_RATE_CONFIGURATION")
        self.assertIsNone(cost.minimum)
        self.assertIsNone(cost.maximum)

    def test_empty(self):
        rows, summary = assess([sample(1,.8,.1)], DEMO)
        self.assertTrue(summary.requiresManualReview)
        self.assertIsNone(summary.overallSeverity)
        self.assertIsNone(summary.averageConfidence)
        self.assertIsNone(category_cost(rows, DEMO).minimum)

    def test_review(self):
        for box in [sample(1,.001/2), sample(1,.7), sample(1,.05,.3)]:
            self.assertTrue(assess([box], DEMO)[1].requiresManualReview)
        self.assertEqual(assess([sample(1,.02,.99)], DEMO)[1].overallSeverity, "LOW")

    def test_measured(self):
        cfg = Settings(**{**DEMO.model_dump(), "areaRate":"100.25", "volumeRate":2000, "mobilisation":50})
        area = Area(areaSqM=2, multiplier=1.2)
        volume = Volume(lengthM=2, widthM=1, averageDepthM=.1)
        self.assertEqual(measurement_cost(area, cfg).minimum, Decimal("290.60"))
        self.assertEqual(measurement_cost(volume, cfg).maximum, 450)
        self.assertIsNone(measurement_cost(area, Settings()).minimum)

    def test_invalid(self):
        for kwargs in [{"moderateFrom":10}, {"mobilisation":-1}, {"confidence":0},
                       {"rates":{"LOW":[-1,10]}}, {"volumeRate":0}]:
            with self.assertRaises(ValidationError):
                Settings(**kwargs)
        for n in (0,-1,None,float("inf")):
            with self.assertRaises(ValidationError):
                Area(areaSqM=n, multiplier=1)
            with self.assertRaises(ValidationError):
                Volume(lengthM=1, widthM=1, averageDepthM=n)
        with self.assertRaises(ValidationError):
            Volume(lengthM=1, widthM=1)
