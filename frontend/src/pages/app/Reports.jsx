import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, Eye, FileText, Printer } from "lucide-react";
import { Disclaimer, Gauge, HighlightedText, Stat } from "../../components/Analysis";
import { Button, Card, CategoryBadge, EmptyState, ErrorState, PageHeader, Skeleton, Logo } from "../../components/ui";
import { api, downloadReport, errMsg } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import { CATEGORY, fmtDate, fmtMs, pct } from "../../lib/utils";

export function ReportsList() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(null);
  useEffect(() => { document.title = "Reports — Veritas"; }, []);
  const load = useCallback(() => { setErr(null); api.listAnalyses({ status: "completed", page, page_size: 10 }).then(setData).catch((e) => setErr(errMsg(e))); }, [page]);
  useEffect(load, [load]);
  const dl = async (id) => { setBusy(id); try { await downloadReport(id); } catch (e) { toast.error(errMsg(e), "Download failed"); } finally { setBusy(null); } };
  return (
    <div>
      <PageHeader title="Reports" subtitle="View, print or download a PDF report for any completed analysis." />
      {err ? <ErrorState message={err} onRetry={load} /> : !data ? <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20 !rounded-2xl" />)}</div> : !data.items.length ? (
        <Card><EmptyState icon={FileText} title="No reports yet" text="Reports are generated from completed analyses." action={<Button to="/app/detector">Run an analysis</Button>} /></Card>
      ) : (<>
        <div className="space-y-3">
          {data.items.map((a) => (
            <Card key={a.id} hover className="flex flex-wrap items-center justify-between gap-4 p-4 md:px-6">
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{a.title}</p><p className="text-xs text-muted">{fmtDate(a.created_at)} · {a.word_count.toLocaleString()} words · {pct(a.ai_probability, 1)} AI</p></div>
              <CategoryBadge category={a.category} status={a.status} />
              <div className="flex gap-2"><Button to={`/app/reports/${a.id}`} variant="secondary" size="sm" icon={Eye}>View</Button><Button size="sm" icon={Download} loading={busy === a.id} onClick={() => dl(a.id)}>PDF</Button></div>
            </Card>
          ))}
        </div>
        {data.pages > 1 && <div className="mt-5 flex items-center justify-between text-sm text-muted"><span>Page {data.page} of {data.pages}</span><div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button><Button variant="secondary" size="sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
      </>)}
    </div>
  );
}

export function ReportView() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [a, setA] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = "Report — Veritas"; api.getAnalysis(id).then(setA).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <div><Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => nav("/app/reports")} className="mb-4">Back</Button><ErrorState message={err} /></div>;
  if (!a) return <Skeleton className="h-[600px] !rounded-2xl" />;
  if (a.status !== "completed") return <ErrorState message={a.status === "failed" ? `This analysis failed: ${a.error}` : "This analysis is still processing."} />;
  const cat = CATEGORY[a.category], stats = a.details?.stats || {};
  const dl = async () => { setBusy(true); try { await downloadReport(a.id); } catch (e) { toast.error(errMsg(e), "Download failed"); } finally { setBusy(false); } };
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/reports" className="inline-flex items-center gap-2 text-sm text-muted hover:text-snow"><ArrowLeft className="h-4 w-4" />All reports</Link>
        <div className="flex gap-2"><Button variant="secondary" size="sm" icon={Printer} onClick={() => window.print()}>Print</Button><Button size="sm" icon={Download} loading={busy} onClick={dl}>Download PDF</Button></div>
      </div>
      <Card className="print-area mx-auto max-w-4xl space-y-8 p-6 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5"><Logo /><div className="text-right text-xs text-muted"><p>Analysis ID: <span className="font-mono">{a.id}</span></p><p>{fmtDate(a.created_at)}</p></div></div>
        <div className="flex flex-col items-center gap-8 md:flex-row">
          <Gauge value={a.ai_probability} category={a.category} size={190} />
          <div><h1 className="text-2xl font-bold md:text-3xl">{a.title}</h1><p className="mt-1 text-sm text-muted">{a.source === "document" ? `Uploaded document: ${a.filename}` : "Pasted text"}</p>{a.source === "document" && <p className="mt-1 text-xs text-unsure">The original file is not stored and is not available for re-download.</p>}<span className={`mt-4 inline-flex rounded-full border px-3 py-1 text-sm font-semibold ${cat.cls}`}>{cat.label}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="AI likelihood" value={pct(a.ai_probability, 1)} /><Stat label="Human likelihood" value={pct(a.human_probability, 1)} /><Stat label="Processing" value={fmtMs(a.processing_ms)} /><Stat label="Words" value={a.word_count.toLocaleString()} /></div>
        <section><h2 className="mb-3 text-lg font-semibold">Model information</h2><p className="text-sm text-muted">Provider: <b className="text-snow">{a.provider}</b> · Model: <b className="break-all text-snow">{a.model_name}</b>. Values are the model's raw probabilities (uncalibrated).</p></section>
        <section><h2 className="mb-3 text-lg font-semibold">Text statistics</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Sentences" value={stats.sentence_count ?? a.sentence_count} /><Stat label="Avg sentence" value={`${stats.avg_sentence_words ?? "—"} words`} /><Stat label="Avg word" value={`${stats.avg_word_length ?? "—"} ch`} /><Stat label="Unique words" value={stats.unique_word_ratio != null ? pct(stats.unique_word_ratio) : "—"} /></div></section>
        <section><h2 className="mb-3 text-lg font-semibold">Sentence-level analysis</h2><HighlightedText text={a.text} sentences={a.sentences} /></section>
        <Disclaimer />
      </Card>
    </div>
  );
}
