import { networkRead, networkChange, memberState } from "../../../lib/network";
import { type Config, drain } from "../../../lib/integrations";
import { parseMutation } from "../../../lib/request";
import { checkpoint } from "../../../lib/recovery";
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
    const user =
      (await getChatGPTUser()) ||
      (process.env.NODE_ENV === "development"
        ? { userId: "local-demo", email: "local@example.invalid" }
        : null);
    if (
      !user ||
      user.userId.startsWith("member:") ||
      user.userId.startsWith("shared:")
    )
      return reply({ error: "Please sign in to continue." }, 401);
    if (!env.DB) throw Error("Missing DB");
    const db = env.DB,
      c = env as Config,
      url = new URL(req.url);
    if (process.env.NODE_ENV === "production" && !c.MEDRELAY_ORIGIN)
      throw Error("Configure trusted hosting before use.");
    const network = url.searchParams.get("network") === "1";
    if (!network && (await memberState(db, user, c)) !== "approved")
      return reply({ error: "Network approval required." }, 403);
    if (req.method === "GET")
      return reply({
        data: network
          ? await networkRead(db, user, c)
          : await read(db, user.userId),
      });
    const body = await parseMutation(req, c.MEDRELAY_ORIGIN || url.origin);
    if (!network) return reply(await change(db, user.userId, body));
    const result = await networkChange(db, user, c, body);
    if (!result.data.gate) {
      if (env.BUCKET)
        await checkpoint(db, env.BUCKET).catch(() =>
          console.error("snapshot_failed"),
        );
      else console.error("snapshot_storage_missing");
      await drain(db, c).catch(() => console.warn("mail_queue_unavailable"));
    }
    return reply(result);
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, e.code);
    console.error("relay_service_unavailable");
    return reply(
      { error: "Cannot reach your inventory right now. Please retry." },
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
