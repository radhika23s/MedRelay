import { ensure, Problem } from "./service.ts";
export async function parseMutation(req: Request, origin: string) {
  ensure(
    req.headers.get("X-MedRelay") === "1" &&
      req.headers.get("origin") === origin &&
      req.headers.get("content-type")?.split(";")[0].trim() ===
        "application/json" &&
      (!req.headers.has("sec-fetch-site") ||
        req.headers.get("sec-fetch-site") === "same-origin"),
    "Request blocked.",
    403,
  );
  const reader = req.body?.getReader();
  ensure(reader, "Request body required.", 400);
  const data = new Uint8Array(5000);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > 5000) {
      await reader.cancel();
      throw new Problem("Request too large.", 413);
    }
    data.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(data.subarray(0, size)));
  } catch {
    throw new Problem("Invalid JSON.", 400);
  }
}
