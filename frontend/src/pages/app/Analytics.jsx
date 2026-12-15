import { useCallback, useEffect, useState } from "react";
import { ActivityChart, ChartTip, COLORS, DistributionDonut, DurationChart, VolumeChart } from "../../components/Charts";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DateRange from "../../components/DateRange";
import { Card, Counter, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { api, errMsg } from "../../api/client";
import { cx, isoDay, pct } from "../../lib/utils";

const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - (n - 1)); return isoDay(d); };

export default function Analytics() {
  const [preset, setPreset] = useState(30);
  const [range, setRange] = useState({ from: daysAgo(30), to: isoDay(new Date()) });
  const [gran, setGran] = useState("day");
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { document.title = "Analytics — Veritas"; }, []);
  const load = useCallback(() => {
    setErr(null);
    api.analytics({ date_from: range.from, date_to: range.to, granularity: gran }).then(setD).catch((e) => setErr(errMsg(e)));
  }, [range, gran]);
  useEffect(load, [load]);

  const choosePreset = (n) => { setPreset(n); setRange({ from: daysAgo(n), to: isoDay(new Date()) }); setGran(n > 120 ? "month" : n > 45 ? "week" : "day"); };
  const custom = (from, to) => { setPreset(null); if (from && to && from <= to) setRange({ from, to }); };
  const t = d?.totals;

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Trends and breakdowns computed from your stored analyses."
        actions={<><DateRange preset={preset} onPreset={choosePreset} from={range.from} to={range.to} onCustom={custom} />
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label="Group by">{[["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]].map(([k, l]) => <button key={k} aria-pressed={gran === k} onClick={() => setGran(k)} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium transition", gran === k ? "bg-violet text-white" : "text-muted hover:text-snow")}>{l}</button>)}</div></>} />
      {err ? <ErrorState message={err} onRetry={load} /> : !d ? <div className="grid gap-5 lg:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-80 !rounded-2xl" />)}</div> : (<>
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[["Analyses", t.completed, 0, ""], ["Words analyzed", t.words, 0, ""], ["Avg duration", t.avg_processing_ms == null ? null : t.avg_processing_ms / 1000, 2, " s"], ["Avg AI likelihood", t.avg_ai_probability == null ? null : t.avg_ai_probability * 100, 1, "%"], ["Documents", d.sources.document, 0, ""]].map(([l, v, dec, s]) => (
            <Card key={l} className="p-4"><p className="text-xs text-muted">{l}</p><Counter value={v} decimals={dec} suffix={s} className="mt-1 block font-display text-2xl font-bold" /></Card>))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Detection activity over time</h2><p className="mb-4 text-sm text-muted">AI vs. human-likely classifications · toggle series in the legend</p><ActivityChart series={d.series} granularity={gran} /></Card>
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">AI vs. human-likely</h2><p className="mb-4 text-sm text-muted">Classification split for the selected range</p><DistributionDonut totals={t} /></Card>
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Analysis volume</h2><p className="mb-4 text-sm text-muted">Completed analyses per {gran}</p><VolumeChart series={d.series} granularity={gran} /></Card>
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Average processing duration</h2><p className="mb-4 text-sm text-muted">Mean model time per {gran}</p><DurationChart series={d.series} granularity={gran} /></Card>
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">AI-likelihood distribution</h2><p className="mb-4 text-sm text-muted">How many analyses fall into each probability band</p>
            <div className="h-60"><ResponsiveContainer width="100%" height="100%"><BarChart data={d.probability_histogram} margin={{ top: 8, right: 8, left: -18 }}><CartesianGrid stroke="rgba(146,156,181,.1)" vertical={false} /><XAxis dataKey="range" stroke="#929CB5" fontSize={12} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} stroke="#929CB5" fontSize={12} tickLine={false} axisLine={false} /><Tooltip content={<ChartTip />} cursor={{ fill: "rgba(255,255,255,.04)" }} /><Bar dataKey="count" name="Analyses" fill={COLORS.blue} radius={[6, 6, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div></Card>
          <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Document analysis</h2><p className="mb-5 text-sm text-muted">Source and file-type breakdown</p>
            <div className="space-y-4">
              {[["Pasted text", d.sources.text, COLORS.violet], ["Uploaded documents", d.sources.document, COLORS.blue]].map(([l, v, c]) => { const tot = d.sources.text + d.sources.document; return (
                <div key={l}><div className="mb-1.5 flex justify-between text-sm"><span>{l}</span><span className="text-muted">{v} · {tot ? pct(v / tot) : "0%"}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-all duration-1000" style={{ width: tot ? `${(v / tot) * 100}%` : 0, background: c }} /></div></div>); })}
              <div className="flex flex-wrap gap-2 pt-2">{d.document_types.length ? d.document_types.map((x) => <span key={x.type} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm"><b className="uppercase">{x.type}</b> <span className="text-muted">× {x.count}</span></span>) : <p className="text-sm text-muted">No documents uploaded in this range.</p>}</div>
              {t.failed > 0 && <p className="text-sm text-ai">{t.failed} analysis{t.failed > 1 ? "es" : ""} failed in this range.</p>}
            </div></Card>
        </div>
      </>)}
    </div>
  );
}
