import type { ReactNode } from "react";

// Shared building blocks of the debugger pages (fold + device).
export const BUTTON =
  "rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm hover:bg-slate-100";

export const stamp = () =>
  new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function download({
  name,
  type,
  text,
}: { name: string; type: string; text: string }) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Report = the rendered <main> (minus live-only sections) + every same-origin stylesheet.
export function buildReport(main: HTMLElement, title: string) {
  const clone = main.cloneNode(true) as HTMLElement;
  for (const el of clone.querySelectorAll("[data-live-only]")) el.remove();
  const css = Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try {
        return Array.from(sheet.cssRules, (r) => r.cssText);
      } catch {
        return [];
      }
    })
    .join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${css}</style></head>
<body class="mx-auto max-w-6xl bg-slate-50 p-4">
<h1 class="text-xl font-semibold text-slate-900">${esc(title)}</h1>
<p class="mb-4 text-xs text-slate-500">${esc(new Date().toISOString())} · ${esc(navigator.userAgent)}</p>
${clone.outerHTML}</body></html>`;
}

export const yesNo = (b: boolean) =>
  b ? (
    <span className="text-green-700">yes</span>
  ) : (
    <span className="text-red-700">no</span>
  );
export const val = (v: unknown) =>
  v === null || v === undefined ? (
    <span className="text-red-700">—</span>
  ) : (
    String(v)
  );

export type Row = { key: string; cells: ReactNode[] };
const show = (v: unknown) => (typeof v === "boolean" ? yesNo(v) : val(v));
export const rowsOf = (obj: Record<string, unknown>): Row[] =>
  Object.entries(obj).map(([k, v]) => ({ key: k, cells: [k, show(v)] }));

// nowrapKey: keep the first column on one line and let values wrap instead (needs short keys).
export function DataTable({
  head,
  rows,
  nowrapKey,
}: { head: string[]; rows: Row[]; nowrapKey?: boolean }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th
              key={h}
              className={`px-1.5 py-1 font-medium text-slate-400 ${
                i === 0 ? "text-left" : "text-right"
              }`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            {row.cells.map((cell, i) => (
              <td
                key={head[i]}
                className={`border-t border-slate-100 px-1.5 py-1 align-top font-mono ${
                  i === 0
                    ? nowrapKey
                      ? "whitespace-nowrap"
                      : "[overflow-wrap:anywhere]"
                    : "text-right [overflow-wrap:anywhere]"
                }`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Card({
  title,
  wide,
  liveOnly,
  children,
}: {
  title: string;
  wide?: boolean;
  liveOnly?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      data-live-only={liveOnly || undefined}
      className={`min-w-0 rounded-lg border border-slate-200 bg-white p-3 ${
        wide ? "col-span-full" : ""
      }`}
    >
      <h2 className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

// A card holding one table; hidden while the filter matches none of its rows.
export function Section({
  title,
  head = ["Property", "Value"],
  rows,
  filter,
  wide,
  nowrapKey = true,
  children,
}: {
  title: string;
  head?: string[];
  rows: Row[];
  filter: string;
  wide?: boolean;
  nowrapKey?: boolean;
  children?: ReactNode;
}) {
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? rows.filter((r) => r.key.toLowerCase().includes(needle))
    : rows;
  if (needle && visible.length === 0) return null;
  return (
    <Card title={title} wide={wide}>
      <DataTable nowrapKey={nowrapKey} head={head} rows={visible} />
      {children}
    </Card>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mt-1.5 text-xs whitespace-normal text-slate-500">{children}</p>
);
