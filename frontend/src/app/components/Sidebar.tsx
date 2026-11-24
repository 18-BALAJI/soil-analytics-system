"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, FlaskConical, Images, Leaf, Settings, TableProperties, X } from "lucide-react";

const items = [
  { href: "/dashboard", label: "Overview", icon: BarChart3 },
  { href: "/analysis", label: "Soil Analysis", icon: FlaskConical },
  { href: "/records", label: "Soil Records", icon: TableProperties },
  { href: "/images", label: "Image Gallery", icon: Images },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {open && <button type="button" aria-label="Close navigation" onClick={onClose} className="fixed inset-0 z-40 bg-black/30 md:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-[#e4e9df] bg-white p-5 transition-transform md:z-40 md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-12 items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34794a] text-white"><Leaf size={19} /></span>
            SoilSense <span className="text-[#438b55]">AI</span>
          </Link>
          <button type="button" onClick={onClose} className="md:hidden" aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="mt-8 space-y-1">
          {items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} onClick={onClose} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${active ? "bg-[#edf5eb] text-[#34794a]" : "text-[#718071] hover:bg-[#f5f7f2] hover:text-[#34794a]"}`}>
                <item.icon size={18} />{item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
