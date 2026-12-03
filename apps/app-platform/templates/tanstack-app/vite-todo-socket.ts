import { Server } from "node:http";
import type { Plugin, ViteDevServer } from "vite";
import { WebSocketServer } from "ws";
import { projectId } from "./src/features/todos.ts";

export function todoSocket(): Plugin {
  function configure(server: ViteDevServer["httpServer"]) {
    if (!(server instanceof Server)) return;
    const sockets = new WebSocketServer({ noServer: true });
    server.on("upgrade", (request, socket, head) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (url.pathname !== "/api/todo-updates") return;
      const project = projectId(url.searchParams.get("projectId"));
      if (!project || !/^http:\/\/(?:platform\.ogentic\.localhost|127\.0\.0\.1):\d+$/.test(request.headers.origin ?? "")
          || request.headers.origin !== "http://" + request.headers.host) {
        socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        return;
      }
      sockets.handleUpgrade(request, socket, head, (client) => {
        const update = setTimeout(() => {
          client.send(JSON.stringify({ id: "live-review", title: `Live update for project ${project}`, completed: false }));
        }, 1200);
        client.on("close", () => clearTimeout(update));
      });
    });
    server.on("close", () => {
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
    });
  }
  return { name: "ogentic-todo-socket", configureServer: (server) => configure(server.httpServer),
    configurePreviewServer: (server) => configure(server.httpServer) };
}
