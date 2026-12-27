"use client";
import { BriefcaseBusiness, FileText, LayoutDashboard, Settings2, WandSparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/actions";
import type { Me } from "@/lib/types";
import { Logo } from "./logo";

const PAGES = [
  ["/dashboard", "Dashboard", LayoutDashboard],
  ["/jobs", "Jobs", BriefcaseBusiness],
  ["/resumes", "Resumes", FileText],
  ["/tailorings", "Tailor", WandSparkles],
  ["/settings", "Settings", Settings2],
] as const;

export function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname();
  const left = Math.max(0, me.tailorings_limit - me.tailorings_used);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-white focus:p-4">
        Skip to content
      </a>
      <aside className="border-line bg-white max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r">
        <div className="flex items-center justify-between px-5 pt-4 lg:pt-6 lg:pb-6">
          <Link href="/dashboard" aria-label="Resume Forge dashboard"><Logo /></Link>
          <form action={signOut} className="lg:hidden"><button className="link text-sm">Sign out</button></form>
        </div>
        <nav aria-label="Main" className="flex overflow-x-auto px-3 py-2 sm:gap-1 lg:flex-col">
          {PAGES.map(([href, label, Icon]) => {
            const here = path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={here ? "page" : undefined}
                className={`flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-2.5 text-sm sm:px-3 ${here ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:bg-canvas hover:text-ink"}`}>
                <Icon size={18} aria-hidden className="max-sm:hidden" />{label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-3 border-t border-line p-5 text-xs text-muted lg:block">
          <p>{left} of {me.tailorings_limit} tailorings left today</p>
          <p className="truncate" title={me.email}>{me.display_name ?? me.email}</p>
          <form action={signOut}><button className="link">Sign out</button></form>
        </div>
      </aside>
      <div className="min-w-0">
        {(me.local_mode || !me.ai_connected) && (
          <p className="border-b border-line bg-warn-soft px-5 py-2 text-xs text-warn sm:px-8">
            {me.local_mode && "Local trial: you're signed in as a made-up person. "}
            {!me.ai_connected && "No AI is connected, so tailoring uses simple rules and the assistant is off."}
          </p>
        )}
        <main id="main" className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
