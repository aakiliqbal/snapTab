# Modular Widget Platform & Komikku-Style Widget Store

SnapTab keeps **Search** and **Shortcut Grid** as always-installed core widgets while moving optional widgets (`dateTime`, `weather`, `rss`, and future third-party widgets) into external repositories fetched through a right-side **Widget Store** drawer.

## Decisions

- **Repository model:** Users can add HTTPS or GitHub repository URLs serving a validated `index.json` catalog. The official repository (`https://github.com/aakiliqbal/snapTab-widgets`) is pre-configured by default.
- **Pluggable hybrid runtime:** Supports `builtin` (core), `declarative` (store-safe JSON templates backed by core primitives `clock`, `httpJson`, `feed`, `static`), and optional sandboxed `iframe` web widgets using `snaptab:widget:v1` `postMessage` RPC.
- **Single-instance dynamic map:** `canvas.widgets` is keyed dynamically by `widgetId` (`Record<string, WidgetInstance>`), removing the closed 5-widget union and hardcoded `widgetId === "search"` checks.
- **Common settings & visual config:** Every widget declares a `WidgetManifest` with shared `WidgetVisualSettings` and a declarative `settingsSchema` that auto-generates context-menu controls.
- **Soft uninstall & migration (`schemaVersion: 3`):** Uninstalling keeps saved settings, placement, and `snapTabWidgetData:<id>` cache until explicitly reset. Existing v2 users upgrading preserve their `weather`, `dateTime`, and `rss` state with `pendingSync: true` until synced from the Widget Store.
- **Cross-browser MV3:** A thin `extensionApi` shim wraps `globalThis.browser ?? globalThis.chrome` and `background.js` exposes a generic `SNAPTAB_HOST_FETCH` proxy.
