import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException
from google.genai import errors as genai_errors

from backend.dependencies import get_ai_service
from backend.routers.ai import diagnose_device
from backend.schemas import DiagnosisRequest, DiagnosisResponse, DiagnosisTurn
from services.ai_service import (
    AIDiagnosisError,
    AIConfigurationError,
    AIService,
    _safe_provider_reason,
)


class FakeInventoryDAO:
    def list_all(self) -> list[dict[str, object]]:
        return [
            {
                "product_name": "OLED display panel",
                "quantity": 3,
            }
        ]


def valid_diagnosis_payload() -> dict[str, object]:
    return {
        "likely_cause": "Damaged display panel",
        "diagnostic_steps": ["Inspect the display connector."],
        "recommended_parts": [
            {
                "part_name": "OLED display panel",
                "in_stock": False,
                "reason": "The panel is the component that produces the image.",
            }
        ],
        "reasoning_summary": "The reported flicker is consistent with display damage.",
        "inspection_advice": "A technician should inspect the display connector.",
        "follow_up_question": "Did the flicker begin after a drop?",
        "suggested_fault": "Screen damage",
    }


class AIServiceTests(unittest.TestCase):
    def test_provider_reason_logs_only_known_categories(self) -> None:
        invalid_key = genai_errors.APIError(400, {"message": "API_KEY_INVALID for a private project"})
        self.assertEqual(_safe_provider_reason(invalid_key), "api_key_invalid")
        self.assertIn("server key is invalid", str(AIService._api_error(invalid_key)))
        error = genai_errors.APIError(503, {"message": "DEADLINE_EXCEEDED for private customer details"})
        self.assertEqual(_safe_provider_reason(error), "deadline_exceeded")
        error = genai_errors.APIError(502, {"message": "private customer details"})
        self.assertEqual(_safe_provider_reason(error), "unspecified")

    def test_diagnose_sends_inventory_and_parses_structured_response(self) -> None:
        expected = valid_diagnosis_payload()
        models = Mock()
        models.generate_content.return_value = SimpleNamespace(
            text=json.dumps(expected)
        )
        client = SimpleNamespace(models=models)

        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key", "GOOGLE_API_KEY": "wrong-key"}),
            patch("services.ai_service.genai.Client", return_value=client) as factory,
        ):
            service = AIService(FakeInventoryDAO())
            result = service.diagnose(
                device_model="Pixel 8",
                device_type="Phone",
                issue_description="Screen is flickering",
            )

        self.assertEqual(
            result.model_dump(exclude={"recommended_parts"}),
            DiagnosisResponse.model_validate(expected).model_dump(
                exclude={"recommended_parts"}
            ),
        )
        self.assertTrue(result.recommended_parts[0].in_stock)
        factory.assert_called_once_with(api_key="test-key")
        call = models.generate_content.call_args.kwargs
        self.assertEqual(call["model"], os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite")
        self.assertEqual(call["config"]["response_mime_type"], "application/json")
        self.assertEqual(
            call["config"]["response_json_schema"],
            DiagnosisResponse.model_json_schema(),
        )
        self.assertIn("OLED display panel", call["contents"])
        self.assertIn('"quantity_in_stock": 3', call["contents"])
        self.assertIn("Screen is flickering", call["contents"])
        self.assertNotIn("estimated_labor_charge", result.model_dump())

    def test_transient_timeout_retries_with_same_device_context(self) -> None:
        models = Mock()
        models.generate_content.side_effect = [
            genai_errors.APIError(504, {"message": "timeout"}),
            SimpleNamespace(text=json.dumps(valid_diagnosis_payload())),
        ]
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key", "GEMINI_TIMEOUT_SECONDS": "12", "GEMINI_MAX_ATTEMPTS": "2"}),
            patch("services.ai_service.time.sleep") as sleep,
        ):
            result = AIService(FakeInventoryDAO(), SimpleNamespace(models=models)).diagnose(
                "Galaxy A14", "Smartphone", "Screen flickers after a drop",
                [DiagnosisTurn(symptom="Screen flickers", assessment="Possible display damage")],
            )
        self.assertEqual(result.suggested_fault, "Screen damage")
        self.assertEqual(models.generate_content.call_count, 2)
        self.assertEqual(models.generate_content.call_args_list[0].kwargs["contents"], models.generate_content.call_args_list[1].kwargs["contents"])
        self.assertIn("Possible display damage", models.generate_content.call_args.kwargs["contents"])
        self.assertEqual(models.generate_content.call_args.kwargs["config"]["http_options"]["timeout"], 12000)
        sleep.assert_called_once_with(1)

    def test_invalid_request_or_key_is_not_retried(self) -> None:
        for code in (400, 401, 403, 404):
            with self.subTest(code=code):
                models = Mock()
                models.generate_content.side_effect = genai_errors.APIError(code, {"message": "rejected"})
                with (
                    patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
                    patch("services.ai_service.time.sleep") as sleep,
                    self.assertRaises(AIDiagnosisError),
                ):
                    AIService(FakeInventoryDAO(), SimpleNamespace(models=models)).diagnose(
                        "Galaxy A14", "Smartphone", "Screen flickers"
                    )
                self.assertEqual(models.generate_content.call_count, 1)
                sleep.assert_not_called()

    def test_missing_api_key_raises_clear_configuration_error(self) -> None:
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": ""}),
            self.assertRaisesRegex(AIConfigurationError, "GEMINI_API_KEY"),
        ):
            AIService(FakeInventoryDAO())

    def test_gemini_api_error_is_reported_as_diagnosis_failure(self) -> None:
        models = Mock()
        models.generate_content.side_effect = genai_errors.APIError(
            503, {"message": "provider unavailable"}
        )
        client = SimpleNamespace(models=models)

        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("services.ai_service.genai.Client", return_value=client),
        ):
            service = AIService(FakeInventoryDAO())
            with self.assertRaisesRegex(
                AIDiagnosisError, "Gemini is temporarily unavailable after retrying"
            ):
                service.diagnose("Pixel 8", "Phone", "Screen is flickering")
        self.assertEqual(models.generate_content.call_count, 2)

    def test_empty_api_key_becomes_service_unavailable_http_error(self) -> None:
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": ""}),
            self.assertRaises(HTTPException) as context,
        ):
            get_ai_service(FakeInventoryDAO())

        self.assertEqual(context.exception.status_code, 503)
        self.assertIn("GEMINI_API_KEY", context.exception.detail)

    def test_api_failure_becomes_bad_gateway_http_error(self) -> None:
        service = Mock()
        service.diagnose.side_effect = AIDiagnosisError("Gemini failed.")

        with self.assertRaises(HTTPException) as context:
            diagnose_device(
                DiagnosisRequest(
                    device_model="Pixel 8",
                    device_type="Phone",
                    issue_description="Screen is flickering",
                ),
                service,
            )

        self.assertEqual(context.exception.status_code, 502)
        self.assertEqual(context.exception.detail, "Gemini failed.")


if __name__ == "__main__":
    unittest.main()
