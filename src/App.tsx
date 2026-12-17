import { FormEvent, useEffect, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  Activity,
  CheckCircle2,
  CircleDot,
  Construction,
  FileDown,
  HardHat,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Route,
  Search,
  Sun,
  TrafficCone,
} from "lucide-react";
import { api, message } from "./api";
import { User, Report, statuses, priority } from "./types";
import {
  Modal,
  CreateReport,
  Details,
  Photo,
  Feedback,
  authorities,
} from "./forms";
import "./style.css";

const Brand = () => (
  <div className="brand">
    <Route /> Namma Road
  </div>
);

function Access({ login }: { login: (user: User) => void }) {
  const [register, toggle] = useState(false);
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(true);
    fail("");
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      const result = await api<{ user: User; token: string }>(
        "auth/" + (register ? "register" : "login"),
        data,
      );
      sessionStorage.token = result.token;
      login(result.user);
    } catch (err) {
      fail(message(err));
    } finally {
      set(false);
    }
  }
  return (
    <main className="access">
      <section className="poster">
        <Brand />
        <div>
          <span className="kicker">Tamil Nadu / Road maintenance</span>
          <h1>
            See a pothole?
            <br />
            Put it on
            <br />
            the map<span>.</span>
          </h1>
          <p>
            Photograph road damage, pinpoint its location and follow repairs
            from report to resolution.
          </p>
        </div>
        <div className="signature">
          <CircleDot /> Citizen reporting &amp; maintenance tracking
        </div>
      </section>
      <section className="entry">
        <form onSubmit={submit}>
          <div className="badge">
            <TrafficCone />
          </div>
          <h2>{register ? "Create your account" : "Welcome back"}</h2>
          <p>
            {register
              ? "Join as a citizen to report and track potholes."
              : "Sign in with your citizen or authority account."}
          </p>
          <label>
            Email address
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              maxLength={254}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={register ? "new-password" : "current-password"}
              required
              minLength={10}
              maxLength={128}
              placeholder="At least 10 characters"
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          </button>
          <button
            className="link"
            type="button"
            onClick={() => {
              toggle(!register);
              fail("");
            }}
          >
            {register
              ? "Already registered? Sign in"
              : "New here? Create a citizen account"}
          </button>
        </form>
      </section>
    </main>
  );
}

