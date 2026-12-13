import { app, BrowserWindow, ipcMain, utilityProcess } from "electron";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const allowedDir = path.join(root, "allowed");
const utilityPath = path.join(root, "utility.mjs");
const resultPath = path.join(root, "result.json");

const waitForUtility = (child) => new Promise((resolve, reject) => {
  let settled = false;
  const finish = (value, error) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (error) reject(error);
    else resolve(value);
  };
  const timer = setTimeout(() => finish(null, new Error("utility process timeout")), 10000);
  child.once("exit", (code, signal) => finish({ code, signal }));
  child.once("error", (error) => finish(null, error));
});

const run = async () => {
  await app.whenReady();
  const window = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, "preload.cjs") } });
  const rendererErrors = [];
  window.webContents.on("console-message", (_event, _level, message) => rendererErrors.push(message));
  window.webContents.on("render-process-gone", (_event, details) => rendererErrors.push(`render-process-gone:${details.reason}`));
  const ipcResult = await new Promise((resolve, reject) => {
    ipcMain.handle("f0-02-roundtrip", () => ({ channel: "renderer-main", value: "pong" }));
    window.webContents.once("did-fail-load", (_event, code, description) => reject(new Error(`renderer load failed ${code}: ${description}`)));
    window.webContents.once("did-finish-load", async () => {
      try {
        const available = await window.webContents.executeJavaScript("typeof window.f0_02_roundtrip");
        if (available !== "function") throw new Error(`preload bridge unavailable: ${available}`);
        resolve(await window.webContents.executeJavaScript(`window.f0_02_roundtrip()`));
      } catch (error) {
        reject(error);
      }
    });
    void window.loadFile(path.join(root, "index.html"));
  });

  await mkdir(allowedDir, { recursive: true });
  await writeFile(path.join(allowedDir, "input.txt"), "allowed", "utf8");
  const child = utilityProcess.fork(utilityPath, [allowedDir, path.join(root, "outside.txt")], {
    execArgv: ["--permission", `--allow-fs-read=${allowedDir}`, `--allow-fs-write=${allowedDir}`],
    stdio: "pipe",
  });
  let utilityOutput = "";
  let utilityError = "";
  child.stdout?.on("data", (chunk) => { utilityOutput += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { utilityError += chunk.toString(); });
  const exit = await waitForUtility(child);
  if (!utilityOutput.trim()) throw new Error(`utility produced no JSON; stderr=${utilityError}`);
  const utility = JSON.parse(utilityOutput.trim());
  const result = {
    electron: process.versions.electron,
    node: process.versions.node,
    ipc: ipcResult,
    rendererErrors,
    utility,
    utilityExit: exit,
  };
  await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(result));
  window.destroy();
  await app.quit();
};

run().catch(async (error) => {
  console.error(error.stack || error);
  await app.quit();
  process.exitCode = 1;
});
