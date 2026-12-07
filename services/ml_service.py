import hashlib
import json
import logging
import math
import platform
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from backend.schemas import MLIntake, MLPrediction

logger = logging.getLogger(__name__)
ML_ROOT = Path(__file__).resolve().parents[1] / "machine_learning"
EXPORTS = {"repair_cost_inr": "repair_cost_model.joblib", "repair_duration_hours": "repair_duration_model.joblib"}


class MLError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


class MLPredictionService:
    def __init__(self, root: Path = ML_ROOT):
        self.models = {}
        self.unavailable = "ML artifacts or dependencies could not be loaded."
        try:
            self._load(root)
        except FileNotFoundError as exc:
            self.unavailable = f"Required ML artifact is missing: {Path(exc.filename).name}."
            logger.error(self.unavailable)
        except (PackageNotFoundError, ImportError):
            self.unavailable = "Required ML dependencies are missing or incompatible."
            logger.exception(self.unavailable)
        except ValueError as exc:
            logger.exception("Invalid ML configuration: %s", exc)
        except Exception:
            logger.exception("ML service initialization failed")
        else:
            self.unavailable = None

    def _load(self, root: Path) -> None:
        folder = root / "models/final"
        self.metadata = json.loads((folder / "model_metadata.json").read_text(encoding="utf-8"))
        for library, expected in self.metadata["library_versions"].items():
            if library == "python":
                if platform.python_version() != expected:
                    logger.warning("ML exports used Python %s; serving on %s", expected, platform.python_version())
            elif version(library) != expected:
                raise ValueError(f"ML dependency {library} requires {expected}")
        import joblib
        from machine_learning.generate_dataset import FAULTS, WEIGHTS
        from machine_learning.preprocessing import INPUTS

        if list(self.metadata["input_schema"]) != INPUTS or set(INPUTS) != set(MLIntake.model_fields):
            raise ValueError("ML intake schema mismatch")
        self.fields = INPUTS
        self.faults = {d: {f for f, w in zip(FAULTS, weights, strict=True) if w} for d, weights in WEIGHTS.items()}
        self.parts = {fault: spec[0] for fault, spec in FAULTS.items()}
        self.metrics = json.loads((root / "evaluation/final/final_metrics.json").read_text(encoding="utf-8"))
        self.metrics["limitations"] = self.metadata["limitations"]
        for target, filename in EXPORTS.items():
            path = folder / filename
            spec = self.metadata["models"][target]
            if hashlib.sha256(path.read_bytes()).hexdigest() != spec["sha256"]:
                raise ValueError(f"ML artifact checksum mismatch for {target}")
            self.models[target] = joblib.load(path)

    def require_ready(self) -> None:
        if self.unavailable:
            raise MLError(503, "ml_unavailable", self.unavailable)

    def predict(self, intake: MLIntake) -> MLPrediction:
        self.require_ready()
        data = intake.model_dump()
        for field, allowed in self.metadata["supported_categories"].items():
            if data[field] not in allowed:
                raise MLError(422, "invalid_intake", f"Unsupported {field}. See /ml/metadata for allowed values.")
        device = {key: data[key] for key in ("device_type", "brand", "device_model")}
        if device not in self.metadata["device_catalog"]:
            raise MLError(422, "invalid_intake", "Unsupported device type, brand and model combination.")
        if intake.issue_type not in self.faults[intake.device_type]:
            raise MLError(422, "invalid_intake", "Unsupported fault for this device type.")
        if self.parts[intake.issue_type] != intake.spare_part_required or (
            (intake.spare_part_required == "None required") != (intake.spare_part_availability == "Not needed")
        ):
            raise MLError(422, "invalid_intake", "Expected part or availability is inconsistent with the fault.")
        import pandas as pd

        frame = pd.DataFrame([data], columns=self.fields)
        values = {}
        for target, pipeline in self.models.items():
            try:
                output = pipeline.predict(frame)
                if output.shape != (1,):
                    raise ValueError("Unexpected prediction dimensions")
                value = float(output[0])
            except Exception as exc:
                logger.exception("Prediction failed for %s", target)
                raise MLError(500, "prediction_failed", "The ML pipeline could not produce an estimate.") from exc
            if not math.isfinite(value) or value <= 0:
                raise MLError(422, "invalid_prediction", f"The model produced a nonpositive or nonfinite {target} estimate.")
            values[target] = value
        return MLPrediction(
            estimated_repair_cost_inr=values["repair_cost_inr"],
            estimated_repair_duration_hours=values["repair_duration_hours"],
            model_name=self.metadata["models"]["repair_cost_inr"]["algorithm"],
            disclaimer="Synthetic academic estimates. Real workshop prices and turnaround times are unvalidated.",
        )
