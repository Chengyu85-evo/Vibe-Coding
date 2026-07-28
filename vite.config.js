import { defineConfig } from "vite";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

function sitesAdapter() {
  return {
    name: "bean-day-sites-adapter",
    apply: "build",
    async buildStart() {
      await rm(resolve("dist"), { recursive: true, force: true });
    },
    async closeBundle() {
      await mkdir(resolve("dist/server"), { recursive: true });
      await mkdir(resolve("dist/.openai"), { recursive: true });
      await copyFile(resolve("worker/index.js"), resolve("dist/server/index.js"));
      await copyFile(
        resolve(".openai/hosting.json"),
        resolve("dist/.openai/hosting.json")
      );
    }
  };
}

export default defineConfig({
  plugins: [sitesAdapter()],
  build: {
    outDir: "dist/client"
  },
  server: {
    host: "127.0.0.1",
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp"
    }
  },
  preview: {
    host: "127.0.0.1",
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp"
    }
  }
});
