import { CONFIG } from "./config.js";
import { UI_MESSAGES } from "./messages.js";

let sessionVersion = 0;
export function resetApiSession() { sessionVersion += 1; }

async function request(endpoint, options = {}) {
  const version = sessionVersion;
  const url = `${CONFIG.API_BASE_URL}${endpoint}`;
  const defaultHeaders = {
    Accept: "application/json",
  };

  let body = options.body;
  if (body && typeof body === "object") {
    defaultHeaders["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }

  const response = await fetch(url, {
    ...options,
    credentials: "include", // Required for HttpOnly session cookie
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    body,
  }).catch(() => { throw new Error(UI_MESSAGES.errors.network); });

  const contentType = response.headers.get("content-type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    try { data = await response.json(); }
    catch { throw new Error(UI_MESSAGES.errors.invalidResponse); }
  }

  if (version === sessionVersion) {
    document.dispatchEvent(new CustomEvent("api-response", {
      detail: { status: response.status, code: data?.error?.code, usage: data?.usage },
    }));
  }

  if (!response.ok) {
    const error = new Error(
      data?.error?.message || UI_MESSAGES.errors.httpStatus(response.status)
    );
    error.status = response.status;
    error.code = data?.error?.code || "REQUEST_FAILED";
    error.fields = data?.error?.fields || null;
    throw error;
  }

  return data;
}

export const api = {
  // Auth
  register: (credentials) =>
    request("/api/v1/auth/register", { method: "POST", body: credentials }),

  login: (credentials) =>
    request("/api/v1/auth/login", { method: "POST", body: credentials }),

  logout: () =>
    request("/api/v1/auth/logout", { method: "POST" }),

  getProfile: () =>
    request("/api/v1/users/me", { method: "GET" }),

  getUsage: () => request("/api/v1/usage/me"),
  getAnalyses: (page = 1, limit = 20) =>
    request(`/api/v1/analyses?page=${page}&limit=${limit}`),
  getAnalysis: (id) => request(`/api/v1/analyses/${encodeURIComponent(id)}`),
  updateAnalysis: (id, title) => request(`/api/v1/analyses/${encodeURIComponent(id)}`, {
    method: "PATCH", body: { title },
  }),
  deleteAnalysis: (id) => request(`/api/v1/analyses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getEndpointStats: (page = 1, limit = 10) =>
    request(`/api/v1/admin/stats/endpoints?page=${page}&limit=${limit}`),
  getUserConsumption: (page = 1, limit = 10) =>
    request(`/api/v1/admin/stats/users?page=${page}&limit=${limit}`),

  // Triage (Nicolas)
  analyzeEmail: (payload) =>
    request("/api/v1/triage", { method: "POST", body: payload }),

  // Admin (Shinyoung)
  getAdminUsers: (page = 1, limit = 10) =>
    request(`/api/v1/admin/users?page=${page}&limit=${limit}`, { method: "GET" }),
};
