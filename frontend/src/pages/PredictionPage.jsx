import { useState } from "react";
import { api } from "../api/client.js";
import { ErrorState, LoadingState, PageHeading } from "../components/Ui.jsx";
import { Choice, photos, useWorkshopData } from "../components/WorkshopTools.jsx";
import {getPhoto} from "../components/DeviceThumbnail.jsx";
import { formatCurrency } from "../utils/format.js";

// Serving contract from MLIntake and MLPredictionService. Catalog and labels come from /ml/metadata.
const numbers = [
  ["device_age_months", "Device age (months)", 1, 45, 1],
  ["battery_health", "Battery health (%)", 0, 100, "any"],
  ["previous_repairs", "Previous repairs", 0, 5, 1],
  ["technician_experience_years", "Technician experience (years)", 1, 18, 1],
];
const parts = { "Screen damage": "Display assembly", "Battery failure": "Battery", "Charging port failure": "Charging port", "Motherboard failure": "System board", Overheating: "None required", "Software issues": "None required", "Keyboard failure": "Keyboard", "Storage failure": "SSD" };
function compatible(device, fault) {
  if (["Keyboard failure", "Storage failure"].includes(fault)) return device === "Laptop";
  return device !== "Smartwatch" || !["Overheating", "Charging port failure"].includes(fault);
}

