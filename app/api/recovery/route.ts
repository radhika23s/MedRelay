import { env } from "cloudflare:workers";
import { z } from "zod";
import { getChatGPTUser } from "../../chatgpt-auth";
import { admin } from "../../../lib/network";
import { ensure, Problem } from "../../../lib/service";
import { parseMutation } from "../../../lib/request";
import {
  catalogue,
  checkpoint,
  verifiedCopy,
  restoreEmpty,
} from "../../../lib/recovery";
import type { Config } from "../../../lib/integrations";
export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
async function handler(req: Request) {
  try {
    const user = await getChatGPTUser(),
      c = env as Config;
    ensure(user && admin(user, c), "Administrator sign-in required.", 403);
    const db = env.DB,
      bucket = env.BUCKET;
    ensure(db && bucket && c.MEDRELAY_ORIGIN, "Recovery unavailable.", 503);
    if (req.method === "GET") return reply({ copies: await catalogue(bucket) });
    const parsed = z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("backup") }).strict(),
        z
          .object({
            action: z.enum(["verify", "restore"]),
            key: z.string().max(64),
            created: z.number().int(),
            revision: z.number().int(),
          })
          .strict(),
      ])
      .safeParse(await parseMutation(req, c.MEDRELAY_ORIGIN));
    ensure(parsed.success, "Invalid action.", 400);
    const action = parsed.data;
    if (action.action === "backup") await checkpoint(db, bucket);
    else {
      const copy = await verifiedCopy(bucket, action.key);
      ensure(
        copy.created === action.created && copy.revision === action.revision,
        "Backup changed. Refresh before continuing.",
      );
      if (action.action === "restore") await restoreEmpty(db, copy);
    }
    return reply({ copies: await catalogue(bucket) });
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, e.code);
    return reply(
      {
        error: "Operation failed. Recovery requires an empty network database.",
      },
      503,
    );
  }
}
export const GET = handler;
export const POST = handler;
