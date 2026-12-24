import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { getDisplayName, parseWH } from "../lib/deviceUtils";
import type { Device } from "../types";

const HORIZONTAL_MARGIN = 96;
const VERTICAL_MARGIN = 280;

type Browser = "none" | "safari" | "chrome";
type BarKind = "status" | "url" | "toolbar" | "home";
type Bar = { kind: BarKind; h: number };

// Approximate browser UI heights in logical px (bars fully expanded).
const BROWSER_BARS: Record<
  Exclude<Browser, "none">,
  Record<"portrait" | "landscape", { top: Bar[]; bottom: Bar[] }>
> = {
  safari: {
    portrait: {
      top: [{ kind: "status", h: 47 }],
      bottom: [
        { kind: "url", h: 56 },
        { kind: "toolbar", h: 44 },
        { kind: "home", h: 34 },
      ],
    },
    landscape: {
      top: [{ kind: "url", h: 50 }],
      bottom: [{ kind: "home", h: 21 }],
    },
  },
  chrome: {
    portrait: {
      top: [
        { kind: "status", h: 48 },
        { kind: "url", h: 56 },
      ],
      bottom: [{ kind: "home", h: 24 }],
    },
    landscape: {
      top: [
        { kind: "status", h: 24 },
        { kind: "url", h: 56 },
      ],
      bottom: [],
    },
  },
};

const pillClass = (active: boolean) =>
  `flex h-6 items-center gap-1 rounded-full px-3 leading-none capitalize ${
    active ? "bg-white text-slate-900" : "text-white/70 hover:text-white"
  }`;

interface Props {
  device: Device;
  onClose: () => void;
}

function BrowserBar({
  bar,
  browser,
  url,
}: {
  bar: Bar;
  browser: Exclude<Browser, "none">;
  url: string | null;
}) {
  const safari = browser === "safari";
  const bg = safari ? "bg-slate-100" : "bg-white";
  const base = `flex shrink-0 items-center text-slate-700 ${bg}`;
  if (bar.kind === "status") {
    return (
      <div
        className={`${base} justify-between px-8 text-xs font-semibold`}
        style={{ height: bar.h }}
      >
        <span>9:41</span>
        <span className="h-2.5 w-6 rounded-sm border border-slate-500" />
      </div>
    );
  }
  if (bar.kind === "url") {
    return (
      <div className={`${base} gap-3 px-3`} style={{ height: bar.h }}>
        <div
          className={`min-w-0 flex-1 truncate px-4 py-2 text-sm ${
            safari
              ? "rounded-xl bg-white text-center shadow-sm"
              : "rounded-full bg-slate-100"
          }`}
        >
          {url && URL.canParse(url)
            ? new URL(url).host
            : "Search or enter website"}
        </div>
        {!safari && <span className="text-lg leading-none">⋮</span>}
      </div>
    );
  }
  if (bar.kind === "toolbar") {
    return (
      <div
        className={`${base} justify-around text-xl leading-none text-blue-500 [&>span]:flex [&>span]:size-6 [&>span]:items-center [&>span]:justify-center`}
        style={{ height: bar.h }}
      >
        <span>‹</span>
        <span>›</span>
        <span>⇧</span>
        <span>▭</span>
        <span>⧉</span>
      </div>
    );
  }
  return (
    <div className={`${base} justify-center`} style={{ height: bar.h }}>
      <span className="h-1 w-32 rounded-full bg-slate-800" />
    </div>
  );
}

