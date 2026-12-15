import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cx, fmtShortDate } from "../lib/utils";
import { usePrefersReducedMotion } from "../hooks/useReducedMotion";

export const COLORS = { ai: "#FF7A59", human: "#3DDBA4", mixed: "#F2C14E", violet: "#7957FF", blue: "#42BFFF", cyan: "#64E8E8" };
const NAMES = { ai: "AI-generated", human: "Human-written", mixed: "Mixed / uncertain" };
const AXIS = { stroke: "#929CB5", fontSize: 12, tickLine: false, axisLine: false };

export function ChartTip({ active, payload, label, labelFmt, unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass !rounded-xl !bg-navy/95 px-3.5 py-2.5 text-xs shadow-xl">
      <p className="mb-1.5 font-semibold text-snow">{labelFmt ? labelFmt(label) : label}</p>
      {payload.map((p) => <p key={p.dataKey || p.name} className="flex items-center justify-between gap-5 text-muted"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />{NAMES[p.dataKey] || p.name}</span><b className="text-snow">{p.value ?? "—"}{unit}</b></p>)}
    </div>
  );
}

/** Legend whose items toggle series on/off. */
export function Legend({ items, hidden, toggle }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Chart legend">
      {items.map(([k, label, color]) => (
        <button key={k} onClick={() => toggle(k)} aria-pressed={!hidden.includes(k)} className={cx("flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition", hidden.includes(k) ? "border-white/10 text-muted line-through opacity-60" : "border-white/15 text-snow hover:bg-white/5")}>
          <i className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{label}
        </button>
      ))}
    </div>
  );
}

export function useHidden() {
  const [hidden, setHidden] = useState([]);
  return [hidden, (k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]))];
}

const fmtBucket = (g) => (v) => { const d = new Date(v + "T00:00:00"); return g === "month" ? d.toLocaleDateString(undefined, { month: "short", year: "2-digit" }) : g === "week" ? `Week of ${fmtShortDate(d)}` : fmtShortDate(d); };

export function ActivityChart({ series, granularity = "day", height = 300 }) {
  const reduced = usePrefersReducedMotion();
  const [hidden, toggle] = useHidden();
  const f = fmtBucket(granularity);
  const empty = !series.some((s) => s.total > 0);
  return (
    <div>
      <div className="mb-3"><Legend hidden={hidden} toggle={toggle} items={[["ai", "AI-generated", COLORS.ai], ["mixed", "Mixed", COLORS.mixed], ["human", "Human-written", COLORS.human]]} /></div>
      <div style={{ height }} className="relative">
        {empty && <p className="absolute inset-0 z-10 grid place-items-center text-sm text-muted">No analyses in this period.</p>}
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>{["ai", "mixed", "human"].map((k) => <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={COLORS[k]} stopOpacity={0.55} /><stop offset="1" stopColor={COLORS[k]} stopOpacity={0.02} /></linearGradient>)}</defs>
            <CartesianGrid stroke="rgba(146,156,181,.1)" vertical={false} />
            <XAxis dataKey="bucket" tickFormatter={f} minTickGap={28} {...AXIS} /><YAxis allowDecimals={false} {...AXIS} />
            <Tooltip content={<ChartTip labelFmt={f} />} cursor={{ stroke: "rgba(255,255,255,.2)" }} />
            {["human", "mixed", "ai"].map((k) => <Area key={k} type="monotone" dataKey={k} stackId="1" stroke={COLORS[k]} strokeWidth={2} fill={`url(#g-${k})`} hide={hidden.includes(k)} isAnimationActive={!reduced} animationDuration={1100} animationEasing="ease-out" />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function VolumeChart({ series, granularity = "day", height = 260 }) {
  const reduced = usePrefersReducedMotion();
  const f = fmtBucket(granularity);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="rgba(146,156,181,.1)" vertical={false} />
          <XAxis dataKey="bucket" tickFormatter={f} minTickGap={28} {...AXIS} /><YAxis allowDecimals={false} {...AXIS} />
          <Tooltip content={<ChartTip labelFmt={f} />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
          <Bar dataKey="total" name="Analyses" fill={COLORS.violet} radius={[6, 6, 0, 0]} isAnimationActive={!reduced} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DurationChart({ series, granularity = "day", height = 260 }) {
  const reduced = usePrefersReducedMotion();
  const f = fmtBucket(granularity);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
          <CartesianGrid stroke="rgba(146,156,181,.1)" vertical={false} />
          <XAxis dataKey="bucket" tickFormatter={f} minTickGap={28} {...AXIS} /><YAxis {...AXIS} tickFormatter={(v) => `${v}ms`} />
          <Tooltip content={<ChartTip labelFmt={f} unit=" ms" />} cursor={{ stroke: "rgba(255,255,255,.2)" }} />
          <Line type="monotone" dataKey="avg_processing_ms" name="Avg duration" stroke={COLORS.cyan} strokeWidth={2.5} dot={{ r: 3, fill: COLORS.cyan }} connectNulls isAnimationActive={!reduced} animationDuration={1100} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistributionDonut({ totals, height = 240 }) {
  const reduced = usePrefersReducedMotion();
  const [hidden, toggle] = useHidden();
  const items = [["ai", "AI-generated", COLORS.ai], ["mixed", "Mixed / uncertain", COLORS.mixed], ["human", "Human-written", COLORS.human]];
  const data = items.filter(([k]) => !hidden.includes(k)).map(([k, name, color]) => ({ key: k, name, color, value: totals[k] }));
  const sum = data.reduce((a, d) => a + d.value, 0);
  return (
    <div>
      <div style={{ height }} className="relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={sum ? data : [{ name: "none", value: 1, color: "rgba(146,156,181,.15)" }]} dataKey="value" innerRadius="64%" outerRadius="92%" paddingAngle={sum ? 3 : 0} stroke="none" isAnimationActive={!reduced} animationDuration={1000}>
              {(sum ? data : [{ color: "rgba(146,156,181,.15)" }]).map((d, i) => <Cell key={i} fill={d.color} />)}
            </Pie>
            {sum > 0 && <Tooltip content={<ChartTip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><p className="font-display text-3xl font-bold">{sum}</p><p className="text-xs text-muted">{sum ? "classified" : "no data"}</p></div></div>
      </div>
      <div className="mt-3 flex justify-center"><Legend items={items.map(([k, l, c]) => [k, `${l} · ${totals[k]}`, c])} hidden={hidden} toggle={toggle} /></div>
    </div>
  );
}
