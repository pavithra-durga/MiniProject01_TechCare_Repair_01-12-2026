# TechCare synthetic repair data

This academic dataset contains 5,000 simulated Indian electronics workshop jobs. It contains no customer records. Device mix, fault rates, costs and turnaround times are illustrative assumptions rather than survey results or service-centre quotations.

Each row describes one accepted repair. Fields through `repair_complexity` are available at intake, including preliminary diagnosis, parts lookup and technician assignment. The last two columns are simulated outcomes.

| Column | Meaning |
|---|---|
| repair_id | Unique synthetic job identifier. Exclude from predictive inputs. |
| device_type | Smartphone, Laptop, Tablet or Smartwatch. |
| brand | Marketed brand associated with the selected model. |
| device_model | Model or product family reported at intake. |
| device_age_months | Completed months since purchase. |
| warranty_status | Within term or Expired under an assumed 12-month term. Actual claim eligibility is outside the dataset. |
| issue_type | Preliminary primary fault identified during intake diagnostics. Keyboard and replaceable SSD failures are laptop-only. |
| damage_severity | Minor, Moderate or Severe condition estimated during inspection. |
| battery_health | Estimated remaining full-charge capacity as a percentage of design capacity, from intake diagnostics. |
| water_damage | Boolean indicating known or visible liquid exposure at intake. |
| previous_repairs | Count of known earlier repairs, excluding this job. |
| spare_part_required | Assembly expected to need replacement, or None required for service-only jobs. Overheating cases represent cleaning or thermal service. |
| spare_part_availability | Intake inventory check: In stock, Local supplier, Special order or Not needed. |
| technician_experience_years | Completed years of experience of the technician assigned at intake. |
| repair_complexity | Low, Medium or High work estimate based on the fault and inspection findings. |
| repair_cost_inr | Target. Gross parts and labour in rupees, rounded to ₹10, before any warranty reimbursement. |
| repair_duration_hours | Target. Elapsed hours from intake to completion, including bench work, queue and sourcing delays, rounded to 0.01 hour. |

Older devices tend to have lower battery health and more previous repairs. Liquid exposure shifts the fault and severity distributions. Device category and brand/model influence parts prices, and scarce assemblies more often require ordering. Complexity and technician experience affect labour, while supplier lead times primarily affect elapsed duration. Separate random draws represent variation in parts prices, labour rates, queue length and actual bench time. Each brand within a device category has one representative model, so independent brand and model effects cannot be estimated from these records.

From the project root, run `python machine_learning/generate_dataset.py` with NumPy and pandas installed. The generator uses seed 42, validates the records, writes the CSV and prints its preview, missing counts, duplicates, types and outcome statistics.
