import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import DataTable from "../components/DataTable.jsx";
import {
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageHeading,
  Panel,
  StatusBadge,
} from "../components/Ui.jsx";
import Drawer from "../components/Drawer.jsx";
import DeviceThumbnail from "../components/DeviceThumbnail.jsx";
import ContextStrip from "../components/ContextStrip.jsx";
import { formatCurrency, formatDate, shortId } from "../utils/format.js";

const DEFAULT_TECHNICIAN = "Karthik Nair";
const DEVICE_TYPES = ["Phone", "Laptop", "Tablet", "Desktop", "Smartwatch", "Other"];

function getDeviceType(device) {
  const explicitType = String(device?.device_type || "").trim();
  const prefixedType = device?.issue_description?.match(
    /^\s*(Phone|Laptop|Tablet|Desktop|Smartwatch|Other)\s*:/i,
  )?.[1];
  const candidate = explicitType || prefixedType || "";
  return (
    DEVICE_TYPES.find(
      (type) => type.toLowerCase() === candidate.toLowerCase(),
    ) || ""
  );
}

export default function RepairOrdersPage({
  onNotice,
  initialAction,
  draft,
  onOrderCreated,
  onOrderCompleted,
  onOrdersLoaded,
  searchTerm,
}) {
  const [drawer,setDrawer] = useState(initialAction === "create" ? "New order" : "");
  const [detail,setDetail] = useState(null);
  const [filter,setFilter] = useState("All statuses");
  const [layout,setLayout] = useState("Table");
  const [sort,setSort] = useState("Newest");
  const [customers,setCustomers] = useState([]);
  const [devices, setDevices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [deviceId, setDeviceId] = useState("");
  const [advisorDeviceType, setAdvisorDeviceType] = useState("");
  const [diagnosis, setDiagnosis] = useState(null);
  const [diagnosisError, setDiagnosisError] = useState("");
  const [diagnosing, setDiagnosing] = useState(false);
  const [technician, setTechnician] = useState(DEFAULT_TECHNICIAN);
  const [partOrderId, setPartOrderId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantityUsed, setQuantityUsed] = useState("1");
  const [partResult, setPartResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingOrder, setSavingOrder] = useState(false);
  const [recordingPart, setRecordingPart] = useState(false);
  const [completingOrder, setCompletingOrder] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (draft?.action === "open" && draft.kind === "order") {
      const row = orders.find(item => item.order_id === draft.id);
      if (row) { setDetail(row); setDrawer("Order details"); }
    }
  }, [draft, orders]);

  const activeOrders = orders.filter(
    (order) =>
      order.repair_status !== "completed" &&
      order.repair_status !== "cancelled",
  );
  const availableInventory = inventory.filter((item) => item.quantity > 0);
  const selectedInventoryItem = inventory.find(
    (item) => item.product_id === productId,
  );
  const selectedDevice = devices.find(
    (device) => device.device_id === deviceId,
  );
  const inferredDeviceType = getDeviceType(selectedDevice);
  const diagnosisDeviceType = advisorDeviceType || inferredDeviceType;

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [deviceResult, orderResult, inventoryResult, customerResult] = await Promise.all([
        api.listDevices(),
        api.listRepairOrders(),
        api.listInventory(), api.listCustomers(),
      ]);
      const nextActiveOrders = orderResult.orders.filter(
        (order) =>
          order.repair_status !== "completed" &&
          order.repair_status !== "cancelled",
      );

      setCustomers(customerResult.customers);
      setDevices(deviceResult.devices);
      setOrders(orderResult.orders);
      setInventory(inventoryResult.items);
      const nextDeviceId = deviceResult.devices.some(
        (device) => device.device_id === deviceId,
      )
        ? deviceId
        : deviceResult.devices[0]?.device_id || "";
      setDeviceId(nextDeviceId);
      if (nextDeviceId !== deviceId) {
        setAdvisorDeviceType("");
        setDiagnosis(null);
        setDiagnosisError("");
      }
      setPartOrderId((current) =>
        nextActiveOrders.some((order) => order.order_id === current)
          ? current
          : nextActiveOrders[0]?.order_id || "",
      );
      setProductId((current) =>
        inventoryResult.items.some(
          (item) => item.product_id === current && item.quantity > 0,
        )
          ? current
          : inventoryResult.items.find((item) => item.quantity > 0)
              ?.product_id || "",
      );
      onOrdersLoaded(orderResult.orders);
      return null;
    } catch (loadError) {
      setError(loadError.message);
      return loadError;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleDeviceChange(nextDeviceId) {
    setDeviceId(nextDeviceId);
    setAdvisorDeviceType("");
    setDiagnosis(null);
    setDiagnosisError("");
  }

  async function handleDiagnose() {
    if (!selectedDevice || !diagnosisDeviceType) {
      return;
    }

    setDiagnosing(true);
    setDiagnosis(null);
    setDiagnosisError("");
    try {
      const result = await api.diagnoseDevice({
        device_model: selectedDevice.device_name,
        device_type: diagnosisDeviceType,
        issue_description: selectedDevice.issue_description,
      });
      setDiagnosis(result);
    } catch (requestError) {
      setDiagnosisError(requestError.message);
    } finally {
      setDiagnosing(false);
    }
  }

  async function handleCreateOrder(event) {
    event.preventDefault();
    setSavingOrder(true);
    try {
      const order = await api.createRepairOrder({
        device_id: deviceId,
        assigned_technician: technician.trim(),
      });
      onOrderCreated(order);
      setTechnician(DEFAULT_TECHNICIAN);
      const refreshError = await loadData();
      onNotice(
        refreshError
          ? `Repair order created, but refreshing records failed: ${refreshError.message}`
          : `Repair order ${shortId(order.order_id)} created successfully.`,
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setSavingOrder(false);
    }
  }

  async function handleRecordPart(event) {
    event.preventDefault();
    setRecordingPart(true);
    setPartResult(null);
    try {
      const result = await api.recordSparePartUsed({
        order_id: partOrderId,
        product_id: productId,
        quantity_used: Number(quantityUsed),
      });
      setPartResult(result);
      setInventory((current) =>
        current.map((item) =>
          item.product_id === productId
            ? { ...item, quantity: result.remaining_stock }
            : item,
        ),
      );
      const refreshError = await loadData();
      onNotice(
        refreshError
          ? `Part usage recorded, but refreshing records failed: ${refreshError.message}`
          : result.low_stock_alert
            ? `Part usage recorded. Low stock: ${result.remaining_stock} remaining.`
            : "Part usage recorded and inventory refreshed.",
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setRecordingPart(false);
    }
  }

  async function handleComplete(orderId) {
    setCompletingOrder(orderId);
    try {
      const completedOrder = await api.completeRepairOrder(orderId);
      onOrderCompleted(orderId);
      const refreshError = await loadData();
      onNotice(
        refreshError
          ? `Repair order completed, but refreshing records failed: ${refreshError.message}`
          : `Repair order ${shortId(completedOrder.order_id)} completed successfully.`,
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setCompletingOrder("");
    }
  }

  async function handleStatusUpdate(nextStatus) {
    if (!detail || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await api.updateRepairStatus(detail.order_id, nextStatus);
      setDrawer("");
      const refreshError = await loadData();
      onNotice(refreshError ? `Status updated, but refreshing records failed: ${refreshError.message}` : `Repair order moved to ${nextStatus.replaceAll("_", " ")}.`, refreshError ? "error" : "success");
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setUpdatingStatus(false);
    }
  }

  const rows = orders.map(o=>{const d=devices.find(d=>d.device_id===o.device_id);return {...o,device_name:d?.device_name || o.device_id, issue_description:d?.issue_description,customer_name:customers.find(c=>c.customer_id===o.customer_id)?.name || o.customer_id};})
    .filter(o=>(filter==="All statuses" || o.repair_status===filter) && Object.values(o).join(" ").toLowerCase().includes((searchTerm||"").toLowerCase()))
    .sort((a,b)=>(sort==="Newest"?-1:1)*String(a.start_date||"").localeCompare(String(b.start_date||"")));
  function inspect(o){setDetail(o);setDrawer("Order details");}
  return (
    <>
      <PageHeading
        eyebrow="WORKSHOP"
        title="Repair orders"
        description="Create jobs, record parts, and complete repairs with live order data."
        action={
      <button
            className="button button-secondary"
            disabled={loading || diagnosing}
            onClick={loadData}
            type="button"
          >
            <span aria-hidden="true">↻</span> Refresh orders
          </button>
        }
      />

      <ContextStrip image="laptop-inspection.webp" alt="Technician inspecting laptop components" title="From intake to completion" description="Track registered devices, assigned technicians, parts usage and repair status." />
      {error && <ErrorState message={error} onRetry={loadData} />}

      <div className="command-strip"><div className="inline-stats"><strong>{activeOrders.length}</strong> active jobs</div>
      {["Diagnosis","Record usage","New order"].map(v=><button key={v} className={"button "+(v==="New order"?"button-primary":"button-secondary")} onClick={()=>setDrawer(v)}>{v}</button>)}</div>
      <div className="filters"><select aria-label="Filter repair status" value={filter} onChange={e=>setFilter(e.target.value)}>{["All statuses",...new Set(orders.map(o=>o.repair_status))].map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Sort orders" value={sort} onChange={e=>setSort(e.target.value)}><option>Newest</option><option>Oldest</option></select>
      <select aria-label="Order layout" value={layout} onChange={e=>setLayout(e.target.value)}><option>Table</option><option>Kanban</option></select></div>
      {drawer && <Drawer title={drawer} onClose={()=>setDrawer("")}>
      {drawer==="New order" && (<Panel
          title="Create a repair order"
          subtitle="Assign a registered device to a technician."
        >
          {draft?.estimate && <aside className="intake-review"><strong>ML estimate for intake planning</strong><p>{draft.intake.brand} {draft.intake.device_model} · {draft.intake.issue_type}</p><p>{formatCurrency(draft.estimate.estimated_repair_cost_inr)} · {draft.estimate.estimated_repair_duration_hours.toLocaleString("en-IN",{maximumFractionDigits:2})} hours</p><small>Confirm the registered device and final customer quote. Estimates are not stored in the repair order schema.</small></aside>}
          {loading ? (
            <LoadingState label="Loading registered devices…" />
          ) : devices.length === 0 ? (
            <EmptyState title="No registered devices">
              Register a customer device before opening a repair order.
            </EmptyState>
          ) : (
            <form className="form-stack" onSubmit={handleCreateOrder}>
              <Field label="Device">
                <select
                  className="form-input"
                  disabled={diagnosing}
                  onChange={(event) => handleDeviceChange(event.target.value)}
                  required
                  value={deviceId}
                >
                  {devices.map((device) => (
                    <option key={device.device_id} value={device.device_id}>
                      {device.device_name} · {shortId(device.device_id)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Assigned technician">
                <input
                  className="form-input"
                  onChange={(event) => setTechnician(event.target.value)}
                  placeholder="Technician name"
                  required
                  value={technician}
                />
              </Field>
              <button
                className="button button-primary"
                disabled={savingOrder || loading}
                type="submit"
              >
                {savingOrder ? "Creating order…" : "Create repair order"}
              </button>
            </form>
          )}
        </Panel>)}
      {drawer==="Record usage" && (<Panel
          title="Record spare parts used"
          subtitle="Deduct stock and attach parts to an active repair order."
        >
          {loading ? (
            <LoadingState label="Loading orders and inventory…" />
          ) : activeOrders.length === 0 ? (
            <EmptyState title="No active repair orders">
              Create a repair order before recording parts used.
            </EmptyState>
          ) : availableInventory.length === 0 ? (
            <EmptyState title="No stock available">
              Add inventory with available quantity before recording parts used.
            </EmptyState>
          ) : (
            <form className="form-stack" onSubmit={handleRecordPart}>
              <Field label="Repair order">
                <select
                  className="form-input"
                  onChange={(event) => setPartOrderId(event.target.value)}
                  required
                  value={partOrderId}
                >
                  {activeOrders.map((order) => (
                    <option key={order.order_id} value={order.order_id}>
                      {shortId(order.order_id)} · {order.assigned_technician}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Inventory item">
                <select
                  className="form-input"
                  onChange={(event) => {
                    setProductId(event.target.value);
                    setPartResult(null);
                  }}
                  required
                  value={productId}
                >
                  {availableInventory.map((item) => (
                    <option key={item.product_id} value={item.product_id}>
                      {item.product_name} · {item.quantity} in stock
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity used">
                <input
                  className="form-input"
                  max={selectedInventoryItem?.quantity}
                  min="1"
                  onChange={(event) => setQuantityUsed(event.target.value)}
                  required
                  step="1"
                  type="number"
                  value={quantityUsed}
                />
              </Field>
              <button
                className="button button-primary"
                disabled={recordingPart || loading}
                type="submit"
              >
                {recordingPart ? "Recording usage…" : "Record part usage"}
              </button>
              {partResult && (
                <div
                  className={`inline-result ${
                    partResult.low_stock_alert ? "inline-result-warning" : ""
                  }`}
                  role="status"
                >
                  <strong>
                    {partResult.low_stock_alert ? "Low stock alert" : "Stock updated"}
                  </strong>
                  <span>{partResult.remaining_stock} units remaining</span>
                </div>
              )}
            </form>
          )}
        </Panel>)}
      {drawer==="Diagnosis" && (<Panel
        title="AI Repair Advisor"
        subtitle="Analyze the selected device and check recommended parts against current stock."
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading device details…" />
        ) : !selectedDevice ? (
          <EmptyState title="Select a registered device">
            Register a device before requesting an AI diagnosis.
          </EmptyState>
        ) : (
          <div className="advisor-content">
            <div className="advisor-device">
              <span className="advisor-label">Selected device</span>
              <strong>{selectedDevice.device_name}</strong>
              <p>{selectedDevice.issue_description}</p>
            </div>
            <div className="advisor-controls">
              <Field
                label="Device type"
                hint={
                  inferredDeviceType
                    ? `Suggested from the device record: ${inferredDeviceType}.`
                    : "Choose the device type to include in the diagnosis."
                }
              >
                <select
                  className="form-input"
                  disabled={diagnosing}
                  onChange={(event) =>
                    setAdvisorDeviceType(event.target.value)
                  }
                  required
                  value={diagnosisDeviceType}
                >
                  <option value="">Select a device type</option>
                  {DEVICE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                className="button button-primary"
                disabled={diagnosing || !diagnosisDeviceType}
                onClick={handleDiagnose}
                type="button"
              >
                {diagnosing ? "Analyzing…" : "AI Diagnose"}
              </button>
            </div>

            {diagnosisError && (
              <div className="error-state advisor-error" role="alert">
                <div>
                  <strong>Diagnosis failed</strong>
                  <p>{diagnosisError}</p>
                </div>
              </div>
            )}

            {diagnosing && (
              <LoadingState label="Analyzing the issue and checking current spare parts…" />
            )}

            {diagnosis && (
              <section className="advisor-result" aria-live="polite">
                <div className="advisor-result-section">
                  <h3>Likely Root Cause</h3>
                  <p>{diagnosis.likely_cause}</p>
                </div>
                <div className="advisor-result-section">
                  <h3>Diagnostic Steps</h3>
                  <ol className="advisor-steps">
                    {diagnosis.diagnostic_steps.map((step, index) => (
                      <li key={`${index}-${step}`}>{step}</li>
                    ))}
                  </ol>
                </div>
                <div className="advisor-result-section">
                  <h3>Recommended Spare Parts</h3>
                  {diagnosis.recommended_parts.length === 0 ? (
                    <p>No spare parts were recommended.</p>
                  ) : (
                    <ul className="advisor-parts">
                      {diagnosis.recommended_parts.map((part) => (
                        <li key={part.part_name}>
                          <div>
                            <strong>{part.part_name}</strong>
                            <p>{part.reason}</p>
                          </div>
                          <span
                            className={`status-badge ${
                              part.in_stock
                                ? "status-in-stock"
                                : "status-out-of-stock"
                            }`}
                          >
                            {part.in_stock ? "In Stock" : "Out of Stock"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p>{diagnosis.inspection_advice}</p>
              </section>
            )}
          </div>
        )}
      </Panel>)}
      {drawer==="Order details" && detail && <><h3>{detail.device_name}</h3><p>{detail.customer_name} · {detail.assigned_technician}</p><p>{detail.issue_description}</p>
      <StatusBadge value={detail.repair_status}/><ol className="timeline"><li>Opened · {formatDate(detail.start_date)}</li>{detail.end_date && <li>Closed · {formatDate(detail.end_date)}</li>}</ol>
      <div className="tool-actions">{(detail.repair_status === "pending" || detail.repair_status === "repaired") && <button className="button button-secondary" disabled={updatingStatus} onClick={() => handleStatusUpdate("in_progress")}>Move to in progress</button>}
      {detail.repair_status === "in_progress" && <button className="button button-primary" disabled={updatingStatus} onClick={() => handleStatusUpdate("repaired")}>Mark repaired</button>}
      {["pending","in_progress","repaired"].includes(detail.repair_status) && <button className="button button-secondary" disabled={updatingStatus} onClick={() => handleStatusUpdate("cancelled")}>Cancel order</button>}</div>
      <small>{detail.order_id}</small></>}
      </Drawer>}
      <Panel
        title="Repair orders"
        subtitle={`${orders.length} orders from the live API`}
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading repair orders…" />
        ) : (
          layout==="Kanban" && rows.length ? <div className="kanban">{[...new Set(rows.map(o=>o.repair_status))].map(status=><section key={status}><StatusBadge value={status}/>{rows.filter(o=>o.repair_status===status).map(o=><button key={o.order_id} onClick={()=>inspect(o)}><DeviceThumbnail name={o.device_name}/><strong>{o.device_name}</strong><small>{o.customer_name} · {shortId(o.order_id)}</small><p>{o.issue_description}</p></button>)}</section>)}</div> : <DataTable
            searchTerm={searchTerm}
            columns={[
              {
                key: "order_id",
                label: "Order",
                render: (order) => (
                  <span className="id-value" title={order.order_id}>
                    {shortId(order.order_id)}
                  </span>
                ),
              },
              {
                key: "device_id",
                label: "Device",
                render: (order) => {
                  const device = devices.find(
                    (item) => item.device_id === order.device_id,
                  );
                  return (
                    <span className="device-cell">
                      <DeviceThumbnail name={device?.device_name} compact />
                      <button className="row-link" onClick={()=>inspect(order)}>{order.device_name}</button>
                    </span>
                  );
                },
              },
              {key:"customer_name",label:"Customer"}, {key:"issue_description",label:"Fault"},
              { key: "assigned_technician", label: "Technician" },
              {
                key: "repair_status",
                label: "Status",
                render: (order) => <StatusBadge value={order.repair_status} />,
              },
              {
                key: "start_date",
                label: "Opened",
                render: (order) => formatDate(order.start_date),
              },
              {
                key: "actions",
                label: "Actions",
                render: (order) =>
                  order.repair_status === "completed" ||
                  order.repair_status === "cancelled" ? (
                    "—"
                  ) : (
                    <button
                      className="button button-quiet button-small"
                      disabled={Boolean(completingOrder) || loading}
                      onClick={() => handleComplete(order.order_id)}
                      type="button"
                    >
                      {completingOrder === order.order_id
                        ? "Completing…"
                        : "Complete"}
                    </button>
                  ),
              },
            ]}
            rows={rows}
            rowKey={(order) => order.order_id}
            emptyTitle="No repair orders yet"
            emptyMessage="Create an order above to begin tracking repair work."
          />
        )}
      </Panel>
    </>
  );
}
