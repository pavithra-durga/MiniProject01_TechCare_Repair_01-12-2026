"""Train TechCare candidates with the saved train/validation assignments."""

import hashlib
import json
from pathlib import Path
import sys
from time import perf_counter

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeRegressor

BASE = Path(__file__).resolve().parent
if __package__ in (None, ""):
    sys.path.insert(0, str(BASE.parent))
from machine_learning.preprocessing import INPUTS, TARGETS, build_preprocessor

MODELS = BASE / "models"
RESULTS = BASE / "evaluation" / "model_training"
LABELS = {"median": "Median baseline", "linear": "Linear regression", "tree": "Decision tree",
          "forest": "Random forest", "boosting": "Gradient boosting"}


def load_partitions():
    folder = BASE / "artifacts" / "preprocessing"
    meta = json.loads((folder / "metadata.json").read_text())
    source = BASE / "dataset" / "device_repair_data.csv"
    if hashlib.sha256(source.read_bytes()).hexdigest() != meta["dataset_sha256"]:
        raise ValueError("Dataset differs from the saved preprocessing run.")
    manifest = pd.read_csv(folder / "splits.csv")
    data = pd.read_csv(source).set_index("repair_id", verify_integrity=True)
    if not manifest.repair_id.is_unique or set(manifest.repair_id) != set(data.index):
        raise ValueError("Invalid split membership.")
    parts = {}
    for name, (size, _) in meta["dimensions"].items():
        rows = manifest.loc[manifest.split.eq(name)].sort_values("position")
        if rows.position.tolist() != list(range(size)):
            raise ValueError(f"Invalid positions for {name}")
        if name in ("train", "validation"):
            parts[name] = data.loc[rows.repair_id]
    return parts["train"], parts["validation"]


def scores(actual, predicted):
    return {"mae": mean_absolute_error(actual, predicted),
            "rmse": root_mean_squared_error(actual, predicted), "r2": r2_score(actual, predicted)}


def charts(target, rows, actual, predictions):
    unit = "INR" if target == "repair_cost_inr" else "hours"
    title = target.replace("_", " ").replace(" inr", "").replace(" hours", "").title()
    fig, axes = plt.subplots(1, 3, figsize=(14, 4), layout="constrained")
    for ax, metric in zip(axes, ["mae", "rmse", "r2"]):
        ax.barh([LABELS[row["model"]] for row in rows],
                [row["validation"][metric] for row in rows], color="#2563ab")
        ax.set_xlabel("R²" if metric == "r2" else f"{metric.upper()} ({unit})")
    fig.suptitle(f"{title} · validation performance")
    fig.savefig(RESULTS / f"{target}_comparison.png", dpi=200)
    plt.close(fig)
    fig, axes = plt.subplots(2, 4, figsize=(15, 7), sharey="row", layout="constrained")
    for (name, pred), (top, bottom) in zip(predictions.items(), axes.T):
        top.scatter(actual, pred, s=8, alpha=.35, color="#2563ab")
        limits = [min(actual.min(), pred.min()), max(actual.max(), pred.max())]
        top.plot(limits, limits, "--", color="#19324d")
        top.set(title=LABELS[name], xlabel=f"Actual ({unit})")
        bottom.scatter(pred, actual - pred, s=8, alpha=.35, color="#2563ab")
        bottom.axhline(0, color="#19324d", linestyle="--")
        bottom.set_xlabel(f"Predicted ({unit})")
    axes[0, 0].set_ylabel(f"Predicted ({unit})")
    axes[1, 0].set_ylabel(f"Actual − predicted ({unit})")
    fig.suptitle(f"{title} · validation predictions and residuals")
    fig.savefig(RESULTS / f"{target}_diagnostics.png", dpi=200)
    plt.close(fig)


def train_models():
    train, val = load_partitions()
    x_train, x_val = train[INPUTS], val[INPUTS]
    MODELS.mkdir(exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    report = {"synthetic_academic_data": True, "sklearn_version": sklearn.__version__,
              "random_state": 42, "inputs": INPUTS, "training_rows": len(train),
              "validation_rows": len(val), "targets": {}}
    for target in TARGETS:
        candidates = {
            "median": DummyRegressor(strategy="median"), "linear": LinearRegression(),
            "tree": DecisionTreeRegressor(min_samples_leaf=5, random_state=42),
            "forest": RandomForestRegressor(n_estimators=100, min_samples_leaf=2, random_state=42, n_jobs=-1),
            "boosting": GradientBoostingRegressor(random_state=42),
        }
        rows, predictions = [], {}
        for name, estimator in candidates.items():
            model = Pipeline([("preprocessing", build_preprocessor()), ("regressor", estimator)])
            start = perf_counter()
            model.fit(x_train, train[target])
            fit_time = perf_counter() - start
            train_scores = scores(train[target], model.predict(x_train))
            start = perf_counter()
            pred = model.predict(x_val)
            predict_time = perf_counter() - start
            validation = scores(val[target], pred)
            row = {"model": name, "training": train_scores, "validation": validation,
                   "mae_gap": validation["mae"] - train_scores["mae"],
                   "fit_seconds": fit_time, "validation_predict_seconds": predict_time}
            if name != "median":
                filename = f"{target}_{name}.joblib"
                joblib.dump(model, MODELS / filename, compress=3)
                np.testing.assert_allclose(joblib.load(MODELS / filename).predict(x_val), pred, rtol=1e-12, atol=1e-9)
                predictions[name] = pred
                row["pipeline"] = f"machine_learning/models/{filename}"
            rows.append(row)
        best = min(rows[1:], key=lambda r: (r["validation"]["mae"], r["validation"]["rmse"], abs(r["mae_gap"])))
        report["targets"][target] = {"selected": best["model"], "comparison": rows}
        charts(target, rows, val[target], predictions)
    (RESULTS / "model_comparison.json").write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    return report


if __name__ == "__main__":
    for target, result in train_models()["targets"].items():
        print(target, "selected:", LABELS[result["selected"]])
