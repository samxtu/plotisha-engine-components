// Serves each built example on its own port (4301–4305) for the browser tests.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const SITES = { vanilla: [4301, "dist"], react: [4302, "dist"], vue: [4303, "dist"], svelte: [4304, "dist"], angular: [4305, "dist/browser"] };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

for (const [name, [port, dist]] of Object.entries(SITES)) {
  const root = join("examples", name, dist);
  if (!existsSync(root)) continue;
  createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    let file = join(root, path);
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  }).listen(port, "127.0.0.1", () => console.log(`${name}: http://127.0.0.1:${port}`));
}
