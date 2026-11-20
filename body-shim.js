/* ============================================================
   Page Rotator — body-shim.js  (world: MAIN, run_at: document_start)
   While a page is rotated, content.js keeps the page's top-level nodes inside
   #pr-stage > #pr-scroll instead of directly on <body>. Page code still treats
   them as children of <body>: a React portal or a lightbox closes with
   body.removeChild(node), which then throws NotFoundError, and React unmounts
   the whole app. So while the page is wrapped, <body> passes removeChild,
   insertBefore and replaceChild for those nodes on to the scroller that holds
   them. This has to run in the page's own JS world: the content script's
   isolated world has its own copies of the DOM methods, which page code never
   calls.
   ============================================================ */
(() => {
  "use strict";

  // A node content.js moved from <body> into the scroller. Every other call
  // gets the browser's own behavior, errors included.
  function lent(body, node) {
    const scroll = node && node.parentNode;
    return !!scroll && scroll.id === "pr-scroll" &&
      !!scroll.parentNode && scroll.parentNode.id === "pr-stage" &&
      scroll.parentNode.parentNode === body;
  }

  // Node.prototype is read on every call, so a patch the page makes to these
  // methods itself still runs.
  const forward = {
    removeChild(child) {
      return lent(this, child)
        ? child.parentNode.removeChild(child)
        : Node.prototype.removeChild.apply(this, arguments);
    },
    insertBefore(node, ref) {
      return lent(this, ref)
        ? ref.parentNode.insertBefore(node, ref)
        : Node.prototype.insertBefore.apply(this, arguments);
    },
    replaceChild(node, child) {
      return lent(this, child)
        ? child.parentNode.replaceChild(node, child)
        : Node.prototype.replaceChild.apply(this, arguments);
    }
  };

  // Set on the <body> element itself and only while the page is wrapped, so an
  // un-rotated page keeps the browser's own methods everywhere. content.js
  // fires these events; DOM events reach every JS world.
  document.addEventListener("pagerotator:wrap", () => {
    for (const [name, fn] of Object.entries(forward)) {
      Object.defineProperty(document.body, name, { value: fn, configurable: true, writable: true });
    }
  });
  document.addEventListener("pagerotator:unwrap", () => {
    for (const [name, fn] of Object.entries(forward)) {
      if (Object.getOwnPropertyDescriptor(document.body, name)?.value === fn) delete document.body[name];
    }
  });
})();
