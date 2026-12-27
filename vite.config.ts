import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const removeCrossorigin: Plugin = {
  name: 'remove-crossorigin',
  apply: 'build',
  transformIndexHtml(html: string) {
    return html.replace(/ crossorigin/g, '');
  }
};

const copyNewtabToIndex: Plugin = {
  name: "copy-newtab-to-index",
  apply: "build",
  writeBundle(options) {
    const outputDirectory = typeof options.dir === "string" ? options.dir : "dist";
    const newtabPath = join(outputDirectory, "newtab.html");
    if (existsSync(newtabPath)) {
      copyFileSync(newtabPath, join(outputDirectory, "index.html"));
    }
  }
};

function createFirefoxManifestPlugin(isFirefox: boolean): Plugin {
  return {
    name: "firefox-manifest-adapt",
    apply: "build",
    writeBundle(options) {
      if (!isFirefox) {
        return;
      }
      const outputDirectory = typeof options.dir === "string" ? options.dir : "dist";
      const manifestPath = join(outputDirectory, "manifest.json");
      if (!existsSync(manifestPath)) {
        return;
      }
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
      manifest.background = { scripts: ["background.js"] };
      manifest.browser_specific_settings = {
        gecko: {
          id: "snaptab@aakiliqbal.dev",
          strict_min_version: "128.0",
          data_collection_permissions: {
            required: ["none"]
          }
        }
      };
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), removeCrossorigin, copyNewtabToIndex, createFirefoxManifestPlugin(mode === "firefox")],
  build: {
    outDir: mode === "firefox" ? "dist-firefox" : "dist",
    rollupOptions: {
      input: {
        newtab: "newtab.html",
        popup: "popup.html"
      }
    }
  }
}));
