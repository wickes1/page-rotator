# Privacy Policy — Page Rotator

_Last updated: 2026-06-11_

Page Rotator does not collect, transmit, or sell any data. No analytics, no
telemetry, no remote server, no remote code.

## What it stores

One small setting per site you rotate — whether rotation is on and the angle
(0 / 90 / 180 / 270) — saved in `chrome.storage.local` on your own machine:

```json
{ "https://example.com": { "enabled": true, "angle": 90 } }
```

This never leaves your browser. Uninstalling the extension removes it.

## What it accesses

| Permission | Why it's needed |
|---|---|
| `activeTab` | Apply rotation to the tab you're viewing when you trigger it. |
| `storage` | Remember the per-site rotation setting above, locally. |
| `scripting` | Inject the rotation stylesheet/script so the page can rotate. |
| Runs on every site (content script matches `<all_urls>`) | The rotation script is present on any page so it can rotate the comic you're reading and re-apply your saved rotation on reload. It reads no page content for any other purpose. No separate `host_permissions` is requested. |

## What it does not do

- No data collection or transmission of any kind
- No tracking, fingerprinting, or analytics
- No advertising
- No remote code execution
- No access to your page data beyond applying the visual rotation

## Contact

Questions or concerns: open an issue at
<https://github.com/wickes1/page-rotator/issues>.
