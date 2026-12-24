import type { Device } from "../types";
import { getDisplayName, parseWH } from "./deviceUtils";
import { mqKnown, probeLength, readViewport, round } from "./foldSnapshot";

export type Value = string | number | boolean | null;
export type Table = Record<string, Value>;
type Loose = Record<string, unknown>;

const nav = navigator as Navigator & Loose;
const win = window as unknown as Loose;

function attempt<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/* ---------- feature definitions ---------- */

type Feature = [name: string, test: () => unknown, note?: string];

const has =
  (key: string, obj: unknown = window) =>
  () =>
    obj != null && key in (obj as object);
const proto = (ctor: string) =>
  (win[ctor] as { prototype?: object })?.prototype;

export const JS_FEATURES: Record<string, Feature[]> = {
  "Layout & DOM": [
    ["ResizeObserver", has("ResizeObserver")],
    ["IntersectionObserver", has("IntersectionObserver")],
    ["window.visualViewport", has("visualViewport")],
    ["screen.orientation", () => !!screen.orientation],
    ["screen.orientation.lock()", has("lock", screen.orientation)],
    [
      "Fullscreen API",
      () => document.fullscreenEnabled ?? win.webkitFullscreenEnabled,
      "iPhone Safari: video only",
    ],
    ["View Transitions", has("startViewTransition", document)],
    ["Popover API", has("popover", proto("HTMLElement"))],
    ["<dialog>", has("HTMLDialogElement")],
    ["inert attribute", has("inert", proto("HTMLElement"))],
    ["Element.checkVisibility()", has("checkVisibility", proto("Element"))],
    ["scrollend event", has("onscrollend")],
    ["Web Animations API", has("animate", proto("Element"))],
    ["ScrollTimeline", has("ScrollTimeline")],
    ["CSS.registerProperty", has("registerProperty", CSS)],
    ["CSS Typed OM", has("CSSUnitValue")],
    ["Constructable stylesheets", has("adoptedStyleSheets", document)],
    ["Custom elements", has("customElements")],
    [
      "Declarative shadow DOM",
      has("shadowRootMode", proto("HTMLTemplateElement")),
    ],
    ["navigator.virtualKeyboard", has("virtualKeyboard", nav), "Chromium"],
    ["Window Management API", has("getScreenDetails")],
    ["Navigation API", has("navigation")],
    ["URLPattern", has("URLPattern")],
    ["scheduler.postTask", has("postTask", win.scheduler)],
    ["scheduler.yield", has("yield", win.scheduler)],
    ["requestIdleCallback", has("requestIdleCallback")],
    ["EyeDropper", has("EyeDropper")],
    [
      "Speculation rules",
      () => HTMLScriptElement.supports?.("speculationrules"),
    ],
    ["Import maps", () => HTMLScriptElement.supports?.("importmap")],
  ],
  "Input & sensors": [
    ["PointerEvent", has("PointerEvent")],
    ["TouchEvent", has("TouchEvent")],
    ["ontouchstart", has("ontouchstart")],
    ["getCoalescedEvents()", has("getCoalescedEvents", proto("PointerEvent"))],
    ["Pointer Lock", has("requestPointerLock", proto("Element"))],
    ["Gamepad", has("getGamepads", nav)],
    ["Keyboard API", has("keyboard", nav)],
    ["DeviceOrientationEvent", has("DeviceOrientationEvent")],
    ["DeviceMotionEvent", has("DeviceMotionEvent")],
    [
      "Motion requestPermission()",
      has("requestPermission", win.DeviceOrientationEvent),
      "iOS: needs a user gesture",
    ],
    ["Accelerometer", has("Accelerometer")],
    ["Gyroscope", has("Gyroscope")],
    ["AmbientLightSensor", has("AmbientLightSensor")],
    ["Geolocation", has("geolocation", nav)],
    ["Vibration", has("vibrate", nav)],
    ["Screen Wake Lock", has("wakeLock", nav)],
    ["Idle Detection", has("IdleDetector")],
    ["Web NFC", has("NDEFReader")],
    ["Web Bluetooth", has("bluetooth", nav)],
    ["WebUSB", has("usb", nav)],
    ["Web Serial", has("serial", nav)],
    ["WebHID", has("hid", nav)],
    ["Web MIDI", has("requestMIDIAccess", nav)],
    ["Contact Picker", has("contacts", nav)],
    ["Speech synthesis", has("speechSynthesis")],
    [
      "Speech recognition",
      () => "SpeechRecognition" in win || "webkitSpeechRecognition" in win,
    ],
  ],
  "Platform & PWA": [
    ["isSecureContext", () => isSecureContext, "many APIs need HTTPS"],
    ["Service Worker", has("serviceWorker", nav)],
    ["Push API", has("PushManager")],
    ["Notification", has("Notification")],
    ["Background Sync", has("SyncManager")],
    ["Periodic Background Sync", has("PeriodicSyncManager")],
    ["beforeinstallprompt", has("onbeforeinstallprompt")],
    ["getInstalledRelatedApps", has("getInstalledRelatedApps", nav)],
    ["App badging", has("setAppBadge", nav)],
    ["Web Share", has("share", nav)],
    ["Web Share: canShare", has("canShare", nav)],
    ["Async clipboard", has("clipboard", nav)],
    ["clipboard.read()", has("read", nav.clipboard)],
    ["Permissions API", has("permissions", nav)],
    ["WebAuthn", has("PublicKeyCredential")],
    ["Credential Management", has("credentials", nav)],
    ["Payment Request", has("PaymentRequest")],
    ["Battery Status", has("getBattery", nav)],
    ["Network Information", has("connection", nav)],
    ["UA client hints", has("userAgentData", nav)],
    ["navigator.deviceMemory", has("deviceMemory", nav)],
  ],
  "Storage & network": [
    ["localStorage", () => !!localStorage, "throws when blocked"],
    ["sessionStorage", () => !!sessionStorage],
    ["IndexedDB", has("indexedDB")],
    ["Cache API", has("caches")],
    ["Cookie Store", has("cookieStore")],
    ["StorageManager.estimate", has("estimate", nav.storage)],
    ["Origin private file system", has("getDirectory", nav.storage)],
    ["File System Access (pickers)", has("showOpenFilePicker")],
    ["Web Locks", has("locks", nav)],
    ["BroadcastChannel", has("BroadcastChannel")],
    ["Worker", has("Worker")],
    ["SharedWorker", has("SharedWorker")],
    ["SharedArrayBuffer", has("SharedArrayBuffer"), "needs COOP + COEP"],
    ["crossOriginIsolated", () => crossOriginIsolated],
    ["WebAssembly", has("WebAssembly")],
    ["WebSocket", has("WebSocket")],
    ["WebTransport", has("WebTransport")],
    ["WebRTC", has("RTCPeerConnection")],
    ["EventSource", has("EventSource")],
    ["Streams (ReadableStream)", has("ReadableStream")],
    ["CompressionStream", has("CompressionStream")],
    ["sendBeacon", has("sendBeacon", nav)],
    ["fetchLater", has("fetchLater")],
    ["AbortSignal.timeout", has("timeout", AbortSignal)],
  ],
  "Graphics & media": [
    ["OffscreenCanvas", has("OffscreenCanvas")],
    ["WebGL", has("WebGLRenderingContext")],
    ["WebGL 2", has("WebGL2RenderingContext")],
    ["WebGPU", has("gpu", nav)],
    ["WebXR", has("xr", nav)],
    ["createImageBitmap", has("createImageBitmap")],
    ["ImageDecoder (WebCodecs)", has("ImageDecoder")],
    ["VideoEncoder (WebCodecs)", has("VideoEncoder")],
    ["MediaRecorder", has("MediaRecorder")],
    ["Media Source Extensions", has("MediaSource")],
    ["ManagedMediaSource", has("ManagedMediaSource"), "iPhone MSE"],
    ["Encrypted Media (EME)", has("requestMediaKeySystemAccess", nav)],
    ["Media Capabilities", has("mediaCapabilities", nav)],
    ["Media Session", has("mediaSession", nav)],
    ["getUserMedia", has("getUserMedia", nav.mediaDevices)],
    ["getDisplayMedia", has("getDisplayMedia", nav.mediaDevices)],
    ["Picture-in-Picture", () => document.pictureInPictureEnabled],
    ["Document Picture-in-Picture", has("documentPictureInPicture")],
    ["Web Audio", () => "AudioContext" in win || "webkitAudioContext" in win],
    ["AudioWorklet", has("AudioWorklet")],
    [
      "requestVideoFrameCallback",
      has("requestVideoFrameCallback", proto("HTMLVideoElement")),
    ],
  ],
  "JavaScript language": [
    ["BigInt", has("BigInt")],
    ["structuredClone", has("structuredClone")],
    ["WeakRef", has("WeakRef")],
    ["Array.prototype.at", has("at", Array.prototype)],
    ["Array.prototype.findLast", has("findLast", Array.prototype)],
    ["Array.prototype.toSorted", has("toSorted", Array.prototype)],
    ["Array.fromAsync", has("fromAsync", Array)],
    ["Object.groupBy", has("groupBy", Object)],
    ["Promise.withResolvers", has("withResolvers", Promise)],
    ["Promise.try", has("try", Promise)],
    ["Set.prototype.union", has("union", Set.prototype)],
    ["Iterator helpers", has("map", proto("Iterator"))],
    ["String.prototype.isWellFormed", has("isWellFormed", String.prototype)],
    ["RegExp v flag", has("unicodeSets", RegExp.prototype)],
    ["RegExp.escape", has("escape", RegExp)],
    ["Uint8Array.fromBase64", has("fromBase64", Uint8Array)],
    ["Float16Array", has("Float16Array")],
    ["Math.sumPrecise", has("sumPrecise", Math)],
    ["Symbol.dispose (using)", has("dispose", Symbol)],
    ["Atomics.waitAsync", has("waitAsync", win.Atomics)],
    ["Temporal", has("Temporal")],
    ["Intl.Segmenter", has("Segmenter", Intl)],
    ["Intl.DurationFormat", has("DurationFormat", Intl)],
    ["Intl.supportedValuesOf", has("supportedValuesOf", Intl)],
  ],
};

