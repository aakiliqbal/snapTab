<div align="center">

# SnapTab

SnapTab is a local-first Chrome new tab extension for building a personalized, fast, and portable browser start surface.

<img
    alt="demo"
    src="./assets/demo.gif"
    width="100%"
  />
<img
    alt="screenshot_01"
    src="./assets/screenshot_01.png"
    width="100%"
  />

[![Chrome Extension](https://img.shields.io/badge/Chrome_Extension-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7.1-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Zustand](https://img.shields.io/badge/Zustand-5.0-443E38)](https://zustand-demo.pmnd.rs/)
[![Vitest](https://img.shields.io/badge/Vitest-4.1-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![Playwright](https://img.shields.io/badge/Playwright-1.59-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev/)
[![Visitors](https://api.visitorbadge.io/api/visitors?path=aakiliqbal%2FsnapTab&label=Visitors&countColor=%232EAD33&style=flat)](https://visitorbadge.io/status?path=aakiliqbal%2FsnapTab)

</div>

---

## Overview

SnapTab replaces Chrome's and Firefox's new tab page with a customizable, modular workspace. **Search** (with Web & AI modes) and **Shortcut Grid** ship built-in as core widgets, while **Date & Time**, **Weather**, **Snap Feed (RSS)**, and third-party widgets install on demand from Komikku-style repositories (default: [snapTab-widgets](https://github.com/aakiliqbal/snapTab-widgets)) through the right-side **Widget Store**.

[Install SnapTab from the Chrome Web Store](https://chromewebstore.google.com/detail/snaptab/goaapjbfhojeakbmoimclndfpikjknna)

The app is shaped by familiar new tab productivity patterns, but it is its own implementation and product direction.

## Features

- Chrome & Firefox Manifest V3 new tab override (`dist/` and `dist-firefox/`)
- Full-viewport Canvas with movable, resizable, and snap-guided widgets
- **Multi-page Canvas** (Android-launcher style): organize widgets across pages with infinite scrolling, smooth edge drag-and-drop across pages, automatic empty-page cleanup, a Home page selector, and a top page pill (hideable for both canvas and shortcut grid)
- **Modular Widget Store** (Komikku-style repo URLs): browse, install, update, switch repository sources, soft-uninstall (preserves settings & cached data), or reset widgets — hardened with an `OverlayErrorBoundary` and cache sanitization so the store never blanks the page
- **Global & Dynamic Widget Color**: set one color for all widgets (with individual widget overrides) or enable **Dynamic** mode to match widget surface and gradient colors automatically to your active wallpaper using a curated swatch + hex picker
- **Search widget** with:
  - Clickable provider mark dropdown to switch engines (**Google, Bing, Yahoo, Yandex, DuckDuckGo**) or AI agents without opening settings
  - Inertia-proof scroll up/down gesture on the search bar to flip smoothly between **Web Search** and **AI** modes (**Gemini, ChatGPT, Claude, Perplexity**, plus custom agents)
  - Custom AI agent manager in settings with `{q}` URL templates and an awaited **copy prompt to clipboard** fallback (enabled by default for Gemini & Claude, with toast confirmation)
- **Curated Default Folders & Offline Favicons**: new users start with organized folders inspired by popular [fmhy.net](https://fmhy.net/) categories (**Google**, **Social**, **AI**, **Privacy**, **Developer**, **Image Tools**, **Audio**, **Reading**, **Education**, **Gaming**, **File & Text**, **Design**) and 65 bundled local favicons (`public/icons/defaults/`) — zero network calls required
- **Shortcut Grid & Canvas Page Transitions**:
  - Paged top-level tiles, folders, cross-page drag, and Icon Studio (crop & background removal)
  - All **19 Supernova + SnapTab page transitions** (**Simple Parallax, Cube 3D, Cylinder 3D, Revolving Door, Flip, Flip Vertical, Tablet, Depth, Card Stack, Zoom, Zoom Fade, In and Out, Glass, Wipe, Throw, Accordion, Wheel, Fade, None**)
  - Crisp, inertia-proof trackpad/wheel and drag scrubbing on both Shortcut Grid and Canvas pages
  - Live **on-page preview** for both Shortcut Grid and Canvas page transitions (works on 1-page and multi-page layouts)
- **External store widgets** ([snapTab-widgets](https://github.com/aakiliqbal/snapTab-widgets)): **Date & Time** (including Samsung One UI-style stacked vertical clock), **Weather**, and **Snap Feed (RSS/Atom)** — rendered in sandboxed iframes with full custom settings UIs and instant cached startup via `storageSnapshot`
- **Live React Bits Backgrounds** (zero external dependencies, lazy-loaded WebGL2, mouse interactive, opening entrance animation, auto-paused when hidden):
  - **Topography** *(default — 7 presets)*, **Balatro** *(7 presets)*, **Gradient Waves** *(5 presets)*, and **Acid Squares** *(7 presets)*
  - Organized **Live | Upload | URL** tabs in **Settings → Wallpaper** with speed slider, mouse reaction toggle, dim, and blur controls
- User-uploaded image/GIF wallpapers (up to 4K) and video wallpapers (MP4, WebM, Ogg up to **300 MB**, no duration limit), plus direct `http(s)` image/video URL streaming (zero local storage)
- Toolbar popup for saving the active website as a shortcut, with automatic website icon lookup
- JSON backup export/import (schema v3) covering all settings, shortcuts, AI agents, live wallpaper configs, remote URL wallpapers, widget repos, installed manifests, and scoped `snapTabWidgetData:*` caches
- Local-first persistence through `chrome.storage.local` / `browser.storage.local` and IndexedDB, with self-write filtering to prevent redundant rehydration
- Reduced motion support

## Technology

- React 19
- TypeScript
- Vite
- Chrome Extension Manifest V3
- Zustand for state management
- Immer for immutable store updates
- Motion for animation with reduced motion support
- Simple Icons for brand icon matching
- Vitest for unit tests
- Playwright for browser smoke tests

## Development

For implementation details and current architecture notes, see [docs/development.md](docs/development.md), [docs/hld.md](docs/hld.md), and [docs/lld-drag-drop.md](docs/lld-drag-drop.md).

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:5173/
```

Run unit tests:

```bash
npm test
```

Run the browser smoke test:

```bash
npm run test:smoke
```

## Load In Chrome & Firefox

Build for Chrome (`dist/`):

```bash
npm run build
```

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `dist/` directory

Build for Firefox (`dist-firefox/`):

```bash
npm run build:firefox
```

1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on...**
3. Select `dist-firefox/manifest.json`

After each new build, click the extension card's reload button in `chrome://extensions/` (or Firefox debugging page).

## Backup And Persistence

SnapTab is local-first. There is no backend account or sync service.

SnapTab stores settings, shortcuts, widget repos, installed widget manifests, and scoped per-widget data (`snapTabWidgetData:*`) in extension local storage (`chrome.storage.local` / `browser.storage.local`). Uploaded wallpaper images/videos and custom shortcut icons are stored in IndexedDB (`snapTabMedia`); video blobs are kept out of the in-memory LRU cache to limit RAM usage, while direct URL wallpapers stream without using local storage. The Vite dev server uses `localStorage`.

Portable JSON backups (schema v3, backwards-compatible with v2 imports) include:
- All canvas/widget settings, placements, visual styles, and custom AI agents
- Live wallpaper selection, preset, speed, and mouse-reaction preferences
- Remote URL image/video wallpapers and available uploaded images
- Widget repository URLs, installed widget records (with cached manifests), and `widgetData` (`snapTabWidgetData:*`)

Local IndexedDB video blobs are excluded from JSON backups. Importing a JSON backup replaces the current state after confirmation. OPML import and export cover Snap Feed subscriptions only.

When a feed needs access, Chrome/Firefox prompts for the specific HTTP or HTTPS host.

## Project Docs

- [Chrome Web Store Listing & Submission Guide](docs/CHROME_WEB_STORE.md)
- [Widget SDK & Repository Authoring Guide](docs/widget-sdk.md)
- [ADR 0007: Modular Widget Store](docs/adr/0007-modular-widget-store.md)
- [Privacy policy](docs/PRIVACY.md)
- [Development notes](docs/development.md)
- [High-level design](docs/hld.md)
- [Drag-and-drop low-level design](docs/lld-drag-drop.md)
- [Architecture review](docs/architecture-review.md)
- [Roadmap issues](docs/roadmap-issues.md)

## Releases

Releases are manual. When you intentionally want a new version:

1. Merge the release-ready changes to `main`.
2. Run the `Release` workflow from GitHub Actions on `main`.

The workflow checks out `main`, auto-advances the release version if the current tag already exists, syncs `package.json`, `package-lock.json`, and `public/manifest.json` for the build, generates a grouped, beautified Markdown changelog from commits via `scripts/generate-changelog.mjs`, and attaches both zipped (`snaptab-vX.Y.Z.zip`) and CRX3 (`snaptab-vX.Y.Z.crx`) packages from `dist/` to the release.
