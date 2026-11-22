# Privacy Policy — Page Rotator

_Last updated: 2026-11-22_

Page Rotator does not collect, transmit, or sell any data. No analytics, no
telemetry, no remote server, no remote code.

## What it stores

Two things, saved in `chrome.storage.local` on your own machine:

- One entry for each site where rotation is switched on right now: the site's
  origin and the angle (90 / 180 / 270). Local `file://` pages share a single
  entry. Turning rotation off for a site deletes its entry.
- The last angle you used on any site, so the keyboard shortcut can re-apply
  it. It names no site.

```json
{ "https://example.com": { "enabled": true, "angle": 90 }, "lastAngle": 90 }
```

Nothing is saved from Incognito tabs: rotation there lasts until the tab is
reloaded or closed. They do read what is saved, so a site you keep rotated
opens rotated there too, and turning it off in an Incognito tab lasts only
until that tab reloads.

Version 1.0.0 kept an `"enabled": false` entry for a site after you turned
rotation off. Those entries stay until you rotate and un-rotate that site
again, or uninstall.

None of this leaves your browser. Uninstalling the extension removes it.

## What it accesses

| Permission | Why it's needed |
|---|---|
| `activeTab` | Apply rotation to the tab you're viewing when you trigger it. |
| `storage` | Remember the settings above, locally. |
| `scripting` | Inject the rotation stylesheet/script so the page can rotate. |
| Runs on every site (content script matches `<all_urls>`) | The rotation script is present on any page so it can rotate the comic you're reading and re-apply your saved rotation on reload. It reads no page content for any other purpose. No separate `host_permissions` is requested. A second, small script is loaded into the page's own context. It acts only while the page is rotated, handing three DOM calls on to the rotated frame so the page can still close its own overlays; it reads nothing and sends nothing. |

## What it does not do

- No data collection or transmission of any kind
- No tracking, fingerprinting, or analytics
- No advertising
- No remote code execution
- No access to your page data beyond applying the visual rotation

## Contact

Questions or concerns: open an issue at
<https://github.com/wickes1/page-rotator/issues>.
