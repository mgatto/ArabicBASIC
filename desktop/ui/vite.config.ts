import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { relayPlugin } from "./relay/vitePlugin.mjs";

export default defineConfig({
  plugins: [relayPlugin()],
  // the sample programs are the repository's examples/ folder, which is outside this project
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: false,
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
  build: { target: "es2022", sourcemap: true },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
