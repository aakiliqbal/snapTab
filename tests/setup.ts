// Node 22+ exposes `localStorage` as an undefined global unless started with
// --localstorage-file. Vitest's jsdom environment skips keys that already exist
// on globalThis, so re-attach jsdom's implementation for tests.
const jsdomWindow = (globalThis as { jsdom?: { window?: Window } }).jsdom?.window;

if (jsdomWindow?.localStorage) {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: jsdomWindow.localStorage
  });
}
