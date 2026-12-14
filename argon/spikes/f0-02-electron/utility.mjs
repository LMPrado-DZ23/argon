import { readFile, writeFile } from "node:fs/promises";

const [allowedDir, outsidePath] = process.argv.slice(2);
const attempt = async (name, operation) => {
  try {
    await operation();
    return { name, allowed: true };
  } catch (error) {
    return { name, allowed: false, code: error.code, message: error.message };
  }
};

const checks = [
  await attempt("permission.has-fs-read-allowed", async () => {
    if (!process.permission) throw Object.assign(new Error("Electron bundled Node has no permission API"), { code: "NOT_AVAILABLE" });
    if (!process.permission?.has("fs.read", `${allowedDir}/input.txt`)) throw new Error("permission.has=false");
    await readFile(`${allowedDir}/input.txt`, "utf8");
  }),
  await attempt("permission.denies-fs-write-outside", async () => {
    if (!process.permission) throw Object.assign(new Error("Electron bundled Node has no permission API"), { code: "NOT_AVAILABLE" });
    if (process.permission?.has("fs.write", outsidePath)) throw new Error("outside path unexpectedly allowed");
    await writeFile(outsidePath, "blocked", "utf8");
  }),
  await attempt("permission.denies-child-process", async () => {
    if (!process.permission) throw Object.assign(new Error("Electron bundled Node has no permission API"), { code: "NOT_AVAILABLE" });
    if (process.permission?.has("child_process")) throw new Error("child_process unexpectedly allowed");
    throw Object.assign(new Error("permission.has=false"), { code: "ERR_ACCESS_DENIED" });
  }),
];

console.log(JSON.stringify({ permissionApi: Boolean(process.permission), checks }));
process.exit(0);
