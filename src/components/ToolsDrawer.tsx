import { Link } from "@tanstack/react-router";
import { Drawer } from "vaul";

const TOOLS = [
  {
    to: "/device-debug",
    name: "Device Debugger",
    description:
      "Viewport sizes, CSS unit ↔ px converter, CSS / JS feature support, media queries, and device info.",
  },
  {
    to: "/fold-device",
    name: "Fold Device Debugger",
    description:
      "Inspect viewport segments, hinge, device posture, and env() values on foldables.",
  },
] as const;

export function ToolsDrawer() {
  return (
    <Drawer.Root>
      <Drawer.Trigger className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm hover:bg-slate-100">
        Tools
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[60dvh] max-w-lg flex-col rounded-t-2xl bg-white px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300" />
          <Drawer.Title className="mb-1 text-base font-semibold text-slate-900">
            Tools
          </Drawer.Title>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            {TOOLS.map((tool) => (
              <li key={tool.to}>
                <Link
                  to={tool.to}
                  className="block rounded-lg bg-slate-50 px-4 py-3 hover:bg-slate-100"
                >
                  <span className="block text-sm font-medium text-slate-900">
                    {tool.name} →
                  </span>
                  <span className="block text-sm text-slate-500">
                    {tool.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
