import json
import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

import numpy as np
from fastapi.testclient import TestClient

from backend.main import app
from backend.schemas import MLIntake
from services.ml_service import ML_ROOT, MLPredictionService


class MLApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        stack.enter_context(patch("backend.main.create_supabase_client"))
        cls.client = stack.enter_context(TestClient(app))
        cls.account = {"id": "test-user", "email_confirmed_at": "confirmed",
                       "app_metadata": {"techcare_role": "staff"}}
        upstream = stack.enter_context(patch("backend.auth.httpx.AsyncClient"))
        cls.response = Mock(status_code=200)
        upstream.return_value.__aenter__.return_value.get = AsyncMock(return_value=cls.response)
        stack.enter_context(patch("backend.auth._get_supabase_auth_config", return_value=("https://example.invalid", "test")))
        cls.headers = {"Authorization": "Bearer test-token"}
        cls.recorded = json.loads((ML_ROOT / "evaluation/final/final_metrics.json").read_text())
        example = cls.recorded["targets"]["repair_cost_inr"]["examples"][0]
        cls.payload = {key: example[key] for key in MLIntake.model_fields}

    def setUp(self):
        self.response.json.return_value = self.account

    def predict(self, **changes):
        return self.client.post("/ml/predict", json={**self.payload, **changes}, headers=self.headers)

    def test_exported_models_and_information_endpoints(self):
        response = self.predict()
        self.assertEqual(response.status_code, 200, response.text)
        for key, target in [("estimated_repair_cost_inr", "repair_cost_inr"),
                            ("estimated_repair_duration_hours", "repair_duration_hours")]:
            self.assertAlmostEqual(response.json()[key], self.recorded["targets"][target]["examples"][0]["prediction"])
        self.assertEqual(self.client.get("/ml/health", headers=self.headers).json(), {"status": "ready"})
        meta = self.client.get("/ml/metadata", headers=self.headers).json()
        self.assertEqual(set(meta["input_schema"]), set(self.payload))
        metrics = self.client.get("/ml/metrics", headers=self.headers).json()
        self.assertEqual(metrics["targets"], self.recorded["targets"])
        self.assertEqual(metrics["limitations"], meta["limitations"])

    def test_invalid_inputs(self):
        for changes in [{"battery_health": 110}, {"brand": "Unlisted"}, {"previous_repairs": -1},
                        {"device_type": "Smartwatch"}, {"repair_id": "extra"},
                        {"device_type": "Smartwatch", "brand": "Samsung", "device_model": "Galaxy Watch4",
                         "issue_type": "Charging port failure"}]:
            with self.subTest(changes=changes):
                self.assertEqual(self.predict(**changes).status_code, 422)

    def test_invalid_outputs_and_pipeline_failure(self):
        model = app.state.ml_service.models["repair_duration_hours"]
        for bad in [-1, 0, float("nan"), float("inf")]:
            with patch.object(model, "predict", return_value=np.array([bad])):
                response = self.predict()
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json()["error"]["code"], "invalid_prediction")
        with patch.object(model, "predict", side_effect=ValueError("internal failure")):
            self.assertEqual(self.predict().json()["error"]["code"], "prediction_failed")

    def test_missing_model_and_version_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for rel in ["models/final/model_metadata.json", "evaluation/final/final_metrics.json"]:
                (root / rel).parent.mkdir(parents=True)
                (root / rel).write_bytes((ML_ROOT / rel).read_bytes())
            for service in [MLPredictionService(root), self.incompatible_service()]:
                with patch.object(app.state, "ml_service", service):
                    self.assertEqual(self.client.get("/ml/health", headers=self.headers).status_code, 503)
                    self.assertEqual(self.predict().json()["error"]["code"], "ml_unavailable")
                    self.assertEqual(self.client.get("/health").status_code, 200)

    def incompatible_service(self):
        with patch("services.ml_service.version", return_value="0"):
            return MLPredictionService()

    def test_auth_and_swagger(self):
        self.assertEqual(self.client.get("/docs").status_code, 200)
        paths = self.client.get("/openapi.json").json()["paths"]
        self.assertIn("/ai/diagnose", paths)
        self.response.json.return_value = {**self.account, "app_metadata": {}, "user_metadata": {"techcare_role": "owner"}}
        for path in ["/ml/predict", "/ml/health", "/ml/metrics", "/ml/metadata"]:
            method = "post" if path.endswith("predict") else "get"
            kwargs = {"json": self.payload} if method == "post" else {}
            self.assertTrue(paths[path][method]["security"])
            self.assertEqual(self.client.request(method, path, **kwargs).status_code, 401)
            self.assertEqual(self.client.request(method, path, headers=self.headers, **kwargs).status_code, 403)
