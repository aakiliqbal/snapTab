import { defaultWidgetVisualSettings } from "./canvas";
import type { WidgetManifest } from "./widgetContract";

export const searchWidgetManifest: WidgetManifest = {
  schemaVersion: 1,
  id: "search",
  name: "Search Widget",
  description: "Multi-engine web search bar with vertical tabs.",
  version: "1.0.0",
  author: "SnapTab",
  category: "core",
  runtime: "builtin",
  placement: {
    defaultSize: { width: 11, height: 1 },
    minSize: { width: 4, height: 1 },
    resizeAxis: "horizontal",
    fixedHeight: 1,
    defaultAnchor: "top-center",
    defaultZIndex: 10
  },
  visualDefaults: { ...defaultWidgetVisualSettings },
  permissions: {},
  settingsSchema: [
    {
      key: "searchProvider",
      label: "Search engine",
      type: "select",
      defaultValue: "google",
      options: [
        { label: "Google", value: "google" },
        { label: "Bing", value: "bing" },
        { label: "Yahoo", value: "yahoo" },
        { label: "Yandex", value: "yandex" },
        { label: "DuckDuckGo", value: "duckduckgo" }
      ]
    },
    {
      key: "showProviderTabs",
      label: "Show vertical tabs",
      type: "toggle",
      defaultValue: true
    },
    {
      key: "showSearchMark",
      label: "Show search icon",
      type: "toggle",
      defaultValue: true
    },
    {
      key: "opacity",
      label: "Translucence",
      type: "range",
      defaultValue: 96,
      min: 0,
      max: 100,
      suffix: "%"
    },
    {
      key: "radius",
      label: "Roundness",
      type: "range",
      defaultValue: 100,
      min: 0,
      max: 100,
      suffix: "%"
    }
  ]
};

export const shortcutGridWidgetManifest: WidgetManifest = {
  schemaVersion: 1,
  id: "shortcutGrid",
  name: "Shortcut Grid Widget",
  description: "Paged home-screen launcher grid with drag-and-drop folders.",
  version: "1.0.0",
  author: "SnapTab",
  category: "core",
  runtime: "builtin",
  placement: {
    defaultSize: { width: 13, height: 7 },
    minSize: { width: 4, height: 3 },
    resizeAxis: "both",
    defaultAnchor: "center",
    defaultZIndex: 5
  },
  visualDefaults: { ...defaultWidgetVisualSettings },
  permissions: {},
  settingsSchema: [
    {
      key: "iconSize",
      label: "Icon size",
      type: "range",
      defaultValue: 100,
      min: 50,
      max: 220,
      suffix: "%"
    },
    {
      key: "columnSpacing",
      label: "Column spacing",
      type: "range",
      defaultValue: 100,
      min: 0,
      max: 100,
      suffix: "%"
    },
    {
      key: "lineSpacing",
      label: "Line spacing",
      type: "range",
      defaultValue: 100,
      min: 0,
      max: 100,
      suffix: "%"
    },
    {
      key: "openInNewTab",
      label: "Open in new tab",
      type: "toggle",
      defaultValue: true
    },
    {
      key: "showLabels",
      label: "Show labels",
      type: "toggle",
      defaultValue: true
    },
    {
      key: "showPageDots",
      label: "Show page dots",
      type: "toggle",
      defaultValue: true
    },
    {
      key: "pageAnimation",
      label: "Page animation",
      type: "select",
      defaultValue: "slide",
      options: [
        { label: "Slide", value: "slide" },
        { label: "Cube", value: "cube" },
        { label: "Cylinder (3D)", value: "cylinder" },
        { label: "Stack", value: "stack" },
        { label: "Wheel", value: "wheel" },
        { label: "Accordion", value: "accordion" },
        { label: "Fade", value: "fade" },
        { label: "None", value: "none" }
      ]
    }
  ]
};

export const CORE_WIDGET_MANIFESTS: Record<string, WidgetManifest> = {
  search: searchWidgetManifest,
  shortcutGrid: shortcutGridWidgetManifest
};
