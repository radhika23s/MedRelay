// Rebuild the portable, source-only demo download. Keep tenant and runtime files out.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
const entries = {};
function collect(path) {
  if (path.endsWith(".zip") || /(^|\/)\./.test(path)) return;
  if (statSync(path).isDirectory()) {
    for (const child of readdirSync(path)) collect(path + "/" + child);
    return;
  }
  if (
    !/\.(tsx?|m[jt]s|js|css|json|md|ttf|txt|webp|svg|sql|sh|LICENSE)$/.test(
      path,
    ) &&
    path !== "vendor/QR-LICENSE"
  )
    return;
  entries["MedRelay/" + path] = new Uint8Array(readFileSync(path));
}
for (const path of [
  "README.md",
  "app",
  "lib",
  "tests",
  "db",
  "drizzle",
  "public",
  "scripts",
  "vendor",
  "worker",
  "cloudflare-env.d.ts",
  "drizzle.config.ts",
  "eslint.config.mjs",
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "tsconfig.json",
  "vite.config.ts",
])
  collect(path);
entries["MedRelay/.openai/hosting.json"] = strToU8(
  JSON.stringify({ d1: "DB", r2: "BUCKET" }),
);
entries["MedRelay/.github/workflows/checks.yml"] = new Uint8Array(
  readFileSync(".github/workflows/checks.yml"),
);
entries["MedRelay/.gitignore"] = new Uint8Array(readFileSync(".gitignore"));
writeFileSync("public/MedRelay-Source.zip", zipSync(entries, { level: 6 }));
