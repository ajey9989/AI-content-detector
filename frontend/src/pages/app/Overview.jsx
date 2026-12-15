import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Bot, Clock, FileText, ScanSearch, UserCheck } from "lucide-react";
import { ActivityChart, DistributionDonut } from "../../components/Charts";
import DateRange from "../../components/DateRange";
import { Button, Card, CategoryBadge, Counter, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { api, errMsg } from "../../api/client";
import { fmtDate, pct } from "../../lib/utils";

function KPI({ icon: Icon, label, value, sub, color, decimals, suffix }) {
  return (
    <Card tilt className="p-5">
      <div className="mb-4 flex items-center justify-between"><span className="text-sm text-muted">{label}</span><span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${color}22`, color }}><Icon className="h-[18px] w-[18px]" /></span></div>
      <Counter value={value} decimals={decimals} suffix={suffix} className="font-display text-4xl font-bold" />
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </Card>
  );
}

export default function Overview() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => { setErr(null); api.overview(days).then(setD).catch((e) => setErr(errMsg(e))); }, [days]);
  useEffect(() => { document.title = "Overview — Veritas"; }, []);
  useEffect(load, [load]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  const t = d?.totals;
  return (
    <div>
      <PageHeader title="Overview" subtitle="Live statistics computed from your stored analyses." actions={<DateRange preset={days} onPreset={(x) => { setD(null); setDays(x); }} />} />
      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-36 !rounded-2xl" />)}<Skeleton className="h-96 !rounded-2xl sm:col-span-2 xl:col-span-3" /><Skeleton className="h-96 !rounded-2xl" /></div>
      ) : (<>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KPI icon={FileText} label="Documents analyzed" value={t.completed} sub={`${t.documents} uploaded files · last ${days} days`} color="#7957FF" />
          <KPI icon={Bot} label="AI-generated detected" value={t.ai} sub={t.completed ? `${pct(t.ai / t.completed)} of analyses` : "No analyses yet"} color="#FF7A59" />
          <KPI icon={UserCheck} label="Human-likely detected" value={t.human} sub={t.completed ? `${pct(t.human / t.completed)} of analyses · ${t.mixed} mixed` : "No analyses yet"} color="#3DDBA4" />
          <KPI icon={Clock} label="Avg analysis duration" value={t.avg_processing_ms == null ? null : t.avg_processing_ms / 1000} decimals={2} suffix=" s" sub={t.failed ? `${t.failed} failed in period` : "Model processing time"} color="#42BFFF" />
        </div>
        {d.all_time.total === 0 ? (
          <Card className="mt-5"><EmptyState icon={ScanSearch} title="Nothing to chart yet" text="Run your first analysis and your dashboard will come alive with real data." action={<Button to="/app/detector">Analyze text</Button>} /></Card>
        ) : (
          <div className="mt-5 grid gap-5 xl:grid-cols-[2fr_1fr]">
            <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Analysis trend</h2><p className="mb-4 text-sm text-muted">Completed analyses per day by classification</p><ActivityChart series={d.series} /></Card>
            <Card className="p-5 md:p-6"><h2 className="mb-1 text-lg font-semibold">Detection distribution</h2><p className="mb-4 text-sm text-muted">Classification mix, last {days} days</p><DistributionDonut totals={t} /></Card>
          </div>
        )}
        <Card className="mt-5 p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5 text-violet" />Recent detection activity</h2><Link to="/app/history" className="text-sm text-blue hover:underline">View all</Link></div>
          {!d.recent.length ? <p className="py-6 text-center text-sm text-muted">No recent activity.</p> : (
            <ul className="divide-y divide-white/5">
              {d.recent.map((a) => (
                <li key={a.id}><Link to={a.status === "completed" ? `/app/reports/${a.id}` : "/app/history"} className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-white/[.03]">
                  <div className="min-w-0"><p className="truncate font-medium">{a.title}</p><p className="text-xs text-muted">{fmtDate(a.created_at)} · {a.word_count.toLocaleString()} words</p></div>
                  <div className="flex items-center gap-3"><span className="text-sm text-muted">{pct(a.ai_probability, 1)} AI</span><CategoryBadge category={a.category} status={a.status} /></div>
                </Link></li>
              ))}
            </ul>)}
        </Card>
      </>)}
    </div>
  );
}
