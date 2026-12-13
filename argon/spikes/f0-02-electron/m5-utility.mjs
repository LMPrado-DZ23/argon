process.parentPort?.on("close", () => process.exit(0));
console.log("utility-ready");
setInterval(() => {}, 1000);
