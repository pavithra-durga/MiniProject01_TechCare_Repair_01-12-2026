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
  health: null,
  trends: null,
  usage: null,
  revenue: null,
};

export default function DashboardPage({ searchTerm, onNavigate }) {
  const [reports, setReports] = useState(emptyReportData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    setLoading(true);
    setError("");
    try {
      const [health, trends, usage, revenue, jobs, devices, billing] = await Promise.all([
        api.getHealth(),
        api.getRepairTrends(),
        api.getInventoryUsage(),
        api.getRevenue(), api.listRepairOrders(), api.listDevices(), api.listInvoices(),
      ]);
      const names = new Map(devices.devices.map(d=>[d.device_id,d.device_name]));
      const recent = jobs.orders.map(o=>({...o,device:names.get(o.device_id)||o.device_id})).sort((a,b)=>String(b.end_date||b.start_date||"").localeCompare(String(a.end_date||a.start_date||""))).slice(0,6);
      const months = {};
      for(const i of billing.invoices){if(i.issued_at){const m=i.issued_at.slice(0,7);months[m]=(months[m]||0)+i.amount;}}
      setReports({ health, trends, usage, revenue, recent, months:Object.entries(months).sort().slice(-6) });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  const metrics = reports.revenue && reports.trends && reports.usage
    ? [
        {
          label: "Repair orders",
          value: reports.trends.total_orders,
          note: "All recorded orders",
          tone: "blue",
        },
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
        },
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
        <img src="/images/devices/service-centre.jpg" alt="Technician repairing electronics at a service-centre workbench" />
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

      {!loading && !error && reports.trends && (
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

            <Panel
              title="Parts usage"
              subtitle="Most recently reported inventory usage"
              className="grid-span-2"
            >
              <DataTable
                searchTerm={searchTerm}
                columns={[
                  { key: "product_name", label: "Part" },
                  { key: "product_id", label: "Product ID" },
                  { key: "quantity_used", label: "Units used" },
                ]}
                rows={reports.usage?.usage_by_product || []}
                rowKey={(row) => row.product_id}
                emptyTitle="No usage recorded"
                emptyMessage="Parts usage will appear here after they are assigned to a repair."
              />
            </Panel>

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

            <Panel
              title="Low-stock items"
              subtitle="Inventory below the reorder threshold"
              className="grid-span-1"
            >
              <DataTable
                searchTerm={searchTerm}
                columns={[
                  { key: "product_name", label: "Item" },
                  { key: "quantity", label: "Remaining" },
                ]}
                rows={reports.usage.low_stock_items}
                rowKey={(row) => row.product_id}
                emptyTitle="Stock levels look good"
                emptyMessage="Items below the low-stock threshold will appear here."
              />
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
