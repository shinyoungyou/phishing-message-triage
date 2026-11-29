import { api, resetApiSession } from "./api.js";
import { createMilestoneViews } from "./milestone2.js";
import { CONFIG } from "./config.js";
import { UI_MESSAGES } from "./messages.js";

// Application State
const state = {
  user: null,
  activeTab: "triage", // "triage" | "admin" | "auth"
  authMode: "login", // "login" | "register"
  adminPage: 1,
  adminLimit: 10,
  adminTotal: 0,
  sessionVersion: 0,
  adminRequest: 0,
};

// DOM Elements
const elements = {
  // Navigation & User Info
  navUserBadge: document.getElementById("nav-user-badge"),
  navUserEmail: document.getElementById("nav-user-email"),
  navUserRole: document.getElementById("nav-user-role"),
  navTriageBtn: document.getElementById("nav-triage-btn"),
  navAdminBtn: document.getElementById("nav-admin-btn"),
  navAuthBtn: document.getElementById("nav-auth-btn"),
  navLogoutBtn: document.getElementById("nav-logout-btn"),
  apiStatusBadge: document.getElementById("api-status-badge"),

  // Views
  viewLoading: document.getElementById("view-loading"),
  viewAuth: document.getElementById("view-auth"),
  viewTriage: document.getElementById("view-triage"),
  viewAdmin: document.getElementById("view-admin"),

  // Auth Elements
  authTabLogin: document.getElementById("auth-tab-login"),
  authTabRegister: document.getElementById("auth-tab-register"),
  authForm: document.getElementById("auth-form"),
  authEmail: document.getElementById("auth-email"),
  authPassword: document.getElementById("auth-password"),
  authSubmitBtn: document.getElementById("auth-submit-btn"),
  authAlert: document.getElementById("auth-alert"),
  demoUserBtn: document.getElementById("demo-user-btn"),
  demoAdminBtn: document.getElementById("demo-admin-btn"),

  // Triage Elements
  triageForm: document.getElementById("triage-form"),
  triageSubject: document.getElementById("triage-subject"),
  triageSenderName: document.getElementById("triage-sender-name"),
  triageSenderAddress: document.getElementById("triage-sender-address"),
  triageBody: document.getElementById("triage-body"),
  triageMode: document.getElementById("triage-mode"),
  triageCharCount: document.getElementById("triage-char-count"),
  triageSubmitBtn: document.getElementById("triage-submit-btn"),
  triageAlert: document.getElementById("triage-alert"),
  samplePhishingBtn: document.getElementById("sample-phishing-btn"),
  sampleLegitBtn: document.getElementById("sample-legit-btn"),

  // Triage Results
  triageResultsContainer: document.getElementById("triage-results-container"),
  resultVerdictBadge: document.getElementById("result-verdict-badge"),
  resultStatusBadge: document.getElementById("result-status-badge"),
  resultAnalysisId: document.getElementById("result-analysis-id"),
  resultTimestamp: document.getElementById("result-timestamp"),
  resultReasonCodes: document.getElementById("result-reason-codes"),
  geminiExplanation: document.getElementById("gemini-explanation"),
  geminiIndicatorsContainer: document.getElementById("gemini-indicators-container"),
  geminiModelMeta: document.getElementById("gemini-model-meta"),
  jevPhishingBar: document.getElementById("jev-phishing-bar"),
  jevPhishingText: document.getElementById("jev-phishing-text"),
  jevLegitBar: document.getElementById("jev-legit-bar"),
  jevLegitText: document.getElementById("jev-legit-text"),
  jevUnclearBar: document.getElementById("jev-unclear-bar"),
  jevUnclearText: document.getElementById("jev-unclear-text"),
  jevModelMeta: document.getElementById("jev-model-meta"),

  // Admin Elements
  adminUsersTableBody: document.getElementById("admin-users-table-body"),
  adminAlert: document.getElementById("admin-alert"),
  adminPrevBtn: document.getElementById("admin-prev-btn"),
  adminNextBtn: document.getElementById("admin-next-btn"),
  adminPageInfo: document.getElementById("admin-page-info"),
  adminTotalInfo: document.getElementById("admin-total-info"),
};

