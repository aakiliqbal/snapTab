# Development Notes

This document captures current SnapTab implementation notes. Detailed architecture docs live in `docs/hld.md` and `docs/lld-drag-drop.md`.

## Product Direction

SnapTab is a local-first Chrome new tab extension shaped by familiar new tab productivity patterns. The first version intentionally avoids account sync and backend services. Settings, shortcuts, and supported media can be exported and imported as a portable JSON backup.

## Current Feature Set

- Chrome & Firefox Manifest V3 new tab override (`dist/` and `dist-firefox/`).
- React + Vite new tab UI plus toolbar action popup.
- Multi-page Canvas (Android-launcher style) with infinite scrolling, edge drag-and-drop across pages, automatic empty-page cleanup, Home page selector, top page pill, and per-surface indicator visibility toggles.
- Core built-in widgets (`search` and `shortcutGrid`) plus modular **Widget Store** (Komikku-style GitHub repo URLs) for installing external `iframe` and `declarative` widgets (default repo: `aakiliqbal/snapTab-widgets` with Date & Time, Weather, and Snap Feed RSS).
- Quick-link grid with add, edit, delete, active-page drag reorder, drag-combine folder creation, drag-add-to-folder, and FolderPanel child drag-out promotion.
- Curated default folders inspired by popular `fmhy.net` categories (Google, Social, AI, Privacy, Developer, Image Tools, Audio, Reading, Education, Gaming, File & Text, Design) with 65 bundled offline favicons under `public/icons/defaults/`.
- 19 Supernova + SnapTab page transition animations with inertia-proof trackpad/wheel scrubbing, critically damped springs, and live **on-page preview** for both Shortcut Grid and Canvas pages (1-page and multi-page layouts).
- Canvas edit toggle with Widget frames, alignment guides, and explicit Fine Positioning panel; tile drag is disabled while arranging Widgets.
- Toolbar popup for adding the active browser tab as a shortcut with the shared shortcut editor form.
- Folder tiles that open as modal overlays.
- Shortcut editing with title, URL, fallback label/color, website and uploaded icons, local image editing in Icon Studio, and Simple Icons recommendations.
- Live React Bits WebGL2 wallpapers (`Topography` default, `Balatro`, `Gradient Waves`, `Acid Squares`) with presets, speed multiplier, mouse reaction toggle, plus uploaded image/GIF/video wallpapers (up to 300 MB) and direct `http(s)` URL streaming.
- Wallpaper dim and blur controls, plus global widget color & **Dynamic** wallpaper-matched gradient extraction (`src/ui/wallpaper/wallpaperPalette.ts`).
- Search Widget with clickable engine dropdown (**Google, Bing, Yahoo, Yandex, DuckDuckGo**), inertia-proof scroll toggle into **AI** mode (**Gemini, ChatGPT, Claude, Perplexity**, custom `{q}` agents, clipboard copy toast), rounded corners, opacity, and background override.
- Shortcut Grid Widget customization: enabled state, icon size, grid spacing, labels, page dots, and page scroll animation.
- Right-side Settings Drawer (with unblurred dimmed backdrop) and statically-imported Widget Store Drawer wrapped in `OverlayErrorBoundary`.
- JSON backup (schema v3, v2→v3 compatible) for settings, shortcuts, AI agents, live wallpaper configs, remote URL wallpapers, widget repos, installed manifests, and `snapTabWidgetData:*` caches.
- Automated build checks, unit tests, browser smoke tests, and manual GitHub Actions release workflow with beautified Conventional-Commit changelog (`scripts/generate-changelog.mjs`).

## Tech Stack

- `react` and `react-dom` for UI.
- `vite` for dev/build.
- `typescript` for type checking.
- `zustand` and `immer` for persisted app state.
- `motion` for page and UI animation.
- `simple-icons` for bundled brand icons.
- Chrome extension Manifest V3.

## Project Structure

