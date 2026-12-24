import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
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
} from "./components/debugUi";
import {
  BREAKPOINTS,
  MEDIA_ENUMS,
  type Table,
  activeBreakpoint,
  asyncInfo,
  convert,
  liveSnapshot,
  matchDevices,
  staticInfo,
} from "./lib/deviceSnapshot";
import { type LogEntry, round } from "./lib/foldSnapshot";
import type { Device } from "./types";

const LOG_MAX = 200;
const MATCH_MAX = 8;
const SAFE_AREA = "pointer-events-none fixed z-10 bg-red-500/25";

const supported = (obj: Record<string, boolean>) =>
  `${Object.values(obj).filter(Boolean).length} of ${Object.keys(obj).length}`;

type PointerInfo = Table | null;
const readPointer = (e: PointerEvent): Table => ({
  type: e.type,
  pointerType: e.pointerType,
  isPrimary: e.isPrimary,
  "client x, y": `${round(e.clientX)}, ${round(e.clientY)}`,
  "page x, y": `${round(e.pageX)}, ${round(e.pageY)}`,
  "screen x, y": `${round(e.screenX)}, ${round(e.screenY)}`,
  "contact w × h": `${round(e.width)} × ${round(e.height)}`,
  pressure: round(e.pressure),
  "tilt x, y": `${e.tiltX}, ${e.tiltY}`,
  buttons: e.buttons,
});

