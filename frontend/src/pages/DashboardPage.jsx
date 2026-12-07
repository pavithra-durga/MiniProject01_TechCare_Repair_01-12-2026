import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import DataTable from "../components/DataTable.jsx";
import {
  ErrorState,
  LoadingState,
  PageHeading,
  Panel,
  StatusBadge,
} from "../components/Ui.jsx";

import DeviceThumbnail from "../components/DeviceThumbnail.jsx";
import { photos } from "../components/WorkshopTools.jsx";
import { formatCurrency, formatDate, shortId } from "../utils/format.js";

const emptyReportData = {
  trends: null,
  usage: null,
  revenue: null,
  recent: [],
  months: [],
  counts: null,
  issues: [],
};

export default function DashboardPage({ searchTerm, onNavigate }) {
  const [reports, setReports] = useState(emptyReportData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    setLoading(true);
    setError("");
    try {
      const names = ["customers", "devices", "orders", "inventory", "invoices", "trends", "usage", "revenue"];
      const results = await Promise.allSettled([
        api.listCustomers(), api.listDevices(), api.listRepairOrders(), api.listInventory(),
        api.listInvoices(), api.getRepairTrends(), api.getInventoryUsage(), api.getRevenue(),
      ]);
      const values = Object.fromEntries(results.map((result, index) => [
        names[index], result.status === "fulfilled" ? result.value : null,
      ]));
      const issues = results.flatMap((result, index) => result.status === "rejected"
        ? [`${names[index]}: ${result.reason.message}`] : []);
      if (results.every(result => result.status === "rejected")) {
        throw new Error(issues[0] || "The workshop data is unavailable. Try again shortly.");
      }
      const orders = values.orders?.orders || [];
      const invoices = values.invoices?.invoices || [];
      const deviceNames = new Map((values.devices?.devices || []).map(d => [d.device_id, d.device_name]));
      const recent = orders.map(o => ({...o, device: deviceNames.get(o.device_id) || o.device_id}))
        .sort((a,b) => String(b.end_date || b.start_date || "").localeCompare(String(a.end_date || a.start_date || ""))).slice(0,6);
      const months = {};
      for (const invoice of invoices) {
        if (invoice.issued_at) {
          const month = invoice.issued_at.slice(0,7);
          months[month] = (months[month] || 0) + Number(invoice.amount);
        }
      }
      const statusCounts = {};
      const technicianCounts = {};
      for (const order of orders) {
        statusCounts[order.repair_status] = (statusCounts[order.repair_status] || 0) + 1;
        technicianCounts[order.assigned_technician] = (technicianCounts[order.assigned_technician] || 0) + 1;
      }
      const trends = values.trends || (values.orders ? {
        total_orders: orders.length,
        repair_status_breakdown: statusCounts,
        assigned_technician_breakdown: technicianCounts,
      } : null);
      const revenue = values.revenue || (values.invoices ? {
        paid_revenue: invoices.filter(i => i.payment_status === "paid").reduce((sum, i) => sum + Number(i.amount), 0),
        unpaid_balance: invoices.filter(i => i.payment_status === "unpaid").reduce((sum, i) => sum + Number(i.amount), 0),
        total_billed: invoices.reduce((sum, i) => sum + Number(i.amount), 0),
        invoice_count: invoices.length,
      } : null);
      const usage = values.usage || (values.inventory ? {
        usage_by_product: null,
        low_stock_items: values.inventory.items.filter(i => i.quantity < 5),
      } : null);
      setReports({ trends, usage, revenue, recent, months: Object.entries(months).sort().slice(-6),
        counts: {
          customers: values.customers?.customers.length,
          devices: values.devices?.devices.length,
          orders: values.orders?.orders.length,
          parts: values.inventory?.items.length,
          invoices: values.invoices?.invoices.length,
        }, issues });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  const metrics = reports.counts
    ? [
        ...[["Customers", reports.counts.customers], ["Devices", reports.counts.devices],
          ["Repair orders", reports.counts.orders], ["Spare parts", reports.counts.parts],
          ["Invoices", reports.counts.invoices]].filter(([, value]) => value !== undefined)
          .map(([label, value]) => ({ label, value, note: "Recorded in the workshop", tone: "blue" })),
        ...(reports.revenue ? [
        {
          label: "Paid revenue",
          value: formatCurrency(reports.revenue.paid_revenue),
          note: `${reports.revenue.invoice_count} invoices issued`,
          tone: "green",
        },
        {
          label: "Outstanding",
          value: formatCurrency(reports.revenue.unpaid_balance),
          note: "Awaiting payment",
          tone: "amber",
        },
        {
          label: "Total billed",
          value: formatCurrency(reports.revenue.total_billed),
          note: "Paid and outstanding",
          tone: "violet",
        }] : []),
      ]
    : [];

  return (
    <>
      <PageHeading
        eyebrow="OVERVIEW"
        title="Dashboard & reports"
        description="A clear view of repair activity, parts usage, and shop revenue."
        action={
          <button
            className="button button-secondary"
            disabled={loading}
            onClick={loadReports}
            type="button"
          >
            <span aria-hidden="true">↻</span> Refresh data
          </button>
        }
      />

      <section className="workshop-hero">
        <img src="/images/devices/techcare-workshop.webp" alt="Technicians repairing electronics at a modern service-centre workbench" />
        <div>
          <p className="hero-caption">TECHCARE SERVICE CENTRE</p>
          <h2>Service desk</h2>
          <p>Review your repair queue, investigate a fault or prepare an estimate for the next intake.</p>
          <button className="button hero-action" onClick={() => onNavigate("repairs","create")}>Open repair order →</button>
          <button className="hero-link" onClick={() => onNavigate("assistant")}>Repair assistant</button> <button className="hero-link" onClick={()=>onNavigate("inventory")}>Inventory</button>
        </div>
      </section>
      <div className="device-route-grid" aria-label="Start diagnosis by device category">
        {Object.entries(photos).map(([category, src]) => (
          <button className="device-route" key={category} onClick={() => onNavigate("assistant", category)} type="button">
            <img src={src} alt="" />
            <span>{category}<small>Start a device assessment →</small></span>
          </button>
        ))}
      </div>
      {loading && <LoadingState label="Connecting to the TechCare API…" />}
      {error && <ErrorState message={error} onRetry={loadReports} />}

      {!loading && reports.issues.length > 0 && !error && (
        <div className="dashboard-notice" role="status">
          Some live sections could not be refreshed. Available records are shown below.
          <button className="button button-secondary" onClick={loadReports} type="button">Retry sections</button>
        </div>
      )}

      {!loading && !error && reports.counts && (
        <>


          <div className="metric-grid">
            {metrics.map((metric) => (
              <article className={`metric-card metric-${metric.tone}`} key={metric.label}>
                <div className="metric-label">{metric.label}</div>
                <div className="metric-value">{metric.value}</div>
                <div className="metric-note">{metric.note}</div>
              </article>
            ))}
          </div>

          <div className="desk-split">
            <Panel title="Recent activity" subtitle="Latest recorded opening or closure">
              {reports.recent.length ? reports.recent.map(o=><div className="activity-line" key={o.order_id}><DeviceThumbnail name={o.device}/><div><strong>{o.device}</strong><small>{shortId(o.order_id)} · {formatDate(o.end_date||o.start_date)}</small></div><StatusBadge value={o.repair_status}/></div>) : <p>No repair activity recorded.</p>}
            </Panel>
            <Panel title="Billing trend" subtitle="Invoiced revenue by issue month">
              {reports.months.length ? reports.months.map(([month,total])=><div className="trend-line" key={month}><span>{month}</span><i style={{width:(total/Math.max(1,...reports.months.map(m=>m[1]))*55)+"%"}}/><strong>{formatCurrency(total)}</strong></div>):<p>No dated invoices recorded.</p>}
            </Panel>
          </div><div className="content-grid dashboard-grid">
            {reports.trends && <>
            <Panel
              title="Repair status"
              subtitle="Order count by current status"
              className="grid-span-1"
            >
              {Object.entries(reports.trends.repair_status_breakdown).length ? (
                <div className="breakdown-list">
                  {Object.entries(reports.trends.repair_status_breakdown).map(
                    ([status, count]) => (
                      <div className="breakdown-row" key={status}>
                        <StatusBadge value={status} />
                        <div className="breakdown-track">
                          <span
                            style={{
                              width: `${Math.max(
                                8,
                                (count / Math.max(reports.trends.total_orders, 1)) * 100,
                              )}%`,
                            }}
                          />
                        </div>
                        <strong>{count}</strong>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <div className="quiet-empty">No repair orders recorded yet.</div>
              )}
            </Panel>

            </>}
            <Panel
              title="Parts usage"
              subtitle="Most recently reported inventory usage"
              className="grid-span-2"
            >
              {reports.usage?.usage_by_product ? <DataTable
                searchTerm={searchTerm}
                columns={[
                  { key: "product_name", label: "Part" },
                  { key: "product_id", label: "Product ID" },
                  { key: "quantity_used", label: "Units used" },
                ]}
                rows={reports.usage.usage_by_product}
                rowKey={(row) => row.product_id}
                emptyTitle="No usage recorded"
                emptyMessage="Parts usage will appear here after they are assigned to a repair."
              /> : <div className="quiet-empty">Parts usage is unavailable. Retry when the API recovers.</div>}
            </Panel>

            {reports.trends && <>
            <Panel
              title="Technician workload"
              subtitle="Repair orders by assigned technician"
              className="grid-span-2"
            >
              {Object.entries(reports.trends.assigned_technician_breakdown).length ? (
                <div className="technician-grid">
                  {Object.entries(
                    reports.trends.assigned_technician_breakdown,
                  ).map(([technician, count]) => (
                    <div className="technician-card" key={technician}>
                      <span className="technician-avatar">
                        {technician.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <strong>{technician}</strong>
                        <span>{count} {count === 1 ? "order" : "orders"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="quiet-empty">No technician assignments yet.</div>
              )}
            </Panel>

            </>}
            <Panel
              title="Low-stock items"
              subtitle="Inventory below the reorder threshold"
              className="grid-span-1"
            >
              {reports.usage ? <DataTable
                searchTerm={searchTerm}
                columns={[
                  { key: "product_name", label: "Item" },
                  { key: "quantity", label: "Remaining" },
                ]}
                rows={reports.usage.low_stock_items}
                rowKey={(row) => row.product_id}
                emptyTitle="Stock levels look good"
                emptyMessage="Items below the low-stock threshold will appear here."
              /> : <div className="quiet-empty">Stock levels are unavailable. Retry when the API recovers.</div>}
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
