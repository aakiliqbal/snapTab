# Chrome Web Store Listing & Submission Guide

Copy-paste-ready metadata, permission justifications, privacy disclosures, and checklist for publishing **SnapTab** on the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

---

## 1. Store Listing Copy

### Extension Name
```text
SnapTab — Modular New Tab & Widgets
```

### Summary (max 132 characters)
```text
A fast, local-first new tab with multi-page canvas, Web & AI search, live WebGL2 wallpapers, curated folders, and modular widgets.
```
*(130 characters — fits Chrome Web Store's 132-character limit.)*

### Category
- **Productivity** → **Tools** (or **Workflow & Planning**)

### Language
- English (United States)

### Detailed Description
```text
Transform your browser's new tab into a clean, fast, fully customizable workspace — with zero accounts, zero tracking, and local-first privacy.

CORE HIGHLIGHTS
• Multi-Page Canvas (Android-Launcher Style) — Organize widgets across multiple pages with infinite scrolling, smooth drag-and-drop across edges, automatic empty-page cleanup, a Home page selector, and a top page pill (hideable).
• 19 Smooth Page Transitions — Enjoy continuous trackpad/wheel scrubbing across Simple (Parallax), Cube (3D), Cylinder (3D), Revolving Door, Flip, Tablet, Depth, Card Stack, Zoom, Wipe, Throw, Accordion, Wheel, Fade, and more. Preview any animation directly on your real shortcuts and pages before saving.
• Web & AI Search Widget — Click the provider mark to switch between Google, Bing, Yahoo, Yandex, and DuckDuckGo or scroll on the search bar to flip smoothly into AI mode (Gemini, ChatGPT, Claude, Perplexity, or your own custom AI agents with {q} templates). Includes optional auto-copy prompt to clipboard for Gemini and Claude.
• Curated Default Shortcuts & Folders — New users start with organized folders inspired by popular fmhy.net categories (Google, Social, AI, Privacy, Developer, Image Tools, Audio, Reading, Education, Gaming, File & Text, and Design) with 65 bundled offline favicons — ready instantly with zero network calls.
• Modular Widget Store — Keep your new tab lightweight with Search and Shortcut Grid built in, and install optional widgets (Date & Time, Weather, Snap Feed RSS/Atom, or community repositories) on demand from GitHub-hosted widget repositories.
• Live WebGL2 Wallpapers & Media — Includes 4 interactive, dependency-free live backgrounds (Topography default, Balatro, Gradient Waves, and Acid Squares) with presets, speed control, mouse reaction, dim, and blur. Upload local images/GIFs/videos (up to 300 MB) or stream direct HTTPS wallpaper URLs.
• Global & Dynamic Widget Colors — Set one color for every widget, enable Dynamic mode to match widget gradients automatically to your active wallpaper, or override individual widgets.
• Full Portability & Backup — Export and import complete JSON backups (settings, shortcuts, folders, AI agents, wallpaper settings, widget repos, installed manifests, and widget caches) plus OPML support for RSS feeds.

PRIVACY FIRST
• No accounts, no cloud sync, no ads, no analytics, and no telemetry.
• All shortcuts, settings, and uploaded media stay on your device.
• Optional host permissions are requested only when you add a feed or widget requiring network access.
• 100% open source: https://github.com/aakiliqbal/snapTab
```

---

## 2. Single Purpose Statement (Privacy Practices Tab)

```text
SnapTab replaces the browser's new tab page with a customizable, local-first workspace featuring shortcuts, folders, web/AI search, wallpapers, and optional user-installed widgets.
```

---

## 3. Permission Justifications

Paste these exact justifications in **Privacy Practices → Permission Justification**:

| Permission | Justification |
| --- | --- |
| `storage` | Stores user shortcuts, folders, themes, wallpaper preferences, AI agents, widget repository URLs, installed widget manifests, and per-widget local caches in `chrome.storage.local`. |
| `unlimitedStorage` | Allows users to store custom high-resolution image, GIF, and video wallpapers (up to 300 MB) and edited shortcut icons locally in IndexedDB without hitting default extension quota limits. |
| `activeTab` | Temporarily reads the active tab's title, URL, and favicon only when the user clicks the SnapTab toolbar popup to add the current site as a shortcut. |
| Optional host permissions (`http://*/*`, `https://*/*`) | Never granted by default. Requested dynamically only when the user installs a widget or adds an RSS/Atom feed that requires fetching data from specific HTTP/HTTPS hosts. |

### Remote Code Check
- **Are you using remote code?** Select **No**.
  - All core extension JavaScript, CSS, shaders, icons, and fonts are bundled inside the uploaded `.zip`.
  - User-configured external `iframe` widgets load in sandboxed cross-origin `<iframe>` elements using the `postMessage` bridge (`snaptab:widget:v1`) and cannot execute code in the extension's privileged context. *(If reviewers ask about widget repositories, point to `docs/widget-sdk.md` and `docs/adr/0007-modular-widget-store.md`.)*

---

## 4. Data Usage Disclosures

On **Privacy Practices → Data usage**:

- **Personal data collected:** None.
- **Does SnapTab sell user data?** No.
- **Does SnapTab use data for advertising or creditworthiness?** No.
- **Certify all three Google Web Store Limited Use checkboxes:**
  1. Do not sell or transfer user data to third parties (except for approved use cases).
  2. Do not use or transfer user data for purposes unrelated to the item's single purpose.
  3. Do not use or transfer user data to determine creditworthiness or for lending purposes.
- **Privacy Policy URL:**
  ```text
  https://github.com/aakiliqbal/snapTab/blob/main/docs/PRIVACY.md
  ```
- **Homepage URL:**
  ```text
  https://github.com/aakiliqbal/snapTab
  ```
- **Support URL:**
  ```text
  https://github.com/aakiliqbal/snapTab/issues
  ```

---

## 5. Graphic Assets Checklist

| Asset | Required Size | Notes |
| --- | --- | --- |
| Store icon | `128×128` PNG | Use `public/icons/128x128.png` |
| Screenshots (1–5) | `1280×800` or `640×400` PNG/JPEG (no alpha) | Suggested shots: (1) Default Topography new tab + FMHY folders, (2) Search Web/AI switcher dropdown, (3) Multi-page Edit Mode + Widget Store, (4) Settings → Wallpaper (Live presets) & Dynamic Widget Color, (5) 3D Cylinder/Cube page transition mid-scroll |
| Small promo tile *(optional)* | `440×280` PNG/JPEG | Clean dark Topography background + SnapTab title |
| Marquee promo tile *(optional)* | `1400×560` PNG/JPEG | Hero overview for featured placement |

---

## 6. Build & Upload Steps

1. Build the latest Chrome package:
   ```bash
   npm run build
   ```
   *(Or trigger the GitHub Actions **Release** workflow to generate `snaptab-vX.Y.Z.zip` automatically.)*
2. Verify `dist/manifest.json` has the bumped version number.
3. Zip the contents of `dist/` (not the folder itself):
   ```bash
   cd dist && zip -r ../snaptab-cws.zip .
   ```
4. Upload `snaptab-cws.zip` in **Chrome Web Store Developer Dashboard → Package → Upload new package**.
5. Fill out **Store Listing**, **Privacy Practices**, and **Distribution** (Public / Unlisted).
6. Submit for review (typical review time: 1–3 business days).

## 7. Pre-Submission Checklist

- [ ] `npm run build` and `npm test` pass with zero errors.
- [ ] `public/manifest.json` version is strictly higher than the currently published Chrome Web Store version.
- [ ] Tested on a **fresh Chrome profile** (`chrome://extensions` → Developer mode → Load unpacked `dist/`).
- [ ] Verified default wallpaper is **Topography**, default folders (Google, Social, FMHY categories) show crisp icons (including `itch.io`), and Widget Store opens cleanly without errors.
- [ ] Verified `docs/PRIVACY.md` is accessible publicly on GitHub.
- [ ] Screenshots match the current UI and contain no personal emails/tokens/bookmarks.
