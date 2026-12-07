import { useRef, useState } from "react";
import { api } from "../api/client.js";
import { ErrorState, LoadingState, PageHeading } from "../components/Ui.jsx";
import { useWorkshopData } from "../components/WorkshopTools.jsx";
import eda from "../assets/eda_summary.json";
import training from "../assets/model_comparison.json";

const gallery = {
  eda: {
    device_type_distribution: "Device categories", brand_distribution: "Brand mix", issue_type_distribution: "Fault types",
    repair_cost_inr_distribution: "Repair cost distribution", repair_duration_hours_distribution: "Turnaround distribution",
    repair_cost_inr_by_device_type: "Cost by device category", repair_cost_inr_by_brand: "Cost by brand",
    repair_duration_hours_by_issue_type: "Duration by fault", repair_cost_inr_by_damage_severity: "Cost by damage severity",
    repair_duration_hours_by_spare_part_availability: "Duration by availability", experience_duration: "Technician experience",
    numeric_correlations: "Numeric correlations", target_outliers: "Potential outliers",
  },
  model_training: {
    repair_cost_inr_comparison: "Cost model comparison", repair_duration_hours_comparison: "Duration model comparison",
    repair_cost_inr_diagnostics: "Cost predictions and residuals", repair_duration_hours_diagnostics: "Duration predictions and residuals",
  },
  final: {repair_cost_inr_evaluation: "Final cost errors and feature importance", repair_duration_hours_evaluation: "Final duration errors and feature importance"},
};
const groups = {eda:"Dataset exploration",model_training:"Model comparison",final:"Final evaluation"};
const number = value => value.toLocaleString("en-IN", {maximumFractionDigits:2});
const modelLabels = {median:"Training median baseline",linear:"Linear Regression",tree:"Decision Tree",forest:"Random Forest",boosting:"Gradient Boosting"};

export default function AnalyticsPage() {
  const {data, error, retry} = useWorkshopData(api.mlMetrics);
  const [group,setGroup] = useState("eda");
  const [expanded,setExpanded] = useState(null);
  const dialog = useRef(null);
  const costCandidates = training.targets.repair_cost_inr.comparison;
  const forest = costCandidates.find(x => x.model === "forest");
  const boost = costCandidates.find(x => x.model === "boosting");
  return <>
    <PageHeading eyebrow="MODEL EVALUATION" title="ML Analytics" description="Explore the synthetic repair dataset and the held-out performance of both workshop models."/>
    <div className="analysis-kpis">{[[number(eda.shape[0]),"Synthetic repairs"],[Object.keys(eda.device_type_counts).length,"Device categories"],[Object.keys(eda.issue_type_counts).length,"Fault types"],[training.training_rows.toLocaleString("en-IN"),"Training records"]].map(([v,l]) =>
      <div key={l}><span>{l}</span><strong>{v}</strong></div>)}</div>
    <p className="tool-note">Saved split: {number(training.training_rows)} training · {number(training.validation_rows)} validation · {number(eda.shape[0] - training.training_rows - training.validation_rows)} held-out test records.</p>
    <section className="tool-panel"><h2>Final test performance</h2>
      {error ? <ErrorState message={error} onRetry={retry}/> : !data ? <LoadingState label="Loading evaluation metrics…"/> : <>
        <p>Gradient Boosting · {data.test_rows} held-out repairs · synthetic academic evaluation</p>
        <div className="metrics-scroll"><table><thead><tr>{["Target","Mean absolute error","Root mean squared error","R²","Median absolute error"].map(v => <th key={v}>{v}</th>)}</tr></thead>
          <tbody>{Object.entries(data.targets).map(([t,r]) => {const cost=t==="repair_cost_inr"; const unit=cost?" INR":" h";
            return <tr key={t}><th>{cost?"Repair cost":"Repair duration"}</th><td>{number(r.test.mae)}{unit}</td><td>{number(r.test.rmse)}{unit}</td><td>{r.test.r2.toFixed(4)}</td><td>{number(r.test.median_absolute_error)}{unit}</td></tr>;})}</tbody></table></div>
        <p className="tool-note">MAE measures the average absolute miss. RMSE weights larger errors more heavily. R² measures explained variation.</p>
        <details><summary>Selection and limitations</summary>
          <p>For cost, Random Forest had lower validation MAE (₹{number(forest.validation.mae)} vs ₹{number(boost.validation.mae)}). Gradient Boosting was selected for lower RMSE (₹{number(boost.validation.rmse)} vs ₹{number(forest.validation.rmse)}) and a smaller training-to-validation MAE gap. For duration, Gradient Boosting led on both validation error measures.</p>
          <ul>{data.limitations.map(l => <li key={l}>{l}</li>)}</ul>
          <p>Nonpositive duration estimates in the final test: {data.targets.repair_duration_hours.nonpositive_count}. The prediction service rejects such estimates.</p>
        </details></>}
    </section>
    <section className="tool-panel"><h2>Candidate model comparison</h2><p className="tool-note">Validation results on synthetic academic data. Lower MAE and RMSE mean smaller errors; R² measures explained variation.</p>
      {[["repair_cost_inr","Repair cost · INR"],["repair_duration_hours","Repair duration · hours"]].map(([target,label]) => <div key={target} className="model-comparison-block">
        <h3>{label}</h3><div className="metrics-scroll"><table><thead><tr><th>Model</th><th>Validation MAE</th><th>Validation RMSE</th><th>Validation R²</th><th>Training MAE</th></tr></thead>
          <tbody>{training.targets[target].comparison.map(row => <tr key={row.model}><th>{modelLabels[row.model] || row.model}</th><td>{number(row.validation.mae)}</td><td>{number(row.validation.rmse)}</td><td>{row.validation.r2.toFixed(4)}</td><td>{number(row.training.mae)}</td></tr>)}</tbody></table></div>
      </div>)}
    </section>
    <section className="tool-panel"><h2>Evaluation charts</h2><div className="chart-tabs">{Object.entries(groups).map(([id,label]) =>
      <button key={id} aria-pressed={group===id} onClick={() => setGroup(id)}>{label} · {Object.keys(gallery[id]).length}</button>)}</div>
      <div className="chart-grid">{Object.entries(gallery[group]).map(([id,title]) => {
        const src="/charts/"+group+"/"+id+".png";
        return <button key={id} onClick={() => {setExpanded({src,title});dialog.current.showModal();}}>
          <img loading="lazy" src={src} alt={title}/><span>{title}<b aria-hidden="true">↗</b></span></button>;
      })}</div>
    </section>
    <dialog ref={dialog} className="chart-dialog" aria-label={expanded?.title || "Expanded chart"} onClose={() => setExpanded(null)}>
      {expanded && <><header><h2>{expanded.title}</h2><button className="button button-secondary" onClick={() => dialog.current.close()}>Close</button></header><img src={expanded.src} alt={expanded.title}/></>}
    </dialog>
  </>;
}
