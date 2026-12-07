import { supabase } from "../auth/supabase.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");
// Render Free services can need about a minute to wake after an idle period.
const REQUEST_TIMEOUT_MS = 75_000;
const AI_REQUEST_TIMEOUT_MS = 170_000;

function formatValidationErrors(details) {
  if (!Array.isArray(details)) {
    return "";
  }

  return details
    .map((detail) => {
      const location = detail?.location || detail?.loc;
      const message = detail?.message || detail?.msg;
      const field = Array.isArray(location)
        ? location
            .filter(
              (part) =>
                typeof part !== "number" &&
                !["body", "query", "path"].includes(part),
            )
            .map((part) => String(part).replaceAll("_", " "))
            .join(".")
        : "";
      return field ? `${field}: ${message}` : message;
    })
    .filter(Boolean)
    .join(" ");
}

function getErrorMessage(data, status) {
  const validationMessage =
    formatValidationErrors(data?.error?.details) ||
    formatValidationErrors(data?.detail);
  const detail = typeof data?.detail === "string" ? data.detail : "";
  return (
    validationMessage ||
    data?.error?.message ||
    detail ||
    data?.message ||
    `Request failed with status ${status}.`
  );
}

async function requestOnce(
  path,
  { method = "GET", body, signal, timeoutMs = REQUEST_TIMEOUT_MS } = {},
) {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortRequest = () => controller.abort();

  if (signal) {
    if (signal.aborted) {
      abortRequest();
    } else {
      signal.addEventListener("abort", abortRequest, { once: true });
    }
  }

  try {
    const headers = new Headers();
    if (body !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    if (supabase) {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        throw new Error("Could not retrieve the Supabase session.");
      }
      if (data.session?.access_token) {
        headers.set("Authorization", `Bearer ${data.session.access_token}`);
      }
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const message = response.status === 401
        ? "Your session has expired. Sign out and sign in again."
        : getErrorMessage(data, response.status);
      const error = new Error(message);
      error.code = data?.error?.code;
      error.status = response.status;
      throw error;
    }

    return data;
  } catch (error) {
    if (timedOut) {
      throw new Error(
        `The TechCare API request timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
      );
    }
    if (error instanceof TypeError) {
      const networkError = new Error("Could not reach the TechCare API. Check your connection and try again.");
      networkError.code = "network_error";
      throw networkError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortRequest);
  }
}

async function request(path, options = {}) {
  const method = options.method || "GET";
  const maxAttempts = method === "GET" && path !== "/status" ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await requestOnce(path, options);
    } catch (error) {
      const transient = [502, 503, 504].includes(error.status) || error.code === "network_error";
      if (!transient || attempt + 1 === maxAttempts || options.signal?.aborted) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
}

function encodeId(value) {
  return encodeURIComponent(value);
}

export const api = {
  mlMetadata: (signal) => request("/ml/metadata", { signal }),
  mlMetrics: (signal) => request("/ml/metrics", { signal }),
  predictRepair: (body) => request("/ml/predict", { method: "POST", body }),
  getHealth: () => request("/status"),

  listCustomers: () => request("/customers"),
  createCustomer: (customer) =>
    request("/customers", { method: "POST", body: customer }),

  listDevices: (customerId) => {
    const query = customerId
      ? `?customer_id=${encodeId(customerId)}`
      : "";
    return request(`/devices${query}`);
  },
  registerDevice: (device) =>
    request("/devices", { method: "POST", body: device }),

  listRepairOrders: () => request("/repair-orders"),
  createRepairOrder: (repairOrder) =>
    request("/repair-orders", { method: "POST", body: repairOrder }),
  completeRepairOrder: (orderId) =>
    request(`/repair-orders/${encodeId(orderId)}/complete`, {
      method: "POST",
    }),
  updateRepairStatus: (orderId, status) =>
    request(`/repair-orders/${encodeId(orderId)}/status`, {
      method: "PATCH", body: { status },
    }),
  diagnoseDevice: (diagnosis) =>
    request("/ai/diagnose", {
      method: "POST",
      body: diagnosis,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),

  listInventory: () => request("/inventory"),
  adjustStock: (id, previous, quantity) => request(`/inventory/${encodeId(id)}`, {method:"PATCH",body:{previous_quantity:previous,quantity}}),
  invoiceParts: id => request(`/invoices/${encodeId(id)}/parts`),
  addInventoryItem: (item) =>
    request("/inventory", { method: "POST", body: item }),
  recordSparePartUsed: (partUsage) =>
    request("/repair-order-parts", { method: "POST", body: partUsage }),

  generateInvoice: (invoice) =>
    request("/invoices", { method: "POST", body: invoice }),
  listInvoices: () => request("/invoices"),
  markInvoicePaid: (invoiceId) =>
    request(`/invoices/${encodeId(invoiceId)}/pay`, { method: "POST" }),

  getRepairTrends: () => request("/reports/repair-trends"),
  getInventoryUsage: () => request("/reports/inventory-usage"),
  getRevenue: () => request("/reports/revenue"),
};

export { API_BASE_URL };
