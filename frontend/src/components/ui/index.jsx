import { forwardRef, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useInView, useMotionValue } from "framer-motion";
import { Link } from "react-router-dom";
import { Loader2, X } from "lucide-react";
import { cx } from "../../lib/utils";
import { usePrefersReducedMotion } from "../../hooks/useReducedMotion";

export function Logo({ className = "" }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight", className)}>
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7957FF" /><stop offset="1" stopColor="#42BFFF" /></linearGradient></defs>
        <rect width="32" height="32" rx="9" fill="#171D30" /><circle cx="16" cy="16" r="8" fill="none" stroke="url(#lg)" strokeWidth="2.4" /><circle cx="16" cy="16" r="3" fill="url(#lg)" />
      </svg>
      Veritas
    </span>
  );
}

const VARIANTS = {
  primary: "btn-grad text-white hover:brightness-110",
  secondary: "bg-white/5 border border-white/10 text-snow hover:bg-white/10",
  ghost: "text-muted hover:text-snow hover:bg-white/5",
  danger: "bg-ai/10 border border-ai/30 text-ai hover:bg-ai/20",
};
const SIZES = { sm: "px-3 py-1.5 text-sm rounded-lg", md: "px-5 py-2.5 text-sm rounded-xl", lg: "px-7 py-3.5 text-base rounded-2xl" };

/** Button / link with press feedback. `to` renders a router Link, `href` an anchor. */
export const Button = forwardRef(function Button({ variant = "primary", size = "md", loading, icon: Icon, to, href, className, children, disabled, ...rest }, ref) {
  const cls = cx("inline-flex select-none items-center justify-center gap-2 font-semibold transition-[filter,background,transform] duration-200 disabled:cursor-not-allowed disabled:opacity-50", VARIANTS[variant], SIZES[size], className);
  const inner = <>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon && <Icon className="h-4 w-4" />}{children}</>;
  const tap = { whileTap: { scale: 0.96 }, transition: { type: "spring", stiffness: 500, damping: 30 } };
  if (to) return <motion.span {...tap} className="inline-flex"><Link ref={ref} to={to} className={cls} {...rest}>{inner}</Link></motion.span>;
  if (href) return <motion.span {...tap} className="inline-flex"><a ref={ref} href={href} className={cls} {...rest}>{inner}</a></motion.span>;
  return <motion.button ref={ref} {...tap} disabled={disabled || loading} className={cls} {...rest}>{inner}</motion.button>;
});

/** Subtle magnetic pull toward the cursor. Use sparingly (hero CTAs). Disabled for reduced motion / touch. */
export function Magnetic({ children, strength = 0.25 }) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  const move = (e) => {
    if (reduced || e.pointerType === "touch") return;
    const r = ref.current.getBoundingClientRect();
    animate(x, (e.clientX - r.left - r.width / 2) * strength, { type: "spring", stiffness: 300, damping: 20 });
    animate(y, (e.clientY - r.top - r.height / 2) * strength, { type: "spring", stiffness: 300, damping: 20 });
  };
  const leave = () => { animate(x, 0, { type: "spring", stiffness: 300, damping: 20 }); animate(y, 0, { type: "spring", stiffness: 300, damping: 20 }); };
  return <motion.div ref={ref} style={{ x, y }} onPointerMove={move} onPointerLeave={leave} className="inline-flex">{children}</motion.div>;
}

/** Glass panel; `tilt` adds a 3D hover tilt that follows the pointer. */
export function Card({ children, className, tilt = false, hover = false, as: Tag = "div", ...rest }) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef(null);
  const onMove = (e) => {
    if (!tilt || reduced || e.pointerType === "touch") return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg) translateZ(0)`;
  };
  const onLeave = () => { if (ref.current) ref.current.style.transform = ""; };
  return <Tag ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={cx("glass", (hover || tilt) && "glass-hover", className)} {...rest}>{children}</Tag>;
}

export function Skeleton({ className }) { return <div className={cx("skeleton", className)} aria-hidden="true" />; }

/** Number that counts up when scrolled into view. */
export function Counter({ value, decimals = 0, suffix = "", className }) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const [v, setV] = useState(reduced ? value : 0);
  useEffect(() => {
    if (value == null) return;
    if (reduced || !inView) { if (reduced) setV(value); return; }
    const c = animate(0, value, { duration: 1.2, ease: [0.16, 1, 0.3, 1], onUpdate: setV });
    return () => c.stop();
  }, [value, inView, reduced]);
  return <span ref={ref} className={className}>{value == null ? "—" : `${v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`}</span>;
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-center justify-center p-4 no-print" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/75 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }} className="glass relative w-full max-w-md p-6">
            <button onClick={onClose} aria-label="Close dialog" className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-white/5 hover:text-snow"><X className="h-4 w-4" /></button>
            <h3 className="mb-3 pr-8 text-xl font-semibold">{title}</h3>
            <div className="text-sm text-muted">{children}</div>
            {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Animated dropdown anchored to a trigger; closes on outside click / Escape. */
export function Dropdown({ trigger, children, align = "right", width = "w-72" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const click = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", click); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }} transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={cx("glass absolute top-full z-50 mt-2 overflow-hidden p-1.5 !bg-navy/95", width, align === "right" ? "right-0" : "left-0")} onClick={() => setOpen(false)}>
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={cx("flex items-start justify-between gap-4 py-3", disabled ? "opacity-50" : "cursor-pointer")}>
      <span><span className="block text-sm font-medium">{label}</span>{description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-violet" : "bg-white/15")}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow", checked ? "right-0.5" : "left-0.5")} />
      </button>
    </label>
  );
}

export function Accordion({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <Card key={it.q} className="overflow-hidden">
          <button className="flex w-full items-center justify-between gap-4 p-5 text-left font-display text-lg font-semibold" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {it.q}
            <motion.span animate={{ rotate: open === i ? 45 : 0 }} className="text-2xl leading-none text-violet">+</motion.span>
          </button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                <p className="px-5 pb-5 leading-relaxed text-muted">{it.a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/5">{Icon && <Icon className="h-6 w-6 text-violet" />}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="glass border-ai/30 p-6 text-center" role="alert">
      <p className="font-semibold text-ai">Something went wrong</p>
      <p className="mt-1 text-sm text-muted">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-bold md:text-4xl">{title}</h1>{subtitle && <p className="mt-1.5 max-w-2xl text-muted">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-snow/90">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-ai" role="alert">{error}</p>}
    </div>
  );
}

export function CategoryBadge({ category, status }) {
  if (status === "failed") return <span className="inline-flex rounded-full border border-ai/30 bg-ai/10 px-2.5 py-0.5 text-xs font-medium text-ai">Failed</span>;
  if (status === "processing") return <span className="inline-flex items-center gap-1.5 rounded-full border border-blue/30 bg-blue/10 px-2.5 py-0.5 text-xs font-medium text-blue"><Loader2 className="h-3 w-3 animate-spin" />Processing</span>;
  const m = { ai: ["AI-generated", "text-ai bg-ai/10 border-ai/30"], human: ["Human-written", "text-human bg-human/10 border-human/30"], mixed: ["Mixed / uncertain", "text-unsure bg-unsure/10 border-unsure/30"] }[category];
  return m ? <span className={cx("inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium", m[1])}>{m[0]}</span> : null;
}