const milestone = createMilestoneViews({
  api,
  onOpenAnalysis: (analysis) => {
    setView("triage");
    renderTriageResult(analysis);
    elements.triageResultsContainer.scrollIntoView({ behavior: "smooth" });
  },
  onAnalysisDeleted: () => showAlert(elements.triageAlert, UI_MESSAGES.history.deleted, "success"),
  onSessionExpired: () => {
    state.user = null;
    updateAuthUI();
    setView("auth");
    showAlert(elements.authAlert, UI_MESSAGES.auth.sessionExpired);
  },
});

// Utilities
function showAlert(element, message, type = "error") {
  if (!element) return;
  element.textContent = message;
  element.className = `p-3.5 rounded-lg text-sm mb-4 border transition-all ${
    type === "error"
      ? "bg-red-50 text-red-800 border-red-200"
      : type === "success"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : "bg-blue-50 text-blue-800 border-blue-200"
  }`;
  element.classList.remove("hidden");
}

function hideAlert(element) {
  if (!element) return;
  element.textContent = "";
  element.classList.add("hidden");
}

// View Navigation
function setView(viewName) {
  state.activeTab = viewName;
  elements.viewLoading.classList.add("hidden");
  elements.viewAuth.classList.add("hidden");
  elements.viewTriage.classList.add("hidden");
  elements.viewAdmin.classList.add("hidden");
  milestone.showView(viewName);

  elements.navTriageBtn.classList.remove("text-indigo-600", "border-indigo-600");
  elements.navAdminBtn.classList.remove("text-indigo-600", "border-indigo-600");

  if (viewName === "auth") {
    elements.viewAuth.classList.remove("hidden");
  } else if (viewName === "triage") {
    elements.viewTriage.classList.remove("hidden");
    elements.navTriageBtn.classList.add("text-indigo-600", "border-indigo-600");
  } else if (viewName === "admin") {
    elements.viewAdmin.classList.remove("hidden");
    elements.navAdminBtn.classList.add("text-indigo-600", "border-indigo-600");
    loadAdminUsers(state.adminPage);
  }
}

// Auth State Rendering
function updateAuthUI() {
  resetApiSession();
  state.sessionVersion += 1;
  state.adminPage = 1;
  state.adminTotal = 0;
  state.adminRequest += 1;
  elements.adminUsersTableBody.replaceChildren();
  elements.triageResultsContainer.classList.add("hidden");
  elements.authPassword.value = "";
  elements.triageBody.value = "";
  elements.triageSubject.value = "";
  elements.triageSenderName.value = "";
  elements.triageSenderAddress.value = "";
  hideAlert(elements.triageAlert);
  hideAlert(elements.adminAlert);
  hideAlert(document.getElementById("logout-alert"));
  milestone.setUser(state.user);
  updateCharCount();
  if (state.user) {
    elements.navUserBadge.classList.remove("hidden");
    elements.navUserEmail.textContent = state.user.email;
    elements.navUserRole.textContent = state.user.role.toUpperCase();
    elements.navUserRole.className = `px-2 py-0.5 rounded text-xs font-semibold ${
      state.user.role === "admin"
        ? "bg-purple-100 text-purple-800"
        : "bg-slate-100 text-slate-800"
    }`;

    elements.navTriageBtn.classList.remove("hidden");
    elements.navAdminBtn.classList.toggle("hidden", state.user.role !== "admin");
    elements.navAuthBtn.classList.add("hidden");
    elements.navLogoutBtn.classList.remove("hidden");
  } else {
    elements.navUserBadge.classList.add("hidden");
    elements.navTriageBtn.classList.add("hidden");
    elements.navAdminBtn.classList.add("hidden");
    elements.navAuthBtn.classList.remove("hidden");
    elements.navLogoutBtn.classList.add("hidden");
  }
}

