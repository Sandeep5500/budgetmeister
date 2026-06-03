"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Home", emoji: "🚀" },
  { href: "/control-center", label: "Control Center", emoji: "🎛️", desc: "trends + breakdown" },
  { href: "/subscriptions", label: "Subscriptions", emoji: "💳", desc: "active + past" },
  { href: "/trajectory", label: "Trajectory", emoji: "☄️", desc: "savings" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-white/5 backdrop-blur-md bg-space-void/60">
      <nav className="mx-auto max-w-7xl px-6 py-4 flex flex-wrap items-center gap-2">
        <Link href="/" className="mr-4 flex items-center gap-2 group">
          <span className="text-2xl group-hover:rotate-12 transition-transform">🛸</span>
          <span className="text-xl font-bold text-gradient tracking-tight">Budgetmeister</span>
        </Link>
        <div className="flex flex-wrap items-center gap-1 text-sm">
          {items.slice(1).map((it) => {
            const active = pathname === it.href || (it.href !== "/" && pathname?.startsWith(it.href));
            return (
              <Link
                key={it.href}
                href={it.href}
                className={`px-3 py-1.5 rounded-full transition-all ${
                  active
                    ? "bg-space-aurora/30 text-white shadow-glow"
                    : "text-white/70 hover:text-white hover:bg-white/5"
                }`}
              >
                <span className="mr-1.5">{it.emoji}</span>
                {it.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
