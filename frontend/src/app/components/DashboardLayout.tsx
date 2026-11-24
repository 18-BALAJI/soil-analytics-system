"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import Sidebar from "./Sidebar";

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f5f7f2] text-[#203126]">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#e4e9df] bg-white/95 px-4 backdrop-blur md:px-8">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-[#dde5d7] p-2 md:hidden" aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <div className="text-sm font-semibold">SoilSense AI</div>
          <div className="h-8 w-8 rounded-full bg-[#34794a] text-center text-xs font-bold leading-8 text-white">SS</div>
        </header>
        <main className="mx-auto w-full max-w-[1320px] p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
