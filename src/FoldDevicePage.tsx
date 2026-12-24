import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import {
  BUTTON,
  Card,
  DataTable,
  Hint,
  Section,
  buildReport,
  download,
  rowsOf,
  stamp,
  yesNo,
} from "./components/debugUi";
import "./foldDevice.css";
import {
  FEATURES,
  type LogEntry,
  MEDIA_QUERIES,
  round,
  snapshot,
} from "./lib/foldSnapshot";

const LOG_MAX = 200;
const OVERLAY_LABEL =
  "absolute rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[11px] text-slate-900";

export function FoldDevicePage() {
  const [snap, setSnap] = useState(snapshot);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState("");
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
  const size = `${snap.viewport["window.innerWidth"]} × ${snap.viewport["window.innerHeight"]} @${snap.viewport.devicePixelRatio}x`;

  return (
    <div className="min-h-dvh bg-slate-50 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(3.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/" className={BUTTON}>
          ← Resolutions
        </Link>
        <h1 className="mr-auto text-xl font-semibold text-slate-900">
          Fold Device Debugger
        </h1>
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter rows…"
          className="w-40 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-blue-400 focus:outline-none"
        />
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
        <button
          type="button"
          className={BUTTON}
          onClick={() => setSnap(snapshot())}
        >
          Refresh
        </button>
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
              text: buildReport(mainRef.current, "Fold support snapshot"),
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
        <Section
          title="Summary"
          head={["Item", "Value"]}
          filter={filter}
          wide
          rows={rowsOf({
            viewport: size,
            "segments (JS)": segments?.length,
            hinge:
              hinge && `${hinge.orientation}, ${hinge.width ?? hinge.height}px`,
            "device posture": snap.devicePosture,
            orientation: snap.viewport["screen.orientation.type"],
            browser: snap.userAgentData ?? snap.userAgent,
          })}
        />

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

        <Section
          title="Feature detection"
          head={["API", "Supported"]}
          filter={filter}
          nowrapKey={false}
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

        <Section
          title="Media queries (matchMedia)"
          head={["Query", "Known", "Matches"]}
          filter={filter}
          nowrapKey={false}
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

        <Section
          title="env() values"
          head={["env()", "px"]}
          filter={filter}
          rows={rowsOf(snap.env)}
        >
          <Hint>
            — = not parsed or not defined (fallback used). Segment vars are
            usually defined only while spanning.
          </Hint>
        </Section>

        <Section
          title="Viewport & screen"
          filter={filter}
          rows={rowsOf(snap.viewport)}
        />

        <Section
          title="Viewport units → px"
          head={["Length", "px"]}
          filter={filter}
          rows={rowsOf(snap.units)}
        />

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
          <div className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 font-mono text-xs whitespace-nowrap text-white">
            {size} · {segments?.length ?? "n/a"} seg ·{" "}
            {snap.devicePosture ?? "no posture"}
          </div>
        </div>
      )}
      <Toaster position="top-center" />
    </div>
  );
}
