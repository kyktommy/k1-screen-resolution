import {
  FloatingPortal,
  autoUpdate,
  offset,
  shift,
  size,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { useMemo, useState } from "react";

const MAX_SUGGESTIONS = 8;

interface Props {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder?: string;
  className?: string;
}

export function SearchAutocomplete({
  value,
  onChange,
  suggestions,
  placeholder,
  className,
}: Props) {
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    const pool = q
      ? suggestions.filter((s) => s.toLowerCase().includes(q))
      : suggestions;
    return pool.slice(0, MAX_SUGGESTIONS);
  }, [value, suggestions]);

  const showDropdown = open && matches.length > 0;

  const { refs, floatingStyles, context } = useFloating({
    open: showDropdown,
    onOpenChange: setOpen,
    placement: "bottom-start",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      shift({ padding: 8 }),
      size({
        apply({ rects, elements }) {
          elements.floating.style.minWidth = `${rects.reference.width}px`;
        },
      }),
    ],
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    useDismiss(context),
    useRole(context, { role: "listbox" }),
  ]);

  const selectSuggestion = (suggestion: string) => {
    onChange(suggestion);
    setOpen(false);
  };

  return (
    <div className={className}>
      <input
        ref={refs.setReference}
        type="search"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        {...getReferenceProps()}
        className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-400 focus:outline-none"
      />
      {showDropdown && (
        <FloatingPortal>
          <ul
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="z-50 max-h-60 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-md"
          >
            {matches.map((suggestion) => (
              <li key={suggestion}>
                <button
                  type="button"
                  onClick={() => selectSuggestion(suggestion)}
                  className="block w-full truncate px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  {suggestion}
                </button>
              </li>
            ))}
          </ul>
        </FloatingPortal>
      )}
    </div>
  );
}
