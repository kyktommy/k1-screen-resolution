// Non-standard / experimental APIs probed by the fold debugger.
declare global {
  interface Window {
    viewport?: { segments?: DOMRect[] | null };
    getWindowSegments?: () => DOMRect[];
  }
  interface VisualViewport {
    segments?: DOMRect[];
  }
  interface Navigator {
    devicePosture?: EventTarget & { type: string };
    userAgentData?: {
      brands: { brand: string; version: string }[];
      platform: string;
    };
  }
  interface Screen {
    isExtended?: boolean;
  }
}

export type Rect = Record<
  "x" | "y" | "width" | "height" | "top" | "right" | "bottom" | "left",
  number
>;
export type Hinge = {
  orientation: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
};
export type LogEntry = {
  id: number;
  t: string;
  at: string;
  type: string;
  detail: string;
};

export const round = (n: number) =>
  Number.isInteger(n) ? n : Math.round(n * 100) / 100;

/* ---------- probes ---------- */

// Measure a CSS length expression via computed margin-left. null = browser rejected the syntax or fallback used.
const FALLBACK = "-12345px";
let probeEl: HTMLDivElement | null = null;

export function probeLength(expr: string) {
  if (!probeEl) {
    probeEl = document.createElement("div");
    probeEl.style.cssText =
      "position:absolute;visibility:hidden;width:0;height:0;pointer-events:none";
    document.body.append(probeEl);
  }
  probeEl.style.marginLeft = "";
  probeEl.style.marginLeft = expr;
  if (!probeEl.style.marginLeft) return null; // syntax not parsed
  const v = getComputedStyle(probeEl).marginLeft;
  return v === FALLBACK ? null : round(Number.parseFloat(v));
}
const probeEnv = (name: string) => probeLength(`env(${name}, ${FALLBACK})`);

// A media feature is "known" if either the query or its negation matches (unknown features match neither).
export const mqKnown = (q: string) =>
  matchMedia(q).matches || matchMedia(`not all and ${q}`).matches;

/* ---------- definitions ---------- */

export const FEATURES: [name: string, test: () => boolean, note: string][] = [
  [
    "window.viewport",
    () => "viewport" in window,
    "Viewport Segments API (Chrome 138+)",
  ],
  [
    "window.viewport.segments",
    () => Array.isArray(window.viewport?.segments),
    "",
  ],
  [
    "navigator.devicePosture",
    () => "devicePosture" in navigator,
    "Device Posture API (Chrome 132+)",
  ],
  [
    "@media (horizontal-viewport-segments)",
    () => mqKnown("(horizontal-viewport-segments)"),
    "",
  ],
  [
    "@media (vertical-viewport-segments)",
    () => mqKnown("(vertical-viewport-segments)"),
    "",
  ],
  ["@media (device-posture)", () => mqKnown("(device-posture)"), ""],
  [
    "env(viewport-segment-width 0 0) defined",
    () => probeEnv("viewport-segment-width 0 0") !== null,
    "usually defined only while spanning 2+ segments",
  ],
  [
    "visualViewport.segments",
    () => !!window.visualViewport && "segments" in window.visualViewport,
    "legacy: 2024 origin trial",
  ],
  [
    "window.getWindowSegments()",
    () => typeof window.getWindowSegments === "function",
    "legacy: Edge / Surface Duo",
  ],
  [
    "@media (spanning)",
    () => mqKnown("(spanning)"),
    "legacy: Edge / Surface Duo",
  ],
  [
    "screen.fold",
    () => "fold" in screen,
    "Screen Fold API proposal (never shipped)",
  ],
  ["window.visualViewport", () => "visualViewport" in window, ""],
  ["ResizeObserver", () => "ResizeObserver" in window, ""],
  ["screen.orientation", () => !!screen.orientation, ""],
  [
    "navigator.virtualKeyboard",
    () => "virtualKeyboard" in navigator,
    "Chromium only",
  ],
  ["CSS dvh/svh/lvh", () => CSS.supports("height", "1dvh"), ""],
  [
    "CSS container queries",
    () => CSS.supports("container-type", "inline-size"),
    "",
  ],
  [
    "isSecureContext",
    () => window.isSecureContext,
    "clipboard needs HTTPS / localhost",
  ],
];

export const MEDIA_QUERIES = [
  "(horizontal-viewport-segments: 1)",
  "(horizontal-viewport-segments: 2)",
  "(vertical-viewport-segments: 1)",
  "(vertical-viewport-segments: 2)",
  "(device-posture: continuous)",
  "(device-posture: folded)",
  "(spanning: none)",
  "(spanning: single-fold-vertical)",
  "(spanning: single-fold-horizontal)",
  "(orientation: portrait)",
  "(orientation: landscape)",
  "(pointer: coarse)",
  "(hover: hover)",
  "(display-mode: standalone)",
];

