"use client";
import type { Item, Booking } from "../lib/model";
import { due, paymentStatus } from "../lib/payments";

const money = (v: number) => "₹" + v.toLocaleString("en-IN");
const when = (v: number) =>
  new Date(v).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }) + " IST";
const entries = {
  collected: "Received at pickup",
  refundRequest: "Rent refund requested",
  refundSent: "Rent refunded",
  depositSent: "Deposit returned",
};

export function RentalTotal({ item, days }: { item: Item; days: number }) {
  return (
    <div className="rentalTotal">
      <div>
        <span>
          {days} days × {money(item.rate)}
        </span>
        <b>{money(days * item.rate)}</b>
      </div>
      <div>
        <span>Refundable deposit</span>
        <b>{money(item.deposit || 0)}</b>
      </div>
      <div>
        <strong>
          {item.billing === "simulation"
            ? "Test total · Do not pay"
            : "Total at pickup"}
        </strong>
        <strong>{money(due(item, days))}</strong>
      </div>
    </div>
  );
}

export function Receipt({
  item,
  booking: b,
  provider,
  demo,
  disabled,
  onAction,
}: {
  item: Item;
  booking: Booking;
  provider: boolean;
  demo: boolean;
  disabled: boolean;
  onAction: (action: string, fields?: object) => void;
}) {
  const ledger = b.ledger || [];
  const has = (action: string) => ledger.some((e) => e.action === action);
  const paid = has("collected"),
    settle = paid && b.status === "returned" && !item.paused;
  const depositHeld = paid && !!item.deposit && !has("depositSent");
  const refundPending = has("refundRequest") && !has("refundSent");
  function confirm(action: "refundSent" | "depositSent", amount: number) {
    const label = action === "depositSent" ? "deposit return" : "rent refund";
    return (
      <form
        key={action}
        className="stack demand"
        onSubmit={(e) => {
          e.preventDefault();
          onAction(action, {
            sent: true,
            method: new FormData(e.currentTarget).get("method"),
          });
        }}
      >
        <h3>
          Record {label} · {money(amount)}
        </h3>
        {item.billing === "simulation" ? (
          <input type="hidden" name="method" value="simulation" />
        ) : (
          <label>
            How did you return the money?
            <span className="select">
              <select required name="method" defaultValue="">
                <option value="" disabled>
                  Choose method
                </option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
              </select>
            </span>
          </label>
        )}
        <label className="tick">
          <input required type="checkbox" />
          {demo ? "Simulate returning" : "I have already returned"}{" "}
          {money(amount)} to the borrower.
        </label>
        <small>
          MedRelay records this confirmation. No funds are transferred here.
        </small>
        <button disabled={disabled} className="primary">
          Record {label}
        </button>
      </form>
    );
  }
  return (
    <div className="stack">
      <article className="stack receipt">
        <div>
          <strong>
            {demo ? "PRACTICE · No money exchanged" : "MedRelay · Pune"}
          </strong>
          <h3>{item.title}</h3>
          <p>
            {item.provider} · {item.area}
          </p>
          <small>Booking {b.id}</small>
        </div>
        <RentalTotal item={item} days={b.days} />
        <div>
          <strong>{paymentStatus(b)}</strong>
          {paid && !!item.deposit && (
            <p>
              {depositHeld ? "Deposit held" : "Deposit returned"} ·{" "}
              {money(item.deposit)}
            </p>
          )}
        </div>
        {ledger.map((e) => (
          <div key={e.action} className="entry">
            <div className="between">
              <b>{entries[e.action]}</b>
              <strong>{money(e.amount)}</strong>
            </div>
            <small>
              {when(e.created)}
              {e.action !== "refundRequest" && " · " + e.method.toUpperCase()}
            </small>
          </div>
        ))}
        {paid && (
          <small>
            Based on provider confirmations. MedRelay does not verify bank
            transactions. Keep your original payment records.
          </small>
        )}
      </article>
      {paid && (
        <button className="outline" onClick={() => window.print()}>
          Print receipt / Save as PDF
        </button>
      )}
      {settle && !provider && !has("refundRequest") && (
        <>
          <p>
            Request a full rent refund from the provider for review. The deposit
            is tracked separately.
          </p>
          <button
            className="outline"
            disabled={disabled}
            onClick={() => onAction("refundRequest")}
          >
            Request rent refund · {money(b.days * item.rate)}
          </button>
        </>
      )}
      {settle &&
        provider &&
        depositHeld &&
        confirm("depositSent", item.deposit!)}
      {settle &&
        provider &&
        refundPending &&
        confirm("refundSent", b.days * item.rate)}
    </div>
  );
}
