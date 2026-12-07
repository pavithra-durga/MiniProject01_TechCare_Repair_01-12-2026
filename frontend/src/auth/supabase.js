import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || "";
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || "";
const configIssues = [];
const storageModeKey = "techcare.auth.storage-mode";

if (!supabaseUrl) {
  configIssues.push("VITE_SUPABASE_URL");
} else {
  try {
    const parsedUrl = new URL(supabaseUrl);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      configIssues.push("VITE_SUPABASE_URL must use HTTP or HTTPS");
    }
  } catch {
    configIssues.push("VITE_SUPABASE_URL must be a valid URL");
  }
}

function getLegacyJwtRole(key) {
  const payload = key.split(".")[1];
  if (!payload) return "";

  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    return JSON.parse(atob(padded)).role || "";
  } catch {
    return "";
  }
}

if (!publicKey) {
  configIssues.push("VITE_SUPABASE_ANON_KEY");
} else if (publicKey.startsWith("sb_secret_") || getLegacyJwtRole(publicKey) === "service_role") {
  configIssues.push(
    "VITE_SUPABASE_ANON_KEY must not contain a service-role or secret key",
  );
} else if (
  !publicKey.startsWith("sb_publishable_") &&
  getLegacyJwtRole(publicKey) !== "anon"
) {
  configIssues.push(
    "VITE_SUPABASE_ANON_KEY must be a Supabase publishable key or legacy anon key",
  );
}

export const authConfigurationError = configIssues.length
  ? `Supabase Authentication is not configured: ${configIssues.join("; ")}.`
  : "";

function getSessionStorage() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(storageModeKey) === "session"
    ? window.sessionStorage
    : window.localStorage;
}

function getStorageForKey(key) {
  if (typeof window === "undefined") return null;
  // Email links can open in another tab, so PKCE verifiers must be shared.
  return key.endsWith("-code-verifier") ? window.localStorage : getSessionStorage();
}

const authStorage = {
  getItem(key) {
    return getStorageForKey(key)?.getItem(key) ?? null;
  },
  setItem(key, value) {
    getStorageForKey(key)?.setItem(key, value);
  },
  removeItem(key) {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};

export const supabase = authConfigurationError
  ? null
  : createClient(supabaseUrl, publicKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
        persistSession: true,
        storage: authStorage,
      },
    });

export function setRememberSession(rememberMe) {
  if (typeof window === "undefined") return;
  if (rememberMe) {
    window.localStorage.removeItem(storageModeKey);
  } else {
    window.localStorage.setItem(storageModeKey, "session");
  }
}
