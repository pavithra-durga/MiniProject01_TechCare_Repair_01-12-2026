import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client.js";
import { shortId } from "../utils/format.js";

const sources = [
  ["customers", api.listCustomers],
  ["devices", api.listDevices],
  ["orders", api.listRepairOrders],
  ["parts", api.listInventory],
  ["invoices", api.listInvoices],
];

function searchRecords(data) {
  const devices = new Map((data.devices?.devices || []).map(device => [device.device_id, device.device_name]));
  return [
    ...(data.customers?.customers || []).map(row => ({
      id: row.customer_id, kind: "customer", page: "customers", label: row.name,
      detail: [row.phone, row.email].filter(Boolean).join(" · "),
      haystack: [row.name, row.phone, row.email].join(" "),
    })),
    ...(data.devices?.devices || []).map(row => ({
      id: row.device_id, kind: "device", page: "customers", label: row.device_name,
      detail: row.issue_description || "Registered device",
      haystack: [row.device_name, row.issue_description, row.device_id].join(" "),
    })),
    ...(data.orders?.orders || []).map(row => ({
      id: row.order_id, kind: "order", page: "repairs", label: devices.get(row.device_id) || shortId(row.order_id),
      detail: `${shortId(row.order_id)} · ${row.repair_status}`,
      haystack: [row.order_id, row.assigned_technician, row.repair_status, devices.get(row.device_id)].join(" "),
    })),
    ...(data.parts?.items || []).map(row => ({
      id: row.product_id, kind: "part", page: "inventory", label: row.product_name,
      detail: `${row.quantity} in stock · ${shortId(row.product_id)}`,
      haystack: [row.product_name, row.product_id].join(" "),
    })),
    ...(data.invoices?.invoices || []).map(row => ({
      id: row.invoice_id, kind: "invoice", page: "invoices", label: `Invoice ${shortId(row.invoice_id)}`,
      detail: `${row.payment_status} · Order ${shortId(row.order_id)}`,
      haystack: [row.invoice_id, row.order_id, row.payment_status].join(" "),
    })),
  ];
}

export default function GlobalSearch({ onClose, onOpen }) {
  const [query, setQuery] = useState("");
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);
  const [active, setActive] = useState(0);
  const input = useRef(null);

  async function load() {
    setLoading(true);
    const settled = await Promise.allSettled(sources.map(([, fetch]) => fetch()));
    setData(Object.fromEntries(settled.map((result, index) => [
      sources[index][0], result.status === "fulfilled" ? result.value : null,
    ])));
    setErrors(settled.flatMap((result, index) => result.status === "rejected"
      ? [sources[index][0]] : []));
    setLoading(false);
  }

  useEffect(() => { input.current?.focus(); void load(); }, []);
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];
    return searchRecords(data).filter(row => row.haystack.toLocaleLowerCase().includes(term)).slice(0, 30);
  }, [data, query]);

  function handleKey(event) {
    if (event.key === "Escape") onClose();
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(index => Math.min(index + 1, matches.length - 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActive(index => Math.max(0, index - 1)); }
    if (event.key === "Enter" && matches[active]) { event.preventDefault(); onOpen(matches[active]); }
  }

  return <div className="global-search-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="global-search-dialog" role="dialog" aria-modal="true" aria-label="Search workshop records" onKeyDown={handleKey}>
      <header><div><strong>Search workshop</strong><span>Customers, devices, orders, parts and invoices</span></div><button onClick={onClose} aria-label="Close search" type="button">Esc ×</button></header>
      <input ref={input} type="search" value={query} onChange={event => { setQuery(event.target.value); setActive(0); }} placeholder="Search names, models, order IDs or parts…" aria-label="Search all workshop records" />
      {loading && <p className="global-search-state">Loading current workshop records…</p>}
      {!loading && errors.length > 0 && <p className="global-search-state" role="status">Some sections could not load: {errors.join(", ")}. <button type="button" onClick={load}>Retry</button></p>}
      {!loading && !query.trim() && <p className="global-search-state">Type to search live records. Use ↑ and ↓ to choose, Enter to open.</p>}
      {!loading && query.trim() && matches.length === 0 && <p className="global-search-state">No matching records found.</p>}
      <div className="global-search-results" role="listbox" aria-label="Search results">
        {matches.map((row, index) => <button key={`${row.kind}-${row.id}`} type="button" role="option" aria-selected={active === index} onMouseEnter={() => setActive(index)} onClick={() => onOpen(row)}>
          <span className="search-kind">{row.kind}</span><span><strong>{row.label}</strong><small>{row.detail}</small></span><span aria-hidden="true">↗</span>
        </button>)}
      </div>
    </section>
  </div>;
}
