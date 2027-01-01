import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
export const dynamic = "force-dynamic";
export async function GET() {
  const reply = (status: number) =>
    Response.json(
      { ok: status === 200 },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  if (!(await getChatGPTUser()) && process.env.NODE_ENV !== "development")
    return reply(401);
  try {
    const r = await env.DB?.prepare(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('events','equipment','requests','saved','audit','providers','custody','alerts','outbox','pickup','limits','receipts','payment_log','rental_settings','payees','members')",
    ).first<{ n: number }>();
    return reply(r?.n === 16 ? 200 : 503);
  } catch {
    return reply(503);
  }
}
