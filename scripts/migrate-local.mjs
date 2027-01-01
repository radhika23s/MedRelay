import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
function run(...extra) {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/sites-env.mjs",
      "./node_modules/wrangler/bin/wrangler.js",
      "d1",
      "execute",
      "DB",
      "--local",
      "--config",
      "dist/server/wrangler.json",
      "--persist-to",
      ".wrangler/state",
      ...extra,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  if (result.status !== 0) throw Error("Local migration failed");
  return result.stdout;
}
const names = JSON.parse(
  run(
    "--command",
    "SELECT name FROM sqlite_master WHERE type='table'",
    "--json",
  ),
)[0].results.map((r) => r.name);
for (const path of readdirSync("drizzle")
  .filter((x) => x.endsWith(".sql"))
  .sort()) {
  const marker = {
    "0000": "equipment",
    "0001": "providers",
    "0002": "payment_log",
    "0003": "members",
    "0004": "drill_runs",
  }[path.slice(0, 4)];
  if (!marker) throw Error("Register new migration in local runner");
  if (!names.includes(marker)) console.log(run("--file", "drizzle/" + path));
}
