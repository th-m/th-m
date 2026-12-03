import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact } from "@tanstack/redact/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { todoSocket } from "./vite-todo-socket.ts";

const local = {
  host: "127.0.0.1",
  port: 5194,
  strictPort: true,
  allowedHosts: ["platform.ogentic.localhost"],
};

export default defineConfig({
  server: local,
  preview: local,
  ssr: { noExternal: true },
  plugins: [tanstackStart(), react(), redact(), todoSocket()],
});