export default function PredictionPage({ draft, onNavigate }) {
  const { data, error: loadError, retry } = useWorkshopData(api.mlMetadata);
  const [form, setForm] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [step, setStep] = useState(0);
  const cats = data?.supported_categories;
  const catalog = data?.device_catalog.filter(d => d.device_type === form.device_type) || [];
  const part = parts[form.issue_type] || "";
  function update(changes) {
    setForm(f => ({ ...f, ...changes }));
    setResult(null);
    setError("");
  }
  function choice(field, label, options, clear = {}) {
    return <Choice label={label} value={form[field]} options={options} disabled={!options.length} onChange={value => update({ ...clear, [field]: value })}/>;
  }
  async function submit(e) {
    e.preventDefault();
    const body = { ...form, spare_part_required: part, water_damage: form.water_damage === "Yes",
      spare_part_availability: part === "None required" ? "Not needed" : form.spare_part_availability };
    for (const [name] of numbers) body[name] = Number(form[name]);
    setBusy(true); setError(""); setResult(null);
    try {
      const prediction = await api.predictRepair(body);
      if (![prediction.estimated_repair_cost_inr, prediction.estimated_repair_duration_hours].every(v => Number.isFinite(v) && v > 0)) {
        throw new Error("The model could not return a valid estimate for this intake.");
      }
      setResult(prediction);
      setStep(2);
    } catch (err) {
      setError(err.code === "invalid_prediction" ? "The model could not provide a valid positive estimate. A technician should review this intake." : err.message);
    } finally { setBusy(false); }
  }
  return <>
    <PageHeading eyebrow="SERVICE ESTIMATES" title="Smart Repair Prediction" description="Estimate parts and labour costs and elapsed repair time from the technician’s intake assessment."/>
    {draft && data && !reviewed && <aside className="intake-review"><h2>Review assistant handoff</h2>
      <p>{draft.device_type} · {draft.brand} · {draft.device_model} · {draft.issue_type || "Fault needs assessment"}</p>
      <button className="button button-primary" onClick={() => {
        const entry = data.device_catalog.find(d => d.device_type === draft.device_type && d.brand === draft.brand && d.device_model === draft.device_model);
        update({ ...(entry || {device_type:draft.device_type}), issue_type: cats.issue_type.includes(draft.issue_type) && compatible(draft.device_type,draft.issue_type) ? draft.issue_type : "" });
        setReviewed(true);
      }}>Confirm device and suggested fault</button> <button className="button button-secondary" onClick={() => setReviewed(true)}>Start blank</button>
    </aside>}
    {loadError ? <ErrorState message={loadError} onRetry={retry}/> : !data ? <LoadingState label="Loading the model catalog…"/> :
    <form onSubmit={submit} className="tool-panel">
      <ol className="wizard-progress" aria-label="Assessment steps">{["Device","Condition","Estimate"].map((label,index) => <li key={label} aria-current={step===index ? "step" : undefined}><span>{index+1}</span>{label}</li>)}</ol>
      {step===0 && <fieldset disabled={busy} className="tool-fieldset">
        <legend>Device selection</legend>
        <div className="device-cards">{Object.keys(photos).filter(t => cats.device_type.includes(t)).map(t =>
          <button key={t} type="button" aria-pressed={form.device_type === t} onClick={() => update({ device_type:t, brand:"", device_model:"", issue_type:"", spare_part_availability:"" })}>
            <img src={form.device_type===t && form.device_model ? getPhoto(form.brand+" "+form.device_model) : photos[t]} alt=""/><span>{t}</span>
          </button>)}</div>
        <p className="tool-note">Photographs illustrate device categories and product families; confirm the exact model in the form below.</p>
        <div className="tool-fields">
          {choice("device_type", "Device category", cats.device_type, {brand:"",device_model:"",issue_type:"",spare_part_availability:""})}
          {choice("brand", "Brand", [...new Set(catalog.map(d => d.brand))].sort(), { device_model:"" })}
          {choice("device_model", "Model", catalog.filter(d => d.brand === form.brand).map(d => d.device_model))}
        </div>
      </fieldset>}
      {step===1 && <fieldset disabled={busy} className="tool-fieldset">
        <legend>Condition assessment · {form.brand} {form.device_model}</legend>
        <div className="tool-fields">
          {choice("issue_type", "Primary fault", form.device_type ? cats.issue_type.filter(f => compatible(form.device_type, f)) : [], {spare_part_availability:""})}
          {choice("damage_severity", "Damage severity", cats.damage_severity)}
          {choice("repair_complexity", "Repair complexity", cats.repair_complexity)}
          {choice("warranty_status", "Warranty status", cats.warranty_status)}
          {choice("water_damage", "Water damage", ["Yes","No"])}
          {numbers.map(([name,label,min,max,step]) => <label key={name} className="tool-field">{label}
            <input type="number" min={min} max={max} step={step} required value={form[name] ?? ""} placeholder={min+"–"+max} onChange={e => update({[name]:e.target.value})}/>
          </label>)}
          <label className="tool-field">Expected part<input readOnly value={part} placeholder="Select a fault"/></label>
          {part === "None required" ? <label className="tool-field">Parts availability<input value="Not needed" readOnly/></label> :
            choice("spare_part_availability", "Parts availability", cats.spare_part_availability.filter(v => v !== "Not needed"))}
        </div>
      </fieldset>
      }
      <p className="tool-note">These models were trained on synthetic academic repair data. Confirm workshop pricing and availability before quoting.</p>
      {error && <p role="alert" className="tool-error">{error}</p>}
      <div className="tool-actions">{step===0 && <button type="button" className="button button-primary" disabled={!form.device_type || !form.brand || !form.device_model} onClick={() => setStep(1)}>Continue to condition →</button>}
        {step===1 && <><button type="button" className="button button-secondary" disabled={busy} onClick={() => setStep(0)}>← Device</button><button className="button button-primary" disabled={busy || !form.device_model || !form.issue_type}>Calculate estimate</button></>}
        {step===2 && <button type="button" className="button button-secondary" onClick={() => setStep(1)}>Revise intake</button>}
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => {setForm({});setResult(null);setError("");setStep(0);}}>Reset intake</button></div>
      {busy && <LoadingState label="Calculating repair estimates…"/>}
      {step===2 && result && <section className="estimate-result" role="status"><h2>Repair estimate</h2>
        <div className="estimate-values"><div>Parts and labour<strong>{formatCurrency(result.estimated_repair_cost_inr)}</strong></div>
        <div>Elapsed duration<strong>{result.estimated_repair_duration_hours.toLocaleString("en-IN",{maximumFractionDigits:2})} hours</strong></div></div>
        <p>{result.model_name} · {result.disclaimer}</p><p>Order records do not currently store model estimates. Keep this estimate for intake planning and confirm the quote with the customer.</p>
        <button type="button" className="button button-primary" onClick={() => onNavigate("repairs", {action:"create", estimate:result, intake:form})}>Open new repair order →</button></section>}
    </form>}
  </>;
}
