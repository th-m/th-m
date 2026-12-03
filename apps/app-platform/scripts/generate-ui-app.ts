import { createHash, randomUUID } from "node:crypto";
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileAppGraph } from "../src/node-editors/apps/composer/compile.ts";
import { parseAppGraph } from "../src/node-editors/apps/composer/document.ts";
import { sampleGraph } from "../src/node-editors/apps/composer/sample.ts";

const [source, folder] = process.argv.slice(2);
if (!source || !folder) throw new Error("Usage: bun apps/app-platform/scripts/generate-ui-app.ts <app-graph.json|--sample> <pilot-workspace>");
const workspace = resolve(folder);
const graph = source === "--sample" ? sampleGraph() : parseAppGraph(JSON.parse(await readFile(resolve(source), "utf8")));
if (!graph) throw new Error("The exported App graph is invalid.");
const filename = "src/generated/app-graph.json";
const ledger = ".app-composer-files.json";
const content = JSON.stringify(compileAppGraph(graph), null, 2) + "\n";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const ownership = JSON.stringify({ [filename]: digest(content) }) + "\n";

async function optional<T>(read: Promise<T>) {
  return read.catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}

async function initialize(directory: string) {
  if ((await optional(readdir(directory)))?.length) {
    throw new Error("Choose an empty folder or an existing Ogentic TanStack pilot workspace.");
  }
  await mkdir(dirname(directory), { recursive: true });
  const staging = await mkdtemp(resolve(dirname(directory), ".ogentic-app-"));
  try {
    const template = fileURLToPath(new URL("../templates/tanstack-app", import.meta.url));
    for (const entry of await readdir(template)) {
      await cp(resolve(template, entry), resolve(staging, entry), { recursive: true, force: false, errorOnExist: true });
    }
    await mkdir(dirname(resolve(staging, filename)), { recursive: true });
    await writeFile(resolve(staging, filename), content, { flag: "wx" });
    await writeFile(resolve(staging, ledger), ownership, { flag: "wx" });
    await rename(staging, directory);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  console.log(`Generated ${filename} in ${directory}.`);
}

async function refresh(directory: string) {
  const target = resolve(directory, filename);
  const stateFile = resolve(directory, ledger);
  const lock = resolve(directory, ".app-composer-write");
  await mkdir(lock);
  const suffix = randomUUID();
  const tempTarget = target + "." + suffix;
  const tempState = stateFile + "." + suffix;
  try {
    const current = await optional(readFile(target, "utf8"));
    const state = JSON.parse(await optional(readFile(stateFile, "utf8")) ?? "{}");
    if (current !== undefined && state[filename] !== digest(current)) {
      throw new Error(`Generated file was edited. Preserved ${filename}.`);
    }
    if (current === content) {
      console.log(`${filename} is already current.`);
      return;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(tempTarget, content, { flag: "wx" });
    await writeFile(tempState, ownership, { flag: "wx" });
    await rename(tempTarget, target);
    try {
      await rename(tempState, stateFile);
    } catch (error) {
      if (current === undefined) await rm(target);
      else await writeFile(target, current);
      throw error;
    }
    console.log(`Generated ${filename} in ${directory}.`);
  } finally {
    await Promise.all([rm(tempTarget, { force: true }), rm(tempState, { force: true }), rm(lock, { recursive: true })]);
  }
}

const packageJson = await optional(readFile(resolve(workspace, "package.json"), "utf8"));
if (packageJson === undefined) await initialize(workspace);
else {
  if (JSON.parse(packageJson).name !== "ogentic-app-platform-pilot") throw new Error("Choose the Ogentic TanStack pilot workspace.");
  await refresh(workspace);
}
