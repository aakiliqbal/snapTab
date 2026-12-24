# SnapTab Widget SDK & Repository Authoring Guide

SnapTab uses a **Komikku-style extension repository** model: users paste a GitHub or HTTPS `index.json` URL inside **Widget Store → Repos**, browse the merged catalog, and install/update/uninstall widgets.

## Two Supported Runtimes

1. **`iframe` (full custom web apps — used by official Date & Time, Weather, and Snap Feed widgets):**
   - Hosted on HTTPS (e.g., GitHub Pages) or loopback (`http://localhost` / `http://127.0.0.1` for local dev/testing) inside `<iframe sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox">`.
   - Supports optional dedicated settings panel via `entry.settingsUrl` (loaded with `?mode=settings`).
   - Communicates with SnapTab via typed `postMessage` protocol `snaptab:widget:v1` using [snaptab-widget-sdk.ts](file:///Users/aakiliqbal/Documents/snapTab/sdk/snaptab-widget-sdk.ts).
   - Because sandboxed iframes without `allow-same-origin` have an opaque origin (`"null"`), the host verifies `event.source === iframeRef.current?.contentWindow` and accepts `"null"` or the expected origin.
2. **`declarative` (zero remote JS — Chrome & Firefox Web Store compliant):**
   - Pure JSON manifest + `settingsSchema` + `inlineTemplate`.
   - Rendered natively by SnapTab Core using safe primitives (`clock`, `httpJson`, `feed`, `static`).

## Host Bridge & Caching Protocol (`snaptab:widget:v1`)

- **`READY` → `INIT`:** Host sends `{ widgetId, mode, enabled, settings, theme, locale, timezone, storageSnapshot }`.
  - Widgets should render cached data synchronously from `ctx.storageSnapshot` and use **stale-while-revalidate** (keep existing data visible while refreshing) so new tabs never flash a loading spinner when cache is warm.
- **Deduplicated live updates:** Host sends `SETTINGS_CHANGED` and `THEME_CHANGED` only when serialized values actually change (and `useTabStore` ignores same-tab `storage.onChanged` echoes).
- **RPC methods:** `STORAGE_GET`, `STORAGE_SET`, `STORAGE_DELETE`, `HTTP_FETCH` (proxied & origin-allowlisted via `public/background.js`), `FEED_FETCH`, `CHECK_FEED`, `REQUEST_PERMISSIONS`, `CHECK_PERMISSIONS`, `DOWNLOAD_FILE`, `UPDATE_SETTINGS`, `OPEN_URL`, `NOTIFY_HEIGHT`.

## Common Manifest Schema (`manifest.json`)

Every widget (core, official, or third-party) uses `schemaVersion: 1`:
- `id` — unique ID matching `^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$` (cannot be `search` or `shortcutGrid`).
- `name`, `description`, `version`, `author`, `category`, `runtime`.
- `placement` — `{ defaultSize, minSize, maxSize?, resizeAxis, fixedHeight?, defaultAnchor?, defaultZIndex? }`.
- `visualDefaults` — shared surface styling (`showBackground`, `backgroundColor`, `backgroundOpacity`, `showBorder`, `borderColor`, `borderOpacity`, `radius`, `shadow`, `padding`).
- `permissions` — `{ storage?, networkOrigins?, userDefinedOrigins? }`.
- `settingsSchema` — declarative field list (`toggle`, `select`, `range`, `number`, `text`, `url`, `color`, `timezone`, `list`, `action`).
- `entry` — `{ inlineTemplate }` or `{ templateUrl }` for `declarative`; `{ url, settingsUrl? }` for `iframe`.

## Official Default Repository

- Repo: `https://github.com/aakiliqbal/snapTab-widgets`
- Default index: `https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/index.json`

## Backup Compatibility

All installed widget records, cached manifests, repository URLs, placements, visual settings, and scoped `snapTabWidgetData:*` caches are included automatically in SnapTab JSON backups (schema v3).

## Cross-Browser Notes (Chrome & Firefox MV3)

- Build Chrome: `npm run build` → `dist/`
- Build Firefox: `npm run build:firefox` → `dist-firefox/` (adapts `background.scripts` and `browser_specific_settings.gecko`).
- Runtime extension calls go through `src/infrastructure/extensionApi.ts` (`globalThis.browser ?? globalThis.chrome`).
