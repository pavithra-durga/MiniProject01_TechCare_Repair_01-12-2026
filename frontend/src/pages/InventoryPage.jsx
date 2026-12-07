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
import DeviceThumbnail, { partCategory } from "../components/DeviceThumbnail.jsx";
import ContextStrip from "../components/ContextStrip.jsx";
import { formatCurrency, shortId } from "../utils/format.js";

const emptyItemForm = { product_name: "", price: "", quantity: "0" };

export default function InventoryPage({ onNotice, recentOrders, searchTerm, draft }) {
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
  const [drawer, setDrawer] = useState("");
  const [focusItem, setFocusItem] = useState(null);
  const [stockFilter, setStockFilter] = useState("All stock");
  const [category, setCategory] = useState("All categories");
  const [sort, setSort] = useState("Name");
  const [view, setView] = useState("Table");
  const [adjusting,setAdjusting] = useState(false);
  const stock = q => q === 0 ? "Out of stock" : q < 5 ? "Low stock" : "In stock";
  const visible = items.filter(i => (stockFilter === "All stock" || stock(i.quantity) === stockFilter)
    && (category === "All categories" || partCategory(i.product_name) === category)
    && [i.product_name,i.product_id,partCategory(i.product_name)].join(" ").toLowerCase().includes((searchTerm||"").toLowerCase()))
    .sort((a,b) => sort === "Name" ? a.product_name.localeCompare(b.product_name) : sort === "Unit price" ? b.price-a.price : a.quantity-b.quantity);
  function inspect(item) { setFocusItem(item); setDrawer("Item details"); }
  useEffect(() => {
    if (draft?.action === "open" && draft.kind === "part") {
      const row = items.find(item => item.product_id === draft.id);
      if (row) inspect(row);
    }
  }, [draft, items]);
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
      setDrawer("");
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

      <ContextStrip image="electronics-tools.webp" alt="Electronics repair tools on a workbench" title="Parts at the bench" description="Check stock and unit prices before assigning components to a repair." />
      {error && <ErrorState message={error} onRetry={loadInventory} />}

      <div className="command-strip"><div className="inline-stats"><strong>{items.length}</strong> items <strong>{items.filter(i=>i.quantity===0).length}</strong> out of stock <strong>{items.filter(i=>i.quantity>0 && i.quantity<5).length}</strong> low stock</div>
        <button className="button button-secondary" onClick={()=>setDrawer("Record usage")}>Record usage</button><button className="button button-primary" onClick={()=>setDrawer("Add part")}>+ Add part</button></div>
      {drawer && <Drawer title={drawer} onClose={()=>setDrawer("")}>
      {drawer==="Add part" && (<Panel title="Add an inventory item" subtitle="Create a part or product record.">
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
        </Panel>)}
      {drawer==="Record usage" && (<Panel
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
        </Panel>)}
      {drawer==="Item details" && focusItem && <form className="form-stack" onSubmit={async e=>{e.preventDefault();const next=Number(new FormData(e.currentTarget).get("quantity"));setAdjusting(true);
        try {await api.adjustStock(focusItem.product_id,focusItem.quantity,next);setDrawer("");await loadInventory();onNotice("Stock adjusted.");}
        catch(err){onNotice(err.message,"error");} finally{setAdjusting(false);}}}>
        <DeviceThumbnail kind="parts" name={focusItem.product_name}/><h3>{focusItem.product_name}</h3><p>{focusItem.product_id} · {formatCurrency(focusItem.price)} per unit</p>
        <Field label="Available quantity"><input className="form-input" name="quantity" type="number" min="0" step="1" required defaultValue={focusItem.quantity}/></Field>
        <button className="button button-primary" disabled={adjusting}>Save quantity</button></form>}</Drawer>}
      <div className="filters">{[[category,setCategory,["All categories",...new Set(items.map(i=>partCategory(i.product_name)))]],[stockFilter,setStockFilter,["All stock","In stock","Low stock","Out of stock"]],[sort,setSort,["Name","Quantity","Unit price"]],[view,setView,["Table","Grid"]]].map(([v,set,opts],i)=><select key={i} aria-label={["Category filter","Stock filter","Sort inventory","Inventory layout"][i]} value={v} onChange={e=>set(e.target.value)}>{opts.map(o=><option key={o}>{o}</option>)}</select>)}</div>
      <Panel
        title="Stock on hand"
        subtitle={loading ? "Loading inventory…" : `${items.length} stocked items`}
        className="panel-spaced"
      >
        {loading ? (
          <LoadingState label="Loading inventory…" />
        ) : (
          view==="Grid" && visible.length ? <div className="parts-grid">{visible.map(i=><button key={i.product_id} onClick={()=>inspect(i)}><DeviceThumbnail kind="parts" name={i.product_name}/><strong>{i.product_name}</strong><span>{formatCurrency(i.price)} · {i.quantity} available</span></button>)}</div> : <DataTable
            searchTerm={searchTerm}
            columns={[
              {
                key: "product_name",
                label: "Item",
                render: (row) => (
                  <span className="device-cell">
                    <DeviceThumbnail kind="parts" name={row.product_name} />
                    <button className="row-link" onClick={()=>inspect(row)}>{row.product_name}</button>
                  </span>
                ),
              },
              {key:"category",label:"Category",render:r=>partCategory(r.product_name)},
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
                  <StatusBadge value={stock(row.quantity)} />
                ),
              },
            ]}
            rows={visible}
            rowKey={(row) => row.product_id}
            emptyTitle="No inventory items"
            emptyMessage="New stock records will appear here."
          />
        )}
      </Panel>
    </>
  );
}
