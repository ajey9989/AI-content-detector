import axios from "axios";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOKEN_KEY = "veritas_token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const http = axios.create({ baseURL: API_BASE, timeout: 60000 });

http.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

http.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && tokenStore.get() && !err.config?.url?.startsWith("/auth/")) onUnauthorized();
    return Promise.reject(err);
  }
);

/** Human-readable message from any API/axios error (handles FastAPI validation arrays). */
export function errMsg(err) {
  if (!err.response) return err.code === "ECONNABORTED" ? "The request timed out." : "Cannot reach the server. Is the backend running?";
  const d = err.response.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => `${(x.loc || []).slice(1).join(".")}: ${x.msg}`.replace(/^: /, "")).join("; ");
  return `Request failed (${err.response.status}).`;
}

export const api = {
  health: () => http.get("/health").then((r) => r.data),
  register: (b) => http.post("/auth/register", b).then((r) => r.data),
  login: (b) => http.post("/auth/login", b).then((r) => r.data),
  forgot: (b) => http.post("/auth/forgot-password", b).then((r) => r.data),
  reset: (b) => http.post("/auth/reset-password", b).then((r) => r.data),
  me: () => http.get("/users/me").then((r) => r.data),
  updateProfile: (b) => http.patch("/users/me", b).then((r) => r.data),
  changePassword: (b) => http.post("/users/me/password", b).then((r) => r.data),
  updateSettings: (b) => http.put("/users/me/settings", b).then((r) => r.data),
  deleteAllData: () => http.delete("/users/me/data").then((r) => r.data),
  deleteAccount: (password) => http.delete("/users/me", { data: { password } }).then((r) => r.data),
  createAnalysis: (b) => http.post("/analyses", b).then((r) => r.data),
  getAnalysis: (id) => http.get(`/analyses/${id}`).then((r) => r.data),
  listAnalyses: (params) => http.get("/analyses", { params }).then((r) => r.data),
  deleteAnalysis: (id) => http.delete(`/analyses/${id}`).then((r) => r.data),
  extract: (file, onProgress) => {
    const fd = new FormData();
    fd.append("file", file);
    return http.post("/analyses/extract", fd, { onUploadProgress: (e) => e.total && onProgress?.(e.loaded / e.total) }).then((r) => r.data);
  },
  overview: (days) => http.get("/stats/overview", { params: { days } }).then((r) => r.data),
  analytics: (params) => http.get("/stats/analytics", { params }).then((r) => r.data),
  reportBlob: (id) => http.get(`/analyses/${id}/report.pdf`, { responseType: "blob" }).then((r) => r.data),
};

export async function downloadReport(id) {
  const blob = await api.reportBlob(id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `veritas-report-${id.slice(0, 8)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
