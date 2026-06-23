# <img src="icons/icon48.png" width="24" valign="middle"> Tab Trimmer

A lightweight Chrome extension that keeps your tab count under control — automatically closing the oldest unused tab in a window the moment you open one too many.

---

## How it works

Every time you open a new tab, Tab Trimmer checks the number of unpinned tabs in that window. If the count exceeds your configured limit it silently closes the least-recently-visited tab.

- **Pinned tabs are never touched.**
- **Discarded tabs** (already offloaded from memory by Chrome) are closed silently.
- **Active/loaded tabs** that get closed show a brief system notification with the page title so you know what was removed.
- The limit and tracking are **per window** — each window is managed independently.
- The extension icon shows a live badge with the current unpinned tab count for the focused window (blue when under the limit, red when at or over it, gray when disabled).

---

## Installation

> No build step required. Load directly from the source folder.

1. Clone or download this repository to a local folder.
2. Generate the extension icons (one-time, requires Python 3):
   ```bash
   cd tab-trimmer
   python3 generate_icons.py
   ```
3. Open Chrome and navigate to `chrome://extensions`.
4. Enable **Developer mode** (toggle in the top-right corner).
5. Click **Load unpacked** and select the `tab-trimmer` folder.
6. Pin the ✂ Tab Trimmer icon from the Chrome toolbar puzzle-piece menu.

To **reload** after editing source files, go back to `chrome://extensions` and click the ↺ refresh button on the Tab Trimmer card.

---

## Configuration

Click the toolbar icon to open the popup.

| Setting | Default | Description |
|---|---|---|
| **Enabled** | On | Toggle the extension on or off without uninstalling it. |
| **Tab limit per window** | 30 | Number of unpinned tabs allowed before automatic cleanup triggers. Minimum is 5. |
| **Clean up now** | — | Immediately trim the current window down to the configured limit. If already at or under the limit, closes the single oldest tab. Works even when the extension is disabled. |

Settings are saved automatically on change and persist across browser restarts.

---

## Permissions

| Permission | Why it's needed |
|---|---|
| `tabs` | Read tab state (pinned, discarded, last active) and close tabs. |
| `storage` | Persist settings and per-tab last-active timestamps. |
| `notifications` | Show a brief alert when a non-discarded tab is closed. |
| `windows` | Detect which window is focused to keep the badge count accurate. |

---

## Project structure

```
tab-trimmer/
├── manifest.json        Chrome extension manifest (MV3)
├── background.js        Service worker — tab event handling and cleanup logic
├── popup.html           Toolbar popup UI
├── popup.js             Popup logic (load/save settings, on-demand cleanup)
├── popup.css            Popup styles
├── generate_icons.py    Generates PNG icons (no dependencies, Python 3 only)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Notes

- **Tab age** is measured by last-activation time (i.e. when you last clicked on or switched to a tab). Tabs that were never activated since the extension was installed are treated as the oldest.
- Automatic cleanup fires **once per new tab opened** — if you're already over the limit before opening a new tab, only one extra tab is removed per open event. Use **Clean up now** to trim all excess at once.
- Tab tracking is stored in `chrome.storage.local` so it survives service-worker restarts.