// string = CSS.supports() condition.
export const CSS_FEATURES: [name: string, test: string | (() => unknown)][] = [
  ["Grid", "(display: grid)"],
  ["Subgrid", "(grid-template-columns: subgrid)"],
  ["Masonry / grid-lanes", "(display: grid-lanes) or (display: masonry)"],
  ["Container queries (size)", "(container-type: inline-size)"],
  ["Scroll-state queries", "(container-type: scroll-state)"],
  ["Media query range syntax", () => matchMedia("(width >= 0px)").matches],
  ["Nesting", "selector(&)"],
  [":has()", "selector(:has(*))"],
  [":focus-visible", "selector(:focus-visible)"],
  [":user-invalid", "selector(:user-invalid)"],
  ["Cascade layers (@layer)", has("CSSLayerBlockRule")],
  ["@scope", has("CSSScopeRule")],
  ["@property", has("CSSPropertyRule")],
  ["@starting-style", has("CSSStartingStyleRule")],
  ["Discrete transitions", "(transition-behavior: allow-discrete)"],
  ["Dynamic viewport units (dvh)", "(height: 1dvh)"],
  ["env()", "(padding: env(safe-area-inset-top))"],
  ["min() / max() / clamp()", "(width: clamp(1px, 2px, 3px))"],
  ["round()", "(width: round(1.5px, 1px))"],
  ["Trig functions (sin)", "(width: calc(sin(1) * 1px))"],
  ["calc-size()", "(width: calc-size(auto, size))"],
  ["interpolate-size", "(interpolate-size: allow-keywords)"],
  ["sibling-index()", "(width: calc(sibling-index() * 1px))"],
  ["aspect-ratio", "(aspect-ratio: 1)"],
  ["Logical properties", "(margin-inline: 1px)"],
  ["inset", "(inset: 0)"],
  ["position: sticky", "(position: sticky)"],
  ["Anchor positioning", "(anchor-name: --a)"],
  ["Individual transforms", "(translate: 1px)"],
  ["overflow: clip", "(overflow: clip)"],
  ["overscroll-behavior", "(overscroll-behavior: contain)"],
  ["Scroll snap", "(scroll-snap-type: x mandatory)"],
  ["scrollbar-gutter", "(scrollbar-gutter: stable)"],
  ["scrollbar-width", "(scrollbar-width: thin)"],
  ["scrollbar-color", "(scrollbar-color: red blue)"],
  ["Scroll-driven animations", "(animation-timeline: scroll())"],
  ["view-transition-name", "(view-transition-name: a)"],
  ["touch-action", "(touch-action: manipulation)"],
  ["-webkit-touch-callout", "(-webkit-touch-callout: none)"],
  ["user-select", "(user-select: none) or (-webkit-user-select: none)"],
  ["content-visibility", "(content-visibility: auto)"],
  ["color-scheme", "(color-scheme: dark)"],
  ["accent-color", "(accent-color: red)"],
  ["color-mix()", "(color: color-mix(in srgb, red, blue))"],
  ["oklch()", "(color: oklch(0.5 0.2 240))"],
  ["Relative color syntax", "(color: rgb(from red r g b))"],
  ["light-dark()", "(color: light-dark(#000, #fff))"],
  ["color(display-p3)", "(color: color(display-p3 1 0 0))"],
  [
    "backdrop-filter",
    "(backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))",
  ],
  ["mask-image", "(mask-image: none)"],
  ["clip-path: path()", '(clip-path: path("M0 0"))'],
  ["corner-shape", "(corner-shape: squircle)"],
  ["text-wrap: balance", "(text-wrap: balance)"],
  ["text-wrap: pretty", "(text-wrap: pretty)"],
  ["text-box-trim", "(text-box-trim: trim-both)"],
  ["line-clamp", "(line-clamp: 2) or (-webkit-line-clamp: 2)"],
  ["hyphens: auto", "(hyphens: auto) or (-webkit-hyphens: auto)"],
  ["Variable fonts", '(font-variation-settings: "wght" 400)'],
  [
    "text-size-adjust",
    "(text-size-adjust: none) or (-webkit-text-size-adjust: none)",
  ],
  ["field-sizing", "(field-sizing: content)"],
  ["appearance: base-select", "(appearance: base-select)"],
  ["zoom", "(zoom: 1)"],
];

