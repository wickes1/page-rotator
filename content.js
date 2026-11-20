/* ============================================================
   Page Rotator — content.js  (run_at: document_start)
   chrome.storage.local holds one entry per origin that is rotated right now,
   keyed by location.origin, plus the last angle used on any site:
     { "<origin>": { enabled: true, angle: 90|180|270 }, "lastAngle": 90|180|270 }
   ============================================================ */
(() => {
  "use strict";

  // Re-injection guard. content.js can arrive twice: once declaratively
  // (manifest content_scripts) and once imperatively (the inject-then-retry
  // fallback in background.js and popup.js). A second copy must no-op, or it
  // registers duplicate onMessage / storage.onChanged / popstate listeners and
  // double-builds the wrapper.
  if (window.__pageRotatorLoaded) return;
  window.__pageRotatorLoaded = true;

  // Rotation needs an HTML document: classes on <html>, a <body> to wrap. A
  // standalone SVG or XML file has neither, so stay inert there. Nothing then
  // waits on a body that never comes, and the popup sees no receiver and shows
  // its unsupported state.
  if (!(document.documentElement instanceof HTMLHtmlElement)) return;

  const ORIGIN = location.origin;
  const LAST_ANGLE_KEY = "lastAngle";
  const STAGE_ID = "pr-stage";
  const SCROLL_ID = "pr-scroll";
  const ROT_CLASSES = ["rot90", "rot180", "rot270"];
  const ANGLE_CLASS = { 90: "rot90", 180: "rot180", 270: "rot270" };
  const VALID = [0, 90, 180, 270];
  const LOG = "[Page Rotator]";
  const report = (err) => console.error(LOG, err);

  // Current in-page state mirror (kept in sync with storage).
  let state = { enabled: false, angle: 0 };
  // What the toggle shortcut turns on. Global, not per site: an "off" site has
  // no stored entry to remember its own angle in.
  let lastAngle = 90;
  let observer = null;
  let rootObserver = null;
  let observedBody = null;

  // After an extension update or reload this copy is orphaned: its chrome.*
  // calls throw, and a fresh copy is injected next to it. Its DOM listeners
  // and observers keep firing, so they must stand down or they re-apply a
  // rotation the new copy just removed.
  const orphaned = () => !chrome.runtime?.id;

  // ---- storage helpers ----
  // The promise forms reject when storage fails. The callback forms only set
  // chrome.runtime.lastError: a failed read then looked like "not rotated",
  // and a failed write like a saved setting that was gone on reload.
  async function readState() {
    const obj = await chrome.storage.local.get([ORIGIN, LAST_ANGLE_KEY]);
    const s = obj[ORIGIN];
    if (ANGLE_CLASS[obj[LAST_ANGLE_KEY]]) lastAngle = obj[LAST_ANGLE_KEY];
    return s && typeof s.angle === "number"
      ? { enabled: !!s.enabled, angle: VALID.includes(s.angle) ? s.angle : 0 }
      : { enabled: false, angle: 0 };
  }

  // Turning a site off removes its entry instead of storing an "off" record,
  // so storage never grows into a list of every site once rotated. Incognito
  // tabs write nothing at all; their rotation lives in the tab and ends with it.
  function writeState(next) {
    if (chrome.extension.inIncognitoContext) return Promise.resolve();
    return next.enabled
      ? chrome.storage.local.set({ [ORIGIN]: next, [LAST_ANGLE_KEY]: next.angle })
      : chrome.storage.local.remove(ORIGIN);
  }

  // ---- DOM construction (safe whether or not body exists) ----
  function bodyReady() {
    return new Promise((resolve, reject) => {
      if (document.body) return resolve();
      // Parsed and still no <body>: the page removed it. Waiting would hold
      // up every queued task, and every message after it, for good.
      const noBody = () => reject(new Error("the page has no <body> to rotate"));
      if (document.readyState !== "loading") return noBody();
      const t = setInterval(() => {
        if (document.body) {
          clearInterval(t);
          resolve();
        }
      }, 10);
      // Backstop: the parser has created body by DOMContentLoaded.
      document.addEventListener("DOMContentLoaded", () => {
        clearInterval(t);
        if (document.body) resolve();
        else noBody();
      }, { once: true });
    });
  }

  // Resolve once the full document is parsed (all top-level nodes exist). Used
  // for the FIRST build on a persisted reload so buildWrapper re-parents the
  // whole page at once instead of a half-parsed body (which causes FOUC and
  // strays the parser appends after the wrapper exists).
  function domParsed() {
    return new Promise((resolve) => {
      if (document.readyState !== "loading") return resolve();
      document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
    });
  }

  // Re-parent without resetting the node. appendChild removes and re-inserts,
  // which reloads every iframe (and restarts media) inside the moved subtree on
  // each toggle; moveBefore keeps that state. Older Chromium lacks it, and it
  // throws for nodes it cannot move atomically, so fall back to appendChild.
  function move(parent, node) {
    if (parent.moveBefore) {
      try {
        parent.moveBefore(node, null);
        return;
      } catch (err) {
        // Leaves a trace for "why did this iframe reload anyway?".
        console.debug(LOG, "moveBefore failed, appending instead:", node.nodeName, err);
      }
    }
    parent.appendChild(node);
  }

  // Returns the document's scroll offset for the caller to hand to the new
  // scroller. It cannot be assigned here: until the rot* class gives the stage
  // a size, #pr-scroll has nothing to scroll and drops the value.
  function buildWrapper() {
    if (document.getElementById(STAGE_ID)) return null; // idempotent
    // Preserve scroll position: the document was the scroller until now.
    const prevScroll =
      window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const stage = document.createElement("div");
    stage.id = STAGE_ID;
    const scroll = document.createElement("div");
    scroll.id = SCROLL_ID;
    // #pr-scroll is a div, not focusable by default; make PageDown/Space scroll
    // it without a prior click (render() focuses it once it has a size).
    scroll.tabIndex = -1;
    // The document no longer scrolls, so page code listening on window or
    // document (lazy loaders, infinite scroll) would never hear a scroll again.
    // Element scroll events do not bubble; replay each one where a document
    // scroll would have fired.
    scroll.addEventListener("scroll", () => {
      document.dispatchEvent(new Event("scroll", { bubbles: true }));
    }, { passive: true });
    // The stage goes into <body> first: moveBefore only works between two
    // connected parents.
    stage.appendChild(scroll);
    document.body.appendChild(stage);
    // Move ALL current body children into the scroller. We keep <body> itself
    // (re-parenting body breaks too many sites); only relocate its children.
    while (document.body.firstChild !== stage) {
      move(scroll, document.body.firstChild);
    }
    return prevScroll;
  }

  // Returns the scroller's offset for the caller to restore on the document.
  // Must run while the rot* class is still on <html>: without it the stage
  // collapses and scrollTop reads 0.
  function teardownWrapper() {
    const stage = document.getElementById(STAGE_ID);
    const scroll = document.getElementById(SCROLL_ID);
    if (!stage || !scroll) return null;
    const prevScroll = scroll.scrollTop || 0;
    while (scroll.firstChild) move(document.body, scroll.firstChild);
    stage.remove();
    document.dispatchEvent(new Event("pagerotator:unwrap"));
    return prevScroll;
  }

  // Non-rendered / framework-root tags we must NOT re-parent. Moving a <script>
  // re-executes it and breaks document.currentScript; moving a portal/overlay
  // root that a library mounts on <body> breaks its positioning/event
  // delegation. Leave those at body level.
  const SKIP_RELOCATE_TAGS = new Set([
    "SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT", "META", "TITLE", "BASE"
  ]);

  // ---- SPA guard: relocate stray top-level nodes back into the scroller ----
  // A page (or another extension) that undoes the rotation each time it is
  // applied, restoring its own <html> class or clearing unknown nodes out of
  // <body>, would turn re-rendering into an endless loop. Every step of it is
  // a microtask, so the tab would never paint again and freeze. Allow a burst
  // of repairs, then give up and show the page un-rotated: half undone, it
  // cannot scroll. The saved setting stays, so a reload or the popup tries
  // again.
  const REPAIRS_PER_SECOND = 10;
  let repairCount = 0;
  let repairWindow = 0;
  function repair() {
    const now = Date.now();
    if (now - repairWindow > 1000) {
      repairWindow = now;
      repairCount = 0;
    }
    repairCount++;
    if (repairCount <= REPAIRS_PER_SECOND) {
      run(render).catch(report);
      return;
    }
    // Every time past the limit, not just the first: rotating again within
    // the same second starts the fight over, and must end un-rotated too.
    if (repairCount === REPAIRS_PER_SECOND + 1) {
      console.warn(LOG, "the page keeps undoing the rotation; showing it un-rotated");
    }
    stopObserver();
    run(() => show({ enabled: false, angle: 0 })).catch(report);
  }

  function startObserver() {
    // A swapped-in <body> needs a fresh observer; the old one watches a
    // detached node.
    if (observer && observedBody !== document.body) stopObserver();
    if (observer) return;
    observedBody = document.body;
    observer = new MutationObserver((mutations) => {
      if (orphaned()) return stopObserver();
      const stage = document.getElementById(STAGE_ID);
      const scroll = document.getElementById(SCROLL_ID);
      if (!stage || !scroll) {
        // The page replaced <body>'s contents (innerHTML-style navigation) and
        // the stage went with them. Wrap the new contents.
        repair();
        return;
      }
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          // Only relocate rendered element nodes. Skip text/comment nodes and
          // non-rendered/framework-root tags.
          if (node.nodeType !== 1) continue;
          if (SKIP_RELOCATE_TAGS.has(node.tagName)) continue;
          // A new direct child of <body> that is NOT our stage = stray content.
          // That includes position:fixed overlays (lightbox, login modal): left
          // on <body> they sit under the opaque stage and cannot be seen.
          // Inside it they stay fixed, which the stage's transform re-roots to
          // the rotated frame, so they cover the page the way they were meant
          // to. They are not flattened; see neutralizeFixedSticky(). The page
          // can still close them with body.removeChild; see body-shim.js.
          if (node.parentNode === document.body && node !== stage) {
            move(scroll, node);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true });

    // The page can also undo the rotation from <html>: assigning className
    // drops the rot* class, and a Turbo-style navigation swaps in a whole new
    // <body>, leaving a black, unscrollable page. Re-render on either. Our own
    // class write lands here too and is a no-op; a page that strips the class
    // again every time is what repair() caps.
    rootObserver = new MutationObserver(() => {
      if (orphaned()) return stopObserver();
      const html = document.documentElement;
      if (document.body !== observedBody || !html.classList.contains(ANGLE_CLASS[state.angle])) {
        repair();
      }
    });
    rootObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      rootObserver.disconnect();
      observer = null;
      rootObserver = null;
    }
  }

  // ---- dimension vars (real visible box, scrollbar-gutter excluded) ----
  // clientWidth/clientHeight EXCLUDE the scrollbar and track the layout
  // viewport, so the rotated stage fills exactly the visible area on any
  // scrollbar mode (overlay or classic) and on fullscreen/resize. CSS falls
  // back to dvw/dvh before this runs at document_start.
  function syncDims() {
    const html = document.documentElement;
    html.style.setProperty("--pr-w", html.clientWidth + "px");
    html.style.setProperty("--pr-h", html.clientHeight + "px");
    // Unitless short/long ratio for content.css to fit a quarter-turned
    // fullscreen element; CSS cannot divide one length by another there.
    html.style.setProperty(
      "--pr-fit",
      Math.min(html.clientWidth / html.clientHeight, html.clientHeight / html.clientWidth)
    );
  }

  function clearDims() {
    const html = document.documentElement;
    html.style.removeProperty("--pr-w");
    html.style.removeProperty("--pr-h");
    html.style.removeProperty("--pr-fit");
  }

  // ---- apply / remove ----
  function applyClasses(angle) {
    const html = document.documentElement;
    html.classList.remove(...ROT_CLASSES);
    if (ANGLE_CLASS[angle]) {
      html.classList.add(ANGLE_CLASS[angle]);
      syncDims();
    } else {
      clearDims();
    }
  }

  // ---- neutralize the page's own fixed & sticky chrome ----
  // Flattens what is on screen at the moment the page is wrapped: headers,
  // toolbars, anything that would otherwise pin to an edge of the rotated
  // frame and cover the comic. Needs the computed value, so it has to be JS.
  // Runs once per wrap on purpose: a fixed element that is hidden now, or that
  // shows up later, is an overlay being opened (modal, lightbox, consent bar),
  // and flattening it would drop it into the page flow as a static block
  // instead of over the page.
  function neutralizeFixedSticky() {
    const scroll = document.getElementById(SCROLL_ID);
    if (!scroll) return;
    const els = scroll.querySelectorAll("*");
    for (const el of els) {
      const pos = getComputedStyle(el).position;
      if (pos !== "fixed" && pos !== "sticky") continue;
      // (Chromium before 105 has no checkVisibility; there everything counts
      // as visible rather than the whole pass throwing.)
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      el.classList.add("pr-neutralized");
    }
  }

  async function render() {
    await bodyReady();
    const active = state.enabled && state.angle !== 0;
    if (active) {
      // First build of a persisted reload must wait for the full parse so the
      // whole page is re-parented at once (no FOUC, no missed strays). The
      // rot* class on <html> + background:#000 (set at document_start) already
      // hides the un-rotated content during parsing.
      if (!document.getElementById(STAGE_ID)) await domParsed();
      const prevScroll = buildWrapper();
      // body-shim.js, in the page's world, now answers body.removeChild & co.
      // for the nodes in the scroller. On every render, not only a fresh
      // build: a <body> can come back already wrapped (a Turbo snapshot
      // restored on Back, a tab wrapped by the copy an update orphaned), and
      // that element has not been set up.
      document.dispatchEvent(new Event("pagerotator:wrap"));
      applyClasses(state.angle);
      // Transfer scroll to the new scroller, now that it has a size.
      if (prevScroll) document.getElementById(SCROLL_ID).scrollTop = prevScroll;
      if (prevScroll !== null) {
        neutralizeFixedSticky();
        // Keys go to the focused element, and <body> no longer scrolls. Take
        // focus only if nothing else has it (never out of a text field), and
        // without the scroll-into-view that focus() does by default.
        const focused = document.activeElement;
        if (!focused || focused === document.body) {
          document.getElementById(SCROLL_ID).focus({ preventScroll: true });
        }
      }
      startObserver();
    } else {
      stopObserver();
      const prevScroll = teardownWrapper();
      applyClasses(0);
      if (prevScroll !== null) {
        // Restore scroll to the document, now the scroller again.
        document.documentElement.scrollTop = prevScroll;
        document.body.scrollTop = prevScroll;
      }
    }
  }

  // ---- mutation serialization ----
  // setState/toggle/render do async DOM surgery across awaits. A fast double
  // Alt+Shift+R, a popup click mid-keyboard-toggle, or storage.onChanged firing
  // in flight can interleave two runs and split the DOM (teardown moving
  // children back to body while a concurrent build moves them in). Route every
  // mutating path through one promise chain so they run strictly in order.
  // A failed task must not stall the ones queued after it, so the chain goes
  // on either way, and the caller gets the failure to report. Handing it to
  // the next task instead (then(fn, fn)) passed it to code that ignored it.
  let queue = Promise.resolve();
  function run(fn) {
    const task = queue.then(() => fn());
    queue = task.catch(() => {});
    return task;
  }

  function normalize(next) {
    const s = {
      enabled: !!next.enabled,
      angle: VALID.includes(next.angle) ? next.angle : 0
    };
    if (s.angle === 0) s.enabled = false;
    if (s.enabled && s.angle === 0) s.angle = 90;
    return s;
  }

  // Render `next`. If that throws, render the previous state again before
  // passing the error on: the page goes back to how it was instead of staying
  // black and half-wrapped, and `state` never claims a rotation that is not
  // on screen.
  async function show(next) {
    const prev = state;
    state = next;
    try {
      await render();
    } catch (err) {
      state = prev;
      await render().catch((e) => console.error(LOG, "could not put the page back:", e));
      throw err;
    }
  }

  // Save only what rendered. Saved first, a rotation that fails to render
  // would come back on every reload as a black page that cannot scroll.
  async function commit(next) {
    await show(normalize(next));
    if (state.enabled) lastAngle = state.angle;
    await writeState(state);
  }

  // ---- public operations (called by messages) ----
  function setState(next) {
    return run(() => commit(next));
  }

  function toggle() {
    // Cycle: off -> last used angle -> off. (Angles are picked in the popup.)
    // Read `state` inside the queued task so a queued toggle sees the result of
    // the prior queued mutation, not a stale closure value.
    return run(() =>
      commit(state.enabled ? { enabled: false, angle: 0 } : { enabled: true, angle: lastAngle })
    );
  }

  // ---- viewport / fullscreen re-assert ----
  // Recompute the real visible dimensions (fullscreen/address-bar/resize all
  // change clientWidth/clientHeight) and re-add the class in case the site
  // stripped it. This is now load-bearing, not a no-op.
  function reassert() {
    if (orphaned()) return;
    if (state.enabled && state.angle !== 0) {
      applyClasses(state.angle);
    }
  }
  window.addEventListener("fullscreenchange", reassert);
  window.addEventListener("resize", reassert);

  // ---- SPA navigation ----
  // Only popstate is visible from here: pushState/replaceState calls made by
  // the page run in its own JS world, so they cannot be patched from a content
  // script. The observers in startObserver() catch what those navigations do
  // to the DOM instead.
  window.addEventListener("popstate", () => {
    if (!orphaned()) run(render).catch(report);
  });

  // ---- cross-tab / popup sync ----
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const la = changes[LAST_ANGLE_KEY];
    if (la && ANGLE_CLASS[la.newValue]) lastAngle = la.newValue;
    if (!changes[ORIGIN]) return;
    // No newValue = the entry was removed = another tab turned this site off.
    const nv = changes[ORIGIN].newValue || { enabled: false, angle: 0 };
    const same = nv.enabled === state.enabled && nv.angle === state.angle;
    if (same) return;
    run(() => show(normalize(nv))).catch(report);
  });

  // ---- message channel (popup + background) ----
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      // Every path must answer: `return true` below holds the channel open,
      // and a sender left without a reply waits until the tab goes away.
      try {
        if (!msg || typeof msg !== "object") {
          sendResponse({ ok: false });
          return;
        }
        if (msg.type === "toggle") {
          await toggle();
        } else if (msg.type === "set") {
          const angle = VALID.includes(msg.angle) ? msg.angle : 0;
          await setState({ enabled: angle !== 0, angle });
        } else if (msg.type === "get") {
          // Answer after what is already queued, the first render included
          // (it may still be waiting for the page to parse): report a
          // rotation only once it is on screen, and never the default "off"
          // for a tab that is about to rotate. A read that failed fails here.
          // Bounded: a page whose parsing never ends (a script that never
          // loads) holds that render back for good, and the popup would sit
          // blank. Its failure, if any, is the boot task's to log.
          const settled = run(() => stateLoaded).then(() => true);
          const late = new Promise((resolve) => setTimeout(resolve, 3000, false));
          if (!(await Promise.race([settled, late]))) {
            settled.catch(() => {});
            sendResponse({ ok: false, error: "the page has not finished loading" });
            return;
          }
        } else {
          sendResponse({ ok: false });
          return;
        }
        sendResponse({ ok: true, state });
      } catch (err) {
        // `state` is what the page shows now, so the popup lights the right
        // button next to the error.
        console.error(LOG, msg.type, "failed:", err);
        sendResponse({ ok: false, error: String((err && err.message) || err), state });
      }
    })();
    return true; // async response
  });

  // ---- boot: read persisted state and apply (serialized) ----
  const stateLoaded = readState();
  run(async () => {
    const saved = await stateLoaded;
    // Paint the rotation class on <html> NOW (document_start), before the
    // deferred parse-wait in render(). The html.rotXX { background:#000 } rule
    // hides the still-un-rotated content while the parser runs, killing the
    // flash-of-un-rotated-page on every persisted reload. render() then builds
    // the wrapper once the DOM is fully parsed. If that fails, show() takes
    // the class off again, so the page is readable un-rotated, not black.
    if (saved.enabled && saved.angle !== 0) {
      document.documentElement.classList.add(ANGLE_CLASS[saved.angle]);
    }
    await show(saved);
  }).catch((err) => console.error(LOG, "could not apply the saved rotation:", err));
})();
