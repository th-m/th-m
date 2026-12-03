import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { fixtureGraphApi } from "./src/server/graph-api.ts";
import { tablerAssets } from "./src/server/tabler-assets.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const workspaceDependencies = fileURLToPath(new URL("../../node_modules", import.meta.url));
const local = { host: "127.0.0.1", port: 5193, strictPort: true, cors: false };

export default defineConfig(({ mode }) => ({
  plugins: [react(), tablerAssets(), mode !== "hosted-demo"
    && fixtureGraphApi(loadEnv(mode, root, ["APP_PLATFORM_DB_", "APP_PLATFORM_PREVIEW_", "APP_PLATFORM_API_"]))],
  server: { ...local, fs: { allow: [root, workspaceDependencies] } },
  preview: local,
  build: { rolldownOptions: { output: {
    codeSplitting: { groups: [{ name: "motion", test: /\/node_modules\/(?:motion|framer-motion|motion-dom|motion-utils)\// }] },
  } } },
}));
