import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import Drawer from "../components/Drawer.jsx";
import DataTable from "../components/DataTable.jsx";
import {
  ErrorState,
  Field,
  LoadingState,
  PageHeading,
  Panel,
  StatusBadge,
} from "../components/Ui.jsx";
import DeviceThumbnail from "../components/DeviceThumbnail.jsx";
import ContextStrip from "../components/ContextStrip.jsx";
import { shortId } from "../utils/format.js";

const emptyCustomerForm = { name: "", phone: "", email: "", address: "" };
const emptyDeviceForm = {
  customer_id: "",
  device_name: "",
  issue_description: "",
};

export default function CustomersDevicesPage({ onNotice, searchTerm, draft }) {
  const [drawer,setDrawer] = useState("");
  const [detail,setDetail] = useState(null);
  const [tab,setTab] = useState("Customers");
  const [customers, setCustomers] = useState([]);
  const [devices, setDevices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");
  const [customerForm, setCustomerForm] = useState(emptyCustomerForm);
  const [deviceForm, setDeviceForm] = useState(emptyDeviceForm);
  const [filterCustomerId, setFilterCustomerId] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingDevice, setSavingDevice] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (draft?.action !== "open") return;
    const row = draft.kind === "customer"
      ? customers.find(item => item.customer_id === draft.id)
      : devices.find(item => item.device_id === draft.id);
    if (row) { setTab(draft.kind === "customer" ? "Customers" : "Devices"); setDetail(row); setDrawer("Record details"); }
  }, [draft, customers, devices]);

  async function loadData(
    customerId = filterCustomerId,
    preferredCustomerId = "",
  ) {
    setLoading(true);
    setError("");
    try {
      const [customerResult, deviceResult] = await Promise.all([
        api.listCustomers(),
        api.listDevices(customerId || undefined),
      ]);
      setCustomers(customerResult.customers);
      setDevices(deviceResult.devices);
      const orderResult = await api.listRepairOrders().then(value => ({value}), reason => ({reason}));
      if (orderResult.reason) {
        setOrdersError(orderResult.reason.message);
      } else {
        setOrders(orderResult.value.orders);
        setOrdersError("");
      }
      setDeviceForm((current) => ({
        ...current,
        customer_id:
          preferredCustomerId ||
          current.customer_id ||
          customerResult.customers[0]?.customer_id ||
          "",
      }));
      return null;
    } catch (loadError) {
      setError(loadError.message);
      return loadError;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData("");
  }, []);

  async function handleCustomerSubmit(event) {
    event.preventDefault();
    setSavingCustomer(true);
    try {
      const customer = await api.createCustomer({
        ...customerForm,
        email: customerForm.email || null,
        address: customerForm.address || null,
      });
      setCustomers((current) => [customer, ...current]);
      setCustomerForm(emptyCustomerForm);
      setDeviceForm((current) => ({
        ...current,
        customer_id: customer.customer_id,
      }));
      setFilterCustomerId("");
      const refreshError = await loadData("", customer.customer_id);
      onNotice(
        refreshError
          ? `Customer registered, but refreshing records failed: ${refreshError.message}`
          : "Customer registered successfully.",
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setSavingCustomer(false);
    }
  }

  async function handleDeviceSubmit(event) {
    event.preventDefault();
    setSavingDevice(true);
    try {
      const device = await api.registerDevice(deviceForm);
      setDevices((current) => [device, ...current]);
      setDeviceForm((current) => ({
        ...emptyDeviceForm,
        customer_id: current.customer_id,
      }));
      setFilterCustomerId(device.customer_id);
      const refreshError = await loadData(device.customer_id);
      onNotice(
        refreshError
          ? `Device registered, but refreshing records failed: ${refreshError.message}`
          : "Device registered successfully.",
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setSavingDevice(false);
    }
  }

  async function handleFilterChange(customerId) {
    setFilterCustomerId(customerId);
    await loadData(customerId);
  }

  return (
    <>
      <PageHeading
        eyebrow="CUSTOMER RECORDS"
        title="Customers & devices"
        description="Keep customer contact details and registered devices together."
      />

      <ContextStrip image="woman-phone-tech.webp" alt="Technician repairing a smartphone" title="Every repair starts with the device" description="Keep customer and device records together so the workshop can follow each intake." />
      {error && <ErrorState message={error} onRetry={() => loadData()} />}

      <div className="command-strip"><div className="segment">{["Customers","Devices"].map(v=><button aria-pressed={tab===v} key={v} onClick={()=>setTab(v)}>{v}</button>)}</div><button className="button button-primary" onClick={()=>setDrawer(tab==="Customers"?"Register customer":"Register device")}>+ {tab==="Customers"?"Customer":"Device"}</button></div>
      {drawer && <Drawer title={drawer} onClose={()=>setDrawer("")}>
      {drawer==="Register customer" && (<Panel
          title="Register a customer"
          subtitle="Add a customer profile to the workshop."
        >
          <form className="form-stack" onSubmit={handleCustomerSubmit}>
            <Field label="Full name">
              <input
                autoComplete="name"
                className="form-input"
                minLength="1"
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, name: event.target.value })
                }
                placeholder="e.g. Ramesh Rao"
                required
                value={customerForm.name}
              />
            </Field>
            <div className="field-row">
              <Field label="Phone number">
                <input
                  autoComplete="tel"
                  className="form-input"
                  onChange={(event) =>
                    setCustomerForm({ ...customerForm, phone: event.target.value })
                  }
                  placeholder="+91 98765 43210"
                  required
                  value={customerForm.phone}
                />
              </Field>
              <Field label="Email">
                <input
                  autoComplete="email"
                  className="form-input"
                  onChange={(event) =>
                    setCustomerForm({ ...customerForm, email: event.target.value })
                  }
                  placeholder="name@example.com"
                  type="email"
                  value={customerForm.email}
                />
              </Field>
            </div>
            <Field label="Address">
              <input
                autoComplete="street-address"
                className="form-input"
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, address: event.target.value })
                }
                placeholder="Street, city"
                value={customerForm.address}
              />
            </Field>
            <button className="button button-primary" disabled={savingCustomer} type="submit">
              {savingCustomer ? "Saving customer…" : "Create customer"}
            </button>
          </form>
        </Panel>)}
      {drawer==="Register device" && (<Panel
          title="Register a device"
          subtitle="Link a device to an existing customer."
        >
          <form className="form-stack" onSubmit={handleDeviceSubmit}>
            <Field label="Customer">
              <select
                className="form-input"
                onChange={(event) =>
                  setDeviceForm({ ...deviceForm, customer_id: event.target.value })
                }
                required
                value={deviceForm.customer_id}
              >
                <option value="">Select a customer</option>
                {customers.map((customer) => (
                  <option key={customer.customer_id} value={customer.customer_id}>
                    {customer.name} · {shortId(customer.customer_id)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Device name">
              <input
                className="form-input"
                onChange={(event) =>
                  setDeviceForm({ ...deviceForm, device_name: event.target.value })
                }
                placeholder="e.g. Samsung Galaxy S23"
                required
                value={deviceForm.device_name}
              />
            </Field>
            <Field label="Issue description">
              <textarea
                className="form-input form-textarea"
                onChange={(event) =>
                  setDeviceForm({
                    ...deviceForm,
                    issue_description: event.target.value,
                  })
                }
                placeholder="Describe the issue reported by the customer"
                required
                rows="3"
                value={deviceForm.issue_description}
              />
            </Field>
            <button
              className="button button-primary"
              disabled={savingDevice || customers.length === 0}
              type="submit"
            >
              {savingDevice ? "Saving device…" : "Register device"}
            </button>
          </form>
        </Panel>)}
      {drawer==="Record details" && detail && <><dl className="record-list">{Object.entries(detail).map(([k,v])=><div key={k}><dt>{k.replaceAll("_"," ")}</dt><dd>{v ?? "—"}</dd></div>)}</dl>
        <h3>Repair history</h3>{ordersError ? <p className="tool-error">Could not load repair history: {ordersError}</p> :
          (() => {const related = orders.filter(order => detail.device_id ? order.device_id===detail.device_id : order.customer_id===detail.customer_id);return related.length ? related.map(order=><div className="receipt-line" key={order.order_id}><span>{shortId(order.order_id)} · {devices.find(device=>device.device_id===order.device_id)?.device_name || "Registered device"}</span><StatusBadge value={order.repair_status}/></div>) : <p>No repair orders recorded for this {detail.device_id ? "device" : "customer"}.</p>})()}
      </>}</Drawer>}
      {tab==="Customers" && <Panel
        title="Customer directory"
        subtitle={loading ? "Loading customer records…" : `${customers.length} customer records`}
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading customers…" />
        ) : (
          <DataTable
            searchTerm={searchTerm}
            columns={[
              {
                key: "name",
                label: "Customer",
                render: (row) => (
                  <span className="customer-cell">
                    <span className="customer-avatar" aria-hidden="true">
                      {String(row.name || "?")
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                    <button className="row-link" onClick={()=>{setDetail(row);setDrawer("Record details")}}>{row.name}</button>
                  </span>
                ),
              },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
              {
                key: "customer_id",
                label: "Customer ID",
                render: (row) => (
                  <span className="id-value" title={row.customer_id}>
                    {shortId(row.customer_id)}
                  </span>
                ),
              },
            ]}
            rows={customers}
            rowKey={(row) => row.customer_id}
            emptyTitle="No customers yet"
            emptyMessage="Use the form above to register your first customer."
          />
        )}
      </Panel>}

      {tab==="Devices" && <Panel
        title="Registered devices"
        subtitle="Devices linked to customer records."
        className="panel-spaced"
        action={
          <select
            aria-label="Filter devices by customer"
            className="form-input filter-select"
            onChange={(event) => handleFilterChange(event.target.value)}
            value={filterCustomerId}
          >
            <option value="">All customers</option>
            {customers.map((customer) => (
              <option key={customer.customer_id} value={customer.customer_id}>
                {customer.name}
              </option>
            ))}
          </select>
        }
      >
        {loading ? (
          <LoadingState label="Loading devices…" />
        ) : (
          <DataTable
            searchTerm={searchTerm}
            columns={[
              {
                key: "device_name",
                label: "Device",
                render: (row) => (
                  <span className="device-cell">
                    <DeviceThumbnail name={row.device_name} />
                    <button className="row-link" onClick={()=>{setDetail(row);setDrawer("Record details")}}>{row.device_name}</button>
                  </span>
                ),
              },
              {
                key: "customer_id",
                label: "Customer",
                render: (row) =>
                  customers.find((customer) => customer.customer_id === row.customer_id)
                    ?.name || shortId(row.customer_id),
              },
              { key: "issue_description", label: "Reported issue" },
              {
                key: "status",
                label: "Status",
                render: (row) => <StatusBadge value={row.status} />,
              },
              {
                key: "device_id",
                label: "Device ID",
                render: (row) => (
                  <span className="id-value" title={row.device_id}>
                    {shortId(row.device_id)}
                  </span>
                ),
              },
            ]}
            rows={devices}
            rowKey={(row) => row.device_id}
            emptyTitle="No devices found"
            emptyMessage="Register a device or choose another customer filter."
          />
        )}
      </Panel>}
    </>
  );
}
