import { useRef, useState } from "react";
import { api } from "../api/client.js";
import { PageHeading, LoadingState } from "../components/Ui.jsx";
import { Choice, photos, useWorkshopData } from "../components/WorkshopTools.jsx";
import { offlineGuidance } from "../utils/offlineDiagnosis.js";


const prompts = ["Why does the battery drain overnight?", "The device charges only at an angle. What should I check?", "The display stays black after a drop."];

export default function AssistantPage({ onEstimate, initialAction }) {
  const [type, setType] = useState(Object.hasOwn(photos, initialAction) ? initialAction : "Smartphone");
  const {data: catalog} = useWorkshopData(api.mlMetadata);
  const [brand, setBrand] = useState("");
  const entries = (catalog?.device_catalog || []).filter(d => d.device_type === type);
  const [model, setModel] = useState("");
  const [symptom, setSymptom] = useState("");
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showOffline, setShowOffline] = useState(false);
  const submitting = useRef(false);

  async function submit(e) {
    e.preventDefault();
    if (!symptom.trim() || !model.trim() || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setShowOffline(false);
    const question = { model: model.trim(), brand: brand.trim(), type, symptom: symptom.trim() };
    try {
      const diagnosis = await api.diagnoseDevice({ device_model: [question.brand, question.model].filter(Boolean).join(" "), device_type: type, issue_description: question.symptom,
        history: history.filter(h => h.type === type && h.model === question.model && h.brand === question.brand).slice(-3).map(h => ({symptom:h.symptom, assessment:h.diagnosis.likely_cause.slice(0,900)})) });
      setHistory(items => [...items, { ...question, diagnosis }]);
      setSymptom("");
    } catch (err) { setError(err.message); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <>
    <PageHeading eyebrow="DIAGNOSTICS" title="AI Repair Assistant" description="Describe the symptoms for a Gemini-assisted assessment using your workshop inventory." />
    <section className="tool-panel assistant-thread">
      <header className="tool-title"><h2>Diagnostic consultation</h2>
        <button className="button button-secondary" disabled={busy} onClick={() => { setHistory([]); setSymptom(""); setModel(""); setBrand(""); setType("Smartphone"); setError(""); setShowOffline(false); }}>Reset</button>
      </header>
      {!history.length && <div className="assistant-intro"><img src="/images/devices/techcare-diagnostics.webp" alt="Technician diagnosing smartphone electronics under a microscope" /><div><h3>Start with the symptom</h3><p>Include when the problem began and what you have already checked. Follow-up questions use the last three exchanges about this device.</p></div></div>}
      <div aria-live="polite">{history.map(({ model, brand, type, symptom, diagnosis }, index) => <article key={index} className="consult">
        <div className="user-bubble"><strong>{type} · {model}</strong><p>{symptom}</p></div>
        <div className="answer-bubble"><h3>Suspected fault · technician confirmation required</h3><p>{diagnosis.likely_cause}</p>
          {diagnosis.reasoning_summary && <p>{diagnosis.reasoning_summary}</p>}<h4>Technician checks</h4><ol>{diagnosis.diagnostic_steps.map((s,i) => <li key={i}>{s}</li>)}</ol>
          <h4>Recommended parts</h4>{diagnosis.recommended_parts.length ? <ul>{diagnosis.recommended_parts.map((p,i) => <li key={i}><strong>{p.part_name}</strong> · {p.in_stock ? "In stock" : "Out of stock"} — {p.reason}</li>)}</ul> : <p>No parts recommended.</p>}
          <p>{diagnosis.inspection_advice}</p>
          {diagnosis.follow_up_question && <p><strong>Follow-up</strong> · {diagnosis.follow_up_question}</p>}
          <button className="button button-secondary" onClick={() => onEstimate({device_type:type, brand, device_model:model, issue_type:diagnosis.suggested_fault})}>Review for ML estimate →</button>
        </div>
      </article>)}</div>
      <form onSubmit={submit}><fieldset disabled={busy} className="tool-fields">
        <Choice label="Device category" value={type} options={Object.keys(photos)} onChange={value => {setType(value);setBrand("");setModel("");}}/>
        <label className="tool-field">Brand<input list="ai-brands" maxLength={60} value={brand} onChange={e => {setBrand(e.target.value);setModel("");}} placeholder="Select or type brand"/><datalist id="ai-brands">{[...new Set(entries.map(d=>d.brand))].map(b=><option key={b}>{b}</option>)}</datalist></label>
        <label className="tool-field">Device model<input required maxLength={90} list="ai-models" value={model} onChange={e => setModel(e.target.value)} placeholder="e.g. Galaxy A14 5G" /><datalist id="ai-models">{entries.filter(d=>d.brand===brand).map(d=><option key={d.device_model}>{d.device_model}</option>)}</datalist></label>
        <label className="tool-field full">Describe the problem<textarea maxLength={1800} required rows="3" value={symptom} onChange={e => setSymptom(e.target.value)} placeholder="What is happening with the device?" /></label>
        <div className="prompt-list full">{prompts.map(p => <button type="button" key={p} onClick={() => setSymptom(p)}>{p}</button>)}</div>
      </fieldset>
      {/swell|bulg|smok|spark|overheat|burning/i.test(symptom) && <p className="tool-error">Safety guidance: stop using and charging the device. Avoid opening or pressing it and arrange professional inspection.</p>}
      {error && <p className="tool-error" role="alert">{error} Your device details and question are still here.</p>}
      {error && !showOffline && <button className="button button-secondary" type="button" onClick={() => setShowOffline(true)}>View rule-based offline guidance</button>}
      {showOffline && <aside className="offline-guidance"><strong>Offline guidance · rule-based, not Gemini</strong><h3>{offlineGuidance(type, model, symptom).heading}</h3><p>{offlineGuidance(type, model, symptom).context}</p><ol>{offlineGuidance(type, model, symptom).steps.map(step => <li key={step}>{step}</li>)}</ol><p>A technician must confirm the fault. No price or duration is estimated here.</p></aside>}
      {busy ? <LoadingState label="Analyzing symptoms with Gemini; temporary failures may be retried…" /> : <button className="button button-primary" disabled={!model.trim() || !symptom.trim()}>{error ? "Retry diagnosis" : "Send for diagnosis →"}</button>}
      </form>
    </section>
  </>;
}
