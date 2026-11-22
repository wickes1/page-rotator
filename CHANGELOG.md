# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] — 2026-11-22

### Changed

- The popup shows the toggle shortcut that is actually bound (it differs per
  OS and can be rebound) instead of a fixed "Option+Shift+R".
- The extension description says "laptop" rather than "MacBook"; the README
  lists the Windows/Linux shortcuts and describes the black bars beside a comic
  narrower than the screen.
- Stored data is now exactly: one entry per site that is rotated right now
  (origin + angle), and the last angle used on any site. Turning rotation off
  deletes the site's entry instead of keeping an "off" record for every site
  ever rotated.
- The keyboard shortcut turns rotation on at the last angle you used (on any
  site) instead of always 90°.
- Incognito tabs store nothing: rotation there lasts until the tab is reloaded
  or closed. They still follow what is saved, so turning a saved site off in
  an Incognito tab lasts only until that tab reloads.

### Fixed

- Pages that cannot be rotated — browser pages, the Chrome Web Store, other
  extensions' pages, local files without file access — now show "unsupported
  page" with the buttons disabled, and nothing is saved for them. Some of
  these used to light a button and store a setting while the page did nothing.
  The popup says why where it can, and for a local file how to allow file
  access.
- When rotating fails on a page, the popup shows the error and lights the
  button for what the page really shows. A click used to do nothing at all.
  The keyboard shortcut marks the toolbar button with "!" when it cannot
  rotate a page; the button's tooltip, and the popup opened there, say why.
- The popup now works on tabs that were already open when the extension was
  installed or updated: it rotates them, and can turn rotation off again. A
  button only lights up when the page has actually rotated.
- Images the site sizes itself, in its CSS or with a `height` attribute
  (logos, avatars, icons), keep that size while rotated instead of growing to
  their full natural size. An image whose `width` and `height` attributes do
  not match its own proportions is still shown at its own proportions.
- A rotated page keeps the site's own layout: it is laid out at the frame's
  width exactly as in a window that wide. Top-level blocks used to shrink to
  their content, so a full-width header became a short centered bar, a 60%
  column shrank to a few words' width, comic panels set to the column's width
  showed smaller than the site makes them, a grid of cards fell to one column,
  and links on one line stacked. Blocks and images narrower than the frame are
  still centered between the black bars.
- Modal dialogs (`dialog.showModal()`) and elements put into fullscreen (a
  video, a reader's own fullscreen mode) turn with the page instead of showing
  sideways on top of it. At 90° and 270° a fullscreen element is scaled down to
  fit, because the browser fixes its size to the un-rotated screen.
- Space, Page Down and the arrow keys scroll the rotated page straight away,
  without clicking on it first.
- Pages that load images as you scroll (listening for scroll on the window)
  keep loading them while rotated.
- Overlays that open after the page is rotated — lightboxes, login modals,
  consent bars — now appear over the rotated page. They used to be hidden
  behind it, or dropped into the page flow as a plain block.
- Closing a modal or menu that the page put on `<body>` while rotated (a
  React portal, a lightbox) works. Some used to throw an error instead, which
  could unmount the whole page and leave the overlay stuck on screen.
- Content the site positions absolutely (page numbers, next/previous buttons)
  scrolls with the rotated page; below the first screen it used to stay out of
  reach.
- Embedded frames (players, comment boxes, ads) no longer reload every time
  rotation is switched on or off, on browsers that support `moveBefore()`.
- Your scroll position is kept when you rotate and when you turn rotation off;
  both used to jump back to the top of the page.
- Rotation now repairs itself when the site rewrites the `<html>` class list or
  swaps the page body during in-site navigation, instead of leaving a black,
  unscrollable page until the next window resize. A page that undoes it every
  time is shown un-rotated after a few tries, rather than freezing the tab.
- Opening an SVG or XML file directly no longer leaves the popup waiting on a
  page that can never rotate; such documents are reported as unsupported.
- A rotation that fails to apply puts the page back the way it was and is not
  saved. It used to be saved anyway, and came back as a black page that could
  not scroll on every reload. Errors (including a failed save) are logged to
  the page's console instead of vanishing.

## [1.0.0] — 2026-06-11

### Added

- Rotate the active page 90°, 180°, or 270° from the toolbar popup or with
  `⌥ + Shift + R`.
- Per-origin persistence: rotation state is remembered per site and survives
  reloads.
- Re-fit on native fullscreen (`⌃⌘F`) and on window resize.
- Native vertical scrolling preserved after rotation — content lives in an
  un-rotated scroll container, so the trackpad still scrolls the page normally.
- Automatic neutralizing of the page's own `fixed`/`sticky` headers, cookie
  bars, and chat widgets while rotated, whether set inline or via a stylesheet.
- Exact viewport fill computed from `clientWidth`/`clientHeight`, so there's no
  black gap on either overlay or classic scrollbars.