function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function SimulationModal({ device, onClose }: Props) {
  const [viewport, setViewport] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });
  const [urlInput, setUrlInput] = useState("");
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [screenMode, setScreenMode] = useState<"main" | "cover">("main");
  const [landscape, setLandscape] = useState(false);
  const [browser, setBrowser] = useState<Browser>("none");

  useEffect(() => {
    const onResize = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hasCover = Boolean(device.coverDisplay?.logicalResolution);
  const portrait =
    screenMode === "cover" && device.coverDisplay?.logicalResolution
      ? parseWH(device.coverDisplay.logicalResolution)
      : parseWH(device.logicalResolution);
  const logical =
    portrait && landscape ? { w: portrait.h, h: portrait.w } : portrait;
  const bars =
    browser === "none"
      ? null
      : BROWSER_BARS[browser][landscape ? "landscape" : "portrait"];
  const barsHeight = bars
    ? [...bars.top, ...bars.bottom].reduce((sum, b) => sum + b.h, 0)
    : 0;

  const scale = useMemo(() => {
    if (!logical) return 1;
    const availableW = viewport.w - HORIZONTAL_MARGIN;
    const availableH = viewport.h - VERTICAL_MARGIN;
    return Math.min(1, availableW / logical.w, availableH / logical.h);
  }, [logical, viewport]);

  const handleLoad = (e: FormEvent) => {
    e.preventDefault();
    setLoadedUrl(normalizeUrl(urlInput));
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape key handled separately, click-outside is a mouse-only convenience
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950/70 p-6"
      onClick={onClose}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stops the overlay's close-on-click from firing when interacting with the panel */}
      <div
        className="flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {!logical ? (
          <div className="rounded-lg bg-white p-6 text-sm text-slate-600">
            No logical resolution available for {device.device}.
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-1 text-center text-white">
              <h2 className="text-base font-semibold">
                {getDisplayName(device)}
              </h2>
              <p className="text-xs text-white/70">
                {logical.w}×{logical.h}px logical &middot; scaled to{" "}
                {Math.round(scale * 100)}% to fit window
                {bars && (
                  <>
                    {" "}
                    &middot; page viewport {logical.w}×{logical.h - barsHeight}
                    px
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 text-xs">
              {hasCover && (
                <div className="flex gap-1 rounded-full bg-white/10 p-1">
                  {(["main", "cover"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setScreenMode(mode)}
                      className={pillClass(screenMode === mode)}
                    >
                      {mode} display
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-1 rounded-full bg-white/10 p-1">
                {(["none", "safari", "chrome"] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBrowser(b)}
                    className={pillClass(browser === b)}
                  >
                    {b === "none" ? "No browser" : b}
                  </button>
                ))}
              </div>
              <div className="flex rounded-full bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => setLandscape((v) => !v)}
                  className={pillClass(landscape)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 1 1-3-6.7" />
                    <path d="M21 3v6h-6" />
                  </svg>
                  Rotate
                </button>
              </div>
            </div>
            <form onSubmit={handleLoad} className="flex w-full max-w-sm gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Enter a URL to preview..."
                className="w-full rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-white/50 focus:border-white/50 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-white/90"
              >
                Load
              </button>
            </form>
            <div
              className="relative overflow-hidden rounded-[2rem] border-4 border-slate-700 bg-white shadow-2xl"
              style={{ width: logical.w * scale, height: logical.h * scale }}
            >
              <div
                className="flex flex-col bg-white"
                style={{
                  width: logical.w,
                  height: logical.h,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                {bars?.top.map((bar) => (
                  <BrowserBar
                    key={bar.kind}
                    bar={bar}
                    browser={browser as Exclude<Browser, "none">}
                    url={loadedUrl}
                  />
                ))}
                {loadedUrl ? (
                  <iframe
                    src={loadedUrl}
                    title={`${device.device} preview`}
                    className="min-h-0 w-full flex-1 border-0"
                  />
                ) : (
                  <div className="flex min-h-0 w-full flex-1 items-center justify-center bg-gradient-to-b from-slate-50 to-slate-200 text-slate-400">
                    <span className="text-sm">
                      {logical.w} &times; {logical.h - barsHeight}
                    </span>
                  </div>
                )}
                {bars?.bottom.map((bar) => (
                  <BrowserBar
                    key={bar.kind}
                    bar={bar}
                    browser={browser as Exclude<Browser, "none">}
                    url={loadedUrl}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-full bg-white/10 px-4 py-1.5 text-xs text-white hover:bg-white/20"
      >
        Close (Esc)
      </button>
    </div>
  );
}