// Media features with keyword values; every matching value is reported.
export const MEDIA_ENUMS: [feature: string, values: string[]][] = [
  ["orientation", ["portrait", "landscape"]],
  ["pointer", ["none", "coarse", "fine"]],
  ["any-pointer", ["none", "coarse", "fine"]],
  ["hover", ["none", "hover"]],
  ["any-hover", ["none", "hover"]],
  ["prefers-color-scheme", ["light", "dark"]],
  ["prefers-reduced-motion", ["no-preference", "reduce"]],
  ["prefers-reduced-transparency", ["no-preference", "reduce"]],
  ["prefers-reduced-data", ["no-preference", "reduce"]],
  ["prefers-contrast", ["no-preference", "more", "less", "custom"]],
  ["forced-colors", ["none", "active"]],
  ["inverted-colors", ["none", "inverted"]],
  ["color-gamut", ["srgb", "p3", "rec2020"]],
  ["dynamic-range", ["standard", "high"]],
  ["video-dynamic-range", ["standard", "high"]],
  [
    "display-mode",
    [
      "browser",
      "minimal-ui",
      "standalone",
      "fullscreen",
      "window-controls-overlay",
      "picture-in-picture",
    ],
  ],
  ["update", ["none", "slow", "fast"]],
  ["overflow-block", ["none", "scroll", "paged"]],
  ["overflow-inline", ["none", "scroll"]],
  ["scripting", ["none", "initial-only", "enabled"]],
  ["device-posture", ["continuous", "folded"]],
];

