/* ============================================================
   Page Rotator — background.js  (MV3 service worker)
   No persistent state, and no storage access: content.js reads and writes
   chrome.storage; this worker only delivers the keyboard command.
   ============================================================ */

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

// Try messaging the tab; if no receiver, inject content.js + content.css and retry.
async function sendOrInject(tabId, message) {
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

async function toggleActiveTab(tab) {
  if (!tab || !tab.id || !tab.url) return;
  const origin = originOf(tab.url);
  if (!origin || origin === "null") return; // unsupported scheme

  // The content script owns the state and every storage write, so a page that
  // cannot run it (Web Store, extension pages) never gets a stored setting.
  await sendOrInject(tab.id, { type: "toggle" });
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
