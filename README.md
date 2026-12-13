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

SnapTab replaces Chrome's new tab page with a customizable workspace. It combines search, shortcuts, folders, weather, date/time, Snap Feed RSS, wallpaper controls, and backup tools in a single Manifest V3 extension.

[Install SnapTab from the Chrome Web Store](https://chromewebstore.google.com/detail/snaptab/goaapjbfhojeakbmoimclndfpikjknna)

The app is shaped by familiar new tab productivity patterns, but it is its own implementation and product direction.

## Features

- Chrome Manifest V3 new tab override
- Full-viewport Canvas with movable and resizable widgets
- Search widget with configurable search providers and display options
- Shortcut Grid widget with paged top-level tiles
- Weather widget with location, units, display, and refresh controls
- Date & Time widget with clock/date display modes and color controls
- Snap Feed widget for RSS/Atom feeds with direct extension fetch, OPML import/export, feed checks, thumbnails, refresh, and per-feed item limits
- Shortcut add, edit, delete, reorder, and drag behavior
- Toolbar popup for saving the active website as a shortcut, with automatic website icon lookup
- Folder creation by dragging shortcuts together
- Folder edit, delete, child reorder, and drag-out promotion flows
- Cross-page tile drag using page-edge hover navigation
- User-uploaded image, GIF, and video wallpapers
- Wallpaper dim and blur controls
- Shortcut icons from brand matches, websites, uploaded images, or generated labels, with cropping and background removal in Icon Studio
- Settings drawer for search, grid, wallpaper, and backup controls
- JSON backup export and replace-only import
- Local-first persistence through Chrome storage and IndexedDB
- RSS feed fetching through a Manifest V3 background service worker with optional access to the feed hosts you add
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

## Load In Chrome

Build the extension:

```bash
npm run build
```

Then:

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `dist/` directory

After each new build, click the extension card's reload button in `chrome://extensions/`.

## Backup And Persistence

SnapTab is local-first. There is no backend account or sync service in the current app.

SnapTab stores settings and shortcuts in `chrome.storage.local` and keeps wallpaper and custom icon files in IndexedDB. The Vite development server uses `localStorage` for settings and shortcuts.

Portable JSON backups include settings, shortcuts, Snap Feed subscriptions, and available wallpaper and shortcut images. JSON backups exclude video wallpapers and cached articles. Importing a JSON backup replaces the current state after confirmation. OPML import and export cover Snap Feed subscriptions only.

When a feed needs access, Chrome prompts for the specific HTTP or HTTPS host. To test that permission flow, load the unpacked extension and open Snap Feed from SnapTab's new tab page.

## Project Docs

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

The workflow checks out `main`, auto-advances the release version if the current tag already exists, syncs `package.json`, `package-lock.json`, and `public/manifest.json` for the build, generates release notes from commits since the previous tag, and attaches both zipped (`snaptab-vX.Y.Z.zip`) and CRX3 (`snaptab-vX.Y.Z.crx`) packages from `dist/` to the release.
