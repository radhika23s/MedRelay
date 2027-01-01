export const areas = {
  Nigdi: [18.654, 73.771],
  Akurdi: [18.65, 73.783],
  Chinchwad: [18.63, 73.797],
  Wakad: [18.598, 73.765],
  Baner: [18.56, 73.786],
  Aundh: [18.56, 73.81],
  Pimpri: [18.628, 73.805],
  Kothrud: [18.507, 73.81],
  Shivajinagar: [18.532, 73.848],
  Pashan: [18.539, 73.792],
  Kharadi: [18.553, 73.947],
} as Record<string, number[]>;
export const types = [
  "Wheelchair",
  "Walking frame",
  "Hospital bed",
  "Crutches",
  "Rollator",
  "Shower chair",
];
export const modes = ["Free loan", "Rental", "Donation"] as const;
export type Mode = (typeof modes)[number];
export type Item = {
  managed?: boolean;
  busy?: boolean;
  point?: string;
  paused?: boolean;
  billing?: string;
  deposit?: number;
  id: string;
  title: string;
  kind: number;
  area: string;
  provider: string;
  mode: Mode;
  rate: number;
  notes: string;
  condition: string;
  state: "ready" | "inspection" | "maintenance" | "donated";
  created: number;
};
export type PaymentEntry = {
  action: "collected" | "refundRequest" | "refundSent" | "depositSent";
  amount: number;
  method: "cash" | "upi" | "simulation";
  created: number;
};
export type Booking = {
  ledger?: PaymentEntry[];
  expires?: number;
  paid?: boolean;
  id: string;
  item: string;
  borrower: string;
  days: number;
  status:
    | "requested"
    | "approved"
    | "active"
    | "waiting"
    | "declined"
    | "cancelled"
    | "returned"
    | "donated";
  pin: string;
  created: number;
  picked: number | null;
};
export type EventRow = {
  revision: number;
  item: string;
  actor: string;
  action: string;
  created: number;
};
export type Member = {
  id: string;
  email: string;
  state: "pending" | "approved" | "blocked";
  created: number;
};
export type Data = {
  gate?: "new" | "pending" | "blocked" | "signin";
  network?: Network;
  items: Item[];
  requests: Booking[];
  events: EventRow[];
  saved: string[];
  revision: number;
};
export const occupied = (b: Booking) =>
  ["requested", "approved", "active"].includes(b.status);
export const current = (b: Booking) => occupied(b) || b.status === "waiting";
export const status = (item: Item, bookings: Booking[]) =>
  item.state !== "ready"
    ? item.state
    : (bookings.find((b) => b.item === item.id && occupied(b))?.status ??
      (item.busy ? "requested" : undefined) ??
      "available");
export function km(a: string, b: string) {
  const [lat, lng] = areas[a],
    [y, x] = areas[b];
  return Math.round(Math.hypot((lat - y) * 111.2, (lng - x) * 105.5) * 10) / 10;
}
export function seed(): Item[] {
  const records: [string, number, string, string, Mode, number, string][] = [
    [
      "Lightweight wheelchair",
      0,
      "Akurdi",
      "Sahyadri Care Collective",
      "Free loan",
      0,
      "Folding steel frame with swing-away footrests and a 46 cm seat.",
    ],
    [
      "Adjustable walker",
      1,
      "Nigdi",
      "Asha Mobility Bank",
      "Donation",
      0,
      "Height-adjustable frame with rubber feet and cushioned hand grips.",
    ],
    [
      "Manual hospital bed",
      2,
      "Chinchwad",
      "Kindred Home Care",
      "Rental",
      120,
      "Manual backrest adjustment, side rails and locking castors. Arrange a suitable pickup vehicle.",
    ],
    [
      "Underarm crutches",
      3,
      "Pimpri",
      "Community donor",
      "Free loan",
      0,
      "A pair of adjustable aluminium crutches with padded supports.",
    ],
    [
      "Four-wheel rollator",
      4,
      "Wakad",
      "Kindred Home Care",
      "Rental",
      45,
      "Folding frame with hand brakes, a rest seat and a basket.",
    ],
    [
      "Shower chair",
      5,
      "Baner",
      "Community donor",
      "Donation",
      0,
      "Adjustable seat with side arms, back support and rubber feet.",
    ],
    [
      "Folding wheelchair",
      0,
      "Aundh",
      "Asha Mobility Bank",
      "Rental",
      65,
      "Manual folding wheelchair with padded armrests.",
    ],
    [
      "Aluminium walker",
      1,
      "Kothrud",
      "Sahyadri Care Collective",
      "Free loan",
      0,
      "Lightweight four-legged frame with foam grips.",
    ],
    [
      "Home care bed",
      2,
      "Pashan",
      "Sahyadri Care Collective",
      "Free loan",
      0,
      "Single adjustable bed with a removable headboard. Pickup only.",
    ],
    [
      "Walking crutches",
      3,
      "Shivajinagar",
      "Community donor",
      "Donation",
      0,
      "Matched pair of underarm crutches with adjustable handles.",
    ],
    [
      "Seated rollator",
      4,
      "Kharadi",
      "Asha Mobility Bank",
      "Free loan",
      0,
      "Four-wheel walker with an attached basket.",
    ],
    [
      "Bath support chair",
      5,
      "Nigdi",
      "Kindred Home Care",
      "Rental",
      25,
      "Lightweight shower chair with armrests.",
    ],
  ];
  return records.map(([title, kind, area, provider, mode, rate, notes], i) => ({
    id: "mr-" + (101 + i),
    title,
    kind,
    area,
    provider,
    mode,
    rate,
    notes,
    condition: i % 3 ? "Good" : "Excellent",
    state: "ready",
    created: 100 - i,
  }));
}
export type Provider = {
  vpa?: string;
  payee?: string;
  id: string;
  email: string;
  name: string;
  point: string;
  status: string;
};
export type Network = {
  members: Member[];
  admin: boolean;
  membership?: Provider;
  applications: Provider[];
  mail: boolean;
  subscribed: boolean;
  payment: string;
  demand: { count: number; estimate: number | null; error: number | null };
};
