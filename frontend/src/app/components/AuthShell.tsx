"use client";

import Link from "next/link";
import { Leaf, Sprout } from "lucide-react";
import LanguagePicker from "./LanguagePicker";
import ThemeToggle from "./ThemeToggle";
import { useI18n } from "../lib/i18n";

export default function AuthShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const { tx } = useI18n();
  return (
    <main className="min-h-screen bg-[#090E0B] text-[#E8EEE8] lg:grid lg:grid-cols-[1.08fr_0.92fr]">
      {/* Desktop Visual Storytelling Panel */}
      <aside className="ss-hero-banner relative hidden min-h-screen overflow-hidden bg-[#0B1510] px-12 py-12 text-[#E8EEE8] border-r border-[#29372D] lg:flex lg:flex-col lg:justify-between xl:px-16">
        {/* Background Farmland Photography */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/visuals/hero-farmland.jpg"
          alt="Terraced green agricultural farmland at sunrise"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="ss-hero-overlay absolute inset-0 bg-gradient-to-br from-[#090E0B]/92 via-[#111B15]/82 to-[#174B35]/65" />

        <Link href="/login" className="relative z-10 inline-flex items-center gap-3 text-[#E8EEE8]">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#174B35] border border-[#25A56A]/40 text-[#C5A66A] shadow-md">
            <Leaf size={22} />
          </span>
          <span className="text-xl font-semibold tracking-tight">SoilSense AI</span>
        </Link>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#111B15]/85 backdrop-blur-md border border-[#C5A66A]/35 px-4 py-1.5 text-xs font-semibold text-[#C5A66A]">
            <Sprout size={14} className="text-[#25A56A]" />
            <span>{tx("Smart Soil & Crop Care")}</span>
          </div>

          <h1 className="text-4xl xl:text-5xl font-semibold leading-[1.1] tracking-tight text-[#E8EEE8]">
            {tx("Grow smarter. Farm better.")}
          </h1>

          <p className="text-base leading-relaxed text-[#C7D4C9]">
            {tx("Check soil nutrients, match the right crops for your field, and keep all your farm soil reports in one simple place.")}
          </p>

          {/* Compact Visual Highlights */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            {[
              { title: tx("Soil Score"), sub: tx("Instant 0–100 gauge") },
              { title: tx("Crop Match"), sub: tx("Tailored guidance") },
              { title: tx("Photo Check"), sub: tx("Snap & inspect soil") },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl bg-[#111B15]/85 backdrop-blur-md p-4 border border-[#29372D]"
              >
                <p className="text-xs font-semibold text-[#C5A66A]">{item.title}</p>
                <p className="mt-1 text-[11px] text-[#9BA99F]">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#7D8C82]">
          © 2026 SoilSense AI
        </p>
      </aside>

      {/* Mobile Immersive Header + Form Area */}
      <section className="flex min-h-screen flex-col lg:justify-center lg:px-8 lg:py-10 bg-[#090E0B]">
        {/* Mobile Photographic Backdrop Header */}
        <div className="ss-hero-banner relative overflow-hidden bg-[#0B1510] px-5 pt-6 pb-14 text-[#E8EEE8] border-b border-[#29372D] lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/visuals/hero-farmland.jpg"
            alt="Farmland sunrise"
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
          <div className="ss-hero-overlay absolute inset-0 bg-gradient-to-b from-[#090E0B]/88 via-[#111B15]/82 to-[#090E0B]/95" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <Link href="/login" className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#174B35] border border-[#25A56A]/40 text-[#C5A66A]">
                <Leaf size={20} />
              </span>
              <span className="text-lg font-semibold tracking-tight text-[#E8EEE8]">
                SoilSense AI
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LanguagePicker />
            </div>
          </div>

          <div className="relative z-10 mt-6">
            <h1 className="text-2xl font-semibold tracking-tight">
              {tx("Grow smarter. Farm better.")}
            </h1>
            <p className="mt-1 text-xs text-[#9BA99F]">
              {tx("Your soil intelligence companion")}
            </p>
          </div>
        </div>

        {/* Desktop Theme & Language Row */}
        <div className="mx-auto w-full max-w-[440px] -mt-7 px-4 pb-10 sm:px-6 lg:mt-0 lg:px-0 lg:pb-0 relative z-20">
          <div className="mb-5 hidden lg:flex items-center justify-end gap-2">
            <ThemeToggle />
            <LanguagePicker />
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
