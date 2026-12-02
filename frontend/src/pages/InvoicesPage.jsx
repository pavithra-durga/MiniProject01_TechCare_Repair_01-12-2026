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
import { formatCurrency, formatDate, shortId } from "../utils/format.js";

export default function InvoicesPage({
  onNotice,
  onInvoiceCreated,
  onInvoicePaid,
  onInvoicesLoaded,
}) {
  const [orders, setOrders] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [orderId, setOrderId] = useState("");
  const [laborCharge, setLaborCharge] = useState("800");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [paying, setPaying] = useState("");
  const [error, setError] = useState("");
  const completedOrders = orders.filter(
    (order) => order.repair_status === "completed",
  );

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const [orderResult, invoiceResult] = await Promise.all([
        api.listRepairOrders(),
        api.listInvoices(),
      ]);
      setOrders(orderResult.orders);
      setInvoices(invoiceResult.invoices);
      setOrderId((current) =>
        orderResult.orders.some(
          (order) =>
            order.order_id === current && order.repair_status === "completed",
        )
          ? current
          : orderResult.orders.find(
              (order) => order.repair_status === "completed",
            )?.order_id || "",
      );
      onInvoicesLoaded(invoiceResult.invoices);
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

  async function handleGenerate(event) {
    event.preventDefault();
    setGenerating(true);
    try {
      const invoice = await api.generateInvoice({
        order_id: orderId,
        labor_charge: Number(laborCharge),
      });
      onInvoiceCreated(invoice);
      setLaborCharge("800");
      const refreshError = await loadData();
      onNotice(
        refreshError
          ? `Invoice generated, but refreshing records failed: ${refreshError.message}`
          : `Invoice ${shortId(invoice.invoice_id)} generated for ${formatCurrency(invoice.amount)}.`,
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setGenerating(false);
    }
  }

  async function handlePay(invoiceId) {
    setPaying(invoiceId);
    try {
      const invoice = await api.markInvoicePaid(invoiceId);
      onInvoicePaid(invoice.invoice_id);
      const refreshError = await loadData();
      onNotice(
        refreshError
          ? `Invoice marked paid, but refreshing records failed: ${refreshError.message}`
          : `Invoice ${shortId(invoice.invoice_id)} marked paid.`,
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setPaying("");
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="BILLING"
        title="Invoices"
        description="Generate repair invoices, review totals, and record payments."
        action={
          <button
            className="button button-secondary"
            disabled={loading}
            onClick={loadData}
            type="button"
          >
            <span aria-hidden="true">↻</span> Refresh invoices
          </button>
        }
      />

      {error && <ErrorState message={error} onRetry={loadData} />}

      <div className="content-grid form-grid">
        <Panel
          title="Generate an invoice"
          subtitle="Parts are calculated from the selected repair order."
        >
          {loading ? (
            <LoadingState label="Loading repair orders…" />
          ) : completedOrders.length === 0 ? (
            <EmptyState title="No completed repair orders">
              Complete a repair order before generating an invoice.
            </EmptyState>
          ) : (
            <form className="form-stack" onSubmit={handleGenerate}>
              <Field label="Repair order">
                <select
                  className="form-input"
                  onChange={(event) => setOrderId(event.target.value)}
                  required
                  value={orderId}
                >
                  {completedOrders.map((order) => (
                    <option key={order.order_id} value={order.order_id}>
                      {shortId(order.order_id)} · {order.assigned_technician} ·{" "}
                      {order.repair_status}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Labor charge">
                <input
                  className="form-input"
                  min="0"
                  onChange={(event) => setLaborCharge(event.target.value)}
                  required
                  step="0.01"
                  type="number"
                  value={laborCharge}
                />
              </Field>
              <button
                className="button button-primary"
                disabled={generating || loading}
                type="submit"
              >
                {generating ? "Generating invoice…" : "Generate invoice"}
              </button>
            </form>
          )}
        </Panel>
      </div>

      <Panel
        title="Invoice register"
        subtitle={`${invoices.length} invoices from the live API`}
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading invoices…" />
        ) : (
          <DataTable
            columns={[
              {
                key: "invoice_id",
                label: "Invoice",
                render: (invoice) => (
                  <span className="id-value" title={invoice.invoice_id}>
                    {shortId(invoice.invoice_id)}
                  </span>
                ),
              },
              {
                key: "order_id",
                label: "Repair order",
                render: (invoice) => shortId(invoice.order_id),
              },
              {
                key: "amount",
                label: "Total",
                render: (invoice) => formatCurrency(invoice.amount),
              },
              {
                key: "payment_status",
                label: "Status",
                render: (invoice) => <StatusBadge value={invoice.payment_status} />,
              },
              {
                key: "issued_at",
                label: "Issued",
                render: (invoice) => formatDate(invoice.issued_at),
              },
              {
                key: "actions",
                label: "Actions",
                render: (invoice) =>
                  invoice.payment_status === "unpaid" ? (
                    <button
                      className="button button-quiet button-small"
                      disabled={Boolean(paying) || loading}
                      onClick={() => handlePay(invoice.invoice_id)}
                      type="button"
                    >
                      {paying === invoice.invoice_id ? "Updating…" : "Mark paid"}
                    </button>
                  ) : (
                    "—"
                  ),
              },
            ]}
            rows={invoices}
            rowKey={(invoice) => invoice.invoice_id}
            emptyTitle="No invoices yet"
            emptyMessage="Generate an invoice above to see its total and payment status."
          />
        )}
      </Panel>
    </>
  );
}
