export interface CoverDisplay {
  screenResolution: string | null;
  logicalResolution: string | null;
  pixelRatio: number | null;
}

export interface Device {
  device: string;
  company: string;
  releaseYear: number;
  screenResolution: string;
  safeMarginResolution: string | null;
  inAppBrowserResolution: string | null;
  logicalResolution: string;
  pixelRatio: number | null;
  sources: string[];
  // Foldable phones (Fold/Flip) have a second, smaller display when closed.
  coverDisplay: CoverDisplay | null;
  // Field names filled by AI best-guess (Gemini) rather than a verified source.
  aiFields: string[] | null;
}

export type SortKey = Exclude<
  keyof Device,
  "sources" | "coverDisplay" | "aiFields"
>;
export type SortDir = "asc" | "desc";
export type DeviceType = "Phone" | "Tablet" | "Fold";
