import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { getDisplayName, parseWH } from "../lib/deviceUtils";
import type { Device } from "../types";

const HORIZONTAL_MARGIN = 96;
const VERTICAL_MARGIN = 280;

interface Props {
  device: Device;
  onClose: () => void;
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
  const logical =
    screenMode === "cover" && device.coverDisplay?.logicalResolution
      ? parseWH(device.coverDisplay.logicalResolution)
      : parseWH(device.logicalResolution);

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
              </p>
            </div>
            {hasCover && (
              <div className="flex gap-1 rounded-full bg-white/10 p-1 text-xs">
                {(["main", "cover"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScreenMode(mode)}
                    className={`rounded-full px-3 py-1 capitalize ${
                      screenMode === mode
                        ? "bg-white text-slate-900"
                        : "text-white/70 hover:text-white"
                    }`}
                  >
                    {mode} display
                  </button>
                ))}
              </div>
            )}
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
                className="bg-white"
                style={{
                  width: logical.w,
                  height: logical.h,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                {loadedUrl ? (
                  <iframe
                    src={loadedUrl}
                    title={`${device.device} preview`}
                    className="h-full w-full border-0"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-50 to-slate-200 text-slate-400">
                    <span className="text-sm">
                      {logical.w} &times; {logical.h}
                    </span>
                  </div>
                )}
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
