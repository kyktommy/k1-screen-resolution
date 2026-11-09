import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import "./foldDevice.css";
import {
  FEATURES,
  type LogEntry,
  MEDIA_QUERIES,
  round,
  snapshot,
} from "./lib/foldSnapshot";

const LOG_MAX = 200;
const BUTTON =
  "rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm hover:bg-slate-100";
const OVERLAY_LABEL =
  "absolute rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[11px] text-slate-900";

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function download({
  name,
  type,
  text,
}: { name: string; type: string; text: string }) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Report = the rendered <main> (minus live-only sections) + every same-origin stylesheet.
function buildReport(main: HTMLElement) {
  const clone = main.cloneNode(true) as HTMLElement;
  for (const el of clone.querySelectorAll("[data-live-only]")) el.remove();
  const css = Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try {
        return Array.from(sheet.cssRules, (r) => r.cssText);
      } catch {
        return [];
      }
    })
    .join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fold Support Snapshot</title><style>${css}</style></head>
<body class="mx-auto max-w-6xl bg-slate-50 p-4">
<h1 class="text-xl font-semibold text-slate-900">Fold support snapshot</h1>
<p class="mb-4 text-xs text-slate-500">${esc(new Date().toISOString())} · ${esc(navigator.userAgent)}</p>
${clone.outerHTML}</body></html>`;
}

const yesNo = (b: boolean) =>
  b ? (
    <span className="text-green-700">yes</span>
  ) : (
    <span className="text-red-700">no</span>
  );
const val = (v: unknown) =>
  v === null || v === undefined ? (
    <span className="text-red-700">—</span>
  ) : (
    String(v)
  );

type Row = { key: string; cells: ReactNode[] };
const kvRows = (obj: Record<string, unknown>): Row[] =>
  Object.entries(obj).map(([k, v]) => ({ key: k, cells: [k, val(v)] }));

function DataTable({ head, rows }: { head: string[]; rows: Row[] }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>
          {head.map((h) => (
            <th
              key={h}
              className="px-1.5 py-1 text-left font-medium text-slate-400"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            {row.cells.map((cell, i) => (
              <td
                key={head[i]}
                className={`border-t border-slate-100 px-1.5 py-1 align-top font-mono ${
                  i === 0 ? "break-words" : "text-right"
                }`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Card({
  title,
  wide,
  liveOnly,
  children,
}: {
  title: string;
  wide?: boolean;
  liveOnly?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      data-live-only={liveOnly || undefined}
      className={`min-w-0 rounded-lg border border-slate-200 bg-white p-3 ${
        wide ? "col-span-full" : ""
      }`}
    >
      <h2 className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mt-1.5 text-xs text-slate-500">{children}</p>
);

export function FoldDevicePage() {
  const [snap, setSnap] = useState(snapshot);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [overlayOn, setOverlayOn] = useState(true);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const t0 = performance.now();
    const ac = new AbortController();
    const opts = { signal: ac.signal };
    let rafId = 0;
    let seq = 0;

    const addLog = (type: string, detail: string) => {
      const entry: LogEntry = {
        id: ++seq,
        t: `+${((performance.now() - t0) / 1000).toFixed(3)}s`,
        at: new Date().toISOString(),
        type,
        detail,
      };
      setLog((prev) => [entry, ...prev].slice(0, LOG_MAX));
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => setSnap(snapshot()));
    };
    const state = () =>
      `segments=${window.viewport?.segments?.length ?? "n/a"} · posture=${navigator.devicePosture?.type ?? "n/a"}`;

    let lastSize = `${innerWidth}×${innerHeight}`;
    addEventListener(
      "resize",
      () => {
        const size = `${innerWidth}×${innerHeight}`;
        addLog("window resize", `${lastSize} → ${size} · ${state()}`);
        lastSize = size;
      },
      opts,
    );
    const vv = window.visualViewport;
    vv?.addEventListener(
      "resize",
      () =>
        addLog(
          "visualViewport resize",
          `${round(vv.width)}×${round(vv.height)} scale=${round(vv.scale)}`,
        ),
      opts,
    );
    screen.orientation?.addEventListener(
      "change",
      () =>
        addLog(
          "screen.orientation change",
          `${screen.orientation.type} ${screen.orientation.angle}°`,
        ),
      opts,
    );
    addEventListener(
      "orientationchange",
      () => addLog("orientationchange (legacy)", String(window.orientation)),
      opts,
    );
    navigator.devicePosture?.addEventListener(
      "change",
      () => addLog("devicePosture change", navigator.devicePosture?.type ?? ""),
      opts,
    );
    for (const q of MEDIA_QUERIES) {
      matchMedia(q).addEventListener(
        "change",
        (e) => addLog("matchMedia change", `${q} → ${e.matches}`),
        opts,
      );
    }
    document.addEventListener(
      "visibilitychange",
      () => addLog("visibilitychange", document.visibilityState),
      opts,
    );

    // width only: height changes when the log grows, which would loop back into addLog()
    let lastWidth = document.documentElement.clientWidth;
    const ro = new ResizeObserver(([entry]) => {
      const width = round(entry.contentRect.width);
      if (width === lastWidth) return;
      addLog("ResizeObserver <html> width", `${lastWidth} → ${width}`);
      lastWidth = width;
    });
    ro.observe(document.documentElement);

    addLog("load", `${lastSize} · ${state()}`);
    return () => {
      ac.abort();
      ro.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, []);

  const fullJSON = () => JSON.stringify({ ...snapshot(), log }, null, 2);

  const copyJSON = async () => {
    try {
      await navigator.clipboard.writeText(fullJSON());
      toast("Copied JSON");
    } catch {
      toast(
        "Clipboard blocked (needs HTTPS). Use Download JSON or the Raw JSON section.",
      );
    }
  };

  const { segments, hinge, source, legacyGetWindowSegments } = snap.segments;

  return (
    <div className="min-h-dvh bg-slate-50 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/" className={BUTTON}>
          ← Resolutions
        </Link>
        <h1 className="mr-auto text-xl font-semibold text-slate-900">
          Fold Device Debugger
        </h1>
        <label
          className={`${BUTTON} inline-flex cursor-pointer items-center gap-1.5`}
        >
          <input
            type="checkbox"
            checked={overlayOn}
            onChange={(e) => setOverlayOn(e.target.checked)}
          />
          Overlay
        </label>
        <button type="button" className={BUTTON} onClick={copyJSON}>
          Copy JSON
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() =>
            download({
              name: `fold-debug-${stamp()}.json`,
              type: "application/json",
              text: fullJSON(),
            })
          }
        >
          Download JSON
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() =>
            mainRef.current &&
            download({
              name: `fold-report-${stamp()}.html`,
              type: "text/html",
              text: buildReport(mainRef.current),
            })
          }
        >
          Download HTML report
        </button>
        <button type="button" className={BUTTON} onClick={() => setLog([])}>
          Clear log
        </button>
      </header>

      <main
        ref={mainRef}
        className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-3"
      >
        <Card title="Summary" wide>
          <DataTable
            head={["Item", "Value"]}
            rows={[
              {
                key: "viewport",
                cells: [
                  "viewport",
                  `${snap.viewport["window.innerWidth"]} × ${snap.viewport["window.innerHeight"]} @${snap.viewport.devicePixelRatio}x`,
                ],
              },
              {
                key: "segments",
                cells: ["segments (JS)", val(segments?.length)],
              },
              {
                key: "hinge",
                cells: [
                  "hinge",
                  hinge
                    ? `${hinge.orientation}, ${hinge.width ?? hinge.height}px`
                    : val(null),
                ],
              },
              {
                key: "posture",
                cells: ["device posture", val(snap.devicePosture)],
              },
              {
                key: "orientation",
                cells: [
                  "orientation",
                  val(snap.viewport["screen.orientation.type"]),
                ],
              },
              {
                key: "browser",
                cells: ["browser", snap.userAgentData ?? snap.userAgent],
              },
            ]}
          />
        </Card>

        <Card title="CSS-only readouts (no JS)" liveOnly>
          {["fold-css-seg", "fold-css-posture", "fold-css-spanning"].map(
            (cls) => (
              <div
                key={cls}
                className={`${cls} my-1 rounded-md bg-slate-50 px-2 py-1.5 font-mono text-sm`}
              />
            ),
          )}
          <Hint>
            Rendered purely by <code>@media</code> rules. Overlay: dashed = JS{" "}
            <code>window.viewport.segments</code>, filled = CSS{" "}
            <code>env(viewport-segment-*)</code>, red = hinge gap.
          </Hint>
        </Card>

        <Card title="Segments (JS)">
          {segments ? (
            <>
              <Hint>
                source: <code>{source}</code>
              </Hint>
              <DataTable
                head={["#", "left, top", "w × h", "right, bottom"]}
                rows={segments.map((r, i) => ({
                  key: String(i),
                  cells: [
                    i,
                    `${r.left}, ${r.top}`,
                    `${r.width} × ${r.height}`,
                    `${r.right}, ${r.bottom}`,
                  ],
                }))}
              />
              {hinge && (
                <Hint>
                  hinge: {hinge.orientation} · {hinge.width ?? hinge.height}px
                  at {hinge.x ?? hinge.y}px
                </Hint>
              )}
              {legacyGetWindowSegments && (
                <Hint>
                  legacy getWindowSegments():{" "}
                  {JSON.stringify(legacyGetWindowSegments)}
                </Hint>
              )}
            </>
          ) : (
            <p className="text-xs text-red-700">
              No segments API. Fold shows up only as a resize.
            </p>
          )}
        </Card>

        <Card title="Feature detection">
          <DataTable
            head={["API", "Supported"]}
            rows={FEATURES.map(([k, , note]) => ({
              key: k,
              cells: [
                <Fragment key="api">
                  {k}
                  {note && <Hint>{note}</Hint>}
                </Fragment>,
                yesNo(snap.features[k]),
              ],
            }))}
          />
        </Card>

        <Card title="Media queries (matchMedia)">
          <DataTable
            head={["Query", "Known", "Matches"]}
            rows={Object.entries(snap.mediaQueries).map(
              ([q, { known, matches }]) => ({
                key: q,
                cells: [
                  q,
                  yesNo(known),
                  matches ? (
                    <span key="matches" className="text-green-700">
                      ✓
                    </span>
                  ) : (
                    "·"
                  ),
                ],
              }),
            )}
          />
        </Card>

        <Card title="env() values">
          <DataTable head={["env()", "px"]} rows={kvRows(snap.env)} />
          <Hint>
            — = not parsed or not defined (fallback used). Segment vars are
            usually defined only while spanning.
          </Hint>
        </Card>

        <Card title="Viewport & screen">
          <DataTable
            head={["Property", "Value"]}
            rows={kvRows(snap.viewport)}
          />
        </Card>

        <Card title="Viewport units">
          <DataTable head={["Property", "Value"]} rows={kvRows(snap.units)} />
        </Card>

        <Card title="Event log (newest first)" wide>
          <ul className="max-h-80 overflow-auto font-mono text-xs">
            {log.map((e) => (
              <li key={e.id} className="border-t border-slate-100 py-0.5">
                <time className="mr-1.5 text-slate-400">{e.t}</time>
                <b>{e.type}</b> {e.detail}
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Raw JSON" wide liveOnly>
          <details>
            <summary className="cursor-pointer text-sm text-slate-700">
              Snapshot
            </summary>
            <pre className="mt-2 max-h-90 overflow-auto font-mono text-[11.5px]">
              {JSON.stringify({ ...snap, log }, null, 2)}
            </pre>
          </details>
        </Card>
      </main>

      {overlayOn && (
        <div className="pointer-events-none fixed inset-0 z-10">
          {segments &&
            segments.length > 1 &&
            segments.map((r, i) => (
              <div
                key={`${r.left},${r.top}`}
                className={`fixed border-2 border-dashed ${
                  i % 2 ? "border-orange-600" : "border-blue-600"
                }`}
                style={{
                  left: r.left,
                  top: r.top,
                  width: r.width,
                  height: r.height,
                }}
              >
                <span className={`${OVERLAY_LABEL} top-1 left-1`}>
                  JS seg {i}: {r.width}×{r.height}
                </span>
              </div>
            ))}
          <div className="fold-env-seg a">
            <span className={`${OVERLAY_LABEL} right-1 bottom-1`}>
              CSS env seg 0
            </span>
          </div>
          <div className="fold-env-seg b">
            <span className={`${OVERLAY_LABEL} right-1 bottom-1`}>
              CSS env seg 1
            </span>
          </div>
          <div className="fold-env-hinge" />
        </div>
      )}
      <Toaster position="bottom-center" />
    </div>
  );
}
