# F0.2 Electron isolation proof

This isolated spike proves the minimum Electron boundary before product integration:

- renderer-to-main IPC through a hidden `BrowserWindow` and preload bridge;
- a real Electron `utilityProcess` started with Node permission flags;
- an allowed read and denied write/child-process attempts inside the utility process.

It is intentionally not product architecture. `node_modules/` and generated `result.json` are local-only.
