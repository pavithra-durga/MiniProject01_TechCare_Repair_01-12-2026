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
import { formatCurrency, shortId } from "../utils/format.js";

const emptyItemForm = { product_name: "", price: "", quantity: "0" };

export default function InventoryPage({ onNotice, recentOrders }) {
  const [items, setItems] = useState([]);
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [productId, setProductId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [quantityUsed, setQuantityUsed] = useState("1");
  const [usageResult, setUsageResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingItem, setSavingItem] = useState(false);
  const [recordingUsage, setRecordingUsage] = useState(false);
  const [error, setError] = useState("");
  const availableItems = items.filter((item) => item.quantity > 0);
  const selectedItem = items.find((item) => item.product_id === productId);

  async function loadInventory() {
    setLoading(true);
    setError("");
    try {
      const result = await api.listInventory();
      setItems(result.items);
      setProductId((current) =>
        result.items.some(
          (item) => item.product_id === current && item.quantity > 0,
        )
          ? current
          : result.items.find((item) => item.quantity > 0)?.product_id || "",
      );
      return null;
    } catch (loadError) {
      setError(loadError.message);
      return loadError;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInventory();
  }, []);

  async function handleAddItem(event) {
    event.preventDefault();
    setSavingItem(true);
    try {
      const item = await api.addInventoryItem({
        product_name: itemForm.product_name,
        price: Number(itemForm.price),
        quantity: Number(itemForm.quantity),
      });
      setItems((current) => [item, ...current]);
      setProductId(item.product_id);
      setItemForm(emptyItemForm);
      const refreshError = await loadInventory();
      onNotice(
        refreshError
          ? `Inventory item added, but refreshing stock failed: ${refreshError.message}`
          : "Inventory item added.",
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleRecordUsage(event) {
    event.preventDefault();
    setRecordingUsage(true);
    setUsageResult(null);
    try {
      const result = await api.recordSparePartUsed({
        order_id: orderId.trim(),
        product_id: productId,
        quantity_used: Number(quantityUsed),
      });
      setItems((current) =>
        current.map((item) =>
          item.product_id === productId
            ? { ...item, quantity: result.remaining_stock }
            : item,
        ),
      );
      setUsageResult(result);
      const refreshError = await loadInventory();
      onNotice(
        refreshError
          ? `Part usage recorded, but refreshing stock failed: ${refreshError.message}`
          : result.low_stock_alert
            ? `Part usage recorded. Low stock: ${result.remaining_stock} remaining.`
            : "Part usage recorded and stock updated.",
        refreshError ? "error" : "success",
      );
    } catch (submitError) {
      onNotice(submitError.message, "error");
    } finally {
      setRecordingUsage(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="PARTS & STOCK"
        title="Inventory"
        description="Keep stock levels current as parts move into repair jobs."
        action={
          <button
            className="button button-secondary"
            disabled={loading}
            onClick={loadInventory}
            type="button"
          >
            <span aria-hidden="true">↻</span> Refresh stock
          </button>
        }
      />

      {error && <ErrorState message={error} onRetry={loadInventory} />}

      <div className="content-grid form-grid">
        <Panel title="Add an inventory item" subtitle="Create a part or product record.">
          <form className="form-stack" onSubmit={handleAddItem}>
            <Field label="Product name">
              <input
                className="form-input"
                onChange={(event) =>
                  setItemForm({ ...itemForm, product_name: event.target.value })
                }
                placeholder="e.g. OLED display panel"
                required
                value={itemForm.product_name}
              />
            </Field>
            <div className="field-row">
              <Field label="Unit price">
                <input
                  className="form-input"
                  min="0"
                  onChange={(event) =>
                    setItemForm({ ...itemForm, price: event.target.value })
                  }
                  placeholder="0.00"
                  required
                  step="0.01"
                  type="number"
                  value={itemForm.price}
                />
              </Field>
              <Field label="Starting quantity">
                <input
                  className="form-input"
                  min="0"
                  onChange={(event) =>
                    setItemForm({ ...itemForm, quantity: event.target.value })
                  }
                  required
                  step="1"
                  type="number"
                  value={itemForm.quantity}
                />
              </Field>
            </div>
            <button className="button button-primary" disabled={savingItem} type="submit">
              {savingItem ? "Adding item…" : "Add item"}
            </button>
          </form>
        </Panel>

        <Panel
          title="Record a part used"
          subtitle="Deduct stock and attach a part to a repair order."
        >
          {loading ? (
            <LoadingState label="Loading stock…" />
          ) : availableItems.length === 0 ? (
            <EmptyState title="No stock available">
              Add inventory with available quantity before recording parts used.
            </EmptyState>
          ) : (
            <form className="form-stack" onSubmit={handleRecordUsage}>
              <Field label="Repair order ID">
                <input
                  className="form-input"
                  list="inventory-order-options"
                  onChange={(event) => setOrderId(event.target.value)}
                  placeholder="Paste or select a recent order ID"
                  required
                  value={orderId}
                />
                <datalist id="inventory-order-options">
                  {recentOrders.map((order) => (
                    <option key={order.order_id} value={order.order_id}>
                      {order.assigned_technician} · {order.repair_status}
                    </option>
                  ))}
                </datalist>
              </Field>
              <Field label="Inventory item">
                <select
                  className="form-input"
                  onChange={(event) => setProductId(event.target.value)}
                  required
                  value={productId}
                >
                  {availableItems.map((item) => (
                    <option key={item.product_id} value={item.product_id}>
                      {item.product_name} · {item.quantity} in stock
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity used">
                <input
                  className="form-input"
                  max={selectedItem?.quantity}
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
                disabled={recordingUsage}
                type="submit"
              >
                {recordingUsage ? "Recording usage…" : "Record part usage"}
              </button>
              {usageResult && (
                <div
                  className={`inline-result ${
                    usageResult.low_stock_alert ? "inline-result-warning" : ""
                  }`}
                  role="status"
                >
                  <strong>
                    {usageResult.low_stock_alert ? "Low stock alert" : "Stock updated"}
                  </strong>
                  <span>{usageResult.remaining_stock} units remaining</span>
                </div>
              )}
            </form>
          )}
        </Panel>
      </div>

      <Panel
        title="Stock on hand"
        subtitle={loading ? "Loading inventory…" : `${items.length} stocked items`}
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading inventory…" />
        ) : (
          <DataTable
            columns={[
              { key: "product_name", label: "Item" },
              {
                key: "product_id",
                label: "Product ID",
                render: (row) => (
                  <span className="id-value" title={row.product_id}>
                    {shortId(row.product_id)}
                  </span>
                ),
              },
              {
                key: "quantity",
                label: "Quantity",
                render: (row) => (
                  <span className={row.quantity < 5 ? "quantity-low" : ""}>
                    {row.quantity}
                  </span>
                ),
              },
              {
                key: "price",
                label: "Unit price",
                render: (row) => formatCurrency(row.price),
              },
              {
                key: "stock_status",
                label: "Stock status",
                render: (row) => (
                  <StatusBadge value={row.quantity < 5 ? "low stock" : "in stock"} />
                ),
              },
            ]}
            rows={items}
            rowKey={(row) => row.product_id}
            emptyTitle="No inventory items"
            emptyMessage="New stock records will appear here."
          />
        )}
      </Panel>
    </>
  );
}
