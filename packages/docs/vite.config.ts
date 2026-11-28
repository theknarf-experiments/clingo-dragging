import { execFileSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function repoUrl(): string | undefined {
  if (process.env.VITE_REPO_URL) return process.env.VITE_REPO_URL;
  try {
    const remote = execFileSync("git", ["remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const ssh = /^git@([^:]+):(.+?)(?:\.git)?$/.exec(remote);
    return ssh
      ? `https://${ssh[1]}/${ssh[2]}`
      : remote.replace(/\.git$/, "") || undefined;
  } catch {
    return undefined;
  }
}

const repo = repoUrl();
if (repo) process.env.VITE_REPO_URL = repo;

export default defineConfig({
  base: process.env.DOCS_BASE || "/",
  plugins: [react()],
  worker: { format: "es" },
  optimizeDeps: {
    exclude: ["@clingo-dragging/solver", "@clingo-dragging/clingo-wasm"],
  },
});
