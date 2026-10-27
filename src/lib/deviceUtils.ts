import type { Device, DeviceType, SortDir, SortKey } from "../types";

export function parseWH(value: string | null): { w: number; h: number } | null {
  if (!value) return null;
  const match = value.match(/^(\d+)x(\d+)$/i);
  if (!match) return null;
  return { w: Number(match[1]), h: Number(match[2]) };
}

function sortValue(device: Device, key: SortKey): number | string | null {
  const raw = device[key];
  if (
    key === "screenResolution" ||
    key === "safeMarginResolution" ||
    key === "inAppBrowserResolution" ||
    key === "logicalResolution"
  ) {
    const wh = parseWH(raw as string | null);
    return wh ? wh.w * wh.h : null;
  }
  return raw as number | string | null;
}

// Ties (e.g. same release year) break by screen resolution size, largest first.
function byResolutionDesc(a: Device, b: Device): number {
  const ar = sortValue(a, "screenResolution") as number | null;
  const br = sortValue(b, "screenResolution") as number | null;
  if (ar === null && br === null) return 0;
  if (ar === null) return 1;
  if (br === null) return -1;
  return br - ar;
}

export function compareDevices(
  a: Device,
  b: Device,
  key: SortKey,
  dir: SortDir,
): number {
  const av = sortValue(a, key);
  const bv = sortValue(b, key);
  if (av === null && bv === null)
    return key === "screenResolution" ? 0 : byResolutionDesc(a, b);
  if (av === null) return 1;
  if (bv === null) return -1;

  const cmp =
    typeof av === "string" && typeof bv === "string"
      ? av.localeCompare(bv)
      : (av as number) - (bv as number);
  const signedCmp = dir === "asc" ? cmp : -cmp;
  if (signedCmp !== 0 || key === "screenResolution") return signedCmp;
  return byResolutionDesc(a, b);
}

// Many device names already include the company (e.g. "Google Pixel 7", "Samsung Galaxy S22") — avoid "Google Google Pixel 7".
export function getDisplayName(device: Device): string {
  return device.device.toLowerCase().startsWith(device.company.toLowerCase())
    ? device.device
    : `${device.company} ${device.device}`;
}

// Base form factor — a foldable is still a "Phone" (or "Tablet"), just also foldable.
// Android's tablet threshold: smallest width ≥ 600dp. Unfolded inner screens cross it too, so foldables stay phones.
export function getDeviceType(device: Device): Exclude<DeviceType, "Fold"> {
  const wh = parseWH(device.logicalResolution);
  if (wh && !isFoldable(device)) {
    return Math.min(wh.w, wh.h) >= 600 ? "Tablet" : "Phone";
  }
  return /pad|\btab/i.test(device.device) ? "Tablet" : "Phone";
}

export function isFoldable(device: Device): boolean {
  return device.coverDisplay !== null;
}

export function matchesDeviceType(
  device: Device,
  filter: DeviceType | "all",
): boolean {
  if (filter === "all") return true;
  if (filter === "Fold") return isFoldable(device);
  return getDeviceType(device) === filter;
}

export function matchesSearch(device: Device, query: string): boolean {
  if (!query.trim()) return true;
  const haystack = [
    getDisplayName(device),
    device.device,
    device.company,
    String(device.releaseYear),
    device.screenResolution,
    device.safeMarginResolution,
    device.inAppBrowserResolution,
    device.logicalResolution,
    device.pixelRatio != null ? String(device.pixelRatio) : "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.trim().toLowerCase());
}

export function formatOrDash(
  value: string | number | null | undefined,
): string {
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value);
}
