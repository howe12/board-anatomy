import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * boards/ is the checked-in source-of-truth data directory. Copy it intact
 * into the build so the static site loads the registered JSON on demand at
 * /board-anatomy/boards/... (never bundled into a board-name branch).
 */
function copyBoards(): Plugin {
  let outDir = resolve(root, "dist");
  return {
    name: "board-anatomy-copy-boards",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const source = resolve(root, "boards");
      const target = resolve(outDir, "boards");
      if (!existsSync(source)) return;
      rmSync(target, { recursive: true, force: true });
      mkdirSync(outDir, { recursive: true });
      cpSync(source, target, { recursive: true });
    },
  };
}

export default defineConfig({
  base: "/board-anatomy/",
  plugins: [copyBoards()],
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    // The lazy Three.js presentation chunk is ~620 kB raw / ~155 kB gzip;
    // the 2D entry never imports it. See docs/T03-DESIGN.md.
    chunkSizeWarningLimit: 750,
  },
});
