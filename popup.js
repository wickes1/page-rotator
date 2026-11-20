/* ============================================================
   Page Rotator — popup.js
   ============================================================ */
(() => {
  "use strict";

  const LOG = "[Page Rotator]";
  const buttons = Array.from(document.querySelectorAll(".btn"));
  const originEl = document.getElementById("origin");
  const msgEl = document.getElementById("msg");
  const hintEl = document.getElementById("hint");

  // The only schemes a content script can run on (same list as background.js).
  const SUPPORTED = ["http:", "https:", "file:"];

  let activeTab = null;

  // Origin of a page that can be rotated, or null for everything else
  // (chrome://, extension pages, about:blank).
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

  // One line under the buttons for what went wrong; empty hides it.
  function say(text) {
    msgEl.textContent = text;
    msgEl.hidden = !text;
  }

  // Reach the tab's content script. A tab opened before install, or one whose
  // content script was orphaned by an extension update, has no receiver. The
  // click that opened this popup granted activeTab, so inject the extension's
  // files and retry (the same path the shortcut takes in background.js).
  // Throws, with the browser's reason, when the page cannot run them.
  async function askContentScript(message) {
    const tabId = activeTab.id;
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      // Nothing is listening yet. Inject below; on a page that cannot take a
      // script at all, that throws the real reason.
    }
    const target = { tabId };
    await chrome.scripting.insertCSS({ target, files: ["content.css"] });
    await chrome.scripting.executeScript({ target, files: ["body-shim.js"], world: "MAIN" });
    await chrome.scripting.executeScript({ target, files: ["content.js"] });
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      // content.js ran but stood down: it only starts in an HTML document.
      throw new Error("This document is not a web page (an SVG or XML file, say), so it cannot be rotated.");
    }
  }

  // The content script answered but reported an error. Its `state` is what
  // the page shows, painted by the caller.
  function showFailure(res) {
    console.warn(LOG, "the page reported a failure:", res);
    say(`Error on this page: ${(res && res.error) || "no answer"}. Reload the tab and try again.`);
  }

  async function setAngle(angle) {
    if (!(await ready)) return;
    let res;
    try {
      res = await askContentScript({ type: "set", angle });
    } catch (err) {
      console.warn(LOG, "cannot reach the page:", err);
      say(`Cannot reach this page: ${err.message}`);
      return;
    }
    // Paint only what the content script reports back: a lit button must mean
    // the page really is rotated.
    if (res && res.state) paint(res.state);
    if (res && res.ok) say("");
    else showFailure(res);
  }

  // What to say on a page the content script cannot run on. The browser hides
  // the URL of such a page from the popup, and the injection fails with the
  // same generic error on a local file without file access as on about:blank;
  // only the file-access setting tells them apart. Other refusals ("Cannot
  // access a chrome:// URL", the Web Store's) say what they are.
  async function unsupportedReason(err) {
    console.warn(LOG, "cannot run on this page:", err);
    if (!/^Cannot access contents of/.test(err.message)) return err.message;
    if (await chrome.extension.isAllowedFileSchemeAccess()) return "";
    return 'If this is a local file: on the extensions page, open Page Rotator\'s details and turn on "Allow access to file URLs".';
  }

  // Disable the controls and say so instead of offering buttons that do
  // nothing, with the reason when there is one worth showing.
  function showUnsupported(reason) {
    originEl.textContent = "unsupported page";
    originEl.title = "";
    buttons.forEach((b) => {
      b.disabled = true;
    });
    say(reason || "");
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

  // The shortcut marks a tab it failed on with "!" and writes the reason into
  // the button's tooltip as "Page Rotator — <reason>" (background.js). Show
  // it here, then clear both. Anything init() learns afterwards replaces it.
  async function showShortcutFailure(tabId) {
    const [badge, title] = await Promise.all([
      chrome.action.getBadgeText({ tabId }),
      chrome.action.getTitle({ tabId })
    ]);
    if (badge !== "!") return;
    say(title.replace(/^Page Rotator — /, ""));
    await chrome.action.setBadgeText({ tabId, text: "" });
    await chrome.action.setTitle({ tabId, title: "Page Rotator" });
  }

  // Resolves true once the buttons can act on this tab.
  async function init() {
    renderHint().catch((err) => console.warn(LOG, "cannot read the shortcut:", err));
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTab = tab;
    if (!tab) {
      showUnsupported();
      return false;
    }
    await showShortcutFailure(tab.id);

    // No URL: the browser will not let this extension into the page, and the
    // injection below says why. A URL with another scheme needs no attempt.
    const origin = tab.url ? supportedOrigin(tab.url) : null;
    if (tab.url && !origin) {
      showUnsupported();
      return false;
    }
    if (origin) {
      originEl.textContent = origin.replace(/^https?:\/\//, "");
      originEl.title = origin;
    }

    let res;
    try {
      res = await askContentScript({ type: "get" });
    } catch (err) {
      showUnsupported(await unsupportedReason(err));
      return false;
    }
    if (res && res.state) paint(res.state);
    if (!res || !res.ok) showFailure(res);
    return true;
  }

  const ready = init().catch((err) => {
    console.error(LOG, err);
    say(`Something went wrong: ${err.message}`);
    return false;
  });
  // Wired now, not when init() finishes, so a quick click waits for it
  // instead of being dropped.
  buttons.forEach((b) => {
    b.addEventListener("click", () => setAngle(Number(b.dataset.angle)));
  });
})();
