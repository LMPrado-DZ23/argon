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

const child = spawn(electron, ["--no-sandbox", "m5-main.mjs"], { cwd: root, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
let stdout = "";
let stderr = "";
child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });

const exit = await new Promise((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => resolve({ code, signal }));
});
const treeEvent = JSON.parse(stdout.trim().split(/\r?\n/).find((line) => line.includes("tree-ready")));
const cleanup = await waitForCleanup(treeEvent.parentPid, treeEvent.childPid);
const { childAlive: childStillAlive, descendants: remainingDescendants } = cleanup;
if (exit.code !== 0) throw new Error(`Electron exited ${JSON.stringify(exit)}; stderr=${stderr}`);
if (childStillAlive || remainingDescendants.length) {
  throw new Error(`owned processes remained after close: child=${treeEvent.childPid} alive=${childStillAlive}; descendants=${remainingDescendants.join(",")}`);
}

console.log(JSON.stringify({
  electronExit: exit,
  parentPid: treeEvent.parentPid,
  childPid: treeEvent.childPid,
  childAliveAfterClose: childStillAlive,
  descendantsAfterClose: remainingDescendants,
  cleanupPollMs: 2000,
  cleanup: "PASS",
}));
