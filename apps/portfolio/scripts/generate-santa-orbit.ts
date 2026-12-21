// Rebuild the single-file viewer from the SolidCraft exports. No CAD or printer
// files are copied into public, and the page can be opened without a server.
import { resolve } from "node:path";
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";

const app = resolve(import.meta.dir, "..");
const source = resolve(app, "project-assets/santa-orbit");
const viewer = (name: string) => Bun.file(resolve(source, "viewer", name));
const uri = async (name: string, mime: string) =>
  `data:${mime};base64,${Buffer.from(await viewer(name).arrayBuffer()).toString("base64")}`;

type Mesh = { vertices: number[]; indices: number[] };
const groups = new Map<string, Map<string, Mesh>>();
const counts = new Map<string, number>();

// The SolidCraft part files store the meshes in assembled coordinates. Group
// by material, keeping just the loose decorations on a separate scene node.
for (const part of ["Housing", "Carrier", "Back", "Hardware"]) {
  const archive = unzipSync(await Bun.file(resolve(source, "cad", part + ".3mf")).bytes());
  const xml = new TextDecoder().decode(archive["3D/3dmodel.model"]);
  const colors = Array.from(xml.matchAll(/<base .*?displaycolor="(#[\da-f]{6})"/gi), m => m[1]);
  for (const [, name, index, body] of xml.matchAll(/<object [^>]*name="([^"]+)"[^>]*pindex="(\d+)">([\s\S]*?)<\/object>/g)) {
    const loose = part === "Housing" && /^(Compass |Gem |Polar crown$)/.test(name);
    const group = loose ? "Face" : part;
    const materials = groups.get(group) ?? new Map<string, Mesh>();
    groups.set(group, materials);
    const color = colors[Number(index)];
    const mesh = materials.get(color) ?? { vertices: [], indices: [] };
    const offset = mesh.vertices.length / 3;
    const start = mesh.indices.length;
    for (const [, x, y, z] of body.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)) {
      mesh.vertices.push(Number(x), Number(y), Number(z));
    }
    for (const [, a, b, c] of body.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
      mesh.indices.push(offset + Number(a), offset + Number(b), offset + Number(c));
    }
    if (!color || offset === mesh.vertices.length / 3 || start === mesh.indices.length) {
      throw new Error(`Incomplete SolidCraft geometry for ${name}`);
    }
    materials.set(color, mesh);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
}
if (counts.get("Housing") !== 177 || counts.get("Face") !== 17 || groups.size !== 5) {
  throw new Error("Expected a flush dial, eight diamond frames and centers, and one hanger trim.");
}

const meshes = Object.fromEntries([...groups].map(([name, materials]) => [
  name,
  [...materials].map(([color, mesh]) => [
    color,
    Buffer.from(new Float32Array(mesh.vertices).buffer).toString("base64"),
    Buffer.from(new Uint32Array(mesh.indices).buffer).toString("base64"),
  ]),
]));

const bundle = await Bun.build({
  entrypoints: [viewer("src.js").name!],
  target: "browser",
  minify: true,
  define: {
    ORBIT_MESHES: JSON.stringify(meshes),
    ORBIT_POSTER: JSON.stringify(await uri("poster.png", "image/png")),
  },
});
if (!bundle.success || bundle.outputs.length !== 1) throw new AggregateError(bundle.logs, "Santa Orbit bundle failed");
const script = (await bundle.outputs[0].text()).replaceAll("</script", "<\\/script");
const css = await viewer("hardware.css").text();
const license = await viewer("Three-LICENSE.txt").text();
const html = (await viewer("index.html").text())
  .replace('<link rel="stylesheet" href="hardware.css">', () => `<style>${css}</style>`)
  .replace("orbit.mp4", await uri("orbit.mp4", "video/mp4"))
  .replace('<script src="app.js"></script>', () => `<!--${license}--><script>${script}</script>`);
if (!html.includes("data:image/png") || !html.includes("data:video/mp4") || /(?:src|href)="(?!data:)/.test(html)) {
  throw new Error("Santa Orbit must be self-contained.");
}
await Bun.write(resolve(app, "public/projects/santa-orbit/index.html"), html);
