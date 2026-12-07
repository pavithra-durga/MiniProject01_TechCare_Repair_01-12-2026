"""Shared intake feature preparation for TechCare cost and duration regression."""

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler


TARGETS = ["repair_cost_inr", "repair_duration_hours"]
NUMERIC = ["device_age_months", "battery_health", "previous_repairs", "technician_experience_years"]
CATEGORICAL = [
    "device_type", "brand", "device_model", "warranty_status", "issue_type",
    "damage_severity", "water_damage", "spare_part_required",
    "spare_part_availability", "repair_complexity",
]
INPUTS = NUMERIC + CATEGORICAL
ENGINEERED = ["battery_health_missing", "device_fault"]


def split_repair_ids(ids, random_state=42):
    """Return ordered, disjoint ID lists shared by both regression tasks."""
    ids = pd.Index(ids)
    if ids.hasnans or not ids.is_unique:
        raise ValueError("Each repair must have a unique, nonmissing identifier.")
    train, holdout = train_test_split(ids, test_size=0.30, random_state=random_state)
    validation, test = train_test_split(holdout, test_size=0.50, random_state=random_state)
    return {"train": train, "validation": validation, "test": test}


def intake_features(frame):
    """Select intake fields and compute row-local features before imputation."""
    data = frame.loc[:, INPUTS].copy()
    for col in NUMERIC:
        data[col] = pd.to_numeric(data[col], errors="raise").astype(float)
    if not data["battery_health"].dropna().between(0, 100).all():
        raise ValueError("Measured battery health must be a percentage from 0 to 100.")
    data["battery_health_missing"] = data["battery_health"].isna().astype(float)
    # Give sklearn a consistent categorical dtype, including for the Boolean field.
    for col in CATEGORICAL:
        data[col] = data[col].astype("string")
    data["device_fault"] = data["device_type"].str.cat(data["issue_type"], sep=" / ")
    for col in [*CATEGORICAL, "device_fault"]:
        data[col] = data[col].to_numpy(dtype=object, na_value=np.nan)
    return data


def _intake_names(transformer, input_features):
    return np.array(INPUTS + ENGINEERED, dtype=object)


def build_preprocessor():
    """Return an unfitted transformer. Fit on raw training inputs only."""
    numbers = Pipeline([
        ("impute", SimpleImputer(strategy="median", keep_empty_features=True)),
        ("scale", StandardScaler()),
    ])
    labels = Pipeline([
        ("impute", SimpleImputer(strategy="constant", fill_value="Unknown", keep_empty_features=True)),
        ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ])
    columns = ColumnTransformer([
        ("numeric", numbers, NUMERIC),
        ("flag", "passthrough", ["battery_health_missing"]),
        ("category", labels, CATEGORICAL + ["device_fault"]),
    ])
    return Pipeline([
        ("intake", FunctionTransformer(intake_features, feature_names_out=_intake_names)),
        ("columns", columns),
    ])