// Authentication Handlers
async function checkCurrentSession() {
  const version = state.sessionVersion;
  try {
    const data = await api.getProfile();
    if (version !== state.sessionVersion) return;
    state.user = data.user;
    updateAuthUI();
    setView("triage");
  } catch {
    if (version !== state.sessionVersion) return;
    state.user = null;
    updateAuthUI();
    setView("auth");
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  hideAlert(elements.authAlert);

  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;

  if (!email || !password) {
    showAlert(elements.authAlert, UI_MESSAGES.errors.requiredFields, "error");
    return;
  }

  elements.authSubmitBtn.disabled = true;
  if ((state.authMode === "register" && password.length < 8) || new TextEncoder().encode(password).length > 72) {
    elements.authSubmitBtn.disabled = false;
    showAlert(elements.authAlert, UI_MESSAGES.auth.passwordLength);
    return;
  }
  elements.authSubmitBtn.textContent = UI_MESSAGES.common.processing;

  try {
    if (state.authMode === "register") {
      await api.register({ email, password });
      setAuthMode("login");
      showAlert(elements.authAlert, UI_MESSAGES.auth.registerSuccess, "success");
      elements.authEmail.value = email;
      elements.authPassword.value = "";
    } else {
      const data = await api.login({ email, password });
      state.user = data.user;
      updateAuthUI();
      setView("triage");
      showAlert(elements.triageAlert, UI_MESSAGES.auth.welcome(state.user.email), "success");
    }
  } catch (err) {
    showAlert(elements.authAlert, err.message, "error");
  } finally {
    elements.authSubmitBtn.disabled = false;
    elements.authSubmitBtn.textContent =
      state.authMode === "login"
        ? UI_MESSAGES.auth.loginButton
        : UI_MESSAGES.auth.registerButton;
  }
}

function setAuthMode(mode) {
  state.authMode = mode;
  elements.authPassword.minLength = mode === "register" ? 8 : 1;
  elements.authPassword.autocomplete = mode === "register" ? "new-password" : "current-password";
  hideAlert(elements.authAlert);

  if (mode === "login") {
    elements.authTabLogin.className =
      "py-2 px-4 border-b-2 font-medium text-sm text-indigo-600 border-indigo-600";
    elements.authTabRegister.className =
      "py-2 px-4 border-b-2 font-medium text-sm text-slate-500 border-transparent hover:text-slate-700";
    elements.authSubmitBtn.textContent = UI_MESSAGES.auth.loginButton;
  } else {
    elements.authTabRegister.className =
      "py-2 px-4 border-b-2 font-medium text-sm text-indigo-600 border-indigo-600";
    elements.authTabLogin.className =
      "py-2 px-4 border-b-2 font-medium text-sm text-slate-500 border-transparent hover:text-slate-700";
    elements.authSubmitBtn.textContent = UI_MESSAGES.auth.registerButton;
  }
}

// Triage Handlers
async function handleTriageSubmit(e) {
  e.preventDefault();
  hideAlert(elements.triageAlert);

  if (!state.user) {
    showAlert(elements.triageAlert, UI_MESSAGES.triage.signInRequired, "error");
    setView("auth");
    return;
  }

  const subject = elements.triageSubject.value.trim();
  const senderName = elements.triageSenderName.value.trim();
  const senderAddress = elements.triageSenderAddress.value.trim();
  const body = elements.triageBody.value.trim();
  const mode = elements.triageMode.value;

  if (!senderAddress || !body) {
    showAlert(elements.triageAlert, UI_MESSAGES.errors.requiredFields, "error");
    return;
  }

  if (subject.length > 500 || senderName.length > 200 || senderAddress.length > 254 || body.length > 20000) {
    showAlert(elements.triageAlert, UI_MESSAGES.triage.inputTooLong);
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderAddress)) {
    showAlert(elements.triageAlert, UI_MESSAGES.errors.invalidEmail);
    return;
  }
  const version = state.sessionVersion;

  elements.triageSubmitBtn.disabled = true;
  elements.triageSubmitBtn.innerHTML = `
    <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white inline" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
    </svg> ${UI_MESSAGES.triage.analyzingBtn}`;

  try {
    const result = await api.analyzeEmail({
      subject,
      senderName,
      senderAddress,
      body,
      mode,
    });
    if (version !== state.sessionVersion) return;
    renderTriageResult(result);
    showAlert(elements.triageAlert, result.status === "completed" ? UI_MESSAGES.triage.saved : UI_MESSAGES.triage.incomplete,
      result.status === "completed" ? "success" : "info");
    elements.triageResultsContainer.scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    if (version === state.sessionVersion) showAlert(elements.triageAlert, err.message || UI_MESSAGES.errors.network, "error");
  } finally {
    elements.triageSubmitBtn.disabled = false;
    elements.triageSubmitBtn.textContent = UI_MESSAGES.triage.submitBtn;
  }
}

