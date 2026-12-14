import { app, utilityProcess } from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));

const run = async () => {
  await app.whenReady();
  const child = utilityProcess.fork(path.join(root, "sqlite-utility.mjs"), [path.join(root, "argon-f0-04.sqlite")], { stdio: "pipe" });
  let output = "";
  let errors = "";
  child.stdout?.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { errors += chunk.toString(); });
  const exit = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`sqlite utility timeout; exit=unknown; stderr=${errors || "<empty>"}; stdout=${output || "<empty>"}`)), 10000);
    child.once("error", (error) => {
      errors += `child-error=${error?.stack || error};`;
      reject(error);
    });
    child.once("exit", (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
  });
  if (exit.code !== 0 || !output.trim()) {
    throw new Error(`sqlite utility failed: exit=${JSON.stringify(exit)}; stderr=${errors || "<empty>"}; stdout=${output || "<empty>"}`);
  }
  console.log(JSON.stringify({ electron: process.versions.electron, node: process.versions.node, utility: JSON.parse(output.trim()), exit }));
  app.exit(0);
};

run().catch((error) => { console.error(error.stack || error); app.exit(1); });