```text
public/manifest.json          Chrome extension manifest
public/background.js          Manifest V3 background worker for RSS/Atom feed fetches
newtab.html                   New Tab Surface HTML entry
popup.html                    Toolbar popup HTML entry
src/main.tsx                  New Tab Surface React entry point
src/popup.tsx                 Toolbar popup React entry point
src/ui/app/App.tsx            New Tab Surface composition and overlays
src/ui/app/useNewTabController.ts  Transient UI state, store actions, and overlay actions
src/ui/canvas/CanvasWidgetHost.tsx Canvas-owned Widget mounting, frames, and context menu shell
src/ui/canvas/CanvasSurface.tsx    Full-viewport Canvas shell
src/ui/canvas/useCanvasMetrics.ts  Canvas viewport metrics
src/ui/popup/PopupApp.tsx     Toolbar add-current-site popup
src/ui/widgets/search/*       Search Widget rendering, settings menu section, and styles
src/ui/widgets/shortcut-grid/* Shortcut Grid Widget, Shortcut Pages, FolderPanel, drag shell, Shortcut tile/icon UI, and styles
src/ui/widgets/weather/*      Weather Widget rendering, service, settings menu section, and styles
src/ui/widgets/date-time/*    Date & Time Widget rendering, settings menu section, and styles
src/ui/widgets/rss/*          Snap Feed Widget rendering, RSS fetch service, OPML controls, settings menu section, and styles
src/ui/widgets/WidgetFrame.tsx Common Widget move/resize frame
src/ui/widgets/WidgetContextMenu.tsx Common edit-mode Widget context menu shell
src/ui/settings/*             Settings Drawer and settings sections
src/ui/modals/*               Folder and shortcut modal overlays
src/ui/shortcut-editor/*      Shared Shortcut editor form and styling
src/ui/styles.css             Global CSS import index; Module CSS lives beside owning Modules
tests/smoke/smoke.spec.ts     Browser smoke test
tests/unit/                   Vitest unit tests grouped by source area
vitest.config.ts              Unit test runner config
playwright.config.ts          Browser smoke test config
src/domain/tabState.ts        App state types and default state
src/domain/canvas.ts          Canvas grid, Widget placement, and overlap rules
src/domain/brandIcons.ts      Curated Simple Icons registry and matching
src/domain/drafts.ts          Shortcut and Folder edit draft contracts
src/domain/tabOperations.ts   Shortcut, Folder, and layout mutation operations
src/domain/dropActions.ts     Drag/drop actions and folder cleanup reducer
src/domain/backup.ts          Backup parsing and compatibility defaults
src/domain/rss.ts             OPML parsing, RSS/Atom parsing, and Feed Item normalization
src/stores/useTabStore.ts     Zustand + immer persisted state store
src/infrastructure/fileData.ts  File-to-data-URL adapter
src/infrastructure/mediaStore.ts  IndexedDB media storage
src/infrastructure/mediaAssets.ts Media migration and backup export
src/infrastructure/siteIcons.ts Website icon lookup and fallback
CONTEXT.md                    Domain glossary and current decisions
docs/hld.md                   High-level design
docs/lld-drag-drop.md         Drag/drop low-level design
docs/architecture-review.md   Architecture deepening notes
docs/roadmap-issues.md        Future issue backlog
docs/development.md           Current development notes
```

## State Model

The source of truth is `TabState` in `src/domain/tabState.ts`.

Top-level fields:

- `schemaVersion`: currently `3`.
- `searchProvider`: legacy/global mirror of Search Widget provider for compatibility.
- `layout`: legacy layout settings kept for migration and compatibility.
- `canvas`: fixed-viewport Canvas settings, Widget enabled state, Widget placement, and Widget settings.
- `themeId`: global visual preset applied through CSS variables.
- `wallpaper`: wallpaper type, media ID, dim, and blur settings. Legacy images can still carry an inline data URL.
- `tiles`: flat map of all `Shortcut` and `Folder` records by ID.
- `pages`: ordered Shortcut Pages. Each page owns a `tileIds[]` list for Top-Level Tile display order.

The Canvas stores exactly one Search Widget, Shortcut Grid Widget, Weather Widget, Date & Time Widget, and Snap Feed Widget. Widget placement is persisted in Canvas-relative units and may be fractional for freeform placement. Enabled Widgets cannot overlap; disabled Widgets keep settings and last placement but do not reserve Canvas space.

Snap Feed stores only user Feed Sources in Widget settings: ID, title, and URL. Fetched Feed Items and cache metadata stay outside Widget settings. All-feeds mode applies `maxItemsPerFeed` before the global item cap, so one noisy feed cannot hide quieter sources.

`Shortcut` icons support three modes:

- `fallback`: generated label and background color.
- `brand`: bundled Simple Icons ID.
- `image`: a media ID, inline data URL, or remote favicon URL.