function renderTriageResult(data) {
  milestone.showAnalysis(data);
  elements.triageResultsContainer.classList.remove("hidden");

  // Overall Verdict Badge
  const classification = data.classification || "unclear";
  if (classification === "phishing") {
    elements.resultVerdictBadge.textContent = UI_MESSAGES.triage.verdicts.phishing;
    elements.resultVerdictBadge.className =
      "px-3 py-1.5 rounded-full text-sm font-bold bg-red-100 text-red-800 border border-red-300";
  } else if (classification === "likely_legitimate") {
    elements.resultVerdictBadge.textContent = UI_MESSAGES.triage.verdicts.likely_legitimate;
    elements.resultVerdictBadge.className =
      "px-3 py-1.5 rounded-full text-sm font-bold bg-emerald-100 text-emerald-800 border border-emerald-300";
  } else {
    elements.resultVerdictBadge.textContent = UI_MESSAGES.triage.verdicts.unclear;
    elements.resultVerdictBadge.className =
      "px-3 py-1.5 rounded-full text-sm font-bold bg-amber-100 text-amber-800 border border-amber-300";
  }

  // Status & Metadata
  elements.resultStatusBadge.textContent = (data.status || "completed").toUpperCase();
  elements.resultAnalysisId.textContent = data.analysisId || "N/A";
  elements.resultTimestamp.textContent = new Date(data.createdAt).toLocaleString();

  // Reason codes
  elements.resultReasonCodes.innerHTML = "";
  const codes = data.reasonCodes || [];
  if (codes.length === 0) {
    elements.resultReasonCodes.textContent = UI_MESSAGES.common.none;
  } else {
    for (const code of codes) {
      const badge = document.createElement("span");
      badge.className = "px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-medium rounded-md border";
      badge.textContent = code;
      elements.resultReasonCodes.appendChild(badge);
    }
  }

  // Gemini Card
  const gemini = data.gemini || {};
  elements.geminiExplanation.textContent =
    gemini.error?.message || gemini.explanation || UI_MESSAGES.triage.noExplanation;

  elements.geminiIndicatorsContainer.innerHTML = "";
  const indicators = gemini.indicators || [];
  if (indicators.length === 0) {
    const emptySpan = document.createElement("span");
    emptySpan.className = "text-xs text-slate-400 italic";
    emptySpan.textContent = UI_MESSAGES.triage.noIndicators;
    elements.geminiIndicatorsContainer.appendChild(emptySpan);
  } else {
    for (const ind of indicators) {
      const tag = document.createElement("span");
      tag.className = "px-2.5 py-1 bg-rose-50 text-rose-700 text-xs font-semibold rounded-md border border-rose-200";
      tag.textContent = ind;
      elements.geminiIndicatorsContainer.appendChild(tag);
    }
  }

  const durationStr = gemini.durationMs ? `${gemini.durationMs}ms` : "N/A";
  elements.geminiModelMeta.textContent = UI_MESSAGES.triage.metadata(gemini.modelId || "Gemini", durationStr);

  // Jev Card
  const jev = data.jev || {};
  const probs = jev.probabilities || { phishing: 0, likely_legitimate: 0, unclear: 0 };
  const pPhishing = Math.round((probs.phishing || 0) * 100);
  const pLegit = Math.round((probs.likely_legitimate || 0) * 100);
  const pUnclear = Math.round((probs.unclear || 0) * 100);

  elements.jevPhishingBar.style.width = `${pPhishing}%`;
  elements.jevPhishingText.textContent = jev.probabilities ? `${pPhishing}%` : UI_MESSAGES.triage.probabilityUnavailable;

  elements.jevLegitBar.style.width = `${pLegit}%`;
  elements.jevLegitText.textContent = jev.probabilities ? `${pLegit}%` : UI_MESSAGES.triage.probabilityUnavailable;

  elements.jevUnclearBar.style.width = `${pUnclear}%`;
  elements.jevUnclearText.textContent = jev.probabilities ? `${pUnclear}%` : UI_MESSAGES.triage.probabilityUnavailable;

  const jevDuration = jev.durationMs ? `${jev.durationMs}ms` : "N/A";
  const jevConfidence = typeof jev.confidence === "number"
    ? `${Math.round(jev.confidence * 100)}%` : UI_MESSAGES.triage.probabilityUnavailable;
  elements.jevModelMeta.textContent = jev.error
    ? `${UI_MESSAGES.triage.jevUnavailable}: ${jev.error.message}`
    : UI_MESSAGES.triage.jevMetadata(jev.modelId || "Jev System One", jevDuration, jevConfidence);
}

