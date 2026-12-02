const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 10_000;
const AI_REQUEST_TIMEOUT_MS = 60_000;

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

async function request(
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
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      throw new Error(getErrorMessage(data, response.status));
    }

    return data;
  } catch (error) {
    if (timedOut) {
      throw new Error(
        `The TechCare API request timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortRequest);
  }
}

function encodeId(value) {
  return encodeURIComponent(value);
}

export const api = {
  getHealth: () => request("/health"),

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
  diagnoseDevice: (diagnosis) =>
    request("/ai/diagnose", {
      method: "POST",
      body: diagnosis,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),

  listInventory: () => request("/inventory"),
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
