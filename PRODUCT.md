# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Power users and researchers using Chrome who want an Android-style home-screen launcher for their browser—a fast, customizable start surface to aggregate RSS/Atom feeds, organize web shortcuts and folders, and view daily utilities (search, weather, date/time) in one dashboard.
- **Primary job:** Open a new tab to launch frequent destinations from a spatial home-screen grid, scan live subscribed feeds and weather/time context, and save or organize new links without leaving the browser or creating an account.

## Product Purpose

SnapTab brings the tactile, customizable home-screen launcher experience of Android launchers (like Nova Launcher and Smart Launcher) and browser start-page launchers (like Infinity New Tab Pro) into Chrome's new tab in a single Manifest V3 extension (`newtab.html` + `popup.html`). Success means fast startup on every new tab, zero vertical browser scrolling, effortless spatial arrangement of widgets, icons, and folders, and complete user ownership via portable local backups.

## Positioning

Unlike cloud-hosted or account-gated browser launchers (such as Infinity New Tab Pro's cloud-synced model), SnapTab delivers Android-launcher ergonomics—freeform movable/resizable widgets, paged icon grids, drag-to-combine folders, cross-page dragging, and custom icon/wallpaper personalization—while remaining strictly local-first with zero telemetry, zero backend accounts, portable local JSON/OPML backups, and direct extension-worker RSS/Atom fetching under user-granted optional host permissions.

## Operating Context

- **Environment:** Chrome Manifest V3 extension (`chrome-extension://.../newtab.html` for the New Tab Surface and `popup.html` for the Toolbar Popup), plus Vite web dev/preview (`http://localhost:5173/`) with `localStorage` fallback.
- **Workflows:** Launching and organizing shortcuts/folders (including drag-to-combine folders and cross-page dragging), adding the current active tab via the Toolbar Popup, cropping/removing backgrounds on shortcut icons in Icon Studio, arranging and resizing Canvas widgets in Canvas Edit Mode, subscribing/checking/exporting RSS/Atom feeds in Snap Feed, and backing up/restoring full state via JSON.

## Capabilities and Constraints

- **Strictly local-first (v1):** No backend, account system, sync service, analytics, or telemetry. Runtime state persists in `chrome.storage.local` (`localStorage` fallback in dev), and uploaded images, GIFs, and MP4/WebM/Ogg video wallpapers persist locally in IndexedDB (`snapTabMedia`), with automatic migration from legacy inline data URLs.
- **Zero browser scroll on main surface:** The Canvas and all enabled widgets stay clamped to the viewport; overlays (Settings Drawer, Folder Panel, modals) may scroll internally.
- **Widget architecture:** Five single-instance widgets (`search`, `shortcutGrid`, `weather`, `dateTime`, `rss`) rendered on a logical grid Canvas; disabled widgets retain settings and last placement without reserving space.
- **Privacy & permissions:** Manifest declares `storage`, `unlimitedStorage`, `activeTab` (used only when opening the Toolbar Popup), and `optional_host_permissions` (`http://*/*`, `https://*/*`) requested per feed domain for background-worker RSS/Atom fetches. Weather uses Open-Meteo geocoding and forecast endpoints with local caching.
- **Portability boundaries:** JSON backups replace state on import and materialize stored image assets as data URLs while skipping video wallpapers; OPML import/export is scoped strictly to Snap Feed subscriptions.

## Brand Commitments

- **Name:** SnapTab.
- **Product model & inspiration:** Android-style browser launcher ergonomics inspired by Nova Launcher, Smart Launcher, and Infinity New Tab Pro—adapted for local-first ownership with portable local backups rather than cloud accounts or copied code/assets.
- **Voice:** Plain-spoken, practical, transparent about local storage, permissions, and destructive actions (e.g., replace-only backup/OPML confirmations).
- **Privacy commitment:** Documented in `docs/PRIVACY.md` — no personal data collection or third-party tracking.

## Evidence on Hand

- Extension manifest and background worker: `public/manifest.json`, `public/background.js`.
- Product and architecture docs: `README.md`, `CONTEXT.md`, `docs/PRIVACY.md`, `docs/hld.md`, `docs/lld-drag-drop.md`, `docs/adr/`.
- Visual assets: `assets/demo.gif`, `assets/screenshot_01.png`, extension icons in `public/icons/`.
- Automated verification: 18 Vitest unit test files (`npm test`) and 24 Playwright smoke specs in `tests/smoke/smoke.spec.ts` (`npm run test:smoke`).

## Product Principles

1. **Local-first by default:** All user configuration, shortcuts, feeds, and media live on the user's device and remain exportable via local backup without an account.
2. **Launcher-grade spatial control:** Paged icon grids, gesture-driven folders, and a freeform non-scrolling widget canvas give desktop browsing the immediacy and tactile organization of an Android home-screen launcher.
3. **Explicit, minimal permissions:** Request site host access only when subscribing/checking RSS feeds and read active tab metadata only on explicit popup invocation.
4. **Preserve user state:** Migrations, local backups, and storage writes must validate schemas, surface errors clearly, and avoid silent data loss.

## Accessibility & Inclusion

- Target **WCAG AA** contrast across all themes (`dark`, `light`, `neon`, `cyberpunk`), including desktop and compact window sizes.
- Full keyboard accessibility across widgets, page navigation, dialogs (with focus restoration and Escape dismissal), and visible `:focus-visible` indicators.
- Support `prefers-reduced-motion` across all CSS and Motion animations without hiding meaningful state feedback.
