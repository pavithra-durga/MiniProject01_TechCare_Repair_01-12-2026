import { useEffect, useState } from "react";
import DashboardPage from "./pages/DashboardPage.jsx";
import CustomersDevicesPage from "./pages/CustomersDevicesPage.jsx";
import RepairOrdersPage from "./pages/RepairOrdersPage.jsx";
import InventoryPage from "./pages/InventoryPage.jsx";
import InvoicesPage from "./pages/InvoicesPage.jsx";
import Icon from "./components/Icon.jsx";
import GlobalSearch from "./components/GlobalSearch.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import AssistantPage from "./pages/AssistantPage.jsx";
import PredictionPage from "./pages/PredictionPage.jsx";
import AnalyticsPage from "./pages/AnalyticsPage.jsx";
import { api } from "./api/client.js";
import {
  authConfigurationError,
  setRememberSession,
  supabase,
} from "./auth/supabase.js";

const authScreens = new Set([
  "login",
  "register",
  "forgot-password",
  "update-password",
  "verify-email",
  "access-pending",
]);

function getAuthScreenFromLocation() {
  const hashScreen = window.location.hash.replace(/^#\/?/, "");
  const screen =
    new URLSearchParams(window.location.search).get("auth") || hashScreen;
  return authScreens.has(screen) ? screen : null;
}

function getErrorMessage(error) {
  return error instanceof Error && error.message
    ? error.message
    : "The authentication request could not be completed.";
}

const navigation = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "customers", label: "Customers & devices", icon: "customers" },
  { id: "repairs", label: "Repair orders", icon: "repairs" },
  { id: "inventory", label: "Inventory", icon: "inventory" },
  { id: "invoices", label: "Invoices", icon: "invoices" },
  { id: "assistant", label: "AI Repair Assistant", icon: "assistant" },
  { id: "prediction", label: "Smart Repair Prediction", icon: "prediction" },
  { id: "analytics", label: "ML Analytics", icon: "analytics" },
];

const pageComponents = {
  dashboard: DashboardPage,
  customers: CustomersDevicesPage,
  repairs: RepairOrdersPage,
  inventory: InventoryPage,
  invoices: InvoicesPage,
  assistant: AssistantPage,
  prediction: PredictionPage,
  analytics: AnalyticsPage,
};

