// Electron 45 loads preload scripts as CommonJS in this runtime boundary.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("f0_02_roundtrip", () => ipcRenderer.invoke("f0-02-roundtrip"));
