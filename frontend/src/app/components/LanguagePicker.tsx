"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Globe, Search, X } from "lucide-react";
import { AppLanguage, SUPPORTED_LANGUAGES, useI18n } from "../lib/i18n";

export default function LanguagePicker() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const current = useMemo(
    () => SUPPORTED_LANGUAGES.find((item) => item.code === lang) || SUPPORTED_LANGUAGES[0],
    [lang],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (item) =>
        item.englishName.toLowerCase().includes(q) ||
        item.nativeName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function chooseLanguage(code: AppLanguage) {
    setLang(code);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors"
        aria-expanded={open}
        aria-label="Select or search language"
        title="Click to search and change language"
      >
        <Globe size={15} className="text-[#174b35] shrink-0" />
        <span className="hidden md:inline">{current.nativeName}</span>
        <span className="md:hidden">{current.shortLabel}</span>
        <ChevronDown size={13} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Language selector"
          className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search language (Hindi, తెలుగు, French)..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label="Clear language search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <ul className="max-h-72 overflow-y-auto py-1.5 divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <li className="px-4 py-4 text-center text-xs text-slate-400">
                No matching language found.
              </li>
            ) : (
              filtered.map((item) => {
                const active = item.code === lang;
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onClick={() => chooseLanguage(item.code)}
                      className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors ${
                        active
                          ? "bg-emerald-50 font-bold text-[#174b35]"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-6 w-7 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-700 shrink-0">
                          {item.shortLabel}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-slate-900">{item.nativeName}</span>
                          {item.nativeName !== item.englishName && (
                            <span className="ml-1.5 text-[11px] text-slate-400 font-normal">
                              ({item.englishName})
                            </span>
                          )}
                        </div>
                      </div>
                      {active && <Check size={14} className="text-emerald-700 shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
