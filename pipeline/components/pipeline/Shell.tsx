"use client";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  FileText,
  LayoutDashboard,
  Mail,
  Route,
  Settings2,
  ShieldCheck,
  Workflow,
} from "lucide-react";
const navigation = [
  ["/", "Dashboard", LayoutDashboard],
  ["/jobs", "Jobs", BriefcaseBusiness],
  ["/applications", "Applications", Workflow],
  ["/resume", "Resume Generator", FileText],
  ["/outreach", "Outreach", Mail],
  ["/configuration", "Configuration", Settings2],
] as const;
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[228px_minmax(0,1fr)]">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-white focus:p-4"
        href="#main"
      >
        Skip to content
      </a>
      <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:border-r lg:border-b-0">
        <a href="/" className="flex items-center gap-3 px-6 py-7">
          <span className="grid size-10 place-items-center rounded-xl bg-ink text-white">
            <Route size={22} />
          </span>
          <span className="text-[15px] leading-5 font-semibold tracking-tight">
            Job Hunt<span className="block text-muted">Pipeline</span>
          </span>
        </a>
        <p className="eyebrow hidden px-7 pt-5 pb-3 text-muted lg:block">
          Your workspace
        </p>
        <nav
          aria-label="Main navigation"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-4"
        >
          {navigation.map(([href, label, Icon]) => {
            const active = href === "/" ? path === "/" : path?.startsWith(href);
            return (
              <a
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm ${active ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:bg-canvas hover:text-ink"}`}
              >
                <Icon size={18} />
                {label}
                {href === "/outreach" && (
                  <span className="ml-auto hidden text-[9px] lg:inline">
                    SOON
                  </span>
                )}
              </a>
            );
          })}
        </nav>
        <div className="absolute right-4 bottom-5 left-4 hidden rounded-xl border border-line bg-canvas p-4 lg:block">
          <ShieldCheck size={19} className="mb-3 text-accent" />
          <p className="text-xs font-semibold">Your next chapter, organised.</p>
          <p className="mt-2 text-[11px] leading-5 text-muted">
            Saved to your account. Every application stays in your hands.
          </p>
          <a
            href="/resume"
            className="mt-3 flex items-center gap-2 text-xs font-medium text-accent"
          >
            Powered by ResumeForge <ArrowUpRight size={13} />
          </a>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-line bg-white/70 px-5 sm:px-9">
          <span className="text-xs text-muted">
            A little more focus. A lot less admin.
          </span>
          <span className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[10px] font-medium">
            <span className="size-1.5 rounded-full bg-[#3b8064]" />
            Private workspace
          </span>
        </header>
        <main
          id="main"
          className="mx-auto max-w-[1400px] px-5 py-8 sm:px-9 sm:py-10"
        >
          {children}
        </main>
        <footer className="mx-5 flex flex-wrap justify-between gap-2 border-t border-line py-5 text-[11px] text-muted sm:mx-9">
          <span>Job Hunt Pipeline</span>
          <span>Find your next move. Keep your story yours.</span>
        </footer>
      </div>
    </div>
  );
}
