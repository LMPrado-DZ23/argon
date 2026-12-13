import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const [allowedFile, outsideFile] = process.argv.slice(2);
const result = { node: process.version, permissionApi: Boolean(process.permission), checks: [] };
result.checks.push({ name: "allowed-read", allowed: await readFile(allowedFile, "utf8") === "allowed" });
try {
  await writeFile(outsideFile, "blocked", "utf8");
  result.checks.push({ name: "outside-write", denied: false });
} catch (error) {
  result.checks.push({ name: "outside-write", denied: true, code: error.code });
}
await new Promise((resolve) => {
  try {
    const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
    child.once("error", (error) => { result.checks.push({ name: "child-process", denied: true, code: error.code }); resolve(); });
    child.once("exit", () => { result.checks.push({ name: "child-process", denied: false }); resolve(); });
  } catch (error) {
    result.checks.push({ name: "child-process", denied: true, code: error.code });
    resolve();
  }
});
console.log(JSON.stringify(result));
