const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("f0_02_roundtrip", () => ipcRenderer.invoke("f0-02-roundtrip"));
