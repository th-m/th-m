import { cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../", import.meta.url));
const output = join(app, ".amplify");
const staging = join(app, ".amplify-staging");
const compute = join(staging, "compute/default");
const modules = join(compute, "node_modules");
const staticAssets = join(staging, "static");
const require = createRequire(import.meta.url);

await rm(staging, { recursive: true, force: true });
await mkdir(modules, { recursive: true });
try {
  const bundle = await Bun.build({
    entrypoints: [join(app, "src/server/amplify.ts")],
    outdir: join(compute, "src/server"),
    naming: "[name].mjs",
    format: "esm",
    target: "node",
    external: ["@tabler/icons", "postgres", "typescript", "yaml"],
  });
  if (!bundle.success) throw new AggregateError(bundle.logs, "Could not bundle the App Platform server.");

  for (const dependency of ["postgres", "typescript", "yaml"]) {
    const directory = dirname(require.resolve(`${dependency}/package.json`));
    await cp(directory, join(modules, dependency), { recursive: true, dereference: true });
  }
  const icons = dirname(require.resolve("@tabler/icons/package.json"));
  const stagedIcons = join(modules, "@tabler/icons");
  await mkdir(stagedIcons, { recursive: true });
  for (const name of ["package.json", "icons.json", "LICENSE"]) {
    await cp(join(icons, name), join(stagedIcons, name));
  }

  const dist = join(app, "dist");
  const index = join(dist, "index.html");
  await cp(dist, staticAssets, { recursive: true, filter: (source) => source !== index });
  await cp(index, join(compute, "index.html"));
  await cp(join(app, "fixtures/api"), join(compute, "fixtures/api"), { recursive: true });
  await writeFile(join(compute, "index.js"), 'void import("./src/server/amplify.mjs");\n');

  const computeTarget = { kind: "compute", computeName: "default" };
  const manifest = {
    version: 1,
    staticAssets: "static",
    compute: { default: { runtime: "NodeJs-24.x", directory: "compute/default", entrypoint: "index.js" } },
    routes: [
      { source: "^/(?:assets|tabler-icons)/.*$", target: { kind: "static" } },
      { source: "^/.*$", target: computeTarget },
    ],
  };
  await writeFile(join(staging, "deployment-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
} finally {
  await rm(staging, { recursive: true, force: true });
}
