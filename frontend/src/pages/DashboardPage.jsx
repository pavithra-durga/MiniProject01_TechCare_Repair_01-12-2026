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
import { formatCurrency } from "../utils/format.js";

const emptyReportData = {
  health: null,
  trends: null,
  usage: null,
  revenue: null,
};

export default function DashboardPage() {
  const [reports, setReports] = useState(emptyReportData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    setLoading(true);
    setError("");
    try {
      const [health, trends, usage, revenue] = await Promise.all([
        api.getHealth(),
        api.getRepairTrends(),
        api.getInventoryUsage(),
        api.getRevenue(),
      ]);
      setReports({ health, trends, usage, revenue });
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

      {loading && <LoadingState label="Connecting to the TechCare API…" />}
      {error && <ErrorState message={error} onRetry={loadReports} />}

      {!loading && !error && reports.trends && (
        <>
          <section className="welcome-banner">
            <div className="welcome-copy">
              <span className="welcome-kicker">SHOP PULSE</span>
              <h2>Repair operations, in focus.</h2>
              <p>
                Track each job from customer intake to completion, with stock
                and billing in one workspace.
              </p>
            </div>
            <div className="api-status">
              <span className="api-status-dot" />
              <div>
                <strong>{reports.health?.status === "ok" ? "API online" : "API status unknown"}</strong>
                <span>Supabase-backed workspace</span>
              </div>
            </div>
            <div className="banner-decoration" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </section>

          <div className="metric-grid">
            {metrics.map((metric) => (
              <article className={`metric-card metric-${metric.tone}`} key={metric.label}>
                <div className="metric-label">{metric.label}</div>
                <div className="metric-value">{metric.value}</div>
                <div className="metric-note">{metric.note}</div>
              </article>
            ))}
          </div>

          <div className="content-grid dashboard-grid">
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
