import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const processes = [
  {
    name: "backend",
    args: ["--watch", "server.js"],
    cwd: path.join(root, "backend"),
  },
  {
    name: "frontend",
    args: [path.join(root, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1"],
    cwd: path.join(root, "frontend"),
  },
];

const children = [];
let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill();
  }
  process.exitCode = exitCode;
}

for (const processConfig of processes) {
  const child = spawn(process.execPath, processConfig.args, {
    cwd: processConfig.cwd,
    stdio: "inherit",
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(`[${processConfig.name}] ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    if (signal) console.error(`[${processConfig.name}] exited after ${signal}`);
    stop(code ?? 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