function App() {
  const [authScreen, setAuthScreen] = useState(getAuthScreenFromLocation);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(authConfigurationError);
  const [activePage, setActivePage] = useState("dashboard");
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [notice, setNotice] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("techcare.theme") || "light");
  const [draft, setDraft] = useState(null);
  const [pageAction, setPageAction] = useState("");
  const [apiStatus, setApiStatus] = useState("checking");
  useEffect(() => {
    let active = true;
    async function checkApi() {
      try {
        await api.getHealth();
        if (active) setApiStatus("online");
      } catch {
        if (active) setApiStatus("offline");
      }
    }
    void checkApi();
    const timer = window.setInterval(checkApi, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("techcare.theme", theme);
  }, [theme]);
  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setGlobalSearchOpen(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const CurrentPage = pageComponents[activePage];
  const activeLabel = navigation.find((item) => item.id === activePage)?.label;
  const authUser = session?.user;
  const emailVerified = Boolean(
    authUser?.email_confirmed_at || authUser?.confirmed_at,
  );
  const workspaceRole = authUser?.app_metadata?.techcare_role;
  const hasWorkspaceRole = ["owner", "staff"].includes(workspaceRole);
  const profileName =
    authUser?.user_metadata?.full_name ||
    authUser?.user_metadata?.name ||
    authUser?.email ||
    "TechCare user";

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(error.message);
          setSession(null);
        } else {
          setSession(data.session);
        }
        setAuthLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setAuthError(getErrorMessage(error));
        setSession(null);
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthError("");
      setAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    function syncAuthScreen() {
      setAuthScreen(getAuthScreenFromLocation());
    }

    window.addEventListener("popstate", syncAuthScreen);
    window.addEventListener("hashchange", syncAuthScreen);
    return () => {
      window.removeEventListener("popstate", syncAuthScreen);
      window.removeEventListener("hashchange", syncAuthScreen);
    };
  }, []);

  function navigateAuth(screen, replace = false) {
    const url = new URL(window.location.href);
    url.searchParams.set("auth", screen);
    url.hash = "";
    const location = `${url.pathname}${url.search}`;
    if (replace) {
      window.history.replaceState(null, "", location);
    } else {
      window.history.pushState(null, "", location);
    }
    setAuthScreen(screen);
  }

  function navigateDashboard() {
    const url = new URL(window.location.href);
    for (const key of ["auth", "code", "type", "error", "error_code", "error_description"]) {
      url.searchParams.delete(key);
    }
    url.hash = "";
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    setAuthScreen(null);
  }

  useEffect(() => {
    if (authLoading) return;

    if (!supabase) {
      if (!authScreen) navigateAuth("login", true);
      return;
    }

    if (!session) {
      if (
        !authScreen ||
        authScreen === "update-password" ||
        authScreen === "access-pending"
      ) {
        navigateAuth("login", true);
      }
      return;
    }

    if (authScreen === "update-password") return;

    if (!emailVerified) {
      if (authScreen !== "verify-email") navigateAuth("verify-email", true);
      return;
    }

    if (!hasWorkspaceRole) {
      if (authScreen !== "access-pending") {
        navigateAuth("access-pending", true);
      }
      return;
    }

    if (authScreen && authScreen !== "update-password") {
      navigateDashboard();
    }
  }, [authLoading, authError, authScreen, emailVerified, hasWorkspaceRole, session]);

  function authRedirectUrl(screen) {
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set("auth", screen);
    return url.toString();
  }

  async function signIn({ email, password, rememberMe }) {
    if (!supabase) throw new Error(authConfigurationError);
    const { error: clearSessionError } = await supabase.auth.signOut({
      scope: "local",
    });
    if (clearSessionError) throw clearSessionError;
    setRememberSession(rememberMe);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.code === "email_not_confirmed") {
      return { nextScreen: "verify-email", message: "Confirm your email before signing in. You can resend the confirmation below." };
    }
    if (error) throw error;
    setActivePage("dashboard");
  }

  async function register({ name, email, password }) {
    if (!supabase) throw new Error(authConfigurationError);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: authRedirectUrl("login"),
      },
    });
    if (error) throw error;
    return data.session
      ? { message: "Account created. Your workspace access is being checked." }
      : {
          message: "Check your inbox for the email verification link.",
          nextScreen: "verify-email",
        };
  }

  async function resendVerification({ email }) {
    if (!supabase) throw new Error(authConfigurationError);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: authRedirectUrl("login") },
    });
    if (error) throw error;
    return {
      message: "If the account is eligible, a verification email has been sent.",
    };
  }

  async function requestPasswordReset({ email }) {
    if (!supabase) throw new Error(authConfigurationError);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: authRedirectUrl("update-password"),
    });
    if (error) throw error;
    return {
      message: "If an account exists for that address, a reset email will be sent.",
    };
  }

  async function updatePassword({ password }) {
    if (!supabase) throw new Error(authConfigurationError);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  }

  async function signOut() {
    if (!supabase) throw new Error(authConfigurationError);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  }

  function handleSignOut() {
    void signOut().catch((error) => showNotice(getErrorMessage(error), "error"));
  }

  function showNotice(message, tone = "success") {
    setNotice({ message, tone, id: Date.now() });
    window.setTimeout(() => setNotice(null), 4200);
  }

  function toggleNavigation() {
    if (window.matchMedia("(max-width: 860px)").matches) {
      setMobileNavOpen((current) => !current);
      return;
    }
    setSidebarCollapsed((current) => !current);
  }

  function selectPage(pageId, action = "") {
    setDraft(typeof action === "object" ? action : null);
    setPageAction(typeof action === "object" ? action.action : action);
    setActivePage(pageId);
    setSearchTerm("");
    setMobileNavOpen(false);
  }

  if (authLoading) {
    return (
      <main className="auth-loading-screen" role="status">
        <span className="auth-spinner" aria-hidden="true" />
        Checking your secure session…
      </main>
    );
  }

  let visibleAuthScreen = authScreen;
  if (!supabase) {
    visibleAuthScreen ||= "login";
  } else if (!session) {
    if (!["login", "register", "forgot-password", "verify-email"].includes(authScreen)) {
      visibleAuthScreen = "login";
    }
  } else if (authScreen === "update-password") {
    visibleAuthScreen = "update-password";
  } else if (!emailVerified) {
    visibleAuthScreen = "verify-email";
  } else if (!hasWorkspaceRole) {
    visibleAuthScreen = "access-pending";
  } else if (authScreen && authScreen !== "update-password") {
    visibleAuthScreen = null;
  }

  if (visibleAuthScreen) {
    return (
      <AuthPage
        screen={visibleAuthScreen}
        onNavigate={navigateAuth}
        onSignIn={supabase ? signIn : undefined}
        onRegister={supabase ? register : undefined}
        onRequestPasswordReset={supabase ? requestPasswordReset : undefined}
        onUpdatePassword={supabase ? updatePassword : undefined}
        onResendVerification={supabase ? resendVerification : undefined}
        onPasswordUpdated={navigateDashboard}
        onSignOut={supabase ? signOut : undefined}
        configurationError={
          authConfigurationError ||
          (authError && !session ? `Could not restore the Supabase session: ${authError}` : "")
        }
        initialEmail={authUser?.email || ""}
      />
    );
  }

  return (
    <div
      className={[
        "app-shell",
        sidebarCollapsed ? "sidebar-collapsed" : "",
        mobileNavOpen ? "mobile-menu-open" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <aside className="sidebar" aria-label="Workspace navigation">
        <a
          className="brand"
          href="#dashboard"
          onClick={(event) => {
            event.preventDefault();
            selectPage("dashboard");
          }}
        >
          <span className="brand-mark">
            <Icon name="repair" size={23} strokeWidth={2} />
          </span>
          <span className="brand-copy">
            <strong>techcare</strong>
            <small>REPAIR WORKSPACE</small>
          </span>
        </a>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="main-navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              className={`nav-item ${activePage === item.id ? "is-active" : ""}`}
              key={item.id}
              onClick={() => selectPage(item.id)}
              aria-current={activePage === item.id ? "page" : undefined}
              title={sidebarCollapsed ? item.label : undefined}
              type="button"
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon name={item.icon} size={19} />
              </span>
              <span className="nav-label">{item.label}</span>
              {activePage === item.id && <span className="active-indicator" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-mark">TC</div>
          <div className="sidebar-footer-copy">
            <strong>TechCare Shop</strong>
            <span>Workshop workspace</span>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-nav-backdrop"
          onClick={() => setMobileNavOpen(false)}
          type="button"
        />
      )}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              aria-expanded={
                window.matchMedia("(max-width: 860px)").matches
                  ? mobileNavOpen
                  : !sidebarCollapsed
              }
              aria-label="Toggle navigation"
              className="icon-button sidebar-toggle"
              onClick={toggleNavigation}
              type="button"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="breadcrumb" aria-label="Breadcrumb">
              <span>Workspace</span>
              <span className="breadcrumb-divider">/</span>
              <strong>{activeLabel}</strong>
            </div>
          </div>
          {!["assistant", "prediction", "analytics"].includes(activePage) && <label className="topbar-search">
            <Icon name="search" size={18} />
            <input
              aria-label="Search records on this page"
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search records on this page"
              type="search"
              value={searchTerm}
            />
            <kbd>/</kbd>
          </label>}
          <div className="topbar-right">
            <button className="global-search-trigger" type="button" onClick={() => setGlobalSearchOpen(true)}><Icon name="search" size={17} /> Search all <kbd>Ctrl K</kbd></button>
            <span className={`api-indicator api-${apiStatus}`} role="status">API {apiStatus === "checking" ? "checking" : apiStatus}</span>
            <button className="theme-switch" aria-label="Toggle dark theme" aria-pressed={theme === "dark"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "☀ Light" : "☾ Dark"}</button>
            <details className="account-menu"><summary><span className="profile-avatar">{profileName.slice(0,1).toUpperCase()}</span><span>{profileName}</span>⌄</summary>
              <div><strong>{profileName}</strong><small>{workspaceRole} · TechCare workspace</small><button className="button button-secondary" onClick={handleSignOut}>Sign out</button></div>
            </details>
          </div>
        </header>
        {globalSearchOpen && <GlobalSearch onClose={() => setGlobalSearchOpen(false)} onOpen={row => { selectPage(row.page, { action: "open", kind: row.kind, id: row.id }); setGlobalSearchOpen(false); }} />}

        <div className="page-container">
          <CurrentPage
            onNavigate={selectPage}
            draft={draft}
            initialAction={pageAction}
            onEstimate={values => { selectPage("prediction"); setDraft(values); }}
            onNotice={showNotice}
            searchTerm={searchTerm}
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