Folders store child shortcuts by ID through `childIds[]`; child shortcut records still live in the flat `tiles` map. Folders with fewer than two valid children are dissolved during normalization or folder cleanup. Deleting a Folder deletes its contained Shortcuts. Legacy schema v1 runtime state is migrated on load from `quickLinks`, nested folder `quickLinks`, and `topLevelTiles` into the v2 flat map and page structure.

## Storage

Zustand persist writes `TabState` to `chrome.storage.local` in the extension and to `window.localStorage` in Vite development. Snap Feed and weather caches use the same storage split with separate keys.

IndexedDB stores wallpaper and custom shortcut media as blobs. `TabState` references them by media ID. Startup migration moves supported legacy inline images to IndexedDB and preserves the inline fallback if the asset cannot be saved.

### Extension Permissions

| Manifest permission | Purpose |
| --- | --- |
| `storage` | Saves extension state, feed caches, and weather caches in Chrome's local extension storage. |
| `unlimitedStorage` | Provides local storage capacity for media assets such as video wallpapers and custom shortcut images. |
| `activeTab` | Gives the toolbar popup temporary access to the active tab's title, URL, and available favicon after the user clicks the extension icon. |
| `optional_host_permissions` | Declares HTTP and HTTPS so Chrome can grant access when a user adds a feed. SnapTab requests a match pattern for the feed's scheme and exact hostname at runtime. |

Snap Feed fetching runs through `public/background.js`. The New Tab Surface sends a feed URL to the service worker, the worker fetches the XML using extension host permissions, and the UI parses the returned text through `src/domain/rss.ts`. In Vite dev, where no extension service worker exists, the service falls back to direct `fetch` and may hit CORS.

Other external requests include searches to the chosen provider, place lookups and forecasts to Open-Meteo, and site icon and feed preview requests. The user-facing policy describes when these happen and which data the requests contain. [Privacy policy](PRIVACY.md)

## Backup And Restore

JSON export serializes `TabState` and embeds available wallpaper and shortcut images as data URLs so backups stay portable. Export omits video wallpapers and reports when media was skipped or could not be read. Import moves supported inline images into IndexedDB.

Snap Feed subscriptions are included in JSON Backup as Widget settings. OPML import/export is separate and only moves Feed Sources, not wallpaper, shortcuts, widget placement, or fetched article cache.

Import is replace-only:

1. User chooses a JSON file.
2. App validates the basic backup shape.
3. User confirms replacement.
4. Current state is replaced.

Backup import accepts schema v2 files only. Schema v1 backups are rejected with a user-facing message telling the user to export a fresh backup after opening the latest version. Backups missing newer wallpaper fields get defaults for `dim` and `blur`.

Backup parsing lives in `src/domain/backup.ts` so import compatibility has a dedicated seam.

## Icons

Brand icons are curated in `src/domain/brandIcons.ts`.

Current bundled icon set:

- Facebook
- GitHub
- Gmail
- Google
- Google Calendar
- Google Chrome
- Google Docs
- Google Drive
- Instagram
- Netflix
- Notion
- Reddit
- Spotify
- X
- YouTube

When a shortcut is saved, the app tries to match a bundled Simple Icon using the title and URL. The shortcut editor also shows recommended icons based on the same matcher. If no match is found, the app uses fallback label/color. If the user uploads an icon image, the uploaded image wins.

The New Tab Surface shortcut modal and Toolbar Popup share `src/ui/shortcut-editor/ShortcutForm.tsx`. Both offer uploads and website icon lookup. Icon Studio crops editable images and can remove their background locally. Shortcut tile and icon rendering belong to the Shortcut Grid Widget under `src/ui/widgets/shortcut-grid/shortcuts/`.

The popup automatically tries icon.horse using the active website's hostname before the user saves the shortcut. It keeps the tab's favicon if the lookup fails. The editor's manual lookup can display Google's fallback icon when icon.horse cannot provide an editable image.

Simple Icons is CC0 as a package, but individual brand marks remain subject to their trademark guidelines.

Shortcut and Folder editing rules live in `src/domain/tabOperations.ts`. Drag/drop meaning and folder lifecycle rules live in `src/domain/dropActions.ts`.

## UI Decisions

