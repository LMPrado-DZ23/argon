import { app, utilityProcess } from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const databasePath = path.join(root, "better-sqlite3-electron.sqlite");

const run = async () => {
  await app.whenReady();
  const child = utilityProcess.fork(path.join(root, "better-sqlite3-utility.mjs"), [databasePath], { stdio: "pipe" });
  let output = "";
  let errors = "";
  child.stdout?.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { errors += chunk.toString(); });
  const exitPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`better-sqlite3 utility timeout; stderr=${errors}`)), 10000);
    child.once("error", reject);
    child.once("exit", (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
  });
  const streamEnd = (stream) => stream ? new Promise((resolve) => {
    if (stream.readableEnded) resolve();
    else stream.once("end", resolve);
    setTimeout(resolve, 1000);
  }) : Promise.resolve();
  const [exit] = await Promise.all([exitPromise, streamEnd(child.stdout), streamEnd(child.stderr)]);
  if (exit.code !== 0 || !output.trim()) {
    throw new Error(`better-sqlite3 utility failed: exit=${JSON.stringify(exit)} stdout=${JSON.stringify(output)} stderr=${JSON.stringify(errors)}`);
  }
  console.log(JSON.stringify({ electron: process.versions.electron, node: process.versions.node, utility: JSON.parse(output.trim()), exit }));
  app.exit(0);
};

run().catch((error) => { console.error(error.stack || error); app.exit(1); });