// Sample Email Loaders
function loadSamplePhishing() {
  elements.triageSubject.value = "URGENT: Verify your direct deposit credentials immediately";
  elements.triageSenderName.value = "Corporate Payroll Security";
  elements.triageSenderAddress.value = "payroll-security@portal-verification-service.tk";
  elements.triageBody.value = `Dear Employee,

We detected an unauthorized sign-in attempt to your payroll and tax account from an unrecognized IP address.

To ensure your direct deposit is not frozen before the upcoming payroll cut-off, you must verify your identity immediately by visiting our secure server:
http://portal-verification-service.tk/login/auth

You will be prompted to enter your corporate password and two-factor code. Failure to complete this within 12 hours will result in indefinite account suspension.

Sincerely,
Corporate Payroll & Information Security`;

  updateCharCount();
  hideAlert(elements.triageAlert);
}

function loadSampleLegitimate() {
  elements.triageSubject.value = "Weekly Team Sync Agenda & Sprint Goals";
  elements.triageSenderName.value = "Calvin Miller";
  elements.triageSenderAddress.value = "calvin@bcit.ca";
  elements.triageBody.value = `Hi team,

Here is our proposed agenda for tomorrow's project meeting:
1. Milestone 1 deliverables and database evidence verification
2. Reviewing the Gemini orchestrator and Jev decision outputs
3. Frontend GitHub Pages deployment and Render API connection checks

Please feel free to add any items to the shared meeting doc beforehand.

Best,
Calvin`;

  updateCharCount();
  hideAlert(elements.triageAlert);
}

function updateCharCount() {
  const len = elements.triageBody.value.length;
  elements.triageCharCount.textContent = UI_MESSAGES.triage.characters(len);
}

// Admin Handlers
async function loadAdminUsers(page = 1) {
  if (state.user?.role !== "admin") return;
  const version = state.sessionVersion;
  const request = ++state.adminRequest;
  const current = () => version === state.sessionVersion && request === state.adminRequest;
  hideAlert(elements.adminAlert);
  elements.adminUsersTableBody.replaceChildren();
  elements.adminPrevBtn.disabled = elements.adminNextBtn.disabled = true;
  showAlert(elements.adminAlert, UI_MESSAGES.admin.loading, "info");

  try {
    const data = await api.getAdminUsers(page, state.adminLimit);
    if (!current()) return;
    state.adminPage = page;
    state.adminTotal = data.total;
    hideAlert(elements.adminAlert);

    elements.adminUsersTableBody.innerHTML = "";
    if (data.items.length === 0) {
      showAlert(elements.adminAlert, UI_MESSAGES.admin.empty, "info");
    }

    for (const user of data.items) {
      const tr = document.createElement("tr");
      tr.className = "border-b hover:bg-slate-50 transition-colors";

      const tdId = document.createElement("td");
      tdId.className = "p-3 font-mono text-xs text-slate-500";
      tdId.textContent = user.id;

      const tdEmail = document.createElement("td");
      tdEmail.className = "p-3 text-sm font-medium text-slate-900";
      tdEmail.textContent = user.email;

      const tdRole = document.createElement("td");
      tdRole.className = "p-3 text-sm";
      const roleBadge = document.createElement("span");
      roleBadge.textContent = user.role;
      roleBadge.className = `px-2 py-0.5 rounded text-xs font-semibold ${
        user.role === "admin"
          ? "bg-purple-100 text-purple-800"
          : "bg-slate-100 text-slate-800"
      }`;
      tdRole.appendChild(roleBadge);

      const tdCreated = document.createElement("td");
      tdCreated.className = "p-3 text-sm text-slate-500";
      tdCreated.textContent = user.createdAt
        ? new Date(user.createdAt).toLocaleString()
        : "N/A";

      tr.appendChild(tdId);
      tr.appendChild(tdEmail);
      tr.appendChild(tdRole);
      tr.appendChild(tdCreated);
      elements.adminUsersTableBody.appendChild(tr);
    }

    const maxPage = Math.max(1, Math.ceil(data.total / state.adminLimit));
    elements.adminPageInfo.textContent = UI_MESSAGES.common.page(page, maxPage);
    elements.adminTotalInfo.textContent = UI_MESSAGES.admin.pagination.totalCount(data.total);
    elements.adminPrevBtn.disabled = page <= 1;
    elements.adminNextBtn.disabled = page >= maxPage;
  } catch (err) {
    if (current()) {
      showAlert(elements.adminAlert, err.message || UI_MESSAGES.errors.network, "error");
      elements.adminPrevBtn.disabled = state.adminPage <= 1;
      elements.adminNextBtn.disabled = state.adminPage >= Math.max(1, Math.ceil(state.adminTotal / state.adminLimit));
    }
  }
}

