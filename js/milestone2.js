import { UI_MESSAGES as M } from "./messages.js";

const buttonClass = "px-3 py-2 rounded border border-slate-300 text-sm hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed";
const cardClass = "bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-4";
const node = (tag, text, className = "") => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  element.className = className;
  return element;
};
const button = (text, action) => {
  const element = node("button", text, buttonClass);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
};
const message = (element, text, error = false) => {
  element.textContent = text;
  element.className = error ? "text-sm text-red-700" : "text-sm text-slate-600";
};
const date = (value) => value && !Number.isNaN(Date.parse(value))
  ? new Date(value).toLocaleString() : M.common.unavailable;
const formatEndpoints = (endpoints) => {
  if (!endpoints || !endpoints.length) {
    return node("span", "None", "text-slate-400 text-xs italic");
  }
  const container = node("div", undefined, "space-y-1 text-xs");
  for (const ep of endpoints) {
    const row = node("div", undefined, "flex items-center gap-1.5");
    const methodBadge = node(
      "span",
      ep.method,
      "px-1.5 py-0.5 rounded font-mono font-semibold text-[10px] bg-slate-100 text-slate-700"
    );
    const path = node("span", ep.endpoint, "font-mono text-slate-800");
    const count = node("span", `×${ep.totalRequests}`, "text-slate-500 font-medium");
    row.append(methodBadge, path, count);
    container.append(row);
  }
  return container;
};

