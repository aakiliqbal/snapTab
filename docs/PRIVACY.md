# Privacy Policy for SnapTab

**Last updated:** December 25, 2026

SnapTab is a local-first Chrome and Firefox extension that replaces the new tab page with a customizable workspace. This privacy policy explains how the extension handles data.

## Data SnapTab Uses and Stores

SnapTab stores your saved shortcut titles and URLs, folders, multi-page canvas layouts, themes, global/dynamic widget color preferences, wallpaper settings, AI agents, widget repository URLs, installed widget manifests, and per-widget caches on your device in Chrome/Firefox local extension storage (`chrome.storage.local` / `browser.storage.local`). Default curated shortcuts use favicons bundled directly inside the extension (`public/icons/defaults/`), requiring zero network calls on fresh installs. Wallpaper images, videos, and custom shortcut images can be stored in IndexedDB on your device. Image editing takes place in your browser.

When you open the SnapTab toolbar popup, Chrome gives it temporary access to the active tab's title, URL, and available favicon. SnapTab uses them to fill in the shortcut form and saves the shortcut when you choose **Add**.

## Network Requests

- **Website icons.** Opening the toolbar popup can automatically send the active website's hostname to icon.horse to look up a higher-resolution icon before you save. Choosing **Use website icon** in the shortcut editor sends the entered website's hostname to icon.horse and may load a fallback from Google's favicon service. These lookups use the hostname alone. SnapTab may also display a favicon supplied by the active website or a search provider.
- **Search & AI agents.** When you submit a query, SnapTab navigates to the selected search engine or AI agent URL (with your query encoded). For agents where **Copy prompt to clipboard** is enabled (default for Gemini and Claude), SnapTab writes the prompt to your local clipboard before opening the page.
- **Widget Store & external widgets.** SnapTab fetches catalog indexes (`index.json`) and widget manifests only from repository URLs you configure (default: `aakiliqbal/snapTab-widgets` on GitHub). Installed `iframe` widgets run inside sandboxed frames and can request only declared network origins through SnapTab's host proxy.
- **Direct URL wallpapers.** If you paste an `http(s)` image or video wallpaper URL, your browser streams it directly from that host without copying it into extension storage.
- **Weather.** SnapTab sends a place name you enter to Open-Meteo to look up its coordinates. Forecast requests use the coordinates of the configured location. [Open-Meteo](https://open-meteo.com/)
- **RSS and Atom feeds.** Snap Feed requests the feed URLs you add when it checks or refreshes them. It may also load article thumbnails from servers referenced by the feed or send the feed hostname to Google's favicon service to display an icon.

## Data Sharing

SnapTab uses these requests to provide the features described above. The services receive standard connection information such as your IP address and handle requests according to their own policies.

SnapTab has no account service, cloud sync, analytics, or telemetry. SnapTab does not sell your data or use it for advertising.

## Permissions

SnapTab requests the following Chrome permissions:

| Permission | Purpose |
|------------|---------|
| `storage` | Store shortcuts, settings, subscriptions, and cached results locally. |
| `unlimitedStorage` | Provide local storage capacity for media such as video wallpapers and custom shortcut images. |
| `activeTab` | Temporarily read the active tab's title, URL, and available favicon when you open the toolbar popup. |
| Optional HTTP and HTTPS host access | With your approval, fetch RSS or Atom feeds from the hosts you add. SnapTab requests access for the specific hosts needed. |

## Data Retention and Deletion

- **Export.** Settings lets you export a JSON backup with your settings, shortcuts, feed subscriptions, and available wallpaper and icon images. The JSON backup excludes video wallpapers. Snap Feed also lets you export your subscriptions as an OPML file.
- **Delete.** You can remove individual shortcuts and feeds or reset the wallpaper from within SnapTab. Uninstalling SnapTab from `chrome://extensions/` removes the extension's local storage. Backup files you saved separately stay where you saved them. External services manage any records they keep under their own policies.

## Source Code

SnapTab's source code is publicly available. [GitHub repository](https://github.com/aakiliqbal/snapTab)

## Contact

For questions about this privacy policy or the extension, open an issue on GitHub. [SnapTab issues](https://github.com/aakiliqbal/snapTab/issues)

## Changes to This Policy

The date at the top shows when this policy was last revised.
