// Generated from @genie/workbuddy-browser-extension.

// packages/workbuddy-browser-extension/src/popup.ts
var POLL_INTERVAL_MS = 2e3;
var version = requiredElement("version");
var connection = requiredElement("connection");
var connectionLabel = requiredElement("connection-label");
var connectionDetail = requiredElement("connection-detail");
var refreshButton = requiredElement("refresh");
var sessionCount = requiredElement("session-count");
var sessions = requiredElement("sessions");
var providers = requiredElement("providers");
var refreshing = false;
localizeDocument();
refreshButton.addEventListener("click", () => {
  refreshStatus().catch(() => void 0);
});
refreshStatus().catch(() => void 0);
window.setInterval(() => {
  refreshStatus(false).catch(() => void 0);
}, POLL_INTERVAL_MS);
function t(key, substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || key;
}
function localizeDocument() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const element of document.querySelectorAll("[data-i18n]")) {
    const key = element.dataset["i18n"];
    if (key) {
      element.textContent = t(key);
    }
  }
  for (const element of document.querySelectorAll("[data-i18n-tooltip]")) {
    const key = element.dataset["i18nTooltip"];
    if (!key) {
      continue;
    }
    element.title = t(key);
    element.setAttribute("aria-label", t(key));
  }
  for (const element of document.querySelectorAll("[data-i18n-alt]")) {
    const key = element.dataset["i18nAlt"];
    if (key) {
      element.setAttribute("alt", t(key));
    }
  }
}
async function refreshStatus(showActivity = true) {
  if (refreshing) {
    return;
  }
  refreshing = true;
  if (showActivity) {
    refreshButton.classList.add("is-spinning");
    refreshButton.disabled = true;
  }
  try {
    const status = await chrome.runtime.sendMessage({ type: "popup_status_request" });
    renderStatus(status);
  } catch (error) {
    renderStatus({
      version: chrome.runtime.getManifest().version,
      connection: {
        state: "unavailable",
        error: error instanceof Error ? error.message : String(error)
      },
      providers: [],
      sessions: []
    });
  } finally {
    refreshing = false;
    refreshButton.classList.remove("is-spinning");
    refreshButton.disabled = false;
  }
}
function renderStatus(status) {
  version.textContent = `v${status.version}`;
  renderConnection(status.connection.state, status.connection.error);
  const multiple = status.providers.length > 1;
  providers.replaceChildren(...multiple ? status.providers.map(renderProvider) : []);
  sessionCount.textContent = String(status.sessions.length);
  sessions.replaceChildren(
    ...status.sessions.length > 0 ? status.sessions.map((session) => renderSession(session, multiple)) : [renderEmptyState(status.connection.state)]
  );
}
function renderConnection(state, error) {
  connection.className = `connection-card is-${state}`;
  connection.title = state === "unavailable" && error ? error : "";
  if (state === "connected") {
    setConnectionCopy(t("statusConnected"), "");
    return;
  }
  if (state === "connecting") {
    setConnectionCopy(t("statusConnecting"), t("statusConnectingDetail"));
    return;
  }
  setConnectionCopy(t("statusDisconnected"), t("statusDisconnectedDetail"));
}
function setConnectionCopy(label, detail) {
  connectionLabel.textContent = label;
  connectionDetail.textContent = detail;
  connectionDetail.hidden = detail.length === 0;
}
function sourceLabel(source) {
  return t(source === "domestic" ? "providerDomestic" : "providerInternational", t("appName"));
}
function renderProvider(provider) {
  const row = createElement("div", `provider-connection is-${provider.state}`);
  row.title = provider.error ? `${provider.hostName}: ${provider.error}` : provider.hostName;
  row.append(
    textElement("span", "provider-label", sourceLabel(provider.source)),
    textElement("span", "provider-state", t(provider.state === "connected" ? "statusConnected" : provider.state === "connecting" ? "statusConnecting" : "statusDisconnected"))
  );
  return row;
}
function renderSession(session, showSource) {
  const card = createElement("article", "session-card");
  const heading = createElement("div", "session-heading");
  const identity = createElement("div", "session-identity");
  identity.append(
    textElement("span", "session-label", t("sessionLabel")),
    textElement("span", "session-id", compactId(session.id))
  );
  const id = identity.lastElementChild;
  id.title = session.id;
  if (showSource && session.source) {
    identity.append(textElement("span", "session-source", sourceLabel(session.source)));
  }
  heading.append(identity, textElement(
    "span",
    "session-tab-count",
    session.tabs.length === 1 ? t("sessionTabCountOne") : t("sessionTabCountOther", String(session.tabs.length))
  ));
  card.append(heading);
  if (session.tabs.length === 0) {
    card.append(textElement("p", "session-empty", t("sessionNoTabs")));
    return card;
  }
  const tabList = createElement("div", "tab-list");
  tabList.append(...session.tabs.map(renderTab));
  card.append(tabList);
  return card;
}
function renderTab(tab) {
  const button = createElement("button", "tab-button");
  button.type = "button";
  button.title = t("focusTab", tab.title || tab.url);
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const result = await chrome.runtime.sendMessage({
        type: "popup_focus_tab",
        tabId: tab.id
      });
      if (result.focused) {
        window.close();
      }
    } finally {
      button.disabled = false;
    }
  });
  const host = hostname(tab.url);
  const main = createElement("span", "tab-main");
  main.append(
    textElement("span", "tab-title", tab.title || t("untitledTab")),
    textElement("span", "tab-url", host || tab.url || `Tab ${tab.id}`)
  );
  const meta = createElement("span", "tab-meta");
  meta.append(textElement(
    "span",
    `tab-kind${tab.selected && tab.windowFocused ? " is-active" : ""}`,
    tab.selected && tab.windowFocused ? t("tabStateCurrent") : tab.kind === "agent_created" ? t("tabKindOpened") : t("tabKindClaimed")
  ));
  button.append(
    textElement("span", "tab-icon", (host || tab.title || "T").slice(0, 1)),
    main,
    meta
  );
  return button;
}
function renderEmptyState(state) {
  const empty = createElement("div", "empty-state");
  empty.append(createElement("span", "empty-illustration"));
  if (state === "connected") {
    empty.append(
      textElement("strong", "", t("emptyNoSessions")),
      textElement("p", "", t("emptyNoSessionsDetail"))
    );
  } else if (state === "connecting") {
    empty.classList.add("is-loading");
    empty.append(
      textElement("strong", "", t("emptyConnecting")),
      textElement("p", "", t("emptyConnectingDetail"))
    );
  } else {
    empty.append(
      textElement("strong", "", t("emptyDisconnected")),
      textElement("p", "", t("emptyDisconnectedDetail"))
    );
  }
  return empty;
}
function compactId(value) {
  return value.length <= 24 ? value : `${value.slice(0, 12)}…${value.slice(-8)}`;
}
function hostname(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
function requiredElement(id) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing popup element #${id}`);
  }
  return element;
}
function createElement(tag, className) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  return element;
}
function textElement(tag, className, text) {
  const element = createElement(tag, className);
  element.textContent = text;
  return element;
}
