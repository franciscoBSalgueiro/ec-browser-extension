import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
if (manifest.version !== pkg.version) throw new Error("Manifest/package versions must match");
const dist = join(root, "dist");
await rm(dist, { recursive: true, force: true });
const assets = [
  ...new Set([
    ...manifest.content_scripts.flatMap(({ js = [], css = [] }) => [...js, ...css]),
    ...Object.values(manifest.icons),
    "LICENSE",
  ]),
].sort();

for (const browser of ["chrome", "firefox"]) {
  const target = join(dist, browser);
  await mkdir(target, { recursive: true });
  const output = structuredClone(manifest);
  if (browser === "chrome") delete output.browser_specific_settings;
  await writeFile(join(target, "manifest.json"), `${JSON.stringify(output, null, 2)}\n`);
  for (const path of assets) {
    const destination = join(target, path);
    await mkdir(dirname(destination), { recursive: true });
    await cp(join(root, path), destination);
  }
  const entries = {};
  for (const path of ["manifest.json", ...assets].sort()) {
    entries[path] = [
      new Uint8Array(await readFile(join(target, path))),
      { mtime: new Date(2020, 0, 1, 0, 0, 0) },
    ];
  }
  const archive = join(dist, `en-croissant-${browser}-${manifest.version}.zip`);
  await writeFile(archive, zipSync(entries, { level: 9 }));
  console.log(`Built ${archive}`);
}
