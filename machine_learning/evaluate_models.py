"""Final held-out evaluation. Run from the repository root with python -m machine_learning.evaluate_models."""

import hashlib
import json
from pathlib import Path
import shutil
import sys
from time import perf_counter

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import scipy
import sklearn
from sklearn.metrics import median_absolute_error

from machine_learning.preprocessing import CATEGORICAL, INPUTS, NUMERIC, TARGETS
from machine_learning.train_models import scores

BASE = Path(__file__).resolve().parent
DATA = BASE / "dataset/device_repair_data.csv"
EVAL = BASE / "evaluation/final"
FINAL = BASE / "models/final"
EXPORT = {"repair_cost_inr": "repair_cost_model.joblib", "repair_duration_hours": "repair_duration_model.joblib"}
UNITS = dict(zip(TARGETS, ["INR", "hours"]))
GROUPS = ["device_type", "damage_severity", "issue_type", "spare_part_availability"]


def save_json(path, payload):
    path.write_text(json.dumps(payload, indent=2, allow_nan=False), encoding="utf-8")


def fingerprint(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_partition(ids, source_ids):
    keep = set(np.flatnonzero(source_ids.isin(ids)) + 1)
    data = pd.read_csv(DATA, skiprows=lambda line: line > 0 and line not in keep)
    return data.set_index("repair_id").loc[ids]


def metrics(y, pred):
    return {**scores(y, pred), "median_absolute_error": float(median_absolute_error(y, pred))}


def make_plots(target, y, pred, pipeline):
    unit = UNITS[target]
    residual = y - pred
    names = pipeline.named_steps["preprocessing"].get_feature_names_out()
    importance = pd.Series(pipeline.named_steps["regressor"].feature_importances_, index=names)
    fig, axes = plt.subplots(2, 2, figsize=(15, 9), layout="constrained")
    scatter, signed, absolute, features = axes.ravel()
    scatter.scatter(y, pred, s=12, alpha=.45)
    bounds = [min(y.min(), pred.min()), max(y.max(), pred.max())]
    scatter.plot(bounds, bounds, "--", color="#273b56")
    scatter.set(title="Observed versus predicted", xlabel=f"Observed ({unit})", ylabel=f"Predicted ({unit})")
    signed.hist(residual, bins=35, color="#417eb0")
    signed.axvline(0, color="#273b56", linestyle="--")
    signed.set(title="Signed residuals", xlabel=f"Observed minus predicted ({unit})", ylabel="Repairs")
    absolute.hist(abs(residual), bins=35, color="#417eb0")
    absolute.set(title="Absolute errors", xlabel=f"Absolute error ({unit})", ylabel="Repairs")
    top = importance.nlargest(10).sort_values()
    labels = [name.split("__", 1)[-1].replace("_", " ") for name in top.index]
    features.barh(labels, top.values, color="#417eb0")
    features.set(title="Top ten transformed features", xlabel="Impurity-based importance")
    fig.suptitle(f"Synthetic academic evaluation · {target.replace('_', ' ')}")
    fig.savefig(EVAL / f"{target}_evaluation.png", dpi=300)
    plt.close(fig)


def evaluate():
    EVAL.mkdir(parents=True, exist_ok=True)
    FINAL.mkdir(parents=True, exist_ok=True)
    prep = BASE / "artifacts/preprocessing"
    meta = json.loads((prep / "metadata.json").read_text())
    if fingerprint(DATA) != meta["dataset_sha256"]:
        raise ValueError("The dataset fingerprint has changed.")
    manifest = pd.read_csv(prep / "splits.csv").sort_values("position")
    source_ids = pd.read_csv(DATA, usecols=["repair_id"]).repair_id
    if not manifest.repair_id.is_unique or set(manifest.repair_id) != set(source_ids):
        raise ValueError("Split assignments must cover unique source records.")
    ids = {k: g.repair_id for k, g in manifest.groupby("split")}
    if {k: len(v) for k, v in ids.items()} != {"train": 3500, "validation": 750, "test": 750}:
        raise ValueError("Unexpected split sizes.")
    train = read_partition(ids["train"], source_ids)
    val = read_partition(ids["validation"], source_ids)
    comparison = json.loads((BASE / "evaluation/model_training/model_comparison.json").read_text())
    selection = {}
    validated = {}
    for target in TARGETS:
        validated[target] = {}
        for row in comparison["targets"][target]["comparison"]:
            name = row["model"]
            if name == "median":
                pred = np.full(len(val), train[target].median())
            else:
                candidate = BASE.parent / row["pipeline"]
                model = joblib.load(candidate)
                pred = model.predict(val[INPUTS])
            result = metrics(val[target], pred)
            for metric, value in row["validation"].items():
                np.testing.assert_allclose(result[metric], value, rtol=1e-9, atol=1e-9)
            validated[target][name] = result
            if name in ("forest", "boosting"):
                train_mae = scores(train[target], model.predict(train[INPUTS]))["mae"]
                gap = result["mae"] - train_mae
                np.testing.assert_allclose(gap, row["mae_gap"], atol=1e-8)
                result["mae_gap"] = gap
            if name == "boosting":
                selection[target] = {"algorithm": "GradientBoostingRegressor", "candidate": row["pipeline"],
                                     "sha256": fingerprint(candidate)}
    lock = {"synthetic_academic_data": True, "selection": selection, "verified_validation": validated,
            "rationale": "Cost: accept slightly higher MAE for lower RMSE and smaller generalization gap than the forest. Duration: boosting leads on validation MAE and RMSE."}
    save_json(EVAL / "selection_lock.json", lock)

    test = read_partition(ids["test"], source_ids)
    report = {"synthetic_academic_data": True, "test_rows": len(test), "targets": {}}
    examples = test.groupby("device_type", sort=True).head(1)
    schema = {k: {"type": "number" if k in NUMERIC else "boolean" if k == "water_damage" else "string"}
              for k in INPUTS}
    metadata = {"synthetic_academic_data": True, "dataset_size": len(source_ids), "dataset_sha256": meta["dataset_sha256"],
                "input_schema": schema, "supported_categories": {c: sorted(train[c].unique().tolist()) for c in CATEGORICAL},
                "device_catalog": train[["device_type", "brand", "device_model"]].drop_duplicates().to_dict("records"),
                "library_versions": {"python": sys.version.split()[0], "scikit-learn": sklearn.__version__,
                                     "numpy": np.__version__, "pandas": pd.__version__, "joblib": joblib.__version__, "scipy": scipy.__version__},
                "limitations": ["Synthetic workshop assumptions; real-world pricing and turnaround are unvalidated.",
                                "Unknown categories are ignored by the encoder. New models and rare groups have limited support.",
                                "Point estimates have no guaranteed positive bound or calibrated uncertainty. Validate inputs and outputs at serving time.",
                                "Feature importance reflects training splits and correlated inputs; it has no causal interpretation."],
                "models": {}}
    for target, chosen in selection.items():
        candidate = BASE.parent / chosen["candidate"]
        if fingerprint(candidate) != chosen["sha256"]:
            raise ValueError("Candidate changed after selection.")
        pipeline = joblib.load(candidate)
        x = test[INPUTS]
        start = perf_counter()
        pred = pipeline.predict(x)
        elapsed = perf_counter() - start
        if pred.shape != (len(x),) or not np.isfinite(pred).all():
            raise ValueError(f"Invalid prediction shape or nonfinite values for {target}")
        residual = test[target] - pred
        errors = test[GROUPS].assign(absolute_error=abs(residual), residual=residual)
        groups = {col: errors.groupby(col).agg(count=("residual", "size"), mae=("absolute_error", "mean"),
                                                mean_residual=("residual", "mean")).to_dict("index") for col in GROUPS}
        measured = metrics(test[target], pred)
        median = float(train[target].median())
        baseline = metrics(test[target], np.full(len(test), median))
        export_path = FINAL / EXPORT[target]
        shutil.copyfile(candidate, export_path)
        exported = joblib.load(export_path)
        np.testing.assert_array_equal(exported.predict(x), pred)
        demo = exported.predict(examples[INPUTS])
        validation = validated[target]["boosting"]
        report["targets"][target] = {"test": measured, "validation": validation,
            "test_minus_validation": {k: v - validation[k] for k, v in measured.items()},
            "training_median": median, "test_median_baseline": baseline, "prediction_seconds_batch": elapsed,
            "range": [float(pred.min()), float(pred.max())], "nonpositive_count": int(np.sum(pred <= 0)),
            "nonfinite_count": 0, "subgroups": groups,
            "examples": examples[INPUTS].assign(actual=examples[target], prediction=demo).reset_index().to_dict("records")}
        metadata["models"][target] = {**chosen, "export": EXPORT[target], "unit": UNITS[target],
                                      "validation": validation, "test": measured}
        make_plots(target, test[target], pred, pipeline)
    save_json(FINAL / "model_metadata.json", metadata)
    save_json(EVAL / "final_metrics.json", report)
    return report


if __name__ == "__main__":
    evaluate()