// Tailwind v4 defaults, in rem.
export const BREAKPOINTS: [name: string, rem: number][] = [
  ["sm", 40],
  ["md", 48],
  ["lg", 64],
  ["xl", 80],
  ["2xl", 96],
];

// Values are probed on a child of <body>, so em-based units reflect the body font.
const UNITS = [
  ...["px", "in", "cm", "mm", "Q", "pt", "pc"],
  ...["rem", "em", "ex", "rex", "ch", "rch", "cap", "rcap", "ic", "ric"],
  ...["lh", "rlh"],
].map((u) => `1${u}`);
const VIEWPORT_UNITS = ["v", "sv", "lv", "dv"].flatMap((p) =>
  ["w", "h", "i", "b", "min", "max"].map((s) => `100${p}${s}`),
);
const CONTAINER_UNITS = ["cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax"].map(
  (u) => `100${u}`,
);
// Target units for the converter.
export const CONVERT_UNITS = [
  "rem",
  "em",
  "vw",
  "vh",
  "dvh",
  "svh",
  "lvh",
  "pt",
  "in",
  "cm",
  "mm",
];

const SIDES = ["top", "right", "bottom", "left"];
const ENV_NAMES = [
  ...SIDES.map((s) => `safe-area-inset-${s}`),
  ...SIDES.map((s) => `safe-area-max-inset-${s}`),
  ...["top", "right", "bottom", "left", "width", "height"].map(
    (s) => `keyboard-inset-${s}`,
  ),
  ...["x", "y", "width", "height"].map((s) => `titlebar-area-${s}`),
];

