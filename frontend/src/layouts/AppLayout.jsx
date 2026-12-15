import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Bell, ChevronsLeft, FileText, FileUp, History, LayoutDashboard, LogOut, Menu, ScanSearch, Settings, User as UserIcon, X } from "lucide-react";
import { Dropdown, Logo, CategoryBadge } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import { cx, fmtDate } from "../lib/utils";

const NAV = [
  ["Overview", "/app", LayoutDashboard, true], ["AI Detector", "/app/detector", ScanSearch], ["Document Analysis", "/app/documents", FileUp],
  ["Detection History", "/app/history", History], ["Analytics", "/app/analytics", BarChart3], ["Reports", "/app/reports", FileText], ["Settings", "/app/settings", Settings],
];

function NavItems({ collapsed, onNavigate }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Application">
      {NAV.map(([label, to, Icon, end]) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
          className={({ isActive }) => cx("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", isActive ? "text-snow" : "text-muted hover:bg-white/5 hover:text-snow")}>
          {({ isActive }) => (<>
            {isActive && <motion.span layoutId="nav-active" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-xl border border-violet/30 bg-gradient-to-r from-violet/25 to-blue/10" />}
            {isActive && <motion.span layoutId="nav-bar" className="absolute -left-3 top-2 bottom-2 w-1 rounded-full bg-gradient-to-b from-violet to-blue" />}
            <Icon className="relative h-[18px] w-[18px] shrink-0" />
            <AnimatePresence initial={false}>{!collapsed && <motion.span initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={{ opacity: 0, width: 0 }} className="relative overflow-hidden whitespace-nowrap">{label}</motion.span>}</AnimatePresence>
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}

function Notifications() {
  const [items, setItems] = useState([]);
  const [err, setErr] = useState(false);
  const [seen, setSeen] = useState(() => Number(localStorage.getItem("veritas_seen") || 0));
  const load = useCallback(() => api.listAnalyses({ page_size: 6 }).then((r) => { setItems(r.items); setErr(false); }).catch(() => setErr(true)), []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const unread = items.filter((i) => new Date(i.created_at).getTime() > seen).length;
  const markSeen = () => { const n = Date.now(); localStorage.setItem("veritas_seen", n); setSeen(n); };
  return (
    <Dropdown width="w-[min(92vw,380px)]" trigger={({ toggle, open }) => (
      <button onClick={() => { toggle(); load(); if (open) markSeen(); }} aria-label={`Notifications${unread ? `, ${unread} new` : ""}`} aria-expanded={open} className="relative grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 hover:bg-white/10">
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-violet px-1 text-[10px] font-bold">{unread}</span>}
      </button>)}>
      <div className="flex items-center justify-between px-3 py-2"><p className="text-sm font-semibold">Recent activity</p><button onClick={(e) => { e.stopPropagation(); markSeen(); }} className="text-xs text-blue hover:underline">Mark all seen</button></div>
      <div className="max-h-80 overflow-y-auto scroll-thin">
        {err && <p className="px-3 py-4 text-sm text-ai">Couldn't load activity.</p>}
        {!err && !items.length && <p className="px-3 py-6 text-center text-sm text-muted">No analyses yet. Run your first detection.</p>}
        {items.map((i) => (
          <Link key={i.id} to={i.status === "completed" ? `/app/reports/${i.id}` : "/app/history"} className="block rounded-xl px-3 py-2.5 hover:bg-white/5">
            <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-medium">{i.title}</p><CategoryBadge category={i.category} status={i.status} /></div>
            <p className="mt-0.5 text-xs text-muted">{fmtDate(i.created_at)}</p>
          </Link>
        ))}
      </div>
    </Dropdown>
  );
}

export default function AppLayout() {
  const { user, signOut } = useAuth();
    const loc = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("veritas_collapsed") === "1");
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [loc.pathname]);
  const toggle = () => setCollapsed((c) => { localStorage.setItem("veritas_collapsed", c ? "0" : "1"); return !c; });
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="relative flex min-h-screen">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"><div className="aurora opacity-60" /></div>
      <a href="#app-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-violet focus:px-4 focus:py-2">Skip to content</a>

      <motion.aside animate={{ width: collapsed ? 84 : 264 }} transition={{ type: "spring", stiffness: 300, damping: 34 }}
        className="glass sticky top-0 z-30 m-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col p-4 md:flex no-print">
        <Link to="/app" className="mb-8 flex h-10 items-center px-1.5" aria-label="Veritas overview">{collapsed ? <Logo className="[&>svg~*]:hidden" /> : <Logo />}</Link>
        <NavItems collapsed={collapsed} />
        <button onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted hover:bg-white/5 hover:text-snow">
          <motion.span animate={{ rotate: collapsed ? 180 : 0 }}><ChevronsLeft className="h-[18px] w-[18px]" /></motion.span>{!collapsed && "Collapse"}
        </button>
      </motion.aside>

      <AnimatePresence>
        {drawer && (<>
          <motion.div className="fixed inset-0 z-40 bg-ink/70 backdrop-blur-sm md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
          <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 320, damping: 34 }} className="glass fixed inset-y-0 left-0 z-50 w-72 rounded-l-none p-5 md:hidden">
            <div className="mb-8 flex items-center justify-between"><Logo /><button onClick={() => setDrawer(false)} aria-label="Close menu" className="rounded-lg p-2 hover:bg-white/5"><X className="h-5 w-5" /></button></div>
            <NavItems onNavigate={() => setDrawer(false)} />
          </motion.aside>
        </>)}
      </AnimatePresence>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/5 bg-ink/60 px-4 backdrop-blur-xl md:px-8 no-print">
          <button className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 md:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <p className="hidden text-sm text-muted md:block">Welcome back, <span className="font-medium text-snow">{user.name.split(" ")[0]}</span></p>
          <div className="ml-auto flex items-center gap-2">
            <Notifications />
            <Dropdown width="w-64" trigger={({ toggle: t, open }) => (
              <button onClick={t} aria-expanded={open} aria-label="Profile menu" className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-3 hover:bg-white/10">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet to-blue text-xs font-bold">{initials}</span>
                <span className="hidden max-w-28 truncate text-sm font-medium sm:block">{user.name}</span>
              </button>)}>
              <div className="border-b border-white/5 px-3 py-2.5"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-xs text-muted">{user.email}</p></div>
              <Link to="/app/settings" className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5"><UserIcon className="h-4 w-4 text-muted" />Profile & settings</Link>
              <button onClick={signOut} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-ai hover:bg-ai/10"><LogOut className="h-4 w-4" />Sign out</button>
            </Dropdown>
          </div>
        </header>
        <main id="app-main" className="mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-8">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
