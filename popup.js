/* ============================================================
   Page Rotator — popup.js
   ============================================================ */
(() => {
  "use strict";

  const buttons = Array.from(document.querySelectorAll(".btn"));
  const originEl = document.getElementById("origin");

  let activeTab = null;
  let origin = null;

  function originOf(url) {
    try {
      return new URL(url).origin;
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

  // No content script can run here (restricted page, or activeTab grant
  // lapsed). Disable the controls and say so instead of offering buttons that
  // do nothing.
  function showUnsupported() {
    originEl.textContent = "unsupported page";
    originEl.title = "";
    buttons.forEach((b) => {
      b.disabled = true;
    });
  }

  async function init() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTab = tab;
    origin = tab ? originOf(tab.url) : null;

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
