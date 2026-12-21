"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Globe, Search, X } from "lucide-react";
import { SUPPORTED_LANGUAGES, useI18n } from "../lib/i18n";

export default function LanguagePicker({
  align = "right",
  compact = false,
}: {
  align?: "left" | "right";
  compact?: boolean;
}) {
  const { lang, setLang, tx } = useI18n();
  const currentLanguage =
    SUPPORTED_LANGUAGES.find((item) => item.code === lang) ?? SUPPORTED_LANGUAGES[0];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open]);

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

  const chooseLanguage = (code: typeof lang) => {
    setLang(code);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={tx("Select Language")}
        title={tx("Select Language")}
        className={`flex items-center gap-1.5 rounded-lg border border-[#29372D] bg-[#17241C] text-xs font-semibold text-[#E8EEE8] shadow-xs transition-colors hover:border-[#25A56A]/50 hover:bg-[#1E2E24] ${
          compact ? "px-2.5 py-1.5" : "px-3 py-1.5"
        }`}
      >
        <Globe size={14} className="text-[#C5A66A]" />
        <span className="max-w-[96px] truncate">{currentLanguage.nativeName}</span>
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-50 w-72 rounded-xl border border-[#29372D] bg-[#111B15] shadow-2xl overflow-hidden ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="p-2.5 border-b border-[#29372D] bg-[#0D1410]">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-[#7D8C82]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tx("Search language...")}
                className="w-full rounded-lg border border-[#29372D] bg-[#17241C] py-2 pl-8 pr-8 text-xs font-medium text-[#E8EEE8] placeholder:text-[#7D8C82] outline-none focus:border-[#25A56A]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-2.5 text-[#7D8C82] hover:text-[#E8EEE8]"
                  aria-label="Clear language search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <ul className="max-h-72 overflow-y-auto py-1.5 divide-y divide-[#29372D]/50">
            {filtered.length === 0 ? (
              <li className="px-4 py-4 text-center text-xs text-[#9BA99F]">
                {tx("No matching language found.")}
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
                          ? "bg-[#174B35]/60 font-semibold text-[#E8EEE8]"
                          : "text-[#C7D4C9] hover:bg-[#17241C]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-6 w-7 items-center justify-center rounded-md bg-[#090E0B] border border-[#29372D] text-[10px] font-bold text-[#C5A66A] shrink-0">
                          {item.shortLabel}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-[#E8EEE8]">{item.nativeName}</span>
                          {item.nativeName !== item.englishName && (
                            <span className="ml-1.5 text-[11px] text-[#9BA99F] font-normal">
                              ({item.englishName})
                            </span>
                          )}
                        </div>
                      </div>
                      {active && <Check size={14} className="text-[#25A56A] shrink-0" />}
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
