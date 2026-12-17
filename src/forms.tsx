import { useEffect, useRef, useState, FormEvent, ReactNode } from "react";
import {
  Camera,
  Check,
  Crosshair,
  MapPin,
  ScanLine,
  TriangleAlert,
  X,
} from "lucide-react";
import { api, message } from "./api";
import { Box, Report, priority } from "./types";
import regions from "../jurisdictions.json";

export const authorities: Record<string, string> = regions.authorities;
export const AuthorityOptions = () => (
  <>
    {Object.entries(authorities).map(([key, label]) => (
      <option key={key} value={key}>
        {label}
      </option>
    ))}
  </>
);

export function Modal({
  children,
  title,
  close,
}: {
  children: ReactNode;
  title: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="modal-title">
        <h2>{title}</h2>
        <button type="button" onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Photo({
  row,
  proof = false,
}: {
  row: Report;
  proof?: boolean;
}) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true,
      objectUrl = "";
    api<Blob>("potholes/" + row.id + (proof ? "/proof" : "/photo"))
      .then((blob) => {
        if (active) set((objectUrl = URL.createObjectURL(blob)));
      })
      .catch(() => {
        if (active) set("error");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [row.id, proof]);
  if (!url || url === "error")
    return (
      <div className="placeholder">
        {url ? "Photo unavailable" : "Loading photo…"}
      </div>
    );
  return (
    <Evidence
      url={url}
      boxes={proof ? [] : row.boxes}
      alt={proof ? "Repair photo" : row.road}
    />
  );
}

function Evidence({
  url,
  boxes,
  alt,
}: {
  url: string;
  boxes: Box[];
  alt: string;
}) {
  return (
    <div className="evidence">
      <img src={url} alt={alt} />
      {boxes.map((b, i) => (
        <span
          className="box"
          key={i}
          style={{
            left: b.x * 100 + "%",
            top: b.y * 100 + "%",
            width: b.w * 100 + "%",
            height: b.h * 100 + "%",
          }}
        >
          <b>{Math.round(b.confidence * 100)}%</b>
        </span>
      ))}
    </div>
  );
}

export function CreateReport({ saved }: { saved: (report: Report) => void }) {
  const [preview, setPreview] = useState("");
  const [boxes, setBoxes] = useState<Box[] | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState(["", ""]),
    [locating, locate] = useState(false);
  const [severity, level] = useState(3);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function scan(file?: File) {
    setBoxes(null);
    setError("");
    setPreview("");
    if (!file) return;
    if (file.size > 9 * 1024 * 1024) {
      setError("Choose an image smaller than 9 MB.");
      return;
    }
    setPreview(URL.createObjectURL(file));
    const form = new FormData();
    form.append("photo", file);
    setBusy(true);
    try {
      setBoxes((await api<{ boxes: Box[] }>("detect", form)).boxes);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function gps() {
    setError("");
    if (!navigator.geolocation) {
      setError("Location unavailable. Enter coordinates below.");
      return;
    }
    locate(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoords([coords.latitude.toFixed(6), coords.longitude.toFixed(6)]);
        locate(false);
      },
      () => {
        locate(false);
        setError("Location unavailable. Enter coordinates below.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      saved(await api<Report>("potholes", new FormData(e.currentTarget)));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p>
        Use a road photo without faces or readable plates. Signed-in users can
        see the photo and coordinates.
      </p>
      <label className="drop">
        <Camera /> Choose or take a photo
        <input
          name="photo"
          required
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => scan(e.target.files?.[0])}
        />
      </label>
      {preview && (
        <Evidence url={preview} boxes={boxes || []} alt="Uploaded road" />
      )}
      {busy && (
        <p role="status">
          <ScanLine /> {boxes ? "Saving report…" : "Scanning for potholes…"}
        </p>
      )}
      {boxes &&
        (boxes.length ? (
          <p className="good">
            <Check /> {boxes.length} possible pothole(s). Verify before
            submitting.
          </p>
        ) : (
          <label className="check">
            <input name="manual" value="yes" type="checkbox" required />
            No detection. I can see a pothole and want to report it manually.
          </label>
        ))}
      <div className="pair">
        <label>
          Road name
          <input
            name="road"
            required
            maxLength={120}
            placeholder="Avinashi Road"
          />
        </label>
        <label>
          Area
          <input name="area" required maxLength={80} placeholder="Peelamedu" />
        </label>
        <label>
          District
          <select name="district" required defaultValue="">
            <option value="" disabled>
              Select district
            </option>
            {regions.districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Road authority
          <select name="authority" required defaultValue="">
            <option value="" disabled>
              Choose authority
            </option>
            <AuthorityOptions />
          </select>
        </label>
      </div>
      <div className="line">
        <strong>
          <MapPin /> Report location
        </strong>
        <button
          type="button"
          className="link"
          onClick={gps}
          disabled={locating}
        >
          <Crosshair />
          {locating ? "Locating…" : "Use GPS"}
        </button>
      </div>
      <div className="pair">
        {["Latitude", "Longitude"].map((name, i) => (
          <label key={name}>
            {name}
            <input
              type="number"
              required
              name={i ? "lng" : "lat"}
              step="any"
              min={i ? -180 : -90}
              max={i ? 180 : 90}
              value={coords[i]}
              onChange={(e) =>
                setCoords(
                  i ? [coords[0], e.target.value] : [e.target.value, coords[1]],
                )
              }
            />
          </label>
        ))}
      </div>
      <label>
        Estimated severity · {priority[severity]} ({severity}/5)
        <input
          type="range"
          min="1"
          max="5"
          name="severity"
          value={severity}
          onChange={(e) => level(+e.target.value)}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          <TriangleAlert /> {error}
        </p>
      )}
      <button className="primary" disabled={!boxes || busy || locating}>
        Submit report
      </button>
    </form>
  );
}

export function Details({
  row,
  officer,
  saved,
}: {
  row: Report;
  officer: boolean;
  saved: (r: Report) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const open = row.status === "Open";
  async function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      saved(
        await api<Report>(
          "potholes/" + row.id + (open ? "/start" : "/fix"),
          new FormData(e.currentTarget),
        ),
      );
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div>
        <h3>{row.road}</h3>
        <p>
          {row.area}, {row.district} · {row.detected}
        </p>
      </div>
      <Photo row={row} />
      <p>
        {row.boxes.length
          ? row.boxes.length + " YOLO candidate(s) · confidence shown on image"
          : "Manually reported"}{" "}
        · {priority[row.severity]} severity
      </p>
      <strong>
        {authorities[row.authority]} · {row.status}
      </strong>
      <a
        href={
          "https://www.google.com/maps/search/?api=1&query=" +
          row.lat +
          "," +
          row.lng
        }
        target="_blank"
        rel="noreferrer"
      >
        <MapPin /> {row.lat}, {row.lng} · Open in Maps
      </a>
      {row.fixed ? (
        <>
          <h3>Repair completed · {row.fixed}</h3>
          <Photo row={row} proof />
          <p>{row.note}</p>
        </>
      ) : (
        officer && (
          <form onSubmit={change}>
            {!open && (
              <>
                <label>
                  Repair photo
                  <input
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                  />
                </label>
                <label>
                  Repair notes
                  <textarea name="note" maxLength={300} required />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {open ? "Start work" : "Mark as fixed"}
            </button>
          </form>
        )
      )}
    </div>
  );
}

export function Feedback() {
  const [status, set] = useState("");
  if (status === "sent")
    return <p role="status">Thank you. Your feedback was saved.</p>;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        set("sending");
        try {
          await api("feedback", {
            rating: Number(data.get("rating")),
            message: data.get("message"),
          });
          set("sent");
        } catch (err) {
          set(message(err));
        }
      }}
    >
      <label>
        Rating out of 5
        <select name="rating">
          {[5, 4, 3, 2, 1].map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <label>
        Your feedback
        <textarea name="message" required maxLength={1000} />
      </label>
      {status && status !== "sending" && (
        <p role="alert" className="error">
          {status}
        </p>
      )}
      <button className="primary" disabled={status === "sending"}>
        Send feedback
      </button>
    </form>
  );
}