export function DeviceDebugPage() {
  const [info] = useState(staticInfo);
  const [live, setLive] = useState(liveSnapshot);
  const [extra, setExtra] = useState<Record<string, Table | null>>({});
  const [matches, setMatches] = useState<string[] | null>(null);
  const [pointer, setPointer] = useState<PointerInfo>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState("");
  const [expr, setExpr] = useState("calc(100vw - 2rem)");
  const [overlayOn, setOverlayOn] = useState(true);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    asyncInfo().then((result) => active && setExtra(result));
    fetch("/data/device-resolutions.json")
      .then((res) => res.json())
      .then((devices: Device[]) => active && setMatches(matchDevices(devices)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const t0 = performance.now();
    const ac = new AbortController();
    const opts = { signal: ac.signal };
    let rafId = 0;
    let pointerRaf = 0;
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
      rafId = requestAnimationFrame(() => setLive(liveSnapshot()));
    };
    const size = () =>
      `${innerWidth}×${innerHeight} @${round(devicePixelRatio)}x · ${activeBreakpoint()}`;

    let lastSize = size();
    addEventListener(
      "resize",
      () => {
        const next = size();
        addLog("window resize", `${lastSize} → ${next}`);
        lastSize = next;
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
    for (const [feature, values] of MEDIA_ENUMS) {
      for (const value of values) {
        matchMedia(`(${feature}: ${value})`).addEventListener(
          "change",
          (e) => e.matches && addLog("media change", `${feature}: ${value}`),
          opts,
        );
      }
    }
    for (const [name, rem] of BREAKPOINTS) {
      matchMedia(`(min-width: ${rem}rem)`).addEventListener(
        "change",
        (e) => addLog("breakpoint", `${name} ${e.matches ? "on" : "off"}`),
        opts,
      );
    }
    document.addEventListener(
      "visibilitychange",
      () => addLog("visibilitychange", document.visibilityState),
      opts,
    );
    document.addEventListener(
      "fullscreenchange",
      () => addLog("fullscreenchange", String(!!document.fullscreenElement)),
      opts,
    );
    for (const type of ["online", "offline", "languagechange"]) {
      addEventListener(type, () => addLog(type, navigator.language), opts);
    }

    const onPointer = (e: PointerEvent) => {
      cancelAnimationFrame(pointerRaf);
      pointerRaf = requestAnimationFrame(() => setPointer(readPointer(e)));
    };
    addEventListener("pointerdown", onPointer, opts);
    addEventListener("pointermove", onPointer, opts);

    addLog("load", lastSize);
    return () => {
      ac.abort();
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(pointerRaf);
    };
  }, []);

  const converted = useMemo(
    // `live` is a dependency on purpose: the result changes with the viewport.
    () => (live ? convert(expr) : null),
    [expr, live],
  );

  const fullJSON = () =>
    JSON.stringify(
      {
        ...info,
        ...liveSnapshot(),
        async: extra,
        datasetMatches: matches,
        log,
      },
      null,
      2,
    );

  const copyJSON = async () => {
    try {
      await navigator.clipboard.writeText(fullJSON());
      toast("Copied JSON");
    } catch {
      toast("Clipboard blocked (needs HTTPS). Use Download JSON instead.");
    }
  };

  const { viewport, display, media } = live;
  const size = `${viewport["window.innerWidth"]} × ${viewport["window.innerHeight"]} @${display.devicePixelRatio}x`;
  const matchText =
    matches === null
      ? "…"
      : matches.length === 0
        ? "no match in dataset"
        : `${matches.slice(0, MATCH_MAX).join(", ")}${
            matches.length > MATCH_MAX
              ? ` +${matches.length - MATCH_MAX} more`
              : ""
          }`;

  return (
    <div className="min-h-dvh bg-slate-50 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(3.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/" className={BUTTON}>
          ← Resolutions
        </Link>
        <h1 className="mr-auto text-xl font-semibold text-slate-900">
          Device Debugger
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
          onClick={() => setLive(liveSnapshot())}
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
              name: `device-debug-${stamp()}.json`,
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
              name: `device-report-${stamp()}.html`,
              type: "text/html",
              text: buildReport(mainRef.current, "Device debug snapshot"),
            })
          }
        >
          Download HTML report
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
            screen: `${viewport["screen.width"]} × ${viewport["screen.height"]} (${display["screen (device px)"]} device px)`,
            "Tailwind breakpoint": display["Tailwind breakpoint"],
            orientation: media.orientation,
            "pointer / hover": `${media.pointer} / ${media.hover}`,
            "color scheme": media["prefers-color-scheme"],
            "OS · browser": `${info.device["OS (guess)"]} · ${info.device["browser (guess)"]}`,
            "form factor": info.device["form factor (guess)"],
            "matching devices in dataset": matchText,
            GPU: info.gpu.renderer,
            "CSS features supported": supported(info.cssFeatures),
            "JS APIs supported": supported(
              Object.assign({}, ...Object.values(info.jsFeatures)),
            ),
          })}
        />

        <Card title="CSS length converter" liveOnly>
          <input
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            placeholder="e.g. 2.5rem, 50dvh, clamp(1rem, 5vw, 3rem)"
            className="mb-2 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm focus:border-blue-400 focus:outline-none"
          />
          {converted ? (
            <DataTable
              nowrapKey
              head={["Unit", "Value"]}
              rows={rowsOf(converted)}
            />
          ) : (
            <p className="text-xs text-red-700">
              Not a length this browser can parse.
            </p>
          )}
          <Hint>
            Any CSS length works, including <code>calc()</code>,{" "}
            <code>env()</code> and <code>clamp()</code>. Resolved live against
            this viewport; <code>em</code> uses the body font size.
          </Hint>
        </Card>

        <Section
          title="Viewport & screen"
          filter={filter}
          rows={rowsOf(viewport)}
        />
        <Section
          title="Display, breakpoints & color"
          filter={filter}
          rows={rowsOf(display)}
        />
        <Section
          title="Viewport units → px"
          head={["Length", "px"]}
          filter={filter}
          rows={rowsOf(live.viewportUnits)}
        >
          <Hint>
            <code>sv*</code> = toolbars shown, <code>lv*</code> = toolbars
            hidden, <code>dv*</code> = right now.
          </Hint>
        </Section>
        <Section
          title="CSS units → px"
          head={["Length", "px"]}
          filter={filter}
          rows={rowsOf({ ...live.units, ...live.containerUnits })}
        >
          <Hint>
            — = unit not supported. <code>cq*</code> has no container here, so
            it falls back to the small viewport.
          </Hint>
        </Section>
        <Section
          title="env() values"
          head={["env()", "px"]}
          filter={filter}
          rows={rowsOf(live.env)}
        >
          <Hint>
            — = not defined. Safe-area insets need{" "}
            <code>viewport-fit=cover</code>; red bars in the overlay show them.
          </Hint>
        </Section>
        <Section
          title="Media features"
          head={["Feature", "Matches"]}
          filter={filter}
          rows={rowsOf(media)}
        >
          <Hint>— = feature unknown to this browser.</Hint>
        </Section>
        <Section
          title="Text & scrollbars"
          filter={filter}
          rows={rowsOf(live.text)}
        />

        <Card title="Pointer (tap or move anywhere)" liveOnly>
          {pointer ? (
            <DataTable
              nowrapKey
              head={["Property", "Value"]}
              rows={rowsOf(pointer)}
            />
          ) : (
            <p className="text-xs text-slate-500">No pointer event yet.</p>
          )}
        </Card>

        <Section title="Device" filter={filter} rows={rowsOf(info.device)}>
          <Hint>
            Guesses come from the user agent, which browsers freeze or spoof
            (iPadOS reports as macOS).
          </Hint>
        </Section>
        <Section title="GPU (WebGL)" filter={filter} rows={rowsOf(info.gpu)} />
        {Object.entries(extra).map(([title, table]) => (
          <Section
            key={title}
            title={title}
            filter={filter}
            rows={rowsOf(table ?? { "not available": null })}
          />
        ))}
        <Section
          title="Media codecs (canPlayType)"
          head={["Codec", "Answer"]}
          filter={filter}
          rows={rowsOf(info.codecs)}
        />

        <Section
          title={`CSS features (${supported(info.cssFeatures)})`}
          head={["Feature", "Supported"]}
          filter={filter}
          rows={rowsOf(info.cssFeatures)}
        />
        {Object.entries(info.jsFeatures).map(([group, features]) => (
          <Section
            key={group}
            title={`JS: ${group} (${supported(features)})`}
            head={["API", "Supported"]}
            filter={filter}
            rows={rowsOf(features)}
          />
        ))}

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
      </main>

      {overlayOn && (
        <>
          <div
            className={`${SAFE_AREA} inset-x-0 top-0 h-[env(safe-area-inset-top)]`}
          />
          <div
            className={`${SAFE_AREA} inset-x-0 bottom-0 h-[env(safe-area-inset-bottom)]`}
          />
          <div
            className={`${SAFE_AREA} inset-y-0 left-0 w-[env(safe-area-inset-left)]`}
          />
          <div
            className={`${SAFE_AREA} inset-y-0 right-0 w-[env(safe-area-inset-right)]`}
          />
          <div className="pointer-events-none fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 font-mono text-xs whitespace-nowrap text-white">
            {size} · {display["Tailwind breakpoint"]} · {media.orientation}
          </div>
        </>
      )}
      <Toaster position="top-center" />
    </div>
  );
}
