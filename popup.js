/* ============================================================
   Page Rotator — popup.js
   ============================================================ */
(() => {
  "use strict";

  const buttons = Array.from(document.querySelectorAll(".btn"));
  const originEl = document.getElementById("origin");
  const hintEl = document.getElementById("hint");

  // The only schemes a content script can run on (same list as background.js).
  const SUPPORTED = ["http:", "https:", "file:"];

  let activeTab = null;

  // Origin of a page that can be rotated, or null for everything else
  // (chrome://, extension pages, about:blank, or no URL because the activeTab
  // grant does not cover the page).
  function supportedOrigin(url) {
    try {
      const u = new URL(url);
      return SUPPORTED.includes(u.protocol) ? u.origin : null;
    } catch {
      return null;
    }
  }

  function paint(stateLike) {
    const angle = stateLike && stateLike.enabled ? stateLike.angle : 0;
    buttons.forEach((b) => {
      const a = Number(b.dataset.angle);
      b.classList.toggle("active", a === angle);
    });
  }

  // Reach the tab's content script. A tab opened before install, or one whose
  // content script was orphaned by an extension update, has no receiver. The
  // click that opened this popup granted activeTab, so inject content.css +
  // content.js and retry (the same path the shortcut takes in background.js).
  async function askContentScript(message) {
    if (!activeTab || !activeTab.id) return null;
    const tabId = activeTab.id;
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      try {
        await chrome.scripting.insertCSS({ target: { tabId }, files: ["content.css"] });
      } catch { /* CSS may already be present */ }
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: ["body-shim.js"], world: "MAIN" });
        await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
      } catch {
        return null; // restricted page (chrome://, store, etc.)
      }
      try {
        return await chrome.tabs.sendMessage(tabId, message);
      } catch {
        return null;
      }
    }
  }

  async function setAngle(angle) {
    // The content script persists + applies atomically. Paint only what it
    // reports back: a lit button must mean the page really is rotated.
    const res = await askContentScript({ type: "set", angle });
    if (res && res.state) paint(res.state);
  }

  // No content script can run here: an unsupported scheme, or a supported one
  // that still refused the inject (the Web Store, a file:// page without file
  // access, a bare SVG). Disable the controls and say so instead of offering
  // buttons that do nothing.
  function showUnsupported() {
    originEl.textContent = "unsupported page";
    originEl.title = "";
    buttons.forEach((b) => {
      b.disabled = true;
    });
  }

  // Show the shortcut that is really bound. It differs per OS ("Alt+Shift+R",
  // or "⌥⇧R" on macOS), the user can rebind it, and Chrome leaves it empty when
  // another extension already holds the suggested keys.
  async function renderHint() {
    const commands = await chrome.commands.getAll();
    const toggle = commands.find((c) => c.name === "toggle-rotation");
    if (!toggle || !toggle.shortcut) {
      hintEl.textContent = "No toggle shortcut set";
      return;
    }
    hintEl.textContent = "Toggle: ";
    toggle.shortcut.split("+").forEach((key, i) => {
      if (i > 0) hintEl.append("+");
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      hintEl.append(kbd);
    });
  }

  async function init() {
    renderHint();
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTab = tab;
    const origin = tab ? supportedOrigin(tab.url) : null;

    if (!origin) {
      showUnsupported();
      return;
    }
    originEl.textContent = origin.replace(/^https?:\/\//, "");
    originEl.title = origin;

    const res = await askContentScript({ type: "get" });
    if (!res || !res.state) {
      showUnsupported();
      return;
    }
    paint(res.state);

    buttons.forEach((b) => {
      b.addEventListener("click", () => setAngle(Number(b.dataset.angle)));
    });
  }

  init();
})();
