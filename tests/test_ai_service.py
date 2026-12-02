import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException
from google.genai import errors as genai_errors

from backend.dependencies import get_ai_service
from backend.routers.ai import diagnose_device
from backend.schemas import DiagnosisRequest, DiagnosisResponse
from services.ai_service import (
    AIDiagnosisError,
    AIConfigurationError,
    AIService,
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
        "estimated_labor_charge": 45.0,
        "estimated_turnaround_hours": 2.5,
    }


class AIServiceTests(unittest.TestCase):
    def test_diagnose_sends_inventory_and_parses_structured_response(self) -> None:
        expected = valid_diagnosis_payload()
        models = Mock()
        models.generate_content.return_value = SimpleNamespace(
            text=json.dumps(expected)
        )
        client = SimpleNamespace(models=models)

        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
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
        factory.assert_called_once_with()
        call = models.generate_content.call_args.kwargs
        self.assertEqual(call["model"], "gemini-2.5-flash")
        self.assertEqual(call["config"]["response_mime_type"], "application/json")
        self.assertEqual(
            call["config"]["response_json_schema"],
            DiagnosisResponse.model_json_schema(),
        )
        self.assertIn("OLED display panel", call["contents"])
        self.assertIn('"quantity_in_stock": 3', call["contents"])
        self.assertIn("Screen is flickering", call["contents"])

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
                AIDiagnosisError, "Gemini diagnosis request failed"
            ):
                service.diagnose("Pixel 8", "Phone", "Screen is flickering")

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