// Event Listeners Initialization
function initEventListeners() {
  elements.triageMode.querySelector('[value="sequential"]').textContent = UI_MESSAGES.triage.modeSequential;
  document.getElementById("nav-history-btn").addEventListener("click", () => setView("history"));
  // Navigation
  elements.navTriageBtn.addEventListener("click", () => setView("triage"));
  elements.navAdminBtn.addEventListener("click", () => setView("admin"));
  elements.navAuthBtn.addEventListener("click", () => setView("auth"));
  elements.navLogoutBtn.addEventListener("click", async () => {
    elements.navLogoutBtn.disabled = true;
    try {
      await api.logout();
      state.user = null;
      updateAuthUI();
      setView("auth");
      showAlert(elements.authAlert, UI_MESSAGES.auth.logoutSuccess, "success");
    } catch (err) {
      const alert = state.activeTab === "admin" ? elements.adminAlert :
        state.activeTab === "history" ? document.getElementById("logout-alert") : elements.triageAlert;
      showAlert(alert, err.message || UI_MESSAGES.errors.network);
    } finally {
      elements.navLogoutBtn.disabled = false;
    }
  });

  // Auth Tabs & Form
  elements.authTabLogin.addEventListener("click", () => setAuthMode("login"));
  elements.authTabRegister.addEventListener("click", () => setAuthMode("register"));
  elements.authForm.addEventListener("submit", handleAuthSubmit);

  // Demo Logins
  elements.demoUserBtn.addEventListener("click", () => {
    elements.authEmail.value = "john@john.com";
    elements.authPassword.value = "123";
    setAuthMode("login");
  });
  elements.demoAdminBtn.addEventListener("click", () => {
    elements.authEmail.value = "admin@admin.com";
    elements.authPassword.value = "111";
    setAuthMode("login");
  });

  // Triage Form & Samples
  elements.triageForm.addEventListener("submit", handleTriageSubmit);
  elements.samplePhishingBtn.addEventListener("click", loadSamplePhishing);
  elements.sampleLegitBtn.addEventListener("click", loadSampleLegitimate);
  elements.triageBody.addEventListener("input", updateCharCount);

  // Admin Pagination
  elements.adminPrevBtn.addEventListener("click", () => {
    if (state.adminPage > 1) loadAdminUsers(state.adminPage - 1);
  });
  elements.adminNextBtn.addEventListener("click", () => {
    loadAdminUsers(state.adminPage + 1);
  });

  // Display active API target
  if (elements.apiStatusBadge) {
    elements.apiStatusBadge.textContent = `API: ${CONFIG.API_BASE_URL}`;
  }
}

// Application Boot
document.addEventListener("DOMContentLoaded", () => {
  elements.viewLoading.textContent = UI_MESSAGES.auth.checkingSession;
  initEventListeners();
  checkCurrentSession();
});
