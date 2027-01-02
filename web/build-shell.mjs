// Only public build products may enter the offline cache.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const html = await readFile("dist/index.html", "utf8");
const assets = Array.from(
  html.matchAll(/(?:href|src)="(\/assets\/[\w.-]+\.(?:js|css))"/g),
  (m) => m[1],
);
if (!assets.some((name) => name.endsWith(".js")))
  throw Error("Missing shell bundle");
const files = [
  "/index.html",
  "/imt_return.wav",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
  ...assets,
];
const script = await readFile("public/sw.js", "utf8");
const hash = createHash("sha256").update(script);
for (const path of files) hash.update(await readFile("dist" + path));
await writeFile(
  "dist/sw.js",
  script
    .replace("/*BUILD*/ []", JSON.stringify(files))
    .replace("local-version", hash.digest("hex").slice(0, 20)),
);