const CODECS: [name: string, type: string][] = [
  ["H.264", 'video/mp4; codecs="avc1.42E01E"'],
  ["HEVC (H.265)", 'video/mp4; codecs="hvc1.1.6.L93.B0"'],
  ["VP9", 'video/webm; codecs="vp09.00.10.08"'],
  ["AV1", 'video/mp4; codecs="av01.0.05M.08"'],
  ["HLS (native)", "application/vnd.apple.mpegurl"],
  ["AAC", 'audio/mp4; codecs="mp4a.40.2"'],
  ["Opus", 'audio/webm; codecs="opus"'],
  ["MP3", "audio/mpeg"],
  ["FLAC", "audio/flac"],
];

/* ---------- static info (computed once) ---------- */

const runFeatures = (list: Feature[]): Record<string, boolean> =>
  Object.fromEntries(list.map(([k, fn]) => [k, !!attempt(fn)]));

// Best-effort only: user agents are routinely frozen or spoofed (iPadOS reports as macOS).
function guessUA(ua: string) {
  const pick = (re: RegExp) => ua.match(re)?.[1]?.replace(/_/g, ".") ?? "";
  const iPadDesktop = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const os = /iPhone|iPod/.test(ua)
    ? `iOS ${pick(/OS ([\d_]+)/)}`
    : /iPad/.test(ua) || iPadDesktop
      ? `iPadOS ${pick(/(?:OS|Version\/) ?([\d_.]+)/)}`
      : /Android/.test(ua)
        ? `Android ${pick(/Android ([\d.]+)/)}`
        : /CrOS/.test(ua)
          ? "ChromeOS"
          : /Windows/.test(ua)
            ? "Windows"
            : /Mac OS X/.test(ua)
              ? `macOS ${pick(/Mac OS X ([\d_.]+)/)}`
              : /Linux/.test(ua)
                ? "Linux"
                : "unknown";
  const browsers: [string, RegExp][] = [
    ["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Opera", /OPR\/([\d.]+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
  ];
  const found = browsers.find(([, re]) => re.test(ua));
  const inApp: [string, RegExp][] = [
    ["Facebook", /FBAN|FBAV/],
    ["Instagram", /Instagram/],
    ["LINE", /\bLine\//],
    ["WeChat", /MicroMessenger/],
    ["TikTok", /musical_ly|BytedanceWebview|TikTok/],
    ["Telegram", /Telegram/],
    ["Android WebView", /; wv\)/],
    ["iOS WebView", /(iPhone|iPad).*AppleWebKit(?!.*Safari)/],
  ];
  return {
    os: os.trim(),
    browser: found ? `${found[0]} ${pick(found[1])}` : "unknown",
    inAppBrowser: inApp.find(([, re]) => re.test(ua))?.[0] ?? null,
  };
}

function readGpu(): Table {
  const canvas = document.createElement("canvas");
  const gl = (canvas.getContext("webgl2") ??
    canvas.getContext("webgl")) as WebGLRenderingContext | null;
  if (!gl) return { WebGL: null };
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const info = {
    vendor: gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
    renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    "shading language": gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    MAX_TEXTURE_SIZE: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    MAX_RENDERBUFFER_SIZE: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    MAX_VIEWPORT_DIMS: Array.from(
      gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array,
    ).join(" × "),
    extensions: gl.getSupportedExtensions()?.length ?? 0,
  };
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return info;
}

function readDevice(): Table {
  const uad = nav.userAgentData as Loose | undefined;
  const conn = nav.connection as Loose | undefined;
  const intl = Intl.DateTimeFormat().resolvedOptions();
  const lo = Math.min(screen.width, screen.height);
  const guess = guessUA(navigator.userAgent);
  const str = (v: unknown) => (v == null ? null : (v as Value));
  return {
    "OS (guess)": guess.os,
    "browser (guess)": guess.browser,
    "in-app browser (guess)": guess.inAppBrowser,
    // Android's tablet threshold: smallest width ≥ 600dp.
    "form factor (guess)": matchMedia("(pointer: fine)").matches
      ? "desktop / laptop"
      : lo >= 600
        ? "tablet"
        : "phone",
    userAgent: navigator.userAgent,
    "userAgentData.brands":
      navigator.userAgentData?.brands
        ?.map((b) => `${b.brand} ${b.version}`)
        .join(", ") ?? null,
    "userAgentData.mobile": str(uad?.mobile),
    "userAgentData.platform": str(uad?.platform),
    "navigator.platform": navigator.platform,
    "navigator.vendor": navigator.vendor,
    "navigator.standalone (iOS)": str(nav.standalone),
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    "deviceMemory (GB)": str(nav.deviceMemory),
    maxTouchPoints: navigator.maxTouchPoints,
    language: navigator.language,
    languages: navigator.languages?.join(", ") ?? null,
    timeZone: intl.timeZone,
    "UTC offset (min)": -new Date().getTimezoneOffset(),
    locale: intl.locale,
    calendar: intl.calendar,
    numberingSystem: intl.numberingSystem,
    cookieEnabled: navigator.cookieEnabled,
    onLine: navigator.onLine,
    pdfViewerEnabled: str(nav.pdfViewerEnabled),
    webdriver: str(nav.webdriver),
    globalPrivacyControl: str(nav.globalPrivacyControl),
    "connection.effectiveType": str(conn?.effectiveType),
    "connection.type": str(conn?.type),
    "connection.downlink (Mbps)": str(conn?.downlink),
    "connection.rtt (ms)": str(conn?.rtt),
    "connection.saveData": str(conn?.saveData),
    "history.length": history.length,
    referrer: document.referrer || null,
  };
}

export function staticInfo() {
  const video = document.createElement("video");
  return {
    userAgent: navigator.userAgent,
    device: readDevice(),
    gpu: attempt(readGpu) ?? { WebGL: null },
    codecs: Object.fromEntries(
      CODECS.map(([k, type]) => [k, video.canPlayType(type) || "no"]),
    ) as Table,
    cssFeatures: runFeatures(
      CSS_FEATURES.map(([k, test]) => [
        k,
        typeof test === "string" ? () => CSS.supports(test) : test,
      ]),
    ),
    jsFeatures: Object.fromEntries(
      Object.entries(JS_FEATURES).map(([group, list]) => [
        group,
        runFeatures(list),
      ]),
    ),
  };
}

/* ---------- live snapshot (recomputed on every viewport / media change) ---------- */

const probeAll = (exprs: string[]) =>
  Object.fromEntries(exprs.map((e) => [e, probeLength(e)]));

function readMedia(): Table {
  return Object.fromEntries(
    MEDIA_ENUMS.map(([feature, values]) => [
      feature,
      mqKnown(`(${feature})`)
        ? values
            .filter((v) => matchMedia(`(${feature}: ${v})`).matches)
            .join(", ") || "no match"
        : null,
    ]),
  );
}

export function activeBreakpoint() {
  return (
    BREAKPOINTS.findLast(
      ([, rem]) => matchMedia(`(min-width: ${rem}rem)`).matches,
    )?.[0] ?? "base (< sm)"
  );
}

// Largest N for which (min-<feature>: N) still matches.
function maxMatch(feature: string, limit: number) {
  let n = 0;
  while (n < limit && matchMedia(`(min-${feature}: ${n + 1})`).matches) n++;
  return n;
}

function readDisplay(): Table {
  const dpr = devicePixelRatio;
  return {
    "Tailwind breakpoint": activeBreakpoint(),
    ...Object.fromEntries(
      BREAKPOINTS.map(([name, rem]) => [
        `${name} (min-width: ${rem}rem)`,
        matchMedia(`(min-width: ${rem}rem)`).matches,
      ]),
    ),
    devicePixelRatio: round(dpr),
    "resolution (dpi)": round(dpr * 96),
    "screen (device px)": `${Math.round(screen.width * dpr)} × ${Math.round(screen.height * dpr)}`,
    "viewport (device px)": `${Math.round(innerWidth * dpr)} × ${Math.round(innerHeight * dpr)}`,
    "viewport aspect ratio": round(innerWidth / innerHeight),
    "screen.colorDepth": screen.colorDepth,
    "screen.pixelDepth": screen.pixelDepth,
    "color (bits per channel)": maxMatch("color", 16),
    "monochrome (bits)": maxMatch("monochrome", 16),
  };
}

let scrollProbe: HTMLDivElement | null = null;
function readText(): Table {
  if (!scrollProbe) {
    scrollProbe = document.createElement("div");
    scrollProbe.style.cssText =
      "position:absolute;visibility:hidden;top:-999px;width:100px;height:100px;overflow:scroll;font-size:medium";
    document.body.append(scrollProbe);
  }
  const html = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  return {
    "html font-size": html.fontSize,
    "default font-size (medium)": getComputedStyle(scrollProbe).fontSize,
    "body font-size": body.fontSize,
    "body line-height": body.lineHeight,
    "body font-family": body.fontFamily,
    "text-size-adjust":
      html.getPropertyValue("text-size-adjust") ||
      html.getPropertyValue("-webkit-text-size-adjust") ||
      null,
    "document.fonts loaded": document.fonts
      ? `${Array.from(document.fonts).filter((f) => f.status === "loaded").length} of ${document.fonts.size}`
      : null,
    "classic scrollbar width":
      scrollProbe.offsetWidth - scrollProbe.clientWidth,
    "page scrollbar width": innerWidth - document.documentElement.clientWidth,
  };
}

export function liveSnapshot() {
  const doc = document.documentElement;
  return {
    time: new Date().toISOString(),
    url: location.href,
    viewport: {
      ...readViewport(),
      "meta viewport":
        document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
          ?.content ?? null,
      "window.scrollX": round(scrollX),
      "window.scrollY": round(scrollY),
      "documentElement.scrollWidth": doc.scrollWidth,
      "documentElement.scrollHeight": doc.scrollHeight,
      "window.screenX": screenX,
      "window.screenY": screenY,
      "outerWidth / innerWidth": round(outerWidth / innerWidth),
    } as Table,
    display: readDisplay(),
    media: readMedia(),
    units: probeAll(UNITS),
    viewportUnits: probeAll(VIEWPORT_UNITS),
    containerUnits: probeAll(CONTAINER_UNITS),
    env: Object.fromEntries(
      ENV_NAMES.map((n) => [n, probeLength(`env(${n}, -12345px)`)]),
    ),
    text: readText(),
  };
}

// Any CSS length expression → px, plus the same length in other units.
export function convert(expr: string) {
  const px = expr.trim() ? probeLength(expr) : null;
  if (px === null) return null;
  const rows: Table = {
    px,
    "device px (× dpr)": round(px * devicePixelRatio),
  };
  for (const unit of CONVERT_UNITS) {
    // probe a large multiple: probeLength() keeps only 2 decimals
    const per10k = probeLength(`10000${unit}`);
    rows[unit] = per10k ? Math.round((px / per10k) * 1e6) / 1e2 : null;
  }
  return rows;
}

/* ---------- async info ---------- */

const mb = (bytes: unknown) =>
  typeof bytes === "number" ? `${Math.round(bytes / 1048576)} MB` : null;

const PERMISSIONS = [
  "geolocation",
  "notifications",
  "camera",
  "microphone",
  "clipboard-read",
  "clipboard-write",
  "persistent-storage",
  "screen-wake-lock",
  "accelerometer",
  "gyroscope",
  "midi",
  "local-fonts",
  "window-management",
];

const IMAGES = {
  WebP: "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
  AVIF: "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=",
};

const decodes = (src: string) =>
  new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width > 0);
    img.onerror = () => resolve(false);
    img.src = src;
  });

