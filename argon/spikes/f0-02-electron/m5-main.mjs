import { app, utilityProcess } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
let child;

const run = async () => {
  await app.whenReady();
  child = utilityProcess.fork(path.join(root, "m5-utility.mjs"), [], { stdio: "pipe" });
  const pidDeadline = Date.now() + 5000;
  while (!child.pid && Date.now() < pidDeadline) await new Promise((resolve) => setTimeout(resolve, 25));
  if (!child.pid) throw new Error("utility pid unavailable");
  console.log(JSON.stringify({ event: "tree-started", parentPid: process.pid, childPid: child.pid }));
  if (process.env.M5_MODE === "pre-handshake-failure") {
    setTimeout(() => process.exit(23), 200);
    return;
  }
  await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("utility ready timeout")), 5000);
    child.stdout?.on("data", (chunk) => {
      output += chunk.toString();
      if (output.includes("utility-ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once("error", reject);
  });
  console.log(JSON.stringify({ event: "tree-ready", parentPid: process.pid, childPid: child.pid }));
  if (process.env.M5_MODE === "crash") setTimeout(() => process.crash(), 1000);
  else setTimeout(() => app.quit(), 1000);
};

app.on("before-quit", () => {
  if (child && !child.killed) child.kill();
});

run().catch(async (error) => {
  console.error(error.stack || error);
  if (app.isReady()) await app.quit();
  process.exitCode = 1;
});
