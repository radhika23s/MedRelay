import { checkpoint, verifiedCopy, restoreEmpty } from "./recovery.ts";
import { NETWORK, ensure } from "./service.ts";

// One deployment check. No inputs come from a visitor, API request, or live network.
export const drillVersion = "restore-v1";
export async function runDrill(db: D1Database, bucket: R2Bucket) {
  const q = (sql: string, ...args: (string | number)[]) =>
    db.prepare(sql).bind(...args);
  const now = Date.now();
  const [claim] = await db.batch([
    q(
      "INSERT OR IGNORE INTO drill_runs VALUES(?,?,NULL,'running','seed',0) RETURNING release",
      drillVersion,
      now,
    ),
  ]);
  if (!claim.results.length) return;
  let phase = "seed";
  try {
    await db.batch([
      q(
        "INSERT INTO drill_members VALUES('borrower','a','sample@example.invalid','approved',?)",
        now,
      ),
      q(
        "INSERT INTO drill_providers VALUES('p','owner','desk@example.invalid','Practice desk','Test location','approved')",
      ),
      q(
        "INSERT INTO drill_equipment VALUES(?,'w','Sample unit',0,'Pune','Practice desk','Rental',20,'Sample','Good','ready',?)",
        NETWORK,
        now,
      ),
      q("INSERT INTO drill_custody VALUES('w','owner','manual')"),
      q(
        "INSERT INTO drill_requests VALUES(?,'r','w','borrower',2,'returned','',?,?),(?,'n','w','borrower',1,'approved','123456',?,NULL)",
        NETWORK,
        now,
        now,
        NETWORK,
        now,
      ),
      q(
        "INSERT INTO drill_payment_log VALUES(?,'r','collected',40,'cash',?),(?,'r','refundRequest',40,'cash',?),(?,'r','refundSent',40,'cash',?)",
        NETWORK,
        now,
        NETWORK,
        now,
        NETWORK,
        now,
      ),
      q(
        "INSERT INTO drill_events VALUES(?,1,'w','Provider','Simulation',?)",
        NETWORK,
        now,
      ),
      q("INSERT INTO drill_audit VALUES(1,'owner','borrower')"),
    ]);
    phase = "snapshot";
    const key = await checkpoint(db, bucket, "drill");
    ensure(key);
    phase = "verify";
    const copy = await verifiedCopy(bucket, key, "drill");
    ensure(
      copy.records.requests.length === 2 &&
        copy.records.requests.every((row) => row.pin === "") &&
        copy.records.payment_log.length === 3 &&
        copy.records.members[0].state === "approved",
    );
    phase = "empty";
    await db.batch(
      [
        "members",
        "providers",
        "equipment",
        "custody",
        "requests",
        "payment_log",
        "events",
        "audit",
      ].map((name) => q("DELETE FROM drill_" + name)),
    );
    phase = "restore";
    await restoreEmpty(db, copy, "drill");
    phase = "compare";
    const [result] = await db.batch([
      q(`SELECT
    (SELECT count(*) FROM drill_members WHERE member='borrower' AND state='pending')=1
    AND (SELECT count(*) FROM drill_requests WHERE pin='' AND item='w')=2
    AND (SELECT count(*) FROM drill_payment_log WHERE booking='r' AND amount=40 AND method='cash')=3
    AND (SELECT count(*) FROM drill_equipment e JOIN drill_custody c ON c.item=e.id JOIN drill_providers p ON p.owner=c.owner WHERE e.rate=20)=1
    AND (SELECT count(*) FROM drill_events e JOIN drill_audit a ON e.revision=a.revision WHERE a.recipient='borrower')=1 AS ok`),
    ]);
    ensure((result.results[0] as { ok: number }).ok === 1);
    await db.batch([
      q(
        "UPDATE drill_runs SET completed=?,status='passed',phase='done',verified=1 WHERE release=?",
        Date.now(),
        drillVersion,
      ),
    ]);
  } catch {
    await db.batch([
      q(
        "UPDATE drill_runs SET completed=?,status='failed',phase=? WHERE release=?",
        Date.now(),
        phase,
        drillVersion,
      ),
    ]);
    console.error("recovery_drill_failed", phase);
  }
}