// Median frame gap over ~40 frames. Stays pending in a background tab, so the caller times out.
const refreshRate = () =>
  new Promise<number>((resolve) => {
    const gaps: number[] = [];
    let last = 0;
    const tick = (t: number) => {
      if (last) gaps.push(t - last);
      last = t;
      if (gaps.length < 40) return requestAnimationFrame(tick);
      resolve(Math.round(1000 / gaps.sort((a, b) => a - b)[20]));
    };
    requestAnimationFrame(tick);
  });

const ASYNC_TASKS: Record<string, () => Promise<Table>> = {
  "UA client hints (high entropy)": async () => {
    const uad = nav.userAgentData as unknown as {
      getHighEntropyValues(hints: string[]): Promise<Loose>;
    };
    const { brands, ...hints } = await uad.getHighEntropyValues([
      "architecture",
      "bitness",
      "formFactors",
      "fullVersionList",
      "model",
      "platformVersion",
      "wow64",
    ]);
    return Object.fromEntries(
      Object.entries(hints).map(([k, v]) => [
        k,
        k === "fullVersionList"
          ? (v as { brand: string; version: string }[])
              .map((b) => `${b.brand} ${b.version}`)
              .join(", ")
          : Array.isArray(v)
            ? v.join(", ")
            : (v as Value) || null,
      ]),
    );
  },
  "Refresh rate": async () => ({ "measured (Hz)": await refreshRate() }),
  Battery: async () => {
    const b = await (nav.getBattery as () => Promise<Loose>)();
    return {
      "level (%)": Math.round((b.level as number) * 100),
      charging: b.charging as boolean,
      "chargingTime (s)": String(b.chargingTime),
      "dischargingTime (s)": String(b.dischargingTime),
    };
  },
  Storage: async () => {
    const { quota, usage } = await navigator.storage.estimate();
    return {
      quota: mb(quota),
      usage: mb(usage),
      persisted: await navigator.storage.persisted(),
    };
  },
  "WebGPU adapter": async () => {
    const gpu = nav.gpu as {
      requestAdapter(): Promise<{ info?: Loose } | null>;
      getPreferredCanvasFormat(): string;
    };
    const info = (await gpu.requestAdapter())?.info;
    if (!info) throw new Error("no adapter");
    return {
      vendor: (info.vendor as string) || null,
      architecture: (info.architecture as string) || null,
      device: (info.device as string) || null,
      description: (info.description as string) || null,
      "preferred canvas format": gpu.getPreferredCanvasFormat(),
    };
  },
  "Media devices": async () => {
    const counts: Table = { audioinput: 0, audiooutput: 0, videoinput: 0 };
    for (const d of await navigator.mediaDevices.enumerateDevices()) {
      counts[d.kind] = (counts[d.kind] as number) + 1;
    }
    return counts;
  },
  "Image formats": async () =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(IMAGES).map(
          async ([k, src]) => [k, await decodes(src)] as const,
        ),
      ),
    ),
  Permissions: async () =>
    Object.fromEntries(
      await Promise.all(
        PERMISSIONS.map(async (name) => [
          name,
          await navigator.permissions
            .query({ name: name as PermissionName })
            .then(
              (s) => s.state,
              () => null, // name not recognised by this browser
            ),
        ]),
      ),
    ),
};