const SEG_INDEXES = [
  [0, 0],
  [1, 0],
  [0, 1],
];
const SEG_PROPS = ["width", "height", "top", "left", "bottom", "right"];
const SIDES = ["top", "right", "bottom", "left"];
const ENV_NAMES = [
  ...SEG_INDEXES.flatMap(([x, y]) =>
    SEG_PROPS.map((p) => `viewport-segment-${p} ${x} ${y}`),
  ),
  ...SIDES.map((s) => `safe-area-inset-${s}`),
  ...SIDES.map((s) => `safe-area-max-inset-${s}`),
  ...["top", "left", "width", "height"].map((s) => `keyboard-inset-${s}`),
];

const UNITS = [
  "100vw",
  "100vh",
  "100svw",
  "100svh",
  "100lvw",
  "100lvh",
  "100dvw",
  "100dvh",
];

/* ---------- snapshot ---------- */

function rectOf(r: DOMRect): Rect {
  return {
    x: round(r.x),
    y: round(r.y),
    width: round(r.width),
    height: round(r.height),
    top: round(r.top),
    right: round(r.right),
    bottom: round(r.bottom),
    left: round(r.left),
  };
}

function readSegments() {
  const segs =
    window.viewport?.segments ?? window.visualViewport?.segments ?? null;
  const legacy = window.getWindowSegments?.() ?? null;
  const list = segs ? Array.from(segs, rectOf) : null;
  let hinge: Hinge | null = null;
  if (list?.length === 2) {
    const [a, b] = list;
    hinge =
      b.left >= a.right
        ? {
            orientation: "vertical (side-by-side segments)",
            x: a.right,
            width: round(b.left - a.right),
          }
        : {
            orientation: "horizontal (stacked segments)",
            y: a.bottom,
            height: round(b.top - a.bottom),
          };
  }
  return {
    source: window.viewport?.segments
      ? "window.viewport.segments"
      : segs
        ? "visualViewport.segments (legacy)"
        : null,
    segments: list,
    hinge,
    legacyGetWindowSegments: legacy ? Array.from(legacy, rectOf) : null,
  };
}

export function readViewport(): Record<
  string,
  string | number | boolean | null
> {
  const vv = window.visualViewport;
  const so = screen.orientation;
  return {
    "window.innerWidth": innerWidth,
    "window.innerHeight": innerHeight,
    "window.outerWidth": outerWidth,
    "window.outerHeight": outerHeight,
    "documentElement.clientWidth": document.documentElement.clientWidth,
    "documentElement.clientHeight": document.documentElement.clientHeight,
    "visualViewport.width": vv ? round(vv.width) : null,
    "visualViewport.height": vv ? round(vv.height) : null,
    "visualViewport.scale": vv ? round(vv.scale) : null,
    "visualViewport.offsetLeft": vv ? round(vv.offsetLeft) : null,
    "visualViewport.offsetTop": vv ? round(vv.offsetTop) : null,
    "visualViewport.pageLeft": vv ? round(vv.pageLeft) : null,
    "visualViewport.pageTop": vv ? round(vv.pageTop) : null,
    "screen.width": screen.width,
    "screen.height": screen.height,
    "screen.availWidth": screen.availWidth,
    "screen.availHeight": screen.availHeight,
    "screen.isExtended": screen.isExtended ?? null,
    devicePixelRatio: round(devicePixelRatio),
    "screen.orientation.type": so?.type ?? null,
    "screen.orientation.angle": so?.angle ?? null,
    "window.orientation (legacy)":
      "orientation" in window ? window.orientation : null,
  };
}

export function snapshot() {
  return {
    time: new Date().toISOString(),
    userAgent: navigator.userAgent,
    userAgentData:
      navigator.userAgentData?.brands
        ?.map((b) => `${b.brand} ${b.version}`)
        .join(", ") ?? null,
    platform: navigator.userAgentData?.platform ?? navigator.platform,
    url: location.href,
    devicePosture: navigator.devicePosture?.type ?? null,
    segments: readSegments(),
    features: Object.fromEntries(
      FEATURES.map(([k, fn]) => {
        try {
          return [k, !!fn()];
        } catch {
          return [k, false];
        }
      }),
    ) as Record<string, boolean>,
    mediaQueries: Object.fromEntries(
      MEDIA_QUERIES.map((q) => [
        q,
        {
          known: mqKnown(q.replace(/:.*\)/, ")")),
          matches: matchMedia(q).matches,
        },
      ]),
    ),
    env: Object.fromEntries(ENV_NAMES.map((n) => [n, probeEnv(n)])),
    units: Object.fromEntries(UNITS.map((u) => [u, probeLength(u)])),
    viewport: readViewport(),
  };
}

export type Snapshot = ReturnType<typeof snapshot>;
