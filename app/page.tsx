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
  const q = new QRCode(1, 1);
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  return (
    <svg
      className="qr"
      viewBox={"-4 -4 " + (n + 8) + " " + (n + 8)}
      role="img"
      aria-label="QR with pickup code"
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
  onAdd,
  busy,
}: {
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
          area,
          mode,
          kind: types.indexOf(kind),
          condition,
          rate: Number(f.get("rate") || 0),
        });
      }}
    >
      <p>
        List one item for pickup. Use fictional details in this private demo.
      </p>
      <div className="pair">
        <Select label="Equipment" value={kind} set={setKind} options={types} />
        <Select
          label="Offer as"
          value={mode}
          set={setMode}
          options={[...modes]}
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
        <label>
          Rate per day (₹)
          <input name="rate" required type="number" min="1" max="5000" />
        </label>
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

export default function Page() {
  const [data, setData] = useState<Data>(empty);
  const [ready, setReady] = useState(false),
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
  const [notice, setNotice] = useState(0);
  const { items, requests, events, saved, revision } = data;
  const selected = items.find((x) => x.id === itemId);
  const provider = tab === "Provider";
  const mine = requests.filter((b) => b.borrower === "You");
  const pending = requests.filter((b) => b.status === "requested");
  const one = (id: string) => items.find((i) => i.id === id)!;
  const count =
    Number(only) +
    Number(kind !== "Any type") +
    Number(range !== "Any distance");
  const myRequest = mine.find((b) => b.item === itemId && current(b));
  const active = requests.find((b) => b.item === itemId && occupied(b));
  const state = selected ? status(selected, requests) : "";
  const filtered = items
    .filter(
      (i) =>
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
  function accept(d: Data) {
    setData((old) => (old.revision > d.revision ? old : d));
    setReady(true);
    setLoadError("");
  }
  async function refresh() {
    try {
      const res = await fetch("/api/relay", { cache: "no-store" });
      const j = (await res.json()) as {
        data: Data;
        error: string;
        message: string;
      };
      if (!res.ok) throw Error(j.error);
      accept(j.data);
    } catch (e) {
      setLoadError(
        e instanceof Error && e.message.startsWith("Please sign")
          ? e.message
          : "Inventory unavailable. Showing a read-only preview.",
      );
      setReady(false);
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3800);
    return () => clearTimeout(t);
  }, [toast]);
  async function act(action: string, fields: object = {}, view?: string) {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    setToast("");
    try {
      const actor = ["save", "cancel", "request"].includes(action)
        ? "Borrower"
        : "Provider";
      const res = await fetch("/api/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-MedRelay": "1" },
        body: JSON.stringify({ revision, actor, action, ...fields }),
      });
      const j = (await res.json()) as {
        data: Data;
        error: string;
        message: string;
      };
      if (!res.ok) {
        if (res.status === 409) await refresh();
        throw Error(j.error);
      }
      accept(j.data);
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
    .slice()
    .sort(
      (a, b) =>
        Number(status(a, requests) === "available") -
        Number(status(b, requests) === "available"),
    );
  const listButton = (
    <button className="primary add" onClick={() => open("add")}>
      <Plus /> List equipment
    </button>
  );
  const menu = tabs.map((t) => (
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
                setNotice(revision);
              }}
            >
              <Bell />
              {notice < revision && <i />}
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
        {loadError && (
          <div className="error">
            {loadError} <button onClick={refresh}>Retry</button>
            {loadError.startsWith("Please sign") && (
              <a href="/signin-with-chatgpt?return_to=/" target="_top">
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
                  ? "Manage demo inventory, pickups and inspections across the network."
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
                      <h3>{i.title}</h3>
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
            {!filtered.length && (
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
                      <h3>{i.title}</h3>
                      {tag(b.status)}
                    </div>
                    <p>
                      {i.provider} · {i.area}
                    </p>
                    <p>
                      {b.days
                        ? b.days + " days · " + money(b.days * i.rate)
                        : "Donation"}{" "}
                      · Requested {date(b.created)}
                    </p>
                    {b.status === "active" && (
                      <strong>
                        Return by {date(b.picked! + 86400000 * b.days)}
                      </strong>
                    )}
                    {b.status === "requested" && (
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
                    {b.status === "approved" && (
                      <button
                        className="primary"
                        onClick={() => show(i.id, "code")}
                      >
                        <ScanLine />
                        Pickup code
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
                  requests.filter((b) => b.status === "active").length,
                ],
                [
                  "Waiting",
                  requests.filter((b) => b.status === "waiting").length,
                ],
                ["Handovers", requests.filter((b) => b.picked).length],
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </section>
            <section className="stack">
              <h2>Network inventory</h2>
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
                        <h3>{i.title}</h3>
                        {tag(s)}
                      </div>
                      <p>
                        {i.provider} · {i.area} · {cost(i)}
                      </p>
                      {b && (
                        <p>
                          {b.borrower} ·{" "}
                          {b.days
                            ? b.days + " days · " + money(i.rate * b.days)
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
                      {i.mode !== "Donation" &&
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
          <span>MedRelay · Pune demo</span>
          <a className="text" download href="/MedRelay-Source.zip">
            Download source code
          </a>
          <button className="text" onClick={() => open("about")}>
            <Info /> How this demo works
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
          {modal === "menu" && (
            <div className="stack mobilemenu">
              {menu}
              <button
                onClick={() => {
                  open("activity");
                  setNotice(revision);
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
          {modal === "about" && (
            <div className="stack">
              <p>
                This private sandbox uses sample Pune listings and illustrative
                photos. No equipment is actually reserved and no money changes
                hands. Please use fictional details.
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
                same private demo account.
              </p>
              <button className="primary" onClick={() => go("Explore")}>
                Explore equipment
              </button>
            </div>
          )}
          {modal === "add" && (
            <AddForm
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
              {myRequest ? (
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
                      <div>
                        Estimated total
                        <h3>{money(Number(days) * selected.rate)}</h3>
                      </div>
                    </div>
                  )}
                  <small>
                    {hold
                      ? "Join the queue for the next available handover."
                      : selected.mode === "Donation"
                        ? "This is a permanent transfer after provider approval."
                        : "Your loan starts at pickup after provider approval."}{" "}
                    Demo only. No payment is collected.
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
              <QR value={myRequest.pin} />
              <b className="big">{myRequest.pin}</b>
              <p>
                Show this code at pickup in {selected?.area}. In the demo, enter
                it in Provider under Confirm pickup.
              </p>
              <button className="primary" onClick={() => go("Provider")}>
                Open provider view
              </button>
            </div>
          )}
          {modal === "pickup" && active && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                act("handover", {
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
                {active.borrower === "You"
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
