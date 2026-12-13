import { app, BrowserWindow } from "electron";
import { spawn } from "node:child_process";
import { readdir, readFile, rename as fsRename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
app.commandLine.appendSwitch("disable-gpu");
app.setPath("userData", path.join(root, ".electron-user-data"));
const fixture = path.join(root, "hmr-fixture");
const sourcePath = path.join(fixture, "src", "main.js");
const sourceDirectory = path.dirname(sourcePath);
const initialSource = `export const label = "ARGON-HMR-V1";

export function render() {
  document.querySelector("#app").textContent = label;
}

render();

if (import.meta.hot) {
  import.meta.hot.accept((updated) => updated?.render());
}
`;
const vitePath = path.join(root, "node_modules", "vite", "bin", "vite.js");
const nodeExecutable = process.env.npm_node_execpath ?? process.env.NODE ?? process.execPath;
const url = "http://127.0.0.1:4173";
let viteOutput = "";
let viteError = "";

const wait = (predicate, timeoutMs, label) => new Promise((resolve, reject) => {
  const deadline = Date.now() + timeoutMs;
  const tick = async () => {
    try {
      if (await predicate()) return resolve();
    } catch {}
    if (Date.now() >= deadline) return reject(new Error(`${label} timeout`));
    setTimeout(tick, 50);
  };
  void tick();
});

const startVite = () => {
  const child = spawn(nodeExecutable, [
    vitePath,
    "--host", "127.0.0.1",
    "--port", "4173",
    "--strictPort",
    "--logLevel", "silent",
  ], { cwd: fixture, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  child.stdout?.on("data", (chunk) => { viteOutput += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { viteError += chunk.toString(); });
  return child;
};

const stopVite = async (child) => {
  if (child.exitCode !== null) return;
  child.kill();
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);
};

const atomicWrite = async (filePath, content, { injectedFailures = 0 } = {}) => {
  const temporary = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporary, content, "utf8");
  let lastError;
  let remainingInjectedFailures = injectedFailures;
  let retryCount = 0;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if (remainingInjectedFailures > 0) {
        remainingInjectedFailures -= 1;
        const injected = new Error("injected retry probe");
        injected.code = "EPERM";
        throw injected;
      }
      await fsRename(temporary, filePath);
      return { retryCount };
    } catch (error) {
      lastError = error;
      const code = error?.code;
      if (code !== "EPERM" && code !== "EBUSY") throw error;
      retryCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  await unlink(temporary).catch(() => undefined);
  throw lastError;
};

const atomicReplace = async (filePath, from, to) => {
  const before = await readFile(filePath, "utf8");
  const after = before.replace(from, to);
  if (after === before) throw new Error(`marker not found: ${from}`);
  return atomicWrite(filePath, after, {
    injectedFailures: Number(process.env.ARGON_F0_02_INJECT_RENAME_FAILURES ?? 0),
  });
};

const removeStaleTemps = async () => {
  const entries = await readdir(sourceDirectory);
  await Promise.all(entries
    .filter((entry) => /^main\.js\.\d+\.tmp$/.test(entry))
    .map((entry) => unlink(path.join(sourceDirectory, entry)).catch(() => undefined)));
};

let vite;
let window;
const run = async () => {
  console.error(`stage: module-loaded ready=${app.isReady()}`);
  try {
    await app.whenReady();
  console.error("stage: app-ready");

  console.error("stage: start-vite");
  await removeStaleTemps();
  await atomicWrite(sourcePath, initialSource);
  vite = startVite();
  await wait(async () => {
    const response = await fetch(url);
    return response.status === 200;
  }, 10000, "Vite readiness").catch((error) => {
    throw new Error(`${error.message}; vite stdout=${viteOutput}; stderr=${viteError}`);
  });
  console.error("stage: vite-ready");

  window = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true },
  });
  window.webContents.setFrameRate(30);
  window.webContents.startPainting();
  let paintCount = 0;
  let updatePaintCount = 0;
  let updatePhase = false;
  window.webContents.on("paint", (_event, _dirty, image) => {
    if (!image.isEmpty()) {
      paintCount += 1;
      if (updatePhase) updatePaintCount += 1;
    }
  });

  await window.loadURL(url);
  console.error("stage: page-loaded");
  window.webContents.invalidate();
  await wait(async () => (await window.webContents.executeJavaScript("document.querySelector('#app')?.textContent")) === "ARGON-HMR-V1", 10000, "initial render");
  console.error("stage: initial-render");
  const initialPaintCount = paintCount;
  const initialCapture = await window.webContents.capturePage();
  const initialPixels = initialCapture.toPNG();
  const cycles = [];
  let previousPixels = initialPixels;
  let previousLabel = "ARGON-HMR-V1";
  for (let cycle = 1; cycle <= 20; cycle += 1) {
    const nextLabel = `ARGON-HMR-V${cycle + 1}`;
    const paintBefore = updatePaintCount;
    updatePhase = true;
    const replaceResult = await atomicReplace(sourcePath, previousLabel, nextLabel);
    await wait(async () => (await window.webContents.executeJavaScript("document.querySelector('#app')?.textContent")) === nextLabel, 10000, `HMR update ${cycle}`);
    window.webContents.invalidate();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const updatedCapture = await window.webContents.capturePage();
    const updatedPixels = updatedCapture.toPNG();
    const tempEntries = (await readdir(sourceDirectory)).filter((entry) => /^main\.js\.\d+\.tmp$/.test(entry));
    const cycleResult = {
      cycle,
      ready: true,
      hmrUpdated: true,
      cleanup: tempEntries.length === 0,
      captureNonEmpty: !updatedCapture.isEmpty(),
      captureChanged: !previousPixels.equals(updatedPixels),
      paintObserved: updatePaintCount > paintBefore,
      renameRetryCount: replaceResult.retryCount,
    };
    if (!cycleResult.captureNonEmpty) throw new Error(`capture was empty on cycle ${cycle}`);
    if (!cycleResult.captureChanged) throw new Error(`capture did not change on cycle ${cycle}`);
    if (!cycleResult.paintObserved) throw new Error(`paint after HMR update was not observed on cycle ${cycle}`);
    if (!cycleResult.cleanup) throw new Error(`temporary file remained after cycle ${cycle}`);
    cycles.push(cycleResult);
    previousPixels = updatedPixels;
    previousLabel = nextLabel;
    updatePhase = false;
  }
  console.error("stage: hmr-updated cycles=20");
  if (initialCapture.isEmpty()) throw new Error("initial capture was empty");
  console.log(JSON.stringify({
    vite: "8.4.2",
    initialText: "ARGON-HMR-V1",
    updatedText: "ARGON-HMR-V21",
    initialPaintCount,
    updatePaintCount,
    initialCaptureNonEmpty: !initialCapture.isEmpty(),
    cyclesRequested: 20,
    cyclesPassed: cycles.length,
    allReady: cycles.every((cycle) => cycle.ready),
    allHmrUpdated: cycles.every((cycle) => cycle.hmrUpdated),
    allCleanup: cycles.every((cycle) => cycle.cleanup),
    allCaptureNonEmpty: cycles.every((cycle) => cycle.captureNonEmpty),
    allCaptureChanged: cycles.every((cycle) => cycle.captureChanged),
    allPaintObserved: cycles.every((cycle) => cycle.paintObserved),
    totalRenameRetries: cycles.reduce((total, cycle) => total + cycle.renameRetryCount, 0),
    cycles,
  }));
} catch (error) {
  console.error(error.stack || error);
  process.exitCode = 1;
  } finally {
    await atomicWrite(sourcePath, initialSource);
    await removeStaleTemps();
    console.error("stage: fixture-restored");
    if (vite) await stopVite(vite);
    window?.destroy();
    if (app.isReady()) await app.quit();
  }
};

void run();
