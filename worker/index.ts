import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

import { runDrill } from "../lib/drill";
let checked = false;
const worker = {
  async fetch(
    request: Request,
    env: Cloudflare.Env,
    ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>,
  ) {
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt)
            return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return {
              status: "request_context_expired",
              message: "This request has expired. Please try again.",
            };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const response = await runWithConnectorBinding(binding, () =>
      handler.fetch(request, env, ctx),
    );
    if (import.meta.env.DEV || response.status === 101) return response;
    // Run once per release in the background, with a database claim across isolates.
    if (!checked && env.DB && env.BUCKET && request.method === "GET") {
      checked = true;
      ctx.waitUntil(
        runDrill(env.DB, env.BUCKET).catch(() =>
          console.error("drill_start_failed"),
        ),
      );
    }
    const safe = new Response(response.body, response);
    safe.headers.set("Referrer-Policy", "no-referrer");
    safe.headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    safe.headers.set("X-Content-Type-Options", "nosniff");
    safe.headers.set(
      "Content-Security-Policy",
      "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com",
    );
    return safe;
  },
};

export default worker;
