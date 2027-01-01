"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Search,
  Plus,
  Heart,
  MapPin,
  SlidersHorizontal,
  Bell,
  X,
  ChevronDown,
  Package,
  ArrowUpDown,
  Gift,
  HandHeart,
  Clock3,
  ClipboardList,
  Menu,
  RefreshCw,
  LayoutGrid,
  Info,
  CircleCheck,
  ScanLine,
  Wallet,
  Building2,
  Wrench,
} from "lucide-react";
import {
  areas,
  types,
  seed,
  km,
  status,
  current,
  occupied,
  modes,
  type Item,
  type Data,
  type Booking,
} from "../lib/model";
import { manual, due, paymentQR, paymentStatus } from "../lib/payments";
import { RentalTotal, Receipt } from "./receipt";
import { Access, Review, Recovery } from "./access";
import QRCode from "../vendor/qr.mjs";

const labels: Record<string, string> = {
  available: "Available",
  inspection: "Inspection due",
  maintenance: "In repair",
  approved: "Ready for pickup",
  requested: "Pending approval",
  active: "On loan",
  donated: "Donated",
  returned: "Returned",
  declined: "Declined",
  cancelled: "Cancelled",
  waiting: "Waitlisted",
};
const money = (v: number) => "₹" + v.toLocaleString("en-IN");
const date = (v: number) =>
  new Date(v).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const cost = (i: Item) =>
  i.mode === "Rental"
    ? money(i.rate) + "/day"
    : i.mode === "Donation"
      ? "Free to keep"
      : "Free to borrow";
const empty: Data = {
  items: seed(),
  requests: [],
  saved: [],
  events: [],
  revision: 0,
};
const filters = ["All equipment", "Free loan", "Rental", "Donation"];
const tabs = ["Explore", "My requests", "Saved", "Provider"];
const symbols = [LayoutGrid, HandHeart, Wallet, Gift];

function Photo({ item }: { item: Item }) {
  return (
    <div
      role="img"
      aria-label={types[item.kind] + " illustration"}
      className={"photo kind" + item.kind}
    >
      <div
        style={{
          backgroundPosition:
            (item.kind % 3) * 50 + "% " + (item.kind > 2 ? "100%" : "0%"),
        }}
      />
    </div>
  );
}
function QR({ value }: { value: string }) {
  const q = new QRCode(-1, 1);
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  return (
    <svg
      className="qr"
      viewBox={"-4 -4 " + (n + 8) + " " + (n + 8)}
      role="img"
      aria-label={
        value.startsWith("upi:") ? "UPI payment QR" : "QR with pickup code"
      }
      shapeRendering="crispEdges"
    >
      <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="white" />
      {Array.from({ length: n * n }, (_, i) =>
        q.isDark(Math.floor(i / n), i % n) ? (
          <rect key={i} x={i % n} y={Math.floor(i / n)} width="1" height="1" />
        ) : null,
      )}
    </svg>
  );
}
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
    >
      <div className="panel">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Select({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: string[];
}) {
  return (
    <label>
      {label}
      <span className="select">
        <select value={value} onChange={(e) => set(e.target.value)}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <ChevronDown />
      </span>
    </label>
  );
}
function AddForm({
  network,
  onAdd,
  busy,
}: {
  network?: Data["network"];
  onAdd: (v: object) => void;
  busy: boolean;
}) {
  const [mode, setMode] = useState("Free loan"),
    [kind, setKind] = useState(types[0]),
    [area, setArea] = useState("Nigdi"),
    [condition, setCondition] = useState("Good");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        onAdd({
          ...Object.fromEntries(f),
          simulation: f.has("simulation"),
          area,
          mode,
          kind: types.indexOf(kind),
          condition,
          deposit: Number(f.get("deposit") || 0),
          rate: Number(f.get("rate") || 0),
        });
      }}
    >
      <p>
        {network
          ? "Use your registered pickup point. Keep patient and personal details out of listings."
          : "List one item for pickup. Use fictional details in this demo."}
      </p>
      <div className="pair">
        <Select label="Equipment" value={kind} set={setKind} options={types} />
        <Select
          label="Offer as"
          value={mode}
          set={setMode}
          options={modes.filter(
            (m) => m !== "Rental" || network?.payment !== "off",
          )}
        />
      </div>
      <label>
        Listing title
        <input
          name="title"
          required
          minLength={3}
          maxLength={60}
          placeholder={"e.g. " + kind + " in " + area}
        />
      </label>
      <label>
        Provider or NGO
        <input
          name="provider"
          defaultValue={network?.membership?.name}
          readOnly={!!network}
          required
          minLength={2}
          maxLength={50}
          placeholder="Community donor"
        />
      </label>
      <div className="pair">
        <Select
          label="Pickup area"
          value={area}
          set={setArea}
          options={Object.keys(areas)}
        />
        <Select
          label="Condition"
          value={condition}
          set={setCondition}
          options={["New", "Excellent", "Good"]}
        />
      </div>
      {mode === "Rental" && (
        <>
          <label>
            Rate per day (₹)
            <input name="rate" required type="number" min="1" max="5000" />
          </label>
          {network?.payment === "manual" && (
            <label className="tick">
              <input type="checkbox" name="simulation" />
              Test rental · Simulate payments between two accounts. No money
              changes hands. This choice is permanent.
            </label>
          )}
          {(!network || network.payment === "manual") && (
            <label>
              Refundable deposit (₹)
              <input
                type="number"
                name="deposit"
                min="0"
                max="50000"
                defaultValue="0"
                required
              />
              <small>
                Collected at pickup and returned separately after equipment
                return.
              </small>
            </label>
          )}
        </>
      )}
      <label>
        Item and pickup notes
        <textarea
          name="notes"
          minLength={5}
          maxLength={350}
          required
          placeholder="Size, features and pickup requirements. No personal details."
        />
      </label>
      <label className="tick">
        <input required type="checkbox" /> I have checked the item and it is
        ready for pickup.
      </label>
      <button className="primary" disabled={busy}>
        Publish listing
      </button>
    </form>
  );
}