function Table({ rows }: { rows: Report[] }) {
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            {[
              "ID",
              "Road",
              "District",
              "GPS",
              "Reported",
              "Severity",
              "Status",
              "Fixed",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>#{r.id}</td>
              <td>
                {r.road}, {r.area}
              </td>
              <td>{r.district}</td>
              <td>
                {r.lat}, {r.lng}
              </td>
              <td>{r.detected}</td>
              <td>{priority[r.severity]}</td>
              <td>{r.status}</td>
              <td>{r.fixed || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Dashboard({ user, logout }: { user: User; logout: () => void }) {
  const [rows, load] = useState<Report[]>([]);
  const [error, fail] = useState(""),
    [busy, set] = useState(true);
  const [dialog, show] = useState<Report | "new" | "feedback" | null>(null);
  const [query, search] = useState(""),
    [status, filter] = useState("");
  const [view, change] = useState<"list" | "map" | "report">("list");
  const [from, start] = useState(""),
    [to, end] = useState("");
  const [theme, themeSet] = useState(localStorage.theme || "light");
  const officer = !!user.authority;
  useEffect(() => {
    localStorage.theme = theme;
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  async function refresh() {
    set(true);
    fail("");
    try {
      load(await api<Report[]>("potholes"));
    } catch (err) {
      fail(message(err));
    } finally {
      set(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  function clear() {
    filter("");
    search("");
    start("");
    end("");
  }
  function saved(row: Report) {
    clear();
    fail("");
    load((prev) => [row, ...prev.filter((r) => r.id !== row.id)]);
    show(null);
    change("list");
  }
  const matched = rows.filter(
    (r) =>
      [r.road, r.area, r.district, "#" + r.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (!from || r.detected >= from) &&
      (!to || r.detected <= to),
  );
  const visible = matched.filter((r) => !status || status === r.status);
  const fixed = visible.filter((r) => r.fixed);
  const days = fixed.reduce(
    (sum, r) =>
      sum + (Date.parse(r.fixed!) - Date.parse(r.detected)) / 86400000,
    0,
  );
  const controls = [LayoutGrid, MapIcon, FileDown];
  const metrics = [Activity, CircleDot, Construction, CheckCircle2];
  return (
    <>
      <header>
        <div className="shell line">
          <Brand />
          <div className="tools">
            <button
              aria-label="Feedback"
              title="Feedback"
              onClick={() => show("feedback")}
            >
              <MessageSquare />
            </button>
            <button
              aria-label="Change theme"
              onClick={() => themeSet(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon /> : <Sun />}
            </button>
            <button onClick={logout} title={user.email}>
              <LogOut />
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="shell dashboard">
        <div className="line heading">
          <div>
            <span className="kicker">
              {officer ? (
                <>
                  <HardHat /> {authorities[user.authority!]} / {user.district}
                </>
              ) : (
                "Tamil Nadu / Citizen dashboard"
              )}
            </span>
            <h1>{view === "report" ? "Maintenance report" : "Road reports"}</h1>
          </div>
          <div className="tools">
            <button
              title="Refresh"
              aria-label="Refresh"
              onClick={refresh}
              disabled={busy}
            >
              <RefreshCw />
            </button>
            {!officer && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => show("new")}
              >
                <Plus />
                Report pothole
              </button>
            )}
            {view === "report" && (
              <button
                className="primary"
                disabled={!visible.length}
                onClick={() => window.print()}
              >
                <FileDown />
                Print / Save PDF
              </button>
            )}
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="metrics">
          {["", ...statuses].map((s, i) => {
            const Icon = metrics[i];
            return (
              <button
                key={s}
                aria-pressed={s === status}
                onClick={() => filter(status === s ? "" : s)}
              >
                <Icon />
                <span>{s || "All reports"}</span>
                <b>
                  {busy
                    ? "…"
                    : matched.filter((r) => !s || s === r.status).length}
                </b>
              </button>
            );
          })}
        </div>
        <div className="filters line">
          <label className="search">
            <Search />
            <input
              aria-label="Search reports"
              type="search"
              placeholder="Search road, area, district or ID"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="tabs">
            {(["list", "map", "report"] as const).map((v, i) => {
              const Icon = controls[i];
              return (
                (officer || i !== 2) && (
                  <button
                    key={v}
                    onClick={() => change(v)}
                    aria-pressed={view === v}
                  >
                    <Icon />
                    {["Grid", "Map", "Report"][i]}
                  </button>
                )
              );
            })}
          </div>
        </div>
        {view === "report" && (
          <div className="dates">
            <label>
              Reported from
              <input
                type="date"
                max={to}
                value={from}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                min={from}
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
            <p>
              Average time to repair ·{" "}
              {fixed.length
                ? (days / fixed.length).toFixed(1) + " days"
                : "No completed repairs"}
            </p>
          </div>
        )}
        {(query || status || from || to) && (
          <div className="line summary">
            <p>
              {visible.length} matching · {status || "All statuses"} {query}{" "}
              {from} {to}
            </p>
            <button onClick={clear}>Clear filters</button>
          </div>
        )}
        {busy ? (
          <p role="status">Loading reports…</p>
        ) : !visible.length ? (
          <div className="empty">
            <TrafficCone />
            <h2>
              {error
                ? "Reports unavailable"
                : rows.length
                  ? "No matching reports"
                  : "No reports yet"}
            </h2>
            <p>
              {error
                ? "Refresh to try again."
                : rows.length
                  ? "Try a different filter."
                  : officer
                    ? "New reports for your district and road authority will appear here."
                    : "Use Report pothole to submit a road photo and location."}
            </p>
          </div>
        ) : view === "report" ? (
          <Table rows={visible} />
        ) : view === "map" ? (
          <MapContainer
            key={visible.map((r) => r.id).join("-")}
            bounds={visible.map((r) => [r.lat, r.lng])}
            boundsOptions={{ padding: [40, 40], maxZoom: 16 }}
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            {visible.map((r) => (
              <CircleMarker
                key={r.id}
                center={[r.lat, r.lng]}
                radius={7 + r.severity}
                pathOptions={{
                  color: "#fff",
                  weight: 2,
                  fillOpacity: 1,
                  fillColor:
                    r.status === "Fixed"
                      ? "#077867"
                      : r.status === "Open"
                        ? "#d84525"
                        : "#ba7c04",
                }}
                eventHandlers={{ click: () => show(r) }}
              >
                <Tooltip>
                  {r.road} · {r.status}
                </Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
        ) : (
          <div className="cards">
            {visible.map((r) => (
              <button key={r.id} className="card" onClick={() => show(r)}>
                <div className="crop">
                  <Photo row={r} />
                </div>
                <div className="body">
                  <div className="line">
                    <span className={"pill p" + statuses.indexOf(r.status)}>
                      {r.status}
                    </span>{" "}
                    #{r.id}
                  </div>
                  <h3>{r.road}</h3>
                  <p>
                    {r.area}, {r.district}
                  </p>
                  <div className="line meta">
                    <span>{priority[r.severity]} severity</span>
                    {r.detected}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
        {dialog && (
          <Modal
            title={
              dialog === "new"
                ? "Report a pothole"
                : dialog === "feedback"
                  ? "Feedback"
                  : "Report #" + dialog.id
            }
            close={() => show(null)}
          >
            {dialog === "new" ? (
              <CreateReport saved={saved} />
            ) : dialog === "feedback" ? (
              <Feedback />
            ) : (
              <Details row={dialog} officer={officer} saved={saved} />
            )}
          </Modal>
        )}
      </main>
    </>
  );
}

export default function App() {
  const [user, set] = useState<User | null>(null);
  const [loading, wait] = useState(!!sessionStorage.token);
  useEffect(() => {
    const expired = () => set(null);
    window.addEventListener("expired", expired);
    if (sessionStorage.token)
      api<User>("me")
        .then(set)
        .catch(expired)
        .finally(() => wait(false));
    return () => window.removeEventListener("expired", expired);
  }, []);
  async function logout() {
    try {
      await api("logout", {});
    } catch {
      alert(
        "Server sign-out could not be confirmed. This browser session will be cleared.",
      );
    } finally {
      sessionStorage.removeItem("token");
      set(null);
    }
  }
  if (loading) return <p role="status">Loading Namma Road…</p>;
  return user ? (
    <Dashboard user={user} logout={logout} />
  ) : (
    <Access login={set} />
  );
}
