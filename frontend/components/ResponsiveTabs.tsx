'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
export interface TabDef<T extends string = string> {
  key: T;
  label: string;
  icon: React.ElementType;
}

interface Props<T extends string> {
  tabs: TabDef<T>[];
  active: T;
  onChange: (key: T) => void;
}

/* ══════════════════════════════════════════════════════════════════════
   COMPONENT
   Desktop / tablet — horizontal pill tabs (unchanged from the old design)
   Mobile — a full-width dropdown trigger that expands into a list
   ══════════════════════════════════════════════════════════════════════ */
export function ResponsiveTabs<T extends string>({
  tabs,
  active,
  onChange,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const activeTab = tabs.find((t) => t.key === active) ?? tabs[0];
  const ActiveIcon = activeTab?.icon;

  /* Close the dropdown when clicking outside or pressing Escape */
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleChange = (key: T) => {
    onChange(key);
    setOpen(false);
  };

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════
         DESKTOP / TABLET — horizontal pills
         ═══════════════════════════════════════════════════════════ */}
      <div className="hidden md:block card !p-0 overflow-hidden">
        <div className="flex border-b border-slate-100">
          {tabs.map(({ key, label, icon: Icon }) => {
            const isActive = active === key;
            return (
              <button
                key={key}
                onClick={() => onChange(key)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-[12px] font-semibold transition ${
                  isActive
                    ? 'text-sky-700 border-b-2 border-sky-500 -mb-px bg-sky-50/40'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
         MOBILE — dropdown trigger
         ═══════════════════════════════════════════════════════════ */}
      <div className="md:hidden relative" ref={ref}>
        <button
          onClick={() => setOpen((v) => !v)}
          className="w-full rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 px-4 py-3.5">
            {ActiveIcon && (
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <ActiveIcon className="h-4 w-4" />
              </div>
            )}
            <div className="flex-1 min-w-0 text-left">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Section
              </div>
              <div className="text-[14px] font-bold text-slate-800 truncate">
                {activeTab?.label}
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {open && (
          <div className="absolute top-full left-0 right-0 mt-1 z-40 rounded-xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden animate-fade-up">
            {tabs.map(({ key, label, icon: Icon }) => {
              const isActive = active === key;
              return (
                <button
                  key={key}
                  onClick={() => handleChange(key)}
                  className={`w-full flex items-center gap-3 px-4 py-3 transition ${
                    isActive ? 'bg-sky-50' : 'hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${
                      isActive
                        ? 'bg-sky-100 text-sky-700 ring-sky-200'
                        : 'bg-slate-100 text-slate-500 ring-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`flex-1 text-left text-[13px] font-semibold ${
                      isActive ? 'text-sky-700' : 'text-slate-700'
                    }`}
                  >
                    {label}
                  </span>
                  {isActive && <Check className="h-4 w-4 text-sky-600" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}