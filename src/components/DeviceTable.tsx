import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { compareDevices, formatOrDash } from "../lib/deviceUtils";
import type { Device, SortDir, SortKey } from "../types";
import { InfoPopover } from "./InfoPopover";

const COLUMNS: { key: SortKey; label: string; info?: string }[] = [
  { key: "device", label: "Device" },
  { key: "releaseYear", label: "Year" },
  {
    key: "screenResolution",
    label: "Screen Resolution",
    info: "The panel's native physical-pixel resolution (width × height), as published in the manufacturer's specs.",
  },
  {
    key: "logicalResolution",
    label: "Logical Resolution",
    info: "Screen resolution divided by the pixel ratio: screenResolution ÷ pixelRatio. This is the CSS-pixel (point) size used for layout.",
  },
  {
    key: "safeMarginResolution",
    label: "Safe Margin",
    info: "Logical resolution minus the safe-area insets (notch, dynamic island, rounded corners, home indicator): logicalResolution − safeAreaInsets. This is the area guaranteed not to be obstructed.",
  },
  {
    key: "inAppBrowserResolution",
    label: "In-App Browser",
    info: "Logical resolution minus the native browser's own address-bar/toolbar chrome when visible — Safari on Apple devices, Chrome everywhere else: logicalResolution − browserChromeHeight.",
  },
  {
    key: "pixelRatio",
    label: "Pixel Ratio",
    info: "Physical pixels per logical pixel: screenResolution ÷ logicalResolution. Also known as devicePixelRatio (@1x/@2x/@3x).",
  },
];

interface Props {
  devices: Device[];
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  onSimulate: (device: Device) => void;
}

function AiBadge({ device, field }: { device: Device; field: string }) {
  if (!device.aiFields?.includes(field)) return null;
  return (
    <span
      title="AI answer (Gemini) — not independently verified"
      className="ml-0.5 text-amber-500"
    >
      *
    </span>
  );
}

export function DeviceTable({
  devices,
  sortKey,
  sortDir,
  onSort,
  onSimulate,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [theadHeight, setTheadHeight] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateFade = () =>
      setCanScrollRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 1);

    updateFade();
    el.addEventListener("scroll", updateFade);
    const observer = new ResizeObserver(updateFade);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", updateFade);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = theadRef.current;
    if (!el) return;

    const updateHeight = () =>
      setTheadHeight(el.getBoundingClientRect().height);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const groups = useMemo(() => {
    const byCompany = new Map<string, Device[]>();
    for (const d of devices) {
      const list = byCompany.get(d.company);
      if (list) list.push(d);
      else byCompany.set(d.company, [d]);
    }
    return Array.from(byCompany.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([company, list]) => ({
        company,
        devices: [...list].sort((a, b) =>
          compareDevices(a, b, sortKey, sortDir),
        ),
      }));
  }, [devices, sortKey, sortDir]);

  return (
    <div className="relative">
      <div
        className={`pointer-events-none absolute inset-y-0 right-0 z-20 w-10 bg-gradient-to-l from-white to-transparent transition-opacity duration-200 md:hidden ${
          canScrollRight ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        ref={scrollRef}
        className="max-h-[calc(100vh-180px)] w-full overflow-auto"
      >
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead ref={theadRef} className="sticky top-0 z-10 bg-slate-100">
            <tr>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className="border-b border-slate-200 px-2.5 py-1.5 text-left font-medium text-slate-600"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className={`flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === col.key ? "text-slate-900" : ""
                      }`}
                    >
                      {col.label}
                      {sortKey === col.key && (
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          className={`h-3 w-3 shrink-0 text-slate-500 transition-transform ${
                            sortDir === "desc" ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        >
                          <path
                            d="M5 12l5-5 5 5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                    {col.info && <InfoPopover>{col.info}</InfoPopover>}
                  </div>
                </th>
              ))}
              <th className="border-b border-slate-200 px-2.5 py-1.5 text-left font-medium text-slate-600">
                Preview
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.company}>
                <tr>
                  <td
                    colSpan={COLUMNS.length + 1}
                    style={{ top: theadHeight - 1 }}
                    className="sticky z-[5] border-b border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-800"
                  >
                    {group.company}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      ({group.devices.length})
                    </span>
                  </td>
                </tr>
                {group.devices.map((d) => (
                  <tr
                    key={d.device}
                    className="odd:bg-white even:bg-slate-50/50 hover:bg-blue-50"
                  >
                    <td className="px-2.5 py-1.5 text-slate-800">
                      {d.device}
                      {d.coverDisplay && (
                        <span className="ml-1.5 rounded bg-blue-50 px-1 py-0.5 text-[10px] font-medium text-blue-500">
                          Fold
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      {d.releaseYear}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      <div>{d.screenResolution}</div>
                      {d.coverDisplay?.screenResolution && (
                        <div className="text-[11px] text-slate-400">
                          Cover: {d.coverDisplay.screenResolution}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      <div>
                        {d.logicalResolution}
                        <AiBadge device={d} field="logicalResolution" />
                      </div>
                      {d.coverDisplay?.logicalResolution && (
                        <div className="text-[11px] text-slate-400">
                          Cover: {d.coverDisplay.logicalResolution}
                          <AiBadge device={d} field="coverLogicalResolution" />
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      {formatOrDash(d.safeMarginResolution)}
                      <AiBadge device={d} field="safeMarginResolution" />
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      {formatOrDash(d.inAppBrowserResolution)}
                      <AiBadge device={d} field="inAppBrowserResolution" />
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600">
                      <div>
                        {formatOrDash(d.pixelRatio)}
                        <AiBadge device={d} field="pixelRatio" />
                      </div>
                      {d.coverDisplay?.pixelRatio != null && (
                        <div className="text-[11px] text-slate-400">
                          Cover: {d.coverDisplay.pixelRatio}
                          <AiBadge device={d} field="coverPixelRatio" />
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() => onSimulate(d)}
                        className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs text-slate-600 hover:border-blue-400 hover:text-blue-600"
                      >
                        Simulate
                      </button>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
