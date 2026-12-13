import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const electron = path.join(root, "node_modules", "electron", "dist", "electron.exe");

const processRows = async () => {
  const script = "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name | ConvertTo-Json -Compress";
  const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-Command", script], { windowsHide: true });
  const parsed = JSON.parse(stdout.trim());
  return Array.isArray(parsed) ? parsed : [parsed];
};

const waitForCleanup = async (parentPid, childPid, timeoutMs = 2000) => {
  const deadline = Date.now() + timeoutMs;
  let rows = [];
  while (Date.now() < deadline) {
    rows = await processRows();
    const descendants = descendantsOf(rows, parentPid).filter((pid) => pid !== process.pid);
    const childAlive = rows.some((row) => Number(row.ProcessId) === Number(childPid));
    if (!childAlive && descendants.length === 0) return { childAlive, descendants };
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const descendants = descendantsOf(rows, parentPid).filter((pid) => pid !== process.pid);
  return { childAlive: rows.some((row) => Number(row.ProcessId) === Number(childPid)), descendants };
};

const descendantsOf = (rows, rootPid) => {
  const children = new Map();
  for (const row of rows) {
    const parent = Number(row.ParentProcessId);
    const pid = Number(row.ProcessId);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(pid);
  }
  const descendants = new Set();
  const pending = [rootPid];
  while (pending.length) {
    const parent = pending.pop();
    for (const child of children.get(parent) ?? []) {
      if (descendants.has(child)) continue;
      descendants.add(child);
      pending.push(child);
    }
  }
  return [...descendants];
};

const runScenario = async (mode) => {
  const child = spawn(electron, ["--no-sandbox", "m5-main.mjs"], {
    cwd: root,
    env: { ...process.env, M5_MODE: mode },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
  child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
  const exit = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  const lines = stdout.trim().split(/\r?\n/);
  const treeLine = lines.find((line) => line.includes("tree-ready")) ?? lines.find((line) => line.includes("tree-started"));
  if (!treeLine) throw new Error(`missing tree handshake for ${mode}; stderr=${stderr}`);
  const treeEvent = JSON.parse(treeLine);
  if (!Number.isInteger(treeEvent.parentPid) || !Number.isInteger(treeEvent.childPid)) {
    throw new Error(`invalid process tree event for ${mode}: ${treeLine}`);
  }
  if (mode !== "pre-handshake-failure" && treeEvent.event !== "tree-ready") {
    throw new Error(`missing utility handshake for ${mode}; stdout=${stdout}; stderr=${stderr}`);
  }
  const cleanup = await waitForCleanup(treeEvent.parentPid, treeEvent.childPid);
  if (cleanup.childAlive || cleanup.descendants.length) {
    await execFileAsync("taskkill.exe", ["/PID", String(treeEvent.childPid), "/T", "/F"], { windowsHide: true }).catch(() => undefined);
    throw new Error(`owned processes remained after ${mode}: child=${treeEvent.childPid} alive=${cleanup.childAlive}; descendants=${cleanup.descendants.join(",")}`);
  }
  const expectedGraceful = mode === "graceful";
  const expectedPreHandshakeFailure = mode === "pre-handshake-failure";
  if (expectedGraceful && exit.code !== 0) throw new Error(`Electron graceful exit failed: ${JSON.stringify(exit)}; stderr=${stderr}`);
  if (expectedPreHandshakeFailure && (exit.code !== 23 || exit.signal !== null)) {
    throw new Error(`Electron pre-handshake failure did not produce exit code 23: ${JSON.stringify(exit)}`);
  }
  if (!expectedGraceful && !expectedPreHandshakeFailure && (exit.code !== 4294930435 || exit.signal !== null)) {
    throw new Error(`Electron crash scenario did not produce the expected Windows crash exit: ${JSON.stringify(exit)}`);
  }
  return { mode, electronExit: exit, parentPid: treeEvent.parentPid, childPid: treeEvent.childPid, childAliveAfterClose: cleanup.childAlive, descendantsAfterClose: cleanup.descendants, cleanupPollMs: 2000, cleanup: "PASS" };
};

console.log(JSON.stringify({ scenarios: [await runScenario("graceful"), await runScenario("pre-handshake-failure"), await runScenario("crash")] }));
