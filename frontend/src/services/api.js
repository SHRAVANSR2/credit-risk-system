import axios from "axios";

const API = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:8000",
});

// ── Request interceptor — attach JWT token ────────────────────────────────────
API.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response interceptor — handle errors globally ────────────────────────────
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      // Network error — server unreachable
      return Promise.reject({
        response: {
          data: {
            detail: "Unable to reach the server. Please check your connection.",
          },
        },
      });
    }

    if (error.response.status === 401) {
      // Token expired or invalid — clear session and redirect to login.
      // Only show the session-expired banner if the user had an active session
      // (token in storage). On a cold load, AuthContext already cleared the
      // stale token, so we redirect to plain /login — no banner.
      const hadActiveSession = !!sessionStorage.getItem("token");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("username");
      sessionStorage.removeItem("role");
      window.location.href = hadActiveSession ? "/login?session=expired" : "/login";
      return Promise.reject(error);
    }

    if (error.response.status === 403) {
      return Promise.reject({
        response: {
          data: {
            detail: "You do not have permission to perform this action.",
          },
        },
      });
    }

    if (error.response.status === 500) {
      return Promise.reject({
        response: {
          data: {
            detail:
              error.response?.data?.detail ||
              "An internal server error occurred. Please try again.",
          },
        },
      });
    }

    return Promise.reject(error);
  }
);


// ── Auth ──────────────────────────────────────────────────────────────────────
export const signup = (data)  => API.post("/auth/signup", data);
export const login  = (data)  => API.post("/auth/login",  data);


// ── Predictions — Bank Employee ───────────────────────────────────────────────
export const predictIndividual = (data) => API.post("/predict-individual", data);
export const predictCorporate  = (data) => API.post("/predict-corporate",  data);


// ── History — role-filtered by backend, paginated ────────────────────────────
// Returns: { total, skip, limit, data: [...] }
export const getIndividualHistory = (skip = 0, limit = 20) =>
  API.get("/history/individual", { params: { skip, limit } });
export const getCorporateHistory  = (skip = 0, limit = 20) =>
  API.get("/history/corporate",  { params: { skip, limit } });


// ── Application detail — Loan Officer & Admin ─────────────────────────────────
export const getIndividualApplication = (id) => API.get(`/application/individual/${id}`);
export const getCorporateApplication  = (id) => API.get(`/application/corporate/${id}`);


// ── Decisions — Loan Officer ──────────────────────────────────────────────────

/** MANUAL_REVIEW → APPROVED or REJECTED with mandatory reason */
export const submitDecision = (data) => API.post("/decide", data);

/** Confirm an AUTO_APPROVE or AUTO_REJECT — officer agrees with AI */
export const confirmDecision = (type, id) =>
  API.post(`/confirm/${type}/${id}`);

/** Override an AUTO_APPROVE or AUTO_REJECT with mandatory reason */
export const overrideDecision = (type, id, data) =>
  API.post(`/override/${type}/${id}`, data);


// ── Explainability — Loan Officer & Admin ────────────────────────────────────

/** Returns JSON: SHAP contributions + Neo4j reasoning + Gemini report text */
export const getExplanation = (type, id) =>
  API.get(`/explain/${type}/${id}`);

/** Returns a PDF blob — use responseType blob in the call */
export const downloadExplanationPdf = (type, id) =>
  API.get(`/explain/${type}/${id}/pdf`, { responseType: "blob" });


// ── Admin — User Management ───────────────────────────────────────────────────
export const getUsers          = ()           => API.get(`/admin/users`);
export const updateUserRole    = (id, role)   => API.patch(`/admin/users/${id}/role`, { role });
export const deactivateUser    = (id)         => API.patch(`/admin/users/${id}/deactivate`);
export const activateUser      = (id)         => API.patch(`/admin/users/${id}/activate`);


export default API;