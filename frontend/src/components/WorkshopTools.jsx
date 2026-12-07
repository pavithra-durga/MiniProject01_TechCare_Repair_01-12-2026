import { useEffect, useState } from "react";
import { devicePhotos } from "./DeviceThumbnail.jsx";

export const photos = {
  Smartphone: devicePhotos.phone, Laptop: devicePhotos.laptop,
  Tablet: devicePhotos.tablet, Smartwatch: devicePhotos.watch,
};

export function useWorkshopData(load) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    load(controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [load, attempt]);
  return { data, error, retry: () => setAttempt(n => n + 1) };
}

export function Choice({ label, value, options, onChange, disabled = false }) {
  return <label className="tool-field">{label}
    <select aria-label={label} required value={value || ""} disabled={disabled} onChange={e => onChange(e.target.value)}>
      <option value="">Select an option</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>;
}