export default function Workspace({
  shared,
  savedPractice = false,
}: {
  shared: boolean;
  savedPractice?: boolean;
}) {
  const guest = !shared && !savedPractice;
  const api = shared ? "/api/relay?network=1" : "/api/relay";
  const [receiptId, setReceiptId] = useState("");
  const [checkoutURL, setCheckoutURL] = useState("");
  const [now, setNow] = useState(Date.now);
  const seq = useRef(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const [data, setData] = useState<Data>(
    shared ? { ...empty, items: [] } : empty,
  );
  const [ready, setReady] = useState(guest),
    [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("Explore"),
    [modal, setModal] = useState("");
  const [query, setQuery] = useState(""),
    [mode, setMode] = useState(filters[0]);
  const [area, setArea] = useState("Nigdi"),
    [kind, setKind] = useState("Any type"),
    [sort, setSort] = useState("Recommended");
  const [only, setOnly] = useState(false),
    [range, setRange] = useState("Any distance");
  const [itemId, setItemId] = useState(""),
    [days, setDays] = useState("7"),
    [pin, setPin] = useState("");
  const [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [loadError, setLoadError] = useState("");
  const [notifyHere, setNotifyHere] = useState(false);
  const latestActivity = useRef<{ event: number; pending: string[] } | null>(
    null,
  );
  useEffect(() => {
    if (!shared || !data.network) {
      latestActivity.current = null;
      return;
    }
    const next = {
      event: data.events[0]?.revision || 0,
      pending: data.network.members
        .filter((m) => m.state === "pending")
        .map((m) => m.id),
    };
    const last = latestActivity.current;
    latestActivity.current = next;
    if (!last) return;
    const newMember = next.pending.some((id) => !last.pending.includes(id));
    if (!newMember && next.event <= last.event) return;
    const message = newMember
      ? "New membership request in Admin review"
      : "New activity in your MedRelay account";
    if (!busy) setToast(message);
    if (
      notifyHere &&
      document.hidden &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("MedRelay", {
          body: message,
          tag: "medrelay-activity",
        });
      } catch {
        /* in-app activity remains available */
      }
    }
  }, [data, shared, notifyHere, busy]);
  const [notice, setNotice] = useState(0);
  const { items, requests, events, saved, revision } = data;
  const net = data.network;
  const canProvide = !shared || net?.membership?.status === "approved";
  const managed = (item: Item) => !shared || Boolean(item.managed);
  const unitIds = new Set(items.filter(managed).map((i) => i.id));
  const operatorBookings = requests.filter((r) => unitIds.has(r.item));
  const selected = items.find((x) => x.id === itemId);
  const provider = tab === "Provider" && canProvide;
  const mine = requests.filter((b) => b.borrower === "You");
  const pending = operatorBookings.filter((b) => b.status === "requested");
  const one = (id: string) => items.find((i) => i.id === id)!;
  const count =
    Number(only) +
    Number(kind !== "Any type") +
    Number(range !== "Any distance");
  const myRequest = mine.find((b) => b.item === itemId && current(b));
  const active = requests.find((b) => b.item === itemId && occupied(b));
  const receipt = requests.find((b) => b.id === receiptId);
  const rentalBookings = operatorBookings.filter((b) => manual(one(b.item)));
  const qr =
    selected && active && net?.membership
      ? paymentQR(net.membership, selected, active)
      : "";
  const state = selected ? status(selected, requests) : "";
  const filtered = items
    .filter(
      (i) =>
        !i.paused &&
        i.state !== "donated" &&
        (tab !== "Saved" || saved.includes(i.id)) &&
        (mode === filters[0] || i.mode === mode) &&
        (!only || status(i, requests) === "available") &&
        (kind === "Any type" || types[i.kind] === kind) &&
        (range === "Any distance" || km(i.area, area) <= parseInt(range)) &&
        (
          i.title +
          " " +
          types[i.kind] +
          " " +
          i.area +
          " " +
          i.provider +
          " " +
          i.notes
        )
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    )
    .sort((a, b) =>
      sort === "Nearest first"
        ? km(area, a.area) - km(area, b.area)
        : sort === "Lowest price"
          ? a.rate - b.rate
          : sort === "Newest first"
            ? b.created - a.created
            : Number(status(a, requests) !== "available") -
              Number(status(b, requests) !== "available"),
    );
  const close = () => {
    if (!busy) {
      setModal("");
      setError("");
    }
  };
  const open = (which: string) => {
    setModal(which);
    setError("");
    setPin("");
  };
  const reset = () => {
    setQuery("");
    setKind("Any type");
    setRange("Any distance");
    setOnly(false);
    setMode(filters[0]);
    setSort("Recommended");
  };
  const go = (t: string) => {
    setTab(t);
    reset();
    setModal("");
    setError("");
    window.scrollTo(0, 0);
  };
  const show = (id: string, which = "details") => {
    setItemId(id);
    setDays("7");
    open(which);
  };
  const seePayment = (b: Booking) => {
    setReceiptId(b.id);
    show(b.item, "receipt");
  };
  function accept(d: Data) {
    if (d.gate) {
      setModal("");
      setCheckoutURL("");
      setTab("Explore");
    }
    setData(d);
    setReady(true);
    setLoadError("");
  }
  async function refresh() {
    if (guest) return;
    const token = ++seq.current;
    try {
      const res = await fetch(api, { cache: "no-store" });
      const j = (await res.json()) as {
        data: Data;
        error: string;
        message: string;
      };
      if (token !== seq.current) return;
      if (res.status === 401 || (savedPractice && res.status === 403)) {
        accept({ ...empty, items: [], gate: "signin" });
        return;
      }
      if (!res.ok) throw Error(j.error);
      accept(j.data);
    } catch (e) {
      if (token !== seq.current) return;
      if (!guest) {
        setData({ ...empty, items: [] });
        setModal("");
        setCheckoutURL("");
      }
      setLoadError(
        e instanceof Error && e.message.startsWith("Please sign")
          ? e.message
          : shared
            ? "Network unavailable. Please retry."
            : "Inventory unavailable. Showing a read-only preview.",
      );
      setReady(false);
    }
  }
  useEffect(() => {
    if (guest) return;
    refresh();
    const update = () => {
      if (!document.hidden || notifyHere) refresh();
    };
    const t = setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", update);
    };
  }, [notifyHere]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3800);
    return () => clearTimeout(t);
  }, [toast]);
  async function act(action: string, fields: object = {}, view?: string) {
    if (busy || !ready) return;
    ++seq.current;
    setBusy(true);
    setError("");
    setToast("");
    try {
      const actor = ["save", "cancel", "request", "refundRequest"].includes(
        action,
      )
        ? "Borrower"
        : "Provider";
      if (guest) {
        const { change } = await import("../lib/service");
        const result = await change(
          null,
          "guest",
          { revision, actor, action, ...fields },
          undefined,
          data,
        );
        accept(result.data!);
        setToast(result.message);
        if (view) go(view);
        else if (action !== "save") setModal("");
        return;
      }
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-MedRelay": "1" },
        body: JSON.stringify({ revision, actor, action, ...fields }),
      });
      const j = (await res.json()) as {
        data: Data;
        error: string;
        message: string;
        paymentUrl?: string;
      };
      if (!res.ok) {
        if ([409, 401, 403].includes(res.status)) await refresh();
        throw Error(j.error);
      }
      ++seq.current;
      if (j.data.network)
        latestActivity.current = {
          event: j.data.events[0]?.revision || 0,
          pending: j.data.network.members
            .filter((m) => m.state === "pending")
            .map((m) => m.id),
        };
      accept(j.data);
      setNow(Date.now());
      if (j.paymentUrl) {
        setCheckoutURL(j.paymentUrl);
        open("checkout");
        return;
      }
      if (action === "issue") {
        open("code");
        return;
      }
      setToast(j.message);
      if (view) go(view);
      else if (action !== "save") setModal("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const disabled = !ready || busy;
  const save = (i: Item) => (
    <button
      className="icon fave"
      disabled={disabled}
      aria-pressed={saved.includes(i.id)}
      aria-label={(saved.includes(i.id) ? "Unsave " : "Save ") + i.title}
      onClick={() => act("save", { item: i.id })}
    >
      <Heart fill={saved.includes(i.id) ? "currentColor" : "none"} />
    </button>
  );
  const areaPicker = (
    <button className="loc" onClick={() => open("area")}>
      <MapPin />
      {area}, Pune <ChevronDown size={15} />
    </button>
  );
  const alert = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  const inventory = items
    .filter(managed)
    .slice()
    .sort(
      (a, b) =>
        Number(status(a, requests) === "available") -
        Number(status(b, requests) === "available"),
    );
  const listButton = !canProvide ? (
    <button className="primary add" onClick={() => open("account")}>
      {net?.admin ? "Admin" : "My account"}
    </button>
  ) : (
    <button className="primary add" onClick={() => open("add")}>
      <Plus /> List equipment
    </button>
  );
  const menu = tabs
    .filter((t) => t !== "Provider" || canProvide)
    .map((t) => (
      <button
        key={t}
        aria-current={tab === t ? "page" : undefined}
        onClick={() => go(t)}
      >
        {t}
        {t === "Provider" && pending.length > 0 ? (
          <b className="count">{pending.length}</b>
        ) : null}
      </button>
    ));
  const tag = (s: string) => <span className={"tag " + s}>{labels[s]}</span>;
  const providerActions = (i: Item, b?: Booking) => {
    const update = (a: string) => act(a, { item: i.id, booking: b?.id });
    if (b?.status === "requested")
      return (
        <>
          <button
            className="primary"
            disabled={disabled}
            onClick={() => update("approve")}
          >
            Approve
          </button>
          <button
            className="outline"
            disabled={disabled}
            onClick={() => update("decline")}
          >
            Decline
          </button>
        </>
      );
    if (b?.status === "approved")
      return (
        <>
          <button className="primary" onClick={() => show(i.id, "pickup")}>
            <ScanLine />
            Confirm pickup
          </button>
          <button
            className="outline"
            disabled={disabled}
            onClick={() => update("decline")}
          >
            Release hold
          </button>
        </>
      );
    if (b?.status === "active")
      return (
        <button className="primary" onClick={() => show(i.id, "return")}>
          Record return
        </button>
      );
    if (i.state === "inspection" || i.state === "maintenance")
      return (
        <button className="primary" onClick={() => show(i.id, "inspect")}>
          Inspect item
        </button>
      );
    if (i.state === "ready")
      return (
        <button
          className="outline"
          disabled={disabled}
          onClick={() => update("pause")}
        >
          <Wrench />
          Pause
        </button>
      );
  };
  const hold = selected && state !== "available";
  if (data.gate)
    return (
      <Access
        state={data.gate}
        busy={disabled}
        error={error}
        refresh={refresh}
        join={() => act("join")}
      />
    );
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="logo" onClick={() => go("Explore")}>
            <img src="/favicon.svg" alt="" />
            MedRelay
          </button>
          <nav>{menu}</nav>
          <div className="right">
            <button
              className="icon bell"
              aria-label="Activity"
              onClick={() => {
                open("activity");
                setNotice(events[0]?.revision || 0);
              }}
            >
              <Bell />
              {(notice < (events[0]?.revision || 0) ||
                net?.members.some((m) => m.state === "pending")) && <i />}
            </button>
            {listButton}
            <button
              aria-label="Open menu"
              className="icon mobile"
              onClick={() => open("menu")}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="workspaceBar">
          <strong>
            {shared
              ? "Pune network · Pilot"
              : guest
                ? "Public demo · Resets on reload"
                : "Saved practice · Sample listings"}
          </strong>
          <div>
            {savedPractice && <a href="/">Public demo</a>}
            {shared && (
              <button
                disabled={!net}
                className="text"
                onClick={() => open("account")}
              >
                {net?.admin
                  ? "Admin review (" +
                    net.members.filter((m) => m.state === "pending").length +
                    ")"
                  : "Account & NGO access"}
              </button>
            )}
            <a href={shared ? "/" : "/network"}>
              {shared ? "Open demo" : "Join Pune network"}
            </a>
          </div>
        </div>
        {shared && net?.payment === "test" && (
          <p>Razorpay test mode · Use test details only.</p>
        )}
        {loadError && (
          <div className="error">
            {loadError} <button onClick={refresh}>Retry</button>
            {loadError.startsWith("Please sign") && (
              <a
                href={
                  shared
                    ? "/signin-with-chatgpt?return_to=/network"
                    : "/signin-with-chatgpt?return_to=/"
                }
                target="_top"
              >
                Sign in
              </a>
            )}
          </div>
        )}
        {!modal && alert}
        {tab === "Explore" && (
          <section className="hero">
            <div className="art" />
            <div className="intro">
              {areaPicker}
              <h1>
                Care, closer <em>to home.</em>
              </h1>
              <p>Borrow, rent or donate medical equipment in your community.</p>
              <form
                className="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("browse")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <Search />
                <input
                  aria-label="Search equipment"
                  placeholder="Search equipment or area…"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button className="primary">Search</button>
              </form>
            </div>
          </section>
        )}
        {tab !== "Explore" && (
          <div className="heading between">
            <div>
              <h1>
                {provider
                  ? "Provider dashboard"
                  : tab === "Saved"
                    ? "Saved equipment"
                    : tab}
              </h1>
              <p>
                {provider
                  ? shared
                    ? "Manage your equipment, pickups and inspections."
                    : "Manage demo inventory, pickups and inspections across the network."
                  : tab === "Saved"
                    ? "Items you’ve bookmarked in this workspace."
                    : "Track approvals, pickup codes and returns."}
              </p>
            </div>
            {provider ? (
              <button className="outline" onClick={refresh}>
                <RefreshCw />
                Refresh
              </button>
            ) : (
              areaPicker
            )}
          </div>
        )}
        {["Explore", "Saved"].includes(tab) && (
          <section id="browse">
            <div className="between title">
              <div className="inline">
                {tab === "Explore" && <h2>Equipment near you</h2>}
                <span className="muted">
                  {filtered.length} {filtered.length === 1 ? "item" : "items"}
                </span>
              </div>
              <div className="inline tools">
                <button className="outline" onClick={() => open("filters")}>
                  <SlidersHorizontal />
                  Filters{count > 0 ? " (" + count + ")" : ""}
                </button>
                <label className="sort">
                  <ArrowUpDown />
                  <select
                    aria-label="Sort listings"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    {[
                      "Recommended",
                      "Nearest first",
                      "Lowest price",
                      "Newest first",
                    ].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              </div>
            </div>
            <div className="pills">
              {filters.map((m, n) => {
                const I = symbols[n];
                return (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                  >
                    <I />
                    {["All equipment", "Free loans", "Rentals", "Donations"][n]}
                  </button>
                );
              })}
            </div>
            <div className="grid">
              {filtered.map((i) => (
                <article key={i.id} className="card">
                  <button
                    onClick={() => show(i.id)}
                    className="openCard"
                    aria-label={"View " + i.title}
                  >
                    <div className="image">
                      <Photo item={i} />
                      <span className={"mode m" + modes.indexOf(i.mode)}>
                        {i.mode}
                      </span>
                    </div>
                    <div className="caption">
                      <h3>
                        {i.billing === "simulation" ? "Test · " : ""}
                        {i.title}
                      </h3>
                      <div className="inline meta">
                        <MapPin />
                        {i.area} ·{" "}
                        {area === i.area
                          ? "In your area"
                          : km(area, i.area) + " km"}
                      </div>
                      <div className="between price">
                        <strong>{cost(i)}</strong>
                        {status(i, requests) === "available" ? (
                          <span className="available">Available</span>
                        ) : (
                          <span>
                            {i.mode === "Donation" ? "Reserved" : "Waitlist"}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                  {save(i)}
                </article>
              ))}
            </div>
            {shared && !items.length && ready && tab === "Explore" ? (
              <div className="empty">
                <Building2 />
                <h3>The Pune network is ready for its first listing</h3>
                <p>
                  {net?.admin
                    ? "Open a community desk or review provider applications."
                    : "Only approved providers can publish equipment. Try the demo for sample listings."}
                </p>
                <button
                  className="outline"
                  onClick={() => open(canProvide ? "add" : "account")}
                >
                  {canProvide
                    ? "List equipment"
                    : net?.admin
                      ? "Manage network"
                      : net?.membership
                        ? "View application"
                        : "Apply as a provider"}
                </button>
              </div>
            ) : (
              !filtered.length && (
                <div className="empty">
                  <Package />
                  <h3>
                    {tab === "Saved" && !saved.length
                      ? "No saved equipment yet"
                      : "No matching equipment"}
                  </h3>
                  <button className="outline" onClick={() => go("Explore")}>
                    Browse all equipment
                  </button>
                </div>
              )
            )}
          </section>
        )}
        {tab === "My requests" && (
          <section className="stack">
            {!mine.length && (
              <div className="empty">
                <ClipboardList />
                <h3>You have no requests yet</h3>
                <button className="primary" onClick={() => go("Explore")}>
                  Explore equipment
                </button>
              </div>
            )}
            {mine.map((b) => {
              const i = one(b.item);
              return (
                <div className="row" key={b.id}>
                  <Photo item={i} />
                  <div className="rowInfo">
                    <div className="inline">
                      <h3>
                        {i.billing === "simulation" ? "Test · " : ""}
                        {i.title}
                      </h3>
                      {tag(b.status)}
                    </div>
                    <p>
                      {i.provider} · {i.area}
                    </p>
                    <p>
                      {b.days
                        ? b.days +
                          " days · " +
                          money(due(i, b.days)) +
                          (manual(i) ? " at pickup" : "")
                        : "Donation"}{" "}
                      · Requested {date(b.created)}
                    </p>
                    {b.status === "active" && (
                      <strong>
                        Return by {date(b.picked! + 86400000 * b.days)}
                      </strong>
                    )}
                    {!shared && b.status === "requested" && (
                      <button className="text" onClick={() => go("Provider")}>
                        Review as demo provider
                      </button>
                    )}
                    {b.status === "waiting" && (
                      <small>
                        We’ll move your request forward when the item is ready.
                      </small>
                    )}
                  </div>
                  <div className="inline actions">
                    {manual(i) && (
                      <button className="outline" onClick={() => seePayment(b)}>
                        <Wallet />
                        {paymentStatus(b)}
                        {b.paid ? " · Receipt" : ""}
                      </button>
                    )}
                    {shared &&
                      !manual(i) &&
                      i.mode === "Rental" &&
                      !!b.picked &&
                      (b.paid ? (
                        <strong>
                          {i.billing === "test"
                            ? "Test payment verified"
                            : "Payment verified"}
                        </strong>
                      ) : (
                        <button
                          disabled={
                            disabled || i.paused || net?.payment !== i.billing
                          }
                          className="primary"
                          onClick={() =>
                            act("checkout", { item: i.id, booking: b.id })
                          }
                        >
                          {net?.payment !== i.billing
                            ? "Checkout disabled"
                            : "Pay or check status"}
                        </button>
                      ))}
                    {i.paused && current(b) && (
                      <span>Provider paused · Contact the operator</span>
                    )}
                    {!i.paused && b.status === "approved" && (
                      <button
                        className="primary"
                        disabled={disabled}
                        onClick={() => {
                          if (
                            shared &&
                            (!b.pin || !b.expires || b.expires <= Date.now())
                          ) {
                            setItemId(i.id);
                            act("issue", { item: i.id, booking: b.id });
                          } else show(i.id, "code");
                        }}
                      >
                        <ScanLine />
                        {shared && (!b.pin || !b.expires || b.expires <= now)
                          ? "Generate code"
                          : "Pickup code"}
                      </button>
                    )}
                    {current(b) && b.status !== "active" && (
                      <button
                        className="outline"
                        onClick={() => show(i.id, "cancel")}
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      className="outline"
                      onClick={() => show(i.id, "history")}
                    >
                      History
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
        {provider && (
          <>
            <section className="metrics">
              {[
                ["Pending requests", pending.length],
                [
                  "On loan",
                  operatorBookings.filter((b) => b.status === "active").length,
                ],
                [
                  "Waiting",
                  operatorBookings.filter((b) => b.status === "waiting").length,
                ],
                ["Handovers", operatorBookings.filter((b) => b.picked).length],
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </section>
            <section className="stack">
              {net && (
                <div className="demand">
                  <h3>Weekly demand</h3>
                  <p>
                    {net.demand.count} requests in the past 7 days.{" "}
                    {net.demand.estimate === null
                      ? "Estimates unlock after 12 weeks and 24 requests in that window."
                      : "Next week’s estimate is " +
                        net.demand.estimate +
                        " requests. Historical mean absolute error over four weeks was " +
                        net.demand.error +
                        " requests."}
                  </p>
                </div>
              )}
              {!!rentalBookings.length && (
                <details className="rentalHistory">
                  <summary>
                    Rental payments & refunds ({rentalBookings.length})
                  </summary>
                  <div className="stack">
                    {rentalBookings.map((b) => {
                      const i = one(b.item);
                      const held =
                        b.paid &&
                        !!i.deposit &&
                        !b.ledger?.some((e) => e.action === "depositSent");
                      return (
                        <button
                          key={b.id}
                          className="outline"
                          onClick={() => seePayment(b)}
                        >
                          {i.billing === "simulation" ? "Test · " : ""}
                          {i.title} · {b.borrower} · {date(b.created)} ·{" "}
                          {money(due(i, b.days))} · {paymentStatus(b)}
                          {held ? " · Deposit held" : ""}
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}
              <h2>{shared ? "Your inventory" : "Network inventory"}</h2>
              {inventory.map((i) => {
                const s = status(i, requests),
                  b = requests.find((x) => x.item === i.id && occupied(x)),
                  queue = requests.filter(
                    (x) => x.item === i.id && x.status === "waiting",
                  );
                return (
                  <div className="row" key={i.id}>
                    <Photo item={i} />
                    <div className="rowInfo">
                      <div className="inline">
                        <h3>
                          {i.billing === "simulation" ? "Test · " : ""}
                          {i.title}
                        </h3>
                        {tag(s)}
                      </div>
                      <p>
                        {i.provider} · {i.area} · {cost(i)}
                      </p>
                      {b && (
                        <p>
                          {b.borrower} ·{" "}
                          {b.days
                            ? b.days + " days · " + money(due(i, b.days))
                            : "Donation"}
                          {b.picked
                            ? " · Due " + date(b.picked + b.days * 86400000)
                            : ""}
                        </p>
                      )}
                      {queue.length > 0 && (
                        <p>
                          Waitlist · {queue.map((q) => q.borrower).join(", ")}
                        </p>
                      )}
                      {!shared &&
                        i.mode !== "Donation" &&
                        s !== "available" &&
                        !requests.some(
                          (v) =>
                            v.item === i.id &&
                            current(v) &&
                            v.borrower === "Demo neighbour",
                        ) && (
                          <button
                            className="text"
                            disabled={disabled}
                            onClick={() => act("queue", { item: i.id })}
                          >
                            Simulate a neighbour joining the queue
                          </button>
                        )}
                    </div>
                    <div className="inline actions">
                      {providerActions(i, b)}
                      <button
                        className="icon"
                        aria-label={"History for " + i.title}
                        onClick={() => show(i.id, "history")}
                      >
                        <Clock3 />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}
        <footer className="between">
          <span>MedRelay · {shared ? "Pune network" : "Pune demo"}</span>
          <a className="text" download href="/MedRelay-Source.zip">
            Download source code
          </a>
          <button className="text" onClick={() => open("about")}>
            <Info /> {shared ? "How it works" : "How this demo works"}
          </button>
        </footer>
      </main>
      {toast && !modal && (
        <div role="status" className="toast">
          <CircleCheck />
          {toast}
        </div>
      )}
      {modal && (
        <Modal
          title={
            (
              {
                account: net?.admin ? "Network administration" : "My account",
                receipt: receipt?.paid ? "Rental receipt" : "Payment details",
                checkout: "Rental checkout",
                area: "Your neighbourhood",
                filters: "Filter equipment",
                activity: "Recent activity",
                menu: "Menu",
                add: "List equipment",
                details: selected?.title,
                history: "Equipment history",
                code: "Your pickup code",
                pickup: "Confirm pickup",
                inspect: "Inspection checklist",
                return: "Confirm return",
                cancel: "Cancel request?",
                about: "About MedRelay",
              } as Record<string, string>
            )[modal] || "MedRelay"
          }
          onClose={close}
        >
          {alert}
          {modal === "receipt" && receipt && selected && (
            <Receipt
              booking={receipt}
              item={selected}
              provider={provider}
              demo={!shared || selected.billing === "simulation"}
              disabled={disabled}
              onAction={(action, fields) =>
                act(action, {
                  item: receipt.item,
                  booking: receipt.id,
                  ...fields,
                })
              }
            />
          )}
          {modal === "checkout" && checkoutURL && (
            <div className="stack">
              <p>
                {net?.payment === "test"
                  ? "Test invoice only. Use Razorpay test details."
                  : "Review the amount on Razorpay before paying."}
              </p>
              <a
                className="primary"
                href={checkoutURL}
                target="_blank"
                rel="noreferrer"
              >
                Open Razorpay
              </a>
              <p>
                After payment, close this window and select Pay or check status
                to verify the invoice.
              </p>
            </div>
          )}
          {modal === "account" && net && (
            <div className="stack account">
              <a className="text" href="/practice">
                Open my saved practice workspace
              </a>
              {net.admin && (
                <Review members={net.members} act={act} disabled={disabled} />
              )}
              {net.admin && <Recovery revision={revision} />}
              <h3>
                {net.admin ? "MedRelay community desk" : "Provider access"}
              </h3>
              {net.membership && (
                <p>
                  {net.membership.name} · {net.membership.status}
                </p>
              )}
              {(!net.membership || net.membership.status === "rejected") && (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    act(net.admin ? "desk" : "apply", Object.fromEntries(f));
                  }}
                >
                  {!net.admin && (
                    <label>
                      Organisation name
                      <input
                        name="name"
                        required
                        minLength={3}
                        maxLength={50}
                      />
                    </label>
                  )}
                  <label>
                    Public pickup point and hours
                    <input
                      name="point"
                      required
                      minLength={6}
                      maxLength={130}
                      placeholder="Community centre, Nigdi · 10 am to 4 pm"
                    />
                  </label>
                  {net.payment === "manual" && (
                    <details className="rentalHistory">
                      <summary>Optional UPI QR at pickup</summary>
                      <div className="stack">
                        <p>
                          Leave both blank for cash only. Use your
                          organisation’s existing payment address and registered
                          name. Only your desk and the administrator can view
                          these details in MedRelay.
                        </p>
                        <label>
                          UPI ID
                          <input
                            name="vpa"
                            maxLength={97}
                            autoComplete="off"
                            placeholder="Organisation UPI ID"
                          />
                        </label>
                        <label>
                          Registered payee name
                          <input
                            name="payee"
                            maxLength={50}
                            autoComplete="off"
                            placeholder="Letters, numbers, spaces, dots or hyphens"
                          />
                        </label>
                      </div>
                    </details>
                  )}
                  <p>
                    {net.admin
                      ? "Open a desk to list equipment under MedRelay."
                      : "Your sign-in email goes to the administrator for review."}{" "}
                    Members can see your organisation and pickup point. Keep
                    home addresses and patient details private.
                  </p>
                  <button className="primary" disabled={disabled}>
                    {net.admin ? "Open desk" : "Submit for review"}
                  </button>
                </form>
              )}
              {net.admin && (
                <>
                  <h3>Provider applications</h3>
                  <p>
                    Verify the organisation, work email, pickup point and any
                    payment address independently before granting access.
                    Suspension pauses listings and handovers until
                    reinstatement.
                  </p>
                  {!net.applications.some(
                    (p) => p.id !== net.membership?.id,
                  ) && <p>No applications yet.</p>}
                  {net.applications
                    .filter((p) => p.id !== net.membership?.id)
                    .map((p) => (
                      <section className="demand" key={p.id}>
                        <strong>
                          {p.name} · {p.status}
                        </strong>
                        <p>{p.email}</p>
                        <p>{p.point}</p>
                        {p.vpa && (
                          <p>
                            UPI · {p.payee} · {p.vpa}
                          </p>
                        )}
                        <div className="inline">
                          {["pending", "suspended"].includes(p.status) && (
                            <button
                              disabled={disabled}
                              className="primary"
                              onClick={() => act("accept", { target: p.id })}
                            >
                              {p.status === "pending" ? "Approve" : "Reinstate"}
                            </button>
                          )}
                          {p.status === "pending" && (
                            <button
                              disabled={disabled}
                              className="outline"
                              onClick={() => act("reject", { target: p.id })}
                            >
                              Reject
                            </button>
                          )}
                          {p.status === "approved" && (
                            <button
                              disabled={disabled}
                              className="outline"
                              onClick={() => act("suspend", { target: p.id })}
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </section>
                    ))}
                  <h3>Service status</h3>
                  <p>
                    Payments ·{" "}
                    {net.payment === "manual" ? "Pay at pickup" : net.payment}{" "}
                    <br />
                    Email · {net.mail ? "Configured" : "Off"}
                  </p>
                </>
              )}
              <h3>Activity notifications</h3>
              <p>
                The bell shows your activity. Optional browser alerts work while
                this tab stays open and your browser supports notifications.
              </p>
              <button
                className="outline"
                onClick={async () => {
                  if (notifyHere) {
                    setNotifyHere(false);
                    return;
                  }
                  try {
                    if (
                      "Notification" in window &&
                      (await Notification.requestPermission()) === "granted"
                    ) {
                      const check = new Notification("MedRelay", {
                        body: "Alerts enabled for this tab.",
                      });
                      setTimeout(() => check.close(), 4500);
                      setNotifyHere(true);
                      return;
                    }
                  } catch {}
                  setError(
                    "Browser notifications unavailable. Updates are still visible under Activity.",
                  );
                }}
              >
                {notifyHere ? "Turn off tab alerts" : "Enable browser alerts"}
              </button>
              <h3>Email updates</h3>
              <p>
                {net.mail
                  ? "Get a generic activity alert at your sign-in email via Resend."
                  : "Email delivery is off. Activity updates are available here."}
              </p>
              {(net.mail || net.subscribed) && (
                <button
                  className="outline"
                  disabled={disabled}
                  onClick={() =>
                    act(net.subscribed ? "unsubscribe" : "subscribe")
                  }
                >
                  {net.subscribed ? "Turn off email" : "Enable email alerts"}
                </button>
              )}
              <a href="/signout-with-chatgpt?return_to=/" target="_top">
                Sign out
              </a>
            </div>
          )}
          {modal === "menu" && (
            <div className="stack mobilemenu">
              {menu}
              <button
                onClick={() => {
                  open("activity");
                  setNotice(events[0]?.revision || 0);
                }}
              >
                Activity
              </button>
              <button onClick={() => open("about")}>How it works</button>
            </div>
          )}
          {modal === "area" && (
            <div className="stack">
              <p>
                Distances are straight-line estimates between neighbourhood
                centres in Pune and PCMC.
              </p>
              <div className="pills areas">
                {Object.keys(areas).map((k) => (
                  <button
                    key={k}
                    aria-pressed={k === area}
                    onClick={() => {
                      setArea(k);
                      close();
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          )}
          {modal === "filters" && (
            <div className="stack">
              <Select
                label="Equipment type"
                options={["Any type", ...types]}
                set={setKind}
                value={kind}
              />
              <Select
                label={"Distance from " + area}
                value={range}
                options={["Any distance", "3 km", "5 km", "10 km", "15 km"]}
                set={setRange}
              />
              <label className="tick">
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => setOnly(e.target.checked)}
                />
                Only available now
              </label>
              <div className="between">
                <button className="text" onClick={reset}>
                  Clear all
                </button>
                <button className="primary" onClick={close}>
                  Show {filtered.length} results
                </button>
              </div>
            </div>
          )}
          {modal === "about" && shared && (
            <div className="stack">
              <p>
                Sign in through ChatGPT to use your account. Registration and
                password recovery are managed there. Access requires
                administrator approval.
              </p>
              <p>
                Approved organisations list equipment. Request an item and check
                My requests for approval. Generate a ten-minute code at pickup.
                For pay-at-pickup rentals, check the amount and recipient in
                person. Pay once and keep your receipt in My requests.
              </p>
              <p>
                Photos are illustrative. Confirm the item and pickup point with
                the provider. Keep patient and personal health details out of
                the network.
              </p>
            </div>
          )}
          {modal === "about" && !shared && (
            <div className="stack">
              <p>
                This practice workspace uses sample Pune listings and
                illustrative photos. No equipment is actually reserved and no
                money changes hands. Please use fictional details.
              </p>
              <h3>Try a complete handover</h3>
              <p>
                Request an item. Open Provider to approve it. Find the six-digit
                code in My requests and enter it in Provider to record pickup.
              </p>
              <p>
                For loans and rentals, record a return and complete the
                inspection to release the equipment. You can simulate a
                neighbour waiting in the Provider view. Both views share the
                same simulated inventory.
              </p>
              <button className="primary" onClick={() => go("Explore")}>
                Explore equipment
              </button>
            </div>
          )}
          {modal === "add" && (
            <AddForm
              network={net}
              busy={disabled}
              onAdd={(listing) => act("add", { listing }, "Provider")}
            />
          )}
          {["activity", "history"].includes(modal) && (
            <div className="stack">
              {modal === "history" && <h3>{selected?.title}</h3>}
              {!events.filter((e) => modal === "activity" || e.item === itemId)
                .length && <p>No recent activity yet.</p>}
              {events
                .filter((e) => modal === "activity" || e.item === itemId)
                .map((e) => (
                  <div className="event" key={e.revision}>
                    <strong>{e.action}</strong>
                    <p>
                      {one(e.item)?.title} · {e.actor} · {date(e.created)}
                    </p>
                  </div>
                ))}
              <small>Latest 60 workspace events</small>
            </div>
          )}
          {selected && modal === "details" && (
            <div className="stack">
              <div className="detail">
                <Photo item={selected} />
                {save(selected)}
              </div>
              <div className="between">
                <strong>{cost(selected)}</strong>
                {tag(state)}
              </div>
              <p className="inline">
                <Building2 />
                {selected.provider} · {selected.area}, Pune
              </p>
              <p>
                {selected.condition} condition. {selected.notes}
              </p>
              <a
                className="text"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(selected.area + ", Pune, Maharashtra")
                }
              >
                View {selected.area} on Google Maps
              </a>
              {selected.billing === "simulation" && (
                <strong className="demand">
                  Test rental · No real pickup or payment
                </strong>
              )}
              {selected.point && <p>Pickup · {selected.point}</p>}
              {selected.managed ? (
                <button className="outline" onClick={() => go("Provider")}>
                  Manage listing
                </button>
              ) : shared &&
                selected.mode === "Rental" &&
                !manual(selected) &&
                selected.billing !== net?.payment ? (
                <p>Checkout disabled</p>
              ) : myRequest ? (
                <button className="primary" onClick={() => go("My requests")}>
                  View my request
                </button>
              ) : hold && selected.mode === "Donation" ? (
                <p>This donation is already reserved.</p>
              ) : (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      "request",
                      {
                        item: itemId,
                        days: selected.mode === "Donation" ? 1 : Number(days),
                      },
                      "My requests",
                    );
                  }}
                >
                  {selected.mode !== "Donation" && (
                    <div className="between quote">
                      <label>
                        Duration in days
                        <input
                          type="number"
                          min="1"
                          max="90"
                          required
                          value={days}
                          onChange={(e) => setDays(e.target.value)}
                        />
                      </label>
                      {manual(selected) ? (
                        <div>
                          Rate per day<h3>{money(selected.rate)}</h3>
                        </div>
                      ) : (
                        <div>
                          Estimated total
                          <h3>{money(Number(days) * selected.rate)}</h3>
                        </div>
                      )}
                    </div>
                  )}
                  {manual(selected) && (
                    <RentalTotal item={selected} days={Number(days)} />
                  )}
                  <small>
                    {hold
                      ? "Join the queue for the next available handover."
                      : selected.mode === "Donation"
                        ? "This is a permanent transfer after provider approval."
                        : "Your loan starts at pickup after provider approval."}{" "}
                    {shared
                      ? selected.mode === "Rental"
                        ? selected.billing === "simulation"
                          ? "Test rental only. Do not send money."
                          : manual(selected)
                            ? "Pay cash at pickup or use the provider’s UPI QR if offered. Cancel before pickup for no charge."
                            : "Checkout is available after handover."
                        : ""
                      : "Demo only. No payment is collected."}
                  </small>
                  <button className="primary" disabled={disabled}>
                    {hold
                      ? "Join waitlist"
                      : selected.mode === "Donation"
                        ? "Request donation"
                        : selected.mode === "Rental"
                          ? "Request rental"
                          : "Request free loan"}
                  </button>
                </form>
              )}
            </div>
          )}
          {modal === "cancel" && myRequest && (
            <div className="stack">
              <p>Release your place for {selected?.title}?</p>
              <button
                className="primary"
                disabled={disabled}
                onClick={() =>
                  act("cancel", { item: itemId, booking: myRequest.id })
                }
              >
                Yes, cancel request
              </button>
              <button className="outline" onClick={close}>
                Keep request
              </button>
            </div>
          )}
          {modal === "code" && myRequest?.status === "approved" && (
            <div className="stack center">
              <h3>{selected?.title}</h3>
              {selected && manual(selected) && (
                <>
                  <RentalTotal item={selected} days={myRequest.days} />
                  <small>
                    {shared && selected.billing !== "simulation"
                      ? "Pay the provider in person. Verify the payee and amount. The pickup code is separate from any UPI PIN."
                      : "Practice only. No money changes hands."}
                  </small>
                </>
              )}
              {shared &&
              (!myRequest.pin ||
                !myRequest.expires ||
                myRequest.expires <= now) ? (
                <button
                  className="primary"
                  disabled={disabled}
                  onClick={() =>
                    act("issue", { item: itemId, booking: myRequest.id })
                  }
                >
                  Generate new pickup code
                </button>
              ) : (
                <>
                  <QR value={myRequest.pin} />
                  <b className="big">{myRequest.pin}</b>
                </>
              )}
              {shared ? (
                <p>
                  Show the code only at handover. It expires in 10 minutes.
                  Pickup · {selected?.point}
                </p>
              ) : (
                <>
                  <p>
                    Show this code at pickup in {selected?.area}. In the demo,
                    enter it in Provider under Confirm pickup.
                  </p>
                  <button className="primary" onClick={() => go("Provider")}>
                    Open provider view
                  </button>
                </>
              )}
            </div>
          )}
          {modal === "pickup" && active && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                act("handover", {
                  ...(selected && manual(selected)
                    ? {
                        method: form.get("method"),
                        received: form.has("received"),
                      }
                    : {}),
                  item: itemId,
                  booking: active.id,
                  pin,
                  checked: true,
                });
              }}
            >
              <p>
                {selected?.title} · {active.borrower}
              </p>
              {selected && manual(selected) && (
                <>
                  <RentalTotal item={selected} days={active.days} />
                  {qr && (
                    <details className="rentalHistory payAtDesk">
                      <summary>
                        Show UPI QR for {money(due(selected, active.days))}
                      </summary>
                      <div className="stack center">
                        <QR value={qr} />
                        <strong>
                          {net?.membership?.payee} · {net?.membership?.vpa}
                        </strong>
                        <small>
                          Check the payee and amount in the payment app. If a
                          transfer is pending, verify its status before trying
                          again.
                        </small>
                      </div>
                    </details>
                  )}
                  {selected.billing === "simulation" ? (
                    <>
                      <strong>Simulation only · No payment needed</strong>
                      <input name="method" type="hidden" value="simulation" />
                    </>
                  ) : (
                    <label>
                      Payment received by
                      <span className="select">
                        <select name="method" required defaultValue="cash">
                          <option value="cash">Cash on pickup</option>
                          {qr && <option value="upi">UPI</option>}
                        </select>
                        <ChevronDown />
                      </span>
                    </label>
                  )}
                  <label className="tick">
                    <input type="checkbox" required name="received" />
                    {shared && selected.billing !== "simulation"
                      ? "I counted the cash or verified the credit in my account for "
                      : "Simulate receiving "}
                    {money(due(selected, active.days))}.
                  </label>
                  {shared && selected.billing !== "simulation" && (
                    <small>
                      A screenshot alone cannot confirm a payment. Never enter a
                      UPI PIN here.
                    </small>
                  )}
                </>
              )}
              <label>
                Six-digit code from borrower
                <input
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  required
                  placeholder="000000"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
              </label>
              <small>
                {shared
                  ? "Ask the borrower to show their current code in person."
                  : active.borrower === "You"
                    ? "Find the code in My requests."
                    : "Simulated neighbour’s code is " + active.pin}
              </small>
              <label className="tick">
                <input required type="checkbox" />
                Item and recipient checked at handover
              </label>
              <button className="primary" disabled={disabled}>
                Record handover
              </button>
            </form>
          )}
          {modal === "return" && active && (
            <div className="stack">
              <p>
                Confirm receipt of {selected?.title}. The item stays unavailable
                until inspection.
              </p>
              <button
                className="primary"
                disabled={disabled}
                onClick={() =>
                  act("return", { item: itemId, booking: active.id })
                }
              >
                Confirm return
              </button>
            </div>
          )}
          {modal === "inspect" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                act("inspect", { item: itemId, cleaned: true, checked: true });
              }}
            >
              <h3>{selected?.title}</h3>
              <label className="tick">
                <input type="checkbox" required />
                Cleaning recorded
              </label>
              <label className="tick">
                <input type="checkbox" required />
                Provider inspection passed
              </label>
              <button disabled={disabled} className="primary">
                Release equipment
              </button>
              {state === "inspection" && (
                <button
                  type="button"
                  className="outline"
                  disabled={disabled}
                  onClick={() => act("repair", { item: itemId })}
                >
                  Needs repair
                </button>
              )}
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
