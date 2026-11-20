import { defineConfig } from "vitest/config";
import { relayPlugin } from "./relay/vitePlugin.mjs";

export default defineConfig({
  plugins: [relayPlugin()],
  server: { host: "127.0.0.1", port: 5173, strictPort: false },
  build: { target: "es2022", sourcemap: true },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