// The client consumes real endpoints. It never fabricates history or statistics.
export function createMilestoneViews({ api, onOpenAnalysis, onAnalysisDeleted, onSessionExpired }) {
  let user = null;
  let generation = 0;
  let latestUsage = null;
  let currentAnalysis = null;
  let mutationBusy = false;
  let selectionVersion = 0;

  const usageRoot = document.getElementById("usage-panel");
  const usageText = node("p", M.common.loading, "text-sm");
  const usageWarning = node("p", "", "text-sm text-amber-800");
  usageWarning.setAttribute("role", "status");
  usageWarning.setAttribute("aria-live", "polite");
  const refreshUsage = button(M.usage.refresh, async () => {
    const version = generation;
    refreshUsage.disabled = true;
    try { await api.getUsage(); }
    catch (error) { if (version === generation) message(usageText, error.message || M.errors.network, true); }
    finally { if (version === generation) refreshUsage.disabled = false; }
  });
  usageRoot.append(node("h2", M.usage.heading, "font-semibold"), usageText, usageWarning, refreshUsage);

  const historyRoot = document.getElementById("view-history");
  const historyNav = document.getElementById("nav-history-btn");
  historyNav.textContent = M.history.nav;
  const history = makeTable(historyRoot, M.history.heading, M.history.columns, api.getAnalyses, renderHistory, M.history.empty, 20);
  historyRoot.classList.add("hidden");
  const statsRoot = document.getElementById("admin-statistics");
  const endpointRoot = node("div");
  const consumptionRoot = node("div");
  statsRoot.append(endpointRoot, consumptionRoot);
  const endpoints = makeTable(endpointRoot, M.statistics.endpoints, M.statistics.endpointColumns,
    api.getEndpointStats, (item) => [item.method, item.endpoint, item.totalRequests], M.statistics.empty);
  const consumption = makeTable(consumptionRoot, M.statistics.users, M.statistics.userColumns,
    api.getUserConsumption, (item) => [item.userId, item.email, item.totalRequests, formatEndpoints(item.endpoints)], M.statistics.empty);

  const detailRoot = document.getElementById("analysis-controls");
  detailRoot.className = `${cardClass} hidden`;
  const detailStatus = node("p");
  detailStatus.setAttribute("role", "status");
  const titleForm = node("form", undefined, "flex flex-wrap items-end gap-3");
  const titleLabel = node("label", M.history.title, "text-sm font-medium flex-1");
  const titleInput = node("input", undefined, "block w-full border border-slate-300 rounded p-2 mt-1");
  titleInput.id = "analysis-title";
  titleInput.required = true;
  titleInput.maxLength = 200;
  titleLabel.htmlFor = titleInput.id;
  titleLabel.append(titleInput);
  const saveTitle = node("button", M.history.save, buttonClass);
  saveTitle.type = "submit";
  const deleteButton = button(M.history.delete, () => {
    confirmation.classList.remove("hidden");
    confirmButton.focus();
  });
  titleForm.append(titleLabel, saveTitle, deleteButton);
  const confirmation = node("div", undefined, "hidden rounded border border-red-200 p-3 space-y-3");
  confirmation.setAttribute("role", "group");
  confirmation.setAttribute("aria-label", M.history.confirmDelete);
  const confirmButton = button(M.history.delete, () => mutate("delete"));
  const cancelButton = button(M.history.cancel, () => {
    confirmation.classList.add("hidden");
    deleteButton.focus();
  });
  confirmation.append(node("p", M.history.confirmDelete, "text-sm text-red-700"), confirmButton, cancelButton);
  const inputDetails = node("dl", undefined, "space-y-2 text-sm break-words");
  detailRoot.append(node("h3", M.history.details, "font-semibold"), inputDetails, titleForm, confirmation, detailStatus);
  titleForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!titleInput.value.trim() || titleInput.value.trim().length > 200) {
      message(detailStatus, M.history.invalidTitle, true);
      return;
    }
    mutate("update");
  });

  document.addEventListener("api-response", ({ detail }) => {
    if (!user) return;
    if (detail.status === 401 && detail.code === "UNAUTHORIZED") {
      onSessionExpired();
      return;
    }
    if (detail.usage === null) {
      message(usageText, M.usage.unavailable);
    } else if (detail.usage && (!latestUsage || detail.usage.totalRequests >= latestUsage.totalRequests)) {
      // Concurrent responses may finish in a different order than their counts.
      latestUsage = detail.usage;
      message(usageText, M.usage.totals(latestUsage.totalRequests, latestUsage.remainingFreeCalls, latestUsage.freeLimit));
      usageWarning.textContent = latestUsage.warning ||
        (latestUsage.allowanceExhausted ? M.usage.exhausted : "");
    }
  });

  function makeTable(root, heading, columns, fetchPage, rowValues, emptyText, limit = 10) {
    root.className = cardClass;
    const status = node("p");
    status.setAttribute("role", "status");
    const headingRow = node("div", undefined, "flex flex-wrap justify-between gap-3 items-center");
    const refresh = button(M.common.refresh, () => load(tableState.page));
    headingRow.append(node("h2", heading, "text-lg font-semibold"), refresh);
    const wrapper = node("div", undefined, "overflow-x-auto");
    const table = node("table", undefined, "w-full text-left text-sm");
    table.setAttribute("aria-label", heading);
    const head = node("thead");
    const headerRow = node("tr");
    columns.forEach((column) => {
      const th = node("th", column, "p-3 border-b text-slate-600");
      th.scope = "col";
      headerRow.append(th);
    });
    head.append(headerRow);
    const body = node("tbody");
    table.append(head, body);
    wrapper.append(table);
    const footer = node("div", undefined, "flex flex-wrap items-center gap-3 justify-between");
    const pageLabel = node("span", "", "text-sm");
    const previous = button(M.common.previous, () => load(tableState.page - 1));
    const next = button(M.common.next, () => load(tableState.page + 1));
    footer.append(pageLabel, previous, next);
    root.append(headingRow, status, wrapper, footer);
    const tableState = { page: 1, total: 0, request: 0, busy: false };
    function controls() {
      const pages = Math.max(1, Math.ceil(tableState.total / limit));
      pageLabel.textContent = M.common.page(tableState.page, pages);
      previous.disabled = tableState.busy || tableState.page <= 1;
      next.disabled = tableState.busy || tableState.page >= pages;
      refresh.disabled = tableState.busy;
      root.setAttribute("aria-busy", String(tableState.busy));
    }
    function clear() {
      tableState.request += 1;
      Object.assign(tableState, { page: 1, total: 0, busy: false });
      body.replaceChildren();
      message(status, "");
      controls();
    }
    async function load(page = tableState.page) {
      if (!user) return;
      const version = generation;
      const request = ++tableState.request;
      const current = () => version === generation && request === tableState.request;
      tableState.busy = true;
      controls();
      body.replaceChildren();
      message(status, M.common.loading);
      try {
        const data = await fetchPage(page, limit);
        if (!current()) return;
        const lastPage = Math.max(1, Math.ceil(data.total / limit));
        if (page > lastPage) return await load(lastPage);
        tableState.page = page;
        tableState.total = data.total;
        for (const item of data.items) {
          const tr = node("tr", undefined, "border-b border-slate-100");
          for (const value of rowValues(item)) {
            const cell = node("td", undefined, "p-3 break-words");
            if (value instanceof Node) cell.append(value);
            else cell.textContent = value ?? M.common.unavailable;
            tr.append(cell);
          }
          body.append(tr);
        }
        message(status, data.items.length ? "" : emptyText);
      } catch (error) {
        if (current()) message(status,
          error.status === 404 && root === historyRoot ? M.history.unavailable : error.message || M.errors.network, true);
      } finally {
        if (current()) { tableState.busy = false; controls(); }
      }
    }
    controls();
    return { load, clear, status };
  }

  function renderHistory(item) {
    const open = button(M.history.open, async () => {
      const version = generation;
      const selection = ++selectionVersion;
      open.disabled = true;
      message(history.status, M.common.loading);
      try {
        const analysis = await api.getAnalysis(item.analysisId);
        if (version !== generation || selection !== selectionVersion) return;
        message(history.status, "");
        onOpenAnalysis(analysis);
      } catch (error) {
        if (version === generation && selection === selectionVersion) message(history.status, error.message || M.errors.network, true);
      } finally { open.disabled = false; }
    });
    return [item.title || item.subject || M.history.untitled, item.senderAddress,
      M.triage.verdicts[item.classification] || M.triage.verdicts.unclear, date(item.createdAt), open];
  }

  async function mutate(operation) {
    if (!currentAnalysis || mutationBusy) return;
    const analysis = currentAnalysis;
    const version = generation;
    const title = titleInput.value.trim();
    mutationBusy = true;
    saveTitle.disabled = deleteButton.disabled = confirmButton.disabled = true;
    message(detailStatus, M.common.processing);
    try {
      const result = operation === "delete"
        ? await api.deleteAnalysis(analysis.analysisId)
        : await api.updateAnalysis(analysis.analysisId, title);
      if (version !== generation || currentAnalysis !== analysis) return;
      if (operation === "delete") {
        currentAnalysis = null;
        detailRoot.classList.add("hidden");
        document.getElementById("triage-results-container").classList.add("hidden");
        onAnalysisDeleted();
      } else {
        currentAnalysis = result;
        titleInput.value = result.title || title;
        message(detailStatus, M.history.saved);
      }
      confirmation.classList.add("hidden");
    } catch (error) {
      if (version === generation && currentAnalysis === analysis) message(detailStatus, error.message || M.errors.network, true);
    } finally {
      if (version === generation) {
        mutationBusy = false;
        saveTitle.disabled = deleteButton.disabled = confirmButton.disabled = false;
      }
    }
  }

  return {
    setUser(nextUser) {
      generation += 1;
      selectionVersion += 1;
      user = nextUser;
      latestUsage = null;
      currentAnalysis = null;
      mutationBusy = false;
      history.clear(); endpoints.clear(); consumption.clear();
      detailRoot.classList.add("hidden");
      titleInput.value = "";
      inputDetails.replaceChildren();
      historyRoot.classList.add("hidden");
      usageRoot.classList.toggle("hidden", !user);
      historyNav.classList.toggle("hidden", !user);
      usageWarning.textContent = "";
      message(usageText, M.common.loading);
      refreshUsage.disabled = false;
      saveTitle.disabled = deleteButton.disabled = confirmButton.disabled = false;
      if (user) refreshUsage.click();
    },
    showView(view) {
      historyRoot.classList.toggle("hidden", view !== "history" || !user);
      if (view === "history" && user) history.load();
      if (view === "admin" && user?.role === "admin") {
        endpoints.load(); consumption.load();
      }
    },
    showAnalysis(analysis) {
      currentAnalysis = analysis;
      titleInput.value = analysis.title || analysis.input?.subject || "";
      message(detailStatus, "");
      confirmation.classList.add("hidden");
      inputDetails.replaceChildren();
      for (const [label, value] of [[M.history.subject, analysis.input?.subject],
        [M.history.sender, analysis.input?.senderAddress], [M.history.body, analysis.input?.body]]) {
        inputDetails.append(node("dt", label, "font-semibold"), node("dd", value || M.common.unavailable, "whitespace-pre-wrap"));
      }
      detailRoot.classList.remove("hidden");
    },
  };
}
