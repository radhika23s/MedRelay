import { ensure } from "./service.ts";
export type Config = {
  MEDRELAY_ADMIN_EMAIL?: string;
  MEDRELAY_ORIGIN?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  ENABLE_LIVE_PAYMENTS?: string;
};
export const mailEnabled = (c: Config) => !!(c.RESEND_API_KEY && c.MAIL_FROM);
export function paymentMode(c: Config) {
  if (c.RAZORPAY_KEY_SECRET && c.RAZORPAY_KEY_ID?.startsWith("rzp_test_"))
    return "test";
  if (
    c.RAZORPAY_KEY_SECRET &&
    c.RAZORPAY_KEY_ID?.startsWith("rzp_live_") &&
    c.ENABLE_LIVE_PAYMENTS === "true"
  )
    return "live";
  return "off";
}
type Link = {
  id: string;
  short_url: string;
  reference_id: string;
  status: string;
  amount: number;
  amount_paid: number;
  currency: string;
};
export async function checkout(
  c: Config,
  booking: string,
  amount: number,
  send = fetch,
) {
  const mode = paymentMode(c);
  ensure(mode !== "off", "Payments unavailable.", 503);
  const reference_id = booking.replaceAll("-", "");
  async function api(path: string, payload?: object) {
    const res = await send("https://api.razorpay.com/v1/payment_links" + path, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization:
          "Basic " + btoa(c.RAZORPAY_KEY_ID + ":" + c.RAZORPAY_KEY_SECRET),
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      body: payload ? JSON.stringify(payload) : undefined,
    });
    ensure(res.ok, "Invoice unavailable. Check again before retrying.", 502);
    return (await res.json()) as Link & { payment_links: Link[] };
  }
  const found = await api("?reference_id=" + encodeURIComponent(reference_id));
  ensure(
    Array.isArray(found.payment_links),
    "Cannot verify previous attempts.",
    502,
  );
  const l =
    found.payment_links.find((x) => x.reference_id === reference_id) ??
    (await api("", {
      reference_id,
      amount,
      currency: "INR",
      accept_partial: false,
      notify: { sms: false, email: false },
      reminder_enable: false,
      description: "MedRelay rental",
    }));
  ensure(
    l.reference_id === reference_id &&
      l.currency === "INR" &&
      l.amount === amount &&
      /^plink_[a-zA-Z0-9]+$/.test(l.id),
    "Invoice mismatch.",
    502,
  );
  if (l.status === "paid" && l.amount_paid === amount)
    return { paid: true, id: l.id, mode };
  ensure(
    l.status === "created" &&
      l.amount_paid === 0 &&
      /^https:\/\/(rzp\.io|rzp\.in|razorpay\.me)\//.test(l.short_url),
    "Contact the administrator to review this invoice.",
  );
  return { paid: false, id: l.id, mode, url: l.short_url };
}
export async function drain(db: D1Database, c: Config, send = fetch) {
  if (!mailEnabled(c)) return;
  const now = Date.now();
  const [r] = await db.batch([
    db
      .prepare(
        "SELECT o.id,a.email FROM outbox o JOIN alerts a ON a.member=o.member WHERE attempts<5 AND tried<? AND created>? ORDER BY created LIMIT 3",
      )
      .bind(now - 60000, now - 86400000),
  ]);
  await Promise.all(
    (r.results as { id: string; email: string }[]).map(async (row) => {
      const id = String(row.id);
      await db.batch([
        db
          .prepare("UPDATE outbox SET attempts=attempts+1,tried=? WHERE id=?")
          .bind(now, id),
      ]);
      try {
        const res = await send("https://api.resend.com/emails", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(4000),
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + c.RESEND_API_KEY,
            "Idempotency-Key": "medrelay-" + id,
          },
          body: JSON.stringify({
            from: c.MAIL_FROM,
            to: [row.email],
            subject: "MedRelay activity",
            text: "There is an update in your MedRelay account. Sign in to check Activity. Manage email alerts under Account.",
          }),
        });
        if (res.ok)
          await db.batch([
            db.prepare("DELETE FROM outbox WHERE id=?").bind(id),
          ]);
      } catch {
        /* Retry on a subsequent write without logging contact data. */
      }
    }),
  );
  await db.batch([
    db
      .prepare("DELETE FROM outbox WHERE attempts>=5 OR created<?")
      .bind(now - 86400000),
  ]);
}
// Select a weekly trend or trailing mean by rolling validation on four historical weeks.
export function forecast(times: number[], now: number, since: number) {
  const week = 604800000,
    y = Array<number>(12).fill(0);
  for (const t of times) {
    const j = 11 - Math.floor((now - t) / week);
    if (j >= 0 && j < 12) y[j]++;
  }
  const count = y[11];
  if (now - since < 12 * week || y.reduce((a, b) => a + b, 0) < 24)
    return { count, estimate: null, error: null };
  function predict(i: number, trend: boolean) {
    const v = y.slice(i - 8, i),
      mean = v.reduce((a, b) => a + b, 0) / 8,
      slope = v.reduce((s, b, j) => s + (j - 3.5) * b, 0) / 42;
    return Math.max(0, Math.round(mean + (trend ? 4.5 * slope : 0)));
  }
  const mae = (trend: boolean) =>
    [8, 9, 10, 11].reduce((s, i) => s + Math.abs(y[i] - predict(i, trend)), 0) /
    4;
  const trend = mae(true) < mae(false);
  return { count, estimate: predict(12, trend), error: mae(trend) };
}
