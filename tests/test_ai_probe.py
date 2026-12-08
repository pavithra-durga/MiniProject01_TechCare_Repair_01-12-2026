import unittest
from types import SimpleNamespace
from unittest.mock import patch

from backend.main import _probe_gemini
from services.ai_service import AIDiagnosisError


class GeminiProbeTests(unittest.TestCase):
    def test_structured_probe_reports_ready(self) -> None:
        app = SimpleNamespace(state=SimpleNamespace(gemini_probe="checking"))
        diagnosis = SimpleNamespace(likely_cause="Suspected battery issue", diagnostic_steps=["Inspect battery"])
        with patch("backend.main.AIService") as service:
            service.return_value.diagnose.return_value = diagnosis
            _probe_gemini(app)
        self.assertEqual(app.state.gemini_probe, "ready")
        self.assertEqual(service.return_value.diagnose.call_args.kwargs["device_type"], "Smartphone")

    def test_structured_probe_reports_failure_without_response_content(self) -> None:
        app = SimpleNamespace(state=SimpleNamespace(gemini_probe="checking"))
        with patch("backend.main.AIService") as service:
            service.return_value.diagnose.side_effect = RuntimeError("private prompt")
            with self.assertLogs("backend.main", level="WARNING") as logs:
                _probe_gemini(app)
        self.assertEqual(app.state.gemini_probe, "failed")
        self.assertNotIn("private prompt", " ".join(logs.output))

    def test_structured_probe_reports_safe_provider_code(self) -> None:
        app = SimpleNamespace(state=SimpleNamespace(gemini_probe="checking"))
        with patch("backend.main.AIService") as service:
            service.return_value.diagnose.side_effect = AIDiagnosisError(
                "private provider message", provider_status=400,
                provider_reason="api_key_invalid",
            )
            with self.assertLogs("backend.main", level="WARNING") as logs:
                _probe_gemini(app)
        self.assertEqual(app.state.gemini_probe_error, "provider_400_api_key_invalid")
        self.assertNotIn("private provider message", " ".join(logs.output))


if __name__ == "__main__":
    unittest.main()
