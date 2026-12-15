import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Button, Logo } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { cx } from "../lib/utils";

const LINKS = [["Home", "/"], ["Features", "/#features"], ["How It Works", "/#how-it-works"], ["About", "/#about"]];

export default function PublicLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname, loc.hash]);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 24);
    h(); window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);

  return (
    <div className="relative min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-violet focus:px-4 focus:py-2">Skip to content</a>
      <header className={cx("fixed inset-x-0 top-0 z-50 transition-all duration-500", scrolled ? "border-b border-white/5 bg-ink/70 backdrop-blur-xl" : "bg-transparent")}>
        <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:h-[72px]" aria-label="Primary">
          <Link to="/" aria-label="Veritas home"><Logo /></Link>
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map(([l, to]) => (
              <li key={l}><Link to={to} className="rounded-lg px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-white/5 hover:text-snow">{l}</Link></li>
            ))}
          </ul>
          <div className="hidden items-center gap-2 md:flex">
            {user ? <Button to="/app" size="sm">Open dashboard</Button> : <>
              <Button to="/signin" variant="ghost" size="sm">Sign In</Button>
              <Button to="/register" size="sm">Get Started</Button>
            </>}
          </div>
          <button className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-white/5 bg-ink/95 backdrop-blur-xl md:hidden">
              <div className="flex flex-col gap-1 p-4">
                {LINKS.map(([l, to]) => <Link key={l} to={to} className="rounded-xl px-4 py-3 font-medium hover:bg-white/5">{l}</Link>)}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {user ? <Button to="/app" className="col-span-2">Open dashboard</Button> : <><Button to="/signin" variant="secondary">Sign In</Button><Button to="/register">Get Started</Button></>}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <main id="main"><Outlet /></main>
      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-sm text-muted md:flex-row">
          <Logo />
          <p className="max-w-xl text-center md:text-right">AI detection is probabilistic and is not proof of authorship. Never use a single score as the sole basis for a consequential decision.</p>
        </div>
      </footer>
    </div>
  );
}
