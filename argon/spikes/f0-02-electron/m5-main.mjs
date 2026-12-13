import { app, utilityProcess } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
let child;

const run = async () => {
  await app.whenReady();
  child = utilityProcess.fork(path.join(root, "m5-utility.mjs"), [], { stdio: "pipe" });
  console.log(JSON.stringify({ event: "tree-ready", parentPid: process.pid, childPid: child.pid }));
  setTimeout(() => app.quit(), 1000);
};

app.on("before-quit", () => {
  if (child && !child.killed) child.kill();
});

run().catch(async (error) => {
  console.error(error.stack || error);
  if (app.isReady()) await app.quit();
  process.exitCode = 1;
});
