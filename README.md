# Page Rotator

A Chrome/Brave MV3 extension that rotates the whole page 90°, 180°, or 270° so a
vertical webcomic runs the full length of a **physically turned** laptop screen.
Rotation state is remembered per site (`origin`) and survives page reloads and
native fullscreen.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hkoiffknlhnokmpnoocemamlciepneag?label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/page-rotator/hkoiffknlhnokmpnoocemamlciepneag)

**[Install from the Chrome Web Store →](https://chromewebstore.google.com/detail/page-rotator/hkoiffknlhnokmpnoocemamlciepneag)**

![Before and after — the same webcomic, finally using the full length of the screen](store/screenshot-1-compare.png)

## Why

Reading a long vertical comic on a laptop wastes most of the screen. Turn the
extension on, enter fullscreen, and physically rotate the laptop 90° — the comic
now runs down the full height of the (now-tall) physical screen.

## How it works (geometry)

The extension injects a fixed, full-viewport frame (`#pr-stage`) sized to the
**swapped** viewport and rotates it about its top-left corner, then translates
it back into the viewport. Page content lives inside an un-rotated child
(`#pr-scroll`) that the browser scrolls natively — so scrolling stays normal
while only the visual frame turns. The frame fills the viewport exactly. The
page lays out inside it as it would in a window that wide, and a block or image
narrower than the frame is centered, so a comic narrower than the swapped width
(the screen's height) sits in the middle with a black bar on each side rather
than against one edge.

Dimensions are driven by CSS custom properties (`--pr-w` / `--pr-h`) that
content.js sets from `documentElement.clientWidth`/`clientHeight` on
load/resize/fullscreen. Those measurements exclude the scrollbar gutter, so the
fill is exact on both overlay- and classic-scrollbar setups (plain `100vw` can
include the gutter and open a thin gap). The vars fall back to `dvw`/`dvh`
before the first JS pass, so dynamic-viewport mobile engines also track the
visible box.

| Angle | Result |
|-------|--------|
| 90°   | Clockwise. Comic's top maps to the screen's right edge. |
| 270°  | Counter-clockwise. Comic's top maps to the screen's left edge. |
| 180°  | Upside down (flip convenience, rarely the reading mode). |

## Install

**[Install from the Chrome Web Store →](https://chromewebstore.google.com/detail/page-rotator/hkoiffknlhnokmpnoocemamlciepneag)** — Brave, Chrome, and other Chromium browsers. Pin it from the puzzle-piece menu for a toolbar button.

### From source (load unpacked)

1. Download/clone this folder so all files sit together (`manifest.json`,
   `content.js`, `content.css`, `body-shim.js`, `background.js`, `popup.*`).
2. Open the extensions page:
   - **Brave:** `brave://extensions`
   - **Chrome:** `chrome://extensions`
3. Toggle **Developer mode** ON (top-right).
4. Click **Load unpacked** and select this folder.
5. Pin it from the puzzle-piece menu for a toolbar button.

## Supported browsers

Any Chromium browser — the rotation is a standard MV3 visual transform, so there
is no per-OS difference.

| Browser | Install |
|---|---|
| Chrome | Web Store, or load unpacked. |
| Brave | Web Store (same listing), or load unpacked. |
| Edge / Arc / other Chromium | Web Store, or load unpacked. |

## Set or change the keyboard shortcut

Default toggle shortcut: **Option (⌥) + Shift + R** on macOS, **Alt + Shift + R**
on Windows and Linux. This is deliberately *not* `Cmd`/`Ctrl + Shift + R` (that's
hard-reload). The popup shows whichever shortcut is currently bound.

To view or rebind it:

- **Brave:** open `brave://extensions/shortcuts`
- **Chrome:** open `chrome://extensions/shortcuts`

Find **Page Rotator → Toggle page rotation**, click the input, and press your
desired combination. On macOS, `Ctrl` in this dialog maps to the literal Control
key (it appears as `MacCtrl` internally); `⌥`/`Option` shows as `Alt`.

## Usage — reading workflow

1. Open the comic.
2. **Toggle rotation:** press **⌥ + Shift + R** (macOS) or **Alt + Shift + R**
   (Windows/Linux), or click the toolbar button and choose **90°** (or **270°**).
   The page rotates in place. The shortcut re-applies the angle you used last
   (90° the first time).
3. **Go fullscreen:** press **Ctrl + Cmd + F** (`⌃⌘F`) on macOS or **F11** on
   Windows/Linux. The rotation re-fits the new, larger viewport automatically.
4. **Physically turn the laptop 90°** so the screen is now tall:
   - Choose **90°** if you rotate the laptop **counter-clockwise** (the screen's
     right edge becomes the new top).
   - Choose **270°** if you rotate the laptop **clockwise** (the screen's left
     edge becomes the new top).
   - Pick whichever matches the direction you physically turn — both use the
     screen identically; only the reading direction differs. (`rotate(90°)` is a
     clockwise transform of the *content*, so the panel must be physically
     turned the opposite way to read upright.)
5. Scroll normally with the trackpad. The comic advances down the now-vertical
   physical screen.
6. To stop: press the shortcut again (or click **Off**), then exit fullscreen
   and turn the laptop back.

## The one honest limitation

**CSS media queries do not reflow.** Rotation is a pure visual transform — the
page still *thinks* it's in its original (portrait) viewport, so responsive text
sites won't re-lay-out to the new shape; you'd just get sideways desktop text.

This is **fine for image-based comics** (and any fixed-width image content),
which is exactly what this is built for. `position: fixed`/`sticky` chrome that
is on screen when you rotate (headers, toolbars) is neutralized automatically,
whether it's set inline *or* via a stylesheet/class — content.js reads each
element's computed position and flattens those to `static` so they scroll with
the comic instead of pinning to an edge of the rotated frame. Fixed elements
that appear afterwards (a lightbox, a login modal, a consent bar) are left
alone, so they open over the rotated page. They move into the rotated frame
with the rest of the page, and a small script in the page's own context
(`body-shim.js`) passes the page's `document.body.removeChild()` /
`insertBefore()` / `replaceChild()` calls on to the frame, so the page can still
close them.

## How it compares

The category leader is [**Webpage Rotator**](https://chromewebstore.google.com/detail/webpage-rotator/kbgnmligkgbfigdjdjdahpgmklejinjn)
— ~20k users, 4.1★. It rotates 90° per click with a plain CSS transform, and its
own top reviews name the same three problems: the page keeps its wide shape,
black bars appear on the sides, and *"how do I scroll?"*. Page Rotator is built to
fix exactly those.

| | **Page Rotator** | **Webpage Rotator** (leader) |
|---|---|---|
| Scroll after rotating | Native — the trackpad scrolls as usual | Reviewers ask *"how do I scroll?"* |
| Fills the screen | Frame fills the exact viewport; a comic narrower than the screen's height is centered between black bars | Black bars on the sides |
| Shape after 90° | Swaps to the turned (tall) shape | Stays wide — the top complaint |
| Remembers per site | Yes, across reloads | Stateless — reload resets to 0° |
| Survives fullscreen | Re-fits on `⌃⌘F` | Not addressed |
| Site's fixed/sticky chrome | Flattened so it scrolls along | Left pinned sideways |

Figures from the Chrome Web Store (2026-06). The visual-only trade-off below
applies to every rotator in this category, this one included.

## Screenshots

**Before** — a tall webcomic uses a thin strip; most of the screen sits empty:

![Before: a vertical webcomic centered in a narrow column on a wide laptop screen](store/screenshot-2-before.png)

**After** — rotate 90°, turn the laptop, and the comic runs the length of the screen:

![After: the same comic rotated to fill the full height of a turned screen](store/screenshot-3-after.png)

## Permissions & privacy

No data leaves your browser — no analytics, no telemetry, no remote code. The
only stored state is one entry per site that is currently rotated (its origin +
angle) and the last angle you used, in `chrome.storage.local`, removed on
uninstall. Turning a site off deletes its entry; Incognito tabs store nothing.

| Permission | Why |
|---|---|
| `activeTab` | Apply rotation to the tab you trigger it on. |
| `storage` | Remember the per-site rotation and the last angle, locally. |
| `scripting` | Inject the rotation stylesheet/script. |
| Content script on `<all_urls>` | Present on any page so it can rotate the comic and re-apply your saved rotation on reload. No separate `host_permissions`; reads no page content for anything else. A second, small script (`body-shim.js`) runs in the page's own context, only so the page can still close its overlays while rotated; it reads nothing. |

Full [Privacy Policy](PRIVACY.md).