const timeout = (ms: number) =>
  new Promise<never>((_, reject) => setTimeout(reject, ms));

// null = API missing, blocked, or no answer within 3s.
export async function asyncInfo(): Promise<Record<string, Table | null>> {
  const entries = await Promise.all(
    Object.entries(ASYNC_TASKS).map(async ([name, task]) => [
      name,
      await Promise.race([task(), timeout(3000)]).catch(() => null),
    ]),
  );
  return Object.fromEntries(entries);
}

/* ---------- dataset match ---------- */

// Devices whose logical resolution (either orientation) and pixel ratio equal this screen's.
export function matchDevices(devices: Device[]) {
  const lo = Math.min(screen.width, screen.height);
  const hi = Math.max(screen.width, screen.height);
  const same = (resolution: string | null, ratio: number | null) => {
    const wh = parseWH(resolution);
    return (
      !!wh &&
      Math.min(wh.w, wh.h) === lo &&
      Math.max(wh.w, wh.h) === hi &&
      (ratio === null || Math.abs(ratio - devicePixelRatio) < 0.05)
    );
  };
  return devices
    .filter(
      (d) =>
        same(d.logicalResolution, d.pixelRatio) ||
        (d.coverDisplay &&
          same(d.coverDisplay.logicalResolution, d.coverDisplay.pixelRatio)),
    )
    .map(getDisplayName);
}
