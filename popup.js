/* ============================================================
   Page Rotator — popup.js
   ============================================================ */
(() => {
  "use strict";

  const VALID = [0, 90, 180, 270];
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

  async function readStateFromStorage() {
    if (!origin) return { enabled: false, angle: 0 };
    const obj = await chrome.storage.local.get(origin);
    const s = obj[origin];
    return s && typeof s.angle === "number"
      ? { enabled: !!s.enabled, angle: VALID.includes(s.angle) ? s.angle : 0 }
      : { enabled: false, angle: 0 };
  }

  async function askContentScript(message) {
    if (!activeTab || !activeTab.id) return null;
    try {
      return await chrome.tabs.sendMessage(activeTab.id, message);
    } catch {
      return null;
    }
  }

  async function setAngle(angle) {
    if (!origin) return;
    // Prefer the content script (it persists + applies atomically).
    const res = await askContentScript({ type: "set", angle });
    if (res && res.state) {
      paint(res.state);
      return;
    }
    // Fallback: write storage directly (content.js storage.onChanged picks it up
    // if/when it loads; restricted pages simply won't rotate).
    const next = { enabled: angle !== 0, angle: angle !== 0 ? angle : 0 };
    await chrome.storage.local.set({ [origin]: next });
    paint(next);
  }

  async function init() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTab = tab;
    origin = tab ? originOf(tab.url) : null;

    if (origin) {
      originEl.textContent = origin.replace(/^https?:\/\//, "");
      originEl.title = origin;
    } else {
      // No reachable origin (restricted page, or activeTab grant lapsed).
      // Disable the controls and make the unsupported state explicit instead of
      // silently early-returning from setAngle on every click.
      originEl.textContent = "unsupported page";
      buttons.forEach((b) => {
        b.disabled = true;
      });
      return;
    }

    // Prefer live state from the content script; fall back to storage.
    const res = await askContentScript({ type: "get" });
    paint(res && res.state ? res.state : await readStateFromStorage());

    buttons.forEach((b) => {
      b.addEventListener("click", () => setAngle(Number(b.dataset.angle)));
    });
  }

  init();
})();