- Main app is a single new-tab surface rather than separate extension pages.
- The New Tab Surface is a fixed Canvas containing Widgets; it never browser-scrolls.
- `CanvasWidgetHost` is the seam where Canvas mounts Widgets, wires Widget Placement changes, and hosts the common Widget Context Menu shell.
- Widget-specific context menu controls live with their Widget Modules; the shared `WidgetContextMenu` owns only shell positioning and Canvas-level Widget toggles.
- Snap Feed owns its feed management, OPML import/export, feed status checks, and refresh controls inside `src/ui/widgets/rss/`.
- Canvas Edit Mode is transient, starts off on new tabs, and enables Widget movement/resizing.
- Shortcut Pages live inside the Shortcut Grid Widget. Wheel navigation applies only while hovering that Widget in normal mode.
- The New Tab Surface no longer renders a Shortcut creation tile; the Toolbar Popup is the shortcut creation flow.
- FolderPanel does not create Shortcuts directly; adding Shortcuts remains a Toolbar Popup flow so persisted Shortcut creation stays in one place.
- Toolbar popup is a small secondary entry point for adding the active browser tab to the same persisted `TabState`.
- Settings open in a right-side drawer so more controls fit without covering the whole page.
- Folder contents open in modal overlays.
- Top-Level Tile drag/drop currently uses native HTML drag events with a custom pointer-following overlay.
- Active-page drag supports reorder, Shortcut-to-Shortcut combine, and Shortcut-to-Folder add.
- FolderPanel supports child reorder, drag-out promotion, and center-drop add-to-folder.
- Cross-page Top-Level Tile drag uses 10vw/max-130px page-edge zones. Holding an edge for 300ms switches Shortcut Page during drag; continued hold repeats more slowly. Final drop commits to the target tile or page surface.
- Keyboard Shortcut Page navigation is removed in the Canvas design. Touch drag is a future input adapter over the same Drop Action interface.
- Local JSON backup is the first sync strategy. Account sync is deferred.

## Development Commands

```bash
npm install
npm run dev
npm run build
```

Load the built extension from `dist/` through `chrome://extensions/` with Developer mode enabled.

## Tooling Config

- Vite builds `newtab.html` and `popup.html` as Rollup inputs and removes `crossorigin` attributes during build.
- Vitest runs `tests/unit/**/*.test.ts` in a Node environment.
- Vitest also includes TSX unit tests; selected RSS parser/service tests run in jsdom for DOMParser and browser API seams.
- Playwright smoke tests run from `tests/smoke/` against `http://127.0.0.1:4173`; its web server command is `npm run build && npm run preview -- --port 4173`.
- The Manifest V3 package consists of the new-tab override, toolbar action popup, and RSS/Atom background service worker. [Extension manifest](../public/manifest.json)

## Release Workflow

Release automation lives in `.github/workflows/release.yml`.

The workflow is manual-only, must run from `main`, installs with `npm ci`, auto-selects the next unused patch version from `package.json`, syncs `package.json`, `package-lock.json`, and `public/manifest.json`, builds `dist/`, packages `snaptab-vX.Y.Z.zip` and `snaptab-vX.Y.Z.crx` (signed using the `CRX_PRIVATE_KEY` repository secret when configured, or an ephemeral key otherwise), creates a `vX.Y.Z` GitHub release, and generates release notes from commit subjects since the previous tag.

### Chrome Web Store Submission

Upload the ZIP from the GitHub release to the Chrome Web Store Developer Dashboard. Keep the Store listing and Privacy practices disclosures consistent with the submitted build. Use the public privacy policy URL and justify the permissions in the ZIP's manifest. Describe the customizable new tab page as the extension's single purpose, including the toolbar shortcut capture and its automatic icon lookup. [Public privacy policy URL](https://github.com/aakiliqbal/snapTab/blob/main/docs/PRIVACY.md) · [Chrome Web Store privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)

## Current Known Gaps

- **Done**: Drag/drop session logic extracted to `useGridDragSession` hook.
- Drag UI routes most drops through `createDropAction()` but does not use domain `resolveDrop()` in production.
- Touch drag is not implemented.
- Keyboard focus trapping for modals/drawer is not complete.
- dnd-kit is not installed; current drag implementation is native HTML drag. Reintroduce it only through a deliberate future ADR.

See `docs/roadmap-issues.md` for issue-ready future slices.

See `docs/architecture-review.md` for the latest architecture deepening pass.

See `docs/hld.md` and `docs/lld-drag-drop.md` for current architecture docs.
