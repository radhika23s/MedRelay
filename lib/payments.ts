import type { Item, Booking, Provider } from "./model.ts";
export function manual(item: Item) {
  return (
    item.mode === "Rental" &&
    (!item.billing ||
      item.billing === "manual" ||
      item.billing === "simulation")
  );
}
export function due(item: Item, days: number) {
  return item.rate * days + (item.deposit || 0);
}
export function paymentStatus(b: Booking) {
  const has = (action: string) => b.ledger?.some((e) => e.action === action);
  if (has("refundSent")) return "Rent refunded";
  if (has("refundRequest")) return "Refund requested";
  if (has("collected")) return "Paid at pickup";
  if (b.picked) return "No receipt recorded";
  return ["cancelled", "declined"].includes(b.status)
    ? "No payment due"
    : "Pending pickup";
}
// Display only on the provider's device at pickup. No callback can mark a booking paid.
export function paymentQR(provider: Provider, item: Item, b: Booking) {
  if (
    item.billing === "simulation" ||
    !provider.vpa ||
    !provider.payee ||
    provider.status !== "approved" ||
    !item.managed ||
    item.paused ||
    !manual(item) ||
    b.status !== "approved" ||
    item.id !== b.item
  )
    return "";
  return (
    "upi://pay?pa=" +
    encodeURIComponent(provider.vpa) +
    "&pn=" +
    encodeURIComponent(provider.payee) +
    "&tr=" +
    b.id.replaceAll("-", "") +
    "&tn=MedRelay&am=" +
    due(item, b.days).toFixed(2) +
    "&cu=INR"
  );
}
