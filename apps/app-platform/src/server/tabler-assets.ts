import { cp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";
import { isOutlineId, tablerAssetRoot } from "../table-icon-search.ts";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("@tabler/icons/package.json"));
const outline = join(root, "icons", "outline");
const metadata = require("@tabler/icons/icons.json") as Record<string, {
  tags: (string | number)[]; styles: { outline?: unknown };
}>;

export function hasTablerOutline(id: string) {
  return Object.hasOwn(metadata, id) && !!metadata[id].styles.outline;
}

function catalogJson() {
  return JSON.stringify(Object.entries(metadata).flatMap(([id, icon]) =>
    icon.styles.outline ? [[id, icon.tags.map(String)]] : []));
}

export function tablerAssets(): Plugin {
  const catalog = catalogJson();
  const mount = tablerAssetRoot.slice(0, -1);
  return {
    name: "app-platform-tabler-assets",
    configureServer(server) {
      server.middlewares.use(mount, async (request, response) => {
        const path = request.url?.split("?")[0];
        if (request.method !== "GET" && request.method !== "HEAD") {
          response.setHeader("Allow", "GET, HEAD");
          response.statusCode = 405;
          response.end();
          return;
        }
        try {
          const id = path?.match(/^\/([a-z0-9-]+)\.svg$/)?.[1];
          if (path === "/index.json") {
            response.setHeader("Content-Type", "application/json; charset=utf-8");
            response.end(request.method === "HEAD" ? undefined : catalog);
          } else if (isOutlineId(id) && hasTablerOutline(id)) {
            response.setHeader("Content-Type", "image/svg+xml");
            response.end(request.method === "HEAD" ? undefined : await readFile(join(outline, `${id}.svg`)));
          } else {
            response.statusCode = 404;
            response.end();
          }
        } catch {
          response.statusCode = 500;
          response.end();
        }
      });
    },
    async writeBundle({ dir }) {
      if (!dir) return;
      const destination = join(dir, mount.slice(1));
      await cp(outline, destination, { recursive: true });
      await writeFile(join(destination, "index.json"), catalog);
      await cp(join(root, "LICENSE"), join(destination, "LICENSE"));
    },
  };
}
