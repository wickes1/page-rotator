/* ============================================================
   Page Rotator — background.js  (MV3 service worker)
   No persistent state, and no storage access: content.js reads and writes
   chrome.storage; this worker only delivers the keyboard command.
   ============================================================ */

// The only schemes a content script can run on. chrome://, the Web Store,
// extension pages and about:blank are out; tab.url is also absent whenever the
// command's activeTab grant does not cover the page.
const SUPPORTED = ["http:", "https:", "file:"];

function isSupported(url) {
  try {
    return SUPPORTED.includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

// Try messaging the tab; if no receiver, inject the extension's files and
// retry. Throws, with the browser's reason, when the page cannot run them.
async function sendOrInject(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // Nothing is listening yet. Inject below; on a page that cannot take a
    // script at all (chrome://, the Web Store), that throws the real reason.
  }
  const target = { tabId };
  await chrome.scripting.insertCSS({ target, files: ["content.css"] });
  await chrome.scripting.executeScript({ target, files: ["body-shim.js"], world: "MAIN" });
  await chrome.scripting.executeScript({ target, files: ["content.js"] });
  return chrome.tabs.sendMessage(tabId, message);
}

async function toggleActiveTab(tab) {
  if (!tab || !tab.id) return;

  // The content script owns the state and every storage write, so a page that
  // cannot run it (Web Store, extension pages) never gets a stored setting.
  let problem = null;
  if (!isSupported(tab.url)) {
    problem = "this page cannot be rotated";
  } else {
    try {
      const res = await sendOrInject(tab.id, { type: "toggle" });
      if (!res || !res.ok) problem = (res && res.error) || "no answer from the page";
    } catch (err) {
      problem = err.message;
    }
  }
  // A shortcut has nowhere to show an error, so mark the tab and put the
  // reason in the button's tooltip. Opening the popup there shows the reason
  // and clears both (popup.js reads this title format). Navigating clears
  // them too.
  if (problem) console.warn("[Page Rotator] toggle failed:", problem, tab.url || "");
  await chrome.action.setBadgeText({ tabId: tab.id, text: problem ? "!" : "" });
  await chrome.action.setTitle({
    tabId: tab.id,
    title: problem ? `Page Rotator — Shortcut failed: ${problem}` : "Page Rotator"
  });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

// Keyboard command.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-rotation") return;
  const tab = await getActiveTab();
  await toggleActiveTab(tab);
});

// NOTE: No chrome.action.onClicked listener — default_popup is set in the
// manifest, so toolbar clicks open popup.html and never fire onClicked.
// Toolbar-driven toggling flows through popup.js. Background only handles the
// keyboard command. The manifest declares no host_permissions: the declarative
// content_scripts <all_urls> match injects content.js on normal loads, and the
// activeTab grant from the keyboard command (plus the scripting permission)
// authorizes sendOrInject's executeScript fallback for tabs open before install.
