import { useEffect, useMemo, useState } from "react";
import { DeviceTable } from "./components/DeviceTable";
import { SearchAutocomplete } from "./components/SearchAutocomplete";
import { SimulationModal } from "./components/SimulationModal";
import { ToolsDrawer } from "./components/ToolsDrawer";
import {
  getDisplayName,
  matchesDeviceType,
  matchesSearch,
} from "./lib/deviceUtils";
import type { Device, DeviceType, SortDir, SortKey } from "./types";

function selectClassName(active: boolean) {
  return `appearance-none rounded-md border bg-no-repeat transition-colors duration-150 bg-[position:right_0.6rem_center] bg-[length:0.65rem] py-1.5 pl-2 pr-7 text-sm focus:outline-none ${
    active
      ? "border-blue-400 bg-blue-50 font-medium text-blue-700"
      : "border-slate-300 bg-white text-slate-600 focus:border-blue-400"
  }`;
}
const SELECT_STYLE = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpath d='M5 8l5 5 5-5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
};

export function App() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [query, setQuery] = useState("");
  const [company, setCompany] = useState("all");
  const [year, setYear] = useState("all");
  const [deviceType, setDeviceType] = useState<DeviceType | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("releaseYear");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [simulating, setSimulating] = useState<Device | null>(null);

  useEffect(() => {
    fetch("./data/device-resolutions.json")
      .then((res) => res.json())
      .then(setDevices);
  }, []);

  const companies = useMemo(
    () => Array.from(new Set(devices.map((d) => d.company))).sort(),
    [devices],
  );
  const years = useMemo(
    () =>
      Array.from(new Set(devices.map((d) => d.releaseYear))).sort(
        (a, b) => b - a,
      ),
    [devices],
  );
  const deviceNames = useMemo(
    () => Array.from(new Set(devices.map(getDisplayName))).sort(),
    [devices],
  );

  const filtered = useMemo(
    () =>
      devices.filter(
        (d) =>
          matchesSearch(d, query) &&
          (company === "all" || d.company === company) &&
          (year === "all" || d.releaseYear === Number(year)) &&
          matchesDeviceType(d, deviceType),
      ),
    [devices, query, company, year, deviceType],
  );

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col bg-slate-50 pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(1rem,env(safe-area-inset-left))]">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">
          Device Screen Resolutions
        </h1>
        <ToolsDrawer />
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchAutocomplete
          value={query}
          onChange={setQuery}
          suggestions={deviceNames}
          placeholder="Search devices..."
          className="w-full max-w-sm"
        />
        <select
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          className={selectClassName(company !== "all")}
          style={SELECT_STYLE}
        >
          <option value="all">All companies</option>
          {companies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className={selectClassName(year !== "all")}
          style={SELECT_STYLE}
        >
          <option value="all">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select
          value={deviceType}
          onChange={(e) => setDeviceType(e.target.value as DeviceType | "all")}
          className={selectClassName(deviceType !== "all")}
          style={SELECT_STYLE}
        >
          <option value="all">All types</option>
          <option value="Phone">Phone</option>
          <option value="Tablet">Tablet</option>
          <option value="Fold">Fold</option>
        </select>
        <span className="text-xs text-slate-400">
          {filtered.length} of {devices.length} devices
        </span>
      </div>

      <div className="min-h-0 w-full flex-1 rounded-t-lg border border-b-0 border-slate-200 bg-white">
        <DeviceTable
          devices={filtered}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          onSimulate={setSimulating}
        />
      </div>

      {simulating && (
        <SimulationModal
          device={simulating}
          onClose={() => setSimulating(null)}
        />
      )}
    </div>
  );
}
