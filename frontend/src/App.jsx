import { useState } from "react";
import DashboardPage from "./pages/DashboardPage.jsx";
import CustomersDevicesPage from "./pages/CustomersDevicesPage.jsx";
import RepairOrdersPage from "./pages/RepairOrdersPage.jsx";
import InventoryPage from "./pages/InventoryPage.jsx";
import InvoicesPage from "./pages/InvoicesPage.jsx";

const navigation = [
  { id: "dashboard", label: "Dashboard & reports", icon: "D" },
  { id: "customers", label: "Customers & devices", icon: "C" },
  { id: "repairs", label: "Repair orders", icon: "R" },
  { id: "inventory", label: "Inventory", icon: "I" },
  { id: "invoices", label: "Invoices", icon: "$" },
];

const pageComponents = {
  dashboard: DashboardPage,
  customers: CustomersDevicesPage,
  repairs: RepairOrdersPage,
  inventory: InventoryPage,
  invoices: InvoicesPage,
};

function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [notice, setNotice] = useState(null);
  const CurrentPage = pageComponents[activePage];
  const activeLabel = navigation.find((item) => item.id === activePage)?.label;

  function showNotice(message, tone = "success") {
    setNotice({ message, tone, id: Date.now() });
    window.setTimeout(() => setNotice(null), 4200);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#dashboard"
          onClick={(event) => {
            event.preventDefault();
            setActivePage("dashboard");
          }}
        >
          <span className="brand-mark">T</span>
          <span className="brand-copy">
            <strong>techcare</strong>
            <small>REPAIR OPERATIONS</small>
          </span>
        </a>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="main-navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              className={`nav-item ${activePage === item.id ? "is-active" : ""}`}
              key={item.id}
              onClick={() => setActivePage(item.id)}
              aria-current={activePage === item.id ? "page" : undefined}
              type="button"
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
              {activePage === item.id && <span className="active-indicator" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-mark">TC</div>
          <div>
            <strong>TechCare Shop</strong>
            <span>Management console</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{activeLabel}</strong>
          </div>
          <div className="topbar-right">
            <span className="environment-pill">
              <span className="environment-dot" />
              LIVE WORKSPACE
            </span>
            <span className="profile-avatar" aria-label="TechCare account">
              TC
            </span>
          </div>
        </header>

        <div className="page-container">
          <CurrentPage
            onNotice={showNotice}
            recentOrders={recentOrders}
            recentInvoices={recentInvoices}
            onOrderCreated={(order) =>
              setRecentOrders((current) => [
                order,
                ...current.filter((item) => item.order_id !== order.order_id),
              ])
            }
            onOrderCompleted={(orderId) =>
              setRecentOrders((current) =>
                current.map((item) =>
                  item.order_id === orderId
                    ? { ...item, repair_status: "completed" }
                    : item,
                ),
              )
            }
            onOrdersLoaded={setRecentOrders}
            onInvoiceCreated={(invoice) =>
              setRecentInvoices((current) => [
                invoice,
                ...current.filter(
                  (item) => item.invoice_id !== invoice.invoice_id,
                ),
              ])
            }
            onInvoicePaid={(invoiceId) =>
              setRecentInvoices((current) =>
                current.map((item) =>
                  item.invoice_id === invoiceId
                    ? { ...item, payment_status: "paid" }
                    : item,
                ),
              )
            }
            onInvoicesLoaded={setRecentInvoices}
          />
        </div>
      </main>

      {notice && (
        <div
          className={`toast toast-${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          <span className="toast-check">
            {notice.tone === "success" ? "✓" : "!"}
          </span>
          {notice.message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
            type="button"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
