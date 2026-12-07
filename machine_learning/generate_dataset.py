"""Generate TechCare's synthetic academic repair dataset with pandas and NumPy."""

from pathlib import Path

import numpy as np
import pandas as pd


OUTPUT = Path(__file__).parent / "dataset" / "device_repair_data.csv"
# Model and illustrative relative parts price within its device category.
CATALOG = {
    "Smartphone": {"Samsung": ("Galaxy A14 5G", 1.1), "Xiaomi": ("Redmi Note 12", .92),
                   "realme": ("narzo 50", .85), "vivo": ("Y21", .9),
                   "OnePlus": ("Nord CE 2", 1.25), "Apple": ("iPhone 13", 2.6)},
    "Laptop": {"HP": ("Pavilion 15", 1.1), "Dell": ("Inspiron 15 3520", 1.15),
               "Lenovo": ("IdeaPad Slim 3", 1.0), "ASUS": ("Vivobook 15", 1.05)},
    "Tablet": {"Samsung": ("Galaxy Tab A8", 1.0), "Apple": ("iPad (9th generation)", 1.9),
               "Lenovo": ("Tab M10 HD (2nd Gen)", .85)},
    "Smartwatch": {"Noise": ("ColorFit Pro 3", .8), "Amazfit": ("GTS 2 mini", 1.25),
                   "Samsung": ("Galaxy Watch4", 2.2)},
}
# Issue, expected replacement assembly, base part cost (INR), bench hours.
FAULTS = {
    "Screen damage": ("Display assembly", 2300, 1.3),
    "Battery failure": ("Battery", 1150, .8),
    "Charging port failure": ("Charging port", 700, 1.2),
    "Motherboard failure": ("System board", 4800, 3.8),
    "Overheating": ("None required", 0, 1.5),
    "Software issues": ("None required", 0, .9),
    "Keyboard failure": ("Keyboard", 1300, 1.3),
    "Storage failure": ("SSD", 2300, 1.6),
}
# Relative intake frequencies, in FAULTS order. Zeros exclude incompatible jobs.
WEIGHTS = {
    "Smartphone": [32, 24, 16, 5, 8, 15, 0, 0],
    "Laptop": [14, 15, 7, 5, 19, 14, 15, 11],
    "Tablet": [37, 26, 14, 4, 5, 14, 0, 0],
    "Smartwatch": [37, 42, 0, 2, 0, 19, 0, 0],
}
PRICE_SCALE = {"Smartphone": 1, "Laptop": 2.0, "Tablet": 1.4, "Smartwatch": .32}


def generate_dataset(random_state=42):
    rng = np.random.default_rng(random_state)
    records = []
    for number in range(1, 5001):
        device = rng.choice(list(CATALOG), p=[.58, .24, .11, .07])
        brand = rng.choice(list(CATALOG[device]))
        model, price_factor = CATALOG[device][brand]
        age = int(rng.triangular(1, 22, 46))
        previous = int(min(5, rng.poisson(age / 55)))
        water = bool(rng.random() < .09)
        health = int(np.clip(rng.normal(99 - age * .46, 6), 40, 100))
        weights = np.array(WEIGHTS[device], dtype=float)
        weights[1] *= np.exp((85 - health) / 10)
        if water:
            weights[[2, 3, 6]] *= 3
            weights[5] *= .2
        issue = rng.choice(list(FAULTS), p=weights / weights.sum())
        part, part_cost, bench_hours = FAULTS[issue]
        if issue == "Battery failure":
            health = int(np.clip(health - rng.integers(8, 24), 30, 95))
        severity_score = rng.normal(.85 + .7 * water + .65 * (issue == "Motherboard failure"), .62)
        severity = int(np.digitize(severity_score, [.55, 1.55]))
        experience = int(rng.triangular(1, 4, 19))
        difficulty = bench_hours + severity * .55 + water * .65 + rng.normal(0, .35)
        complexity = int(np.digitize(difficulty, [1.6, 2.8]))
        availability = "Not needed"
        if part_cost:
            scarce = issue == "Motherboard failure" or price_factor > 1.5
            availability = rng.choice(["In stock", "Local supplier", "Special order"],
                                      p=[.34, .42, .24] if scarce else [.73, .23, .04])
        wait = {"Not needed": 0, "In stock": 0, "Local supplier": 12, "Special order": 60}[availability]
        labour = bench_hours * (1 + .22 * severity + .18 * complexity) / (1 + .018 * experience)
        parts = part_cost * PRICE_SCALE[device] * price_factor * (1 + .002 * wait)
        cost = (parts * rng.lognormal(0, .18) + labour * rng.uniform(240, 480) + 120)
        duration = labour * rng.lognormal(0, .27) + wait * rng.uniform(.5, 1.8) + rng.gamma(2, 1.3)
        records.append(dict(
            repair_id=f"TC-{number:05d}", device_type=device, brand=brand, device_model=model,
            device_age_months=age, warranty_status="Within term" if age <= 12 else "Expired",
            issue_type=issue, damage_severity=["Minor", "Moderate", "Severe"][severity],
            battery_health=health, water_damage=water, previous_repairs=previous,
            spare_part_required=part, spare_part_availability=availability,
            technician_experience_years=experience, repair_complexity=["Low", "Medium", "High"][complexity],
            repair_cost_inr=int(round(cost / 10) * 10), repair_duration_hours=round(duration, 2),
        ))
    return pd.DataFrame(records)


def validate(data):
    assert data.shape == (5000, 17) and data.repair_id.is_unique
    assert not data.isna().any().any() and not data.duplicated().any()
    assert data.battery_health.between(0, 100).all()
    assert (data[["repair_cost_inr", "repair_duration_hours", "device_age_months"]] > 0).all().all()
    for row in data.itertuples():
        assert CATALOG[row.device_type][row.brand][0] == row.device_model
        assert WEIGHTS[row.device_type][list(FAULTS).index(row.issue_type)] > 0
        assert row.spare_part_required == FAULTS[row.issue_type][0]
        assert (row.spare_part_required == "None required") == (row.spare_part_availability == "Not needed")


if __name__ == "__main__":
    frame = generate_dataset()
    validate(frame)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(OUTPUT, index=False, lineterminator="\n")
    print("Shape:", frame.shape, "\nFirst five rows:\n", frame.head().to_string(index=False))
    print("Missing values:\n", frame.isna().sum(), "\nDuplicate rows:", frame.duplicated().sum())
    print("Column types:\n", frame.dtypes)
    print("Target statistics:\n", frame[["repair_cost_inr", "repair_duration_hours"]].describe())
