"use client";
import { useState } from "react";
import type { Data, Member } from "../lib/model";
import { ShieldCheck } from "lucide-react";

export function Access({
  state,
  busy,
  error,
  join,
  refresh,
}: {
  state: NonNullable<Data["gate"]>;
  busy: boolean;
  error: string;
  join: () => void;
  refresh: () => void;
}) {
  const [title, copy] = {
    signin: [
      "Join the Pune network",
      "Sign in with ChatGPT to request access. Only approved members can view equipment and book pickups.",
    ],
    new: [
      "Request access",
      "Your sign-in email will be shared with the MedRelay administrator for review. Equipment and booking details stay private until approval.",
    ],
    pending: [
      "Request received",
      "Your membership is awaiting administrator approval. You can try the practice catalogue while you wait.",
    ],
    blocked: [
      "Access unavailable",
      "Your account does not currently have access to the Pune network. The public demo remains available.",
    ],
  }[state];
  return (
    <main className="wrap accessPage">
      <a href="/" className="logo">
        <img src="/favicon.svg" alt="" />
        MedRelay
      </a>
      <section className="stack">
        <ShieldCheck size={34} />
        <h1>{title}</h1>
        <p>{copy}</p>
        {error && <p role="alert">{error}</p>}
        {state === "signin" ? (
          <a
            className="primary"
            href="/signin-with-chatgpt?return_to=/network"
            target="_top"
          >
            Sign in with ChatGPT
          </a>
        ) : state === "new" ? (
          <button disabled={busy} onClick={join} className="primary">
            Request network access
          </button>
        ) : (
          <button className="outline" onClick={refresh}>
            Check status
          </button>
        )}
        <a href="/" className="text">
          Explore the public demo
        </a>
        {state !== "signin" && (
          <a
            href="/signout-with-chatgpt?return_to=/"
            target="_top"
            className="text"
          >
            Sign out
          </a>
        )}
      </section>
    </main>
  );
}
export function Review({
  members,
  disabled,
  act,
}: {
  members: Member[];
  disabled: boolean;
  act: (op: string, fields: object) => void;
}) {
  return (
    <details className="rentalHistory">
      <summary>
        Member access · {members.filter((m) => m.state === "pending").length}{" "}
        pending
      </summary>
      <div className="stack">
        <p>
          Approve people you recognise. Provider approval is separate. Blocking
          access also suspends listings and invalidates pickup codes.
        </p>
        {!members.length && <p>No membership requests yet.</p>}
        {members.map((m) => (
          <section key={m.id} className="demand">
            <strong>{m.email}</strong>
            <p>
              {m.state} · {new Date(m.created).toLocaleDateString("en-IN")}
            </p>
            <div className="inline">
              {m.state !== "approved" && (
                <button
                  disabled={disabled}
                  className="primary"
                  onClick={() => act("allowMember", { target: m.id })}
                >
                  Approve member
                </button>
              )}
              {m.state !== "blocked" && (
                <button
                  disabled={disabled}
                  className="outline"
                  onClick={() => {
                    if (window.confirm("Block access for " + m.email + "?"))
                      act("blockMember", { target: m.id });
                  }}
                >
                  Block access
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
    </details>
  );
}

type Copy = { key: string; revision: number; created: number };
export function Recovery({ revision }: { revision: number }) {
  const [copies, setCopies] = useState<Copy[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: string, copy?: Copy) {
    if (busy) return;
    if (
      action === "restore" &&
      !window.confirm(
        "Recover this snapshot into the empty network? Members will need approval again.",
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(
        "/api/recovery",
        action === "list"
          ? { cache: "no-store" }
          : {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-MedRelay": "1",
              },
              body: JSON.stringify({ action, ...copy }),
            },
      );
      const result = (await res.json()) as { copies: Copy[]; error?: string };
      if (!res.ok) throw Error(result.error);
      setCopies(result.copies);
      setMessage(
        action === "backup"
          ? "Snapshot saved"
          : action === "verify"
            ? "Snapshot structure and history verified"
            : action === "restore"
              ? "Network recovered. Refresh to review memberships."
              : result.copies.length
                ? ""
                : "No snapshots yet.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Recovery unavailable.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rentalHistory"
      onToggle={(e) => {
        if (e.currentTarget.open) run("list");
      }}
    >
      <summary>Network backups</summary>
      <div className="stack">
        <p>
          Seven rotating daily slots. Network changes trigger a snapshot.
          Restore is limited to an empty network. Current revision {revision}.
        </p>
        <div className="inline">
          <button
            disabled={busy}
            className="outline"
            onClick={() => run("backup")}
          >
            Back up now
          </button>
          <button disabled={busy} className="text" onClick={() => run("list")}>
            Refresh
          </button>
        </div>
        <p role="status">{busy ? "Checking storage…" : message}</p>
        {!!revision && !busy && (copies[0]?.revision ?? -1) < revision && (
          <strong>Latest changes need a backup.</strong>
        )}
        {copies.map((c) => (
          <div key={c.key} className="demand">
            <p>
              {new Date(c.created).toLocaleString("en-IN")} · Revision{" "}
              {c.revision}
            </p>
            <div className="inline">
              <button
                className="text"
                disabled={busy}
                onClick={() => run("verify", c)}
              >
                Verify
              </button>
              {!revision && c.revision > 0 && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => run("restore", c)}
                >
                  Restore
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
