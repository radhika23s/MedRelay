import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { read, change, Problem } from "../../../lib/service";
export const dynamic = "force-dynamic";
const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function handle(req: Request) {
  try {
    const user = await getChatGPTUser();
    const workspace =
      user?.userId ||
      (process.env.NODE_ENV === "development" ? "local-demo" : null);
    if (!workspace)
      return reply({ error: "Please sign in to open your private demo." }, 401);
    if (!env.DB) throw new Error("Database binding missing");
    if (req.method === "GET")
      return reply({ data: await read(env.DB, workspace) });
    if (
      req.headers.get("X-MedRelay") !== "1" ||
      !req.headers.get("content-type")?.startsWith("application/json") ||
      ["cross-site", "same-site"].includes(
        req.headers.get("sec-fetch-site") || "",
      )
    )
      return reply({ error: "Request blocked." }, 403);
    if (Number(req.headers.get("content-length")) > 5000)
      return reply({ error: "Request too large." }, 413);
    const raw = await req.text();
    if (raw.length > 5000) return reply({ error: "Request too large." }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ error: "Invalid JSON." }, 400);
    }
    return reply(await change(env.DB, workspace, body));
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, e.code);
    return reply(
      { error: "Cannot reach your inventory right now. Please retry." },
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
