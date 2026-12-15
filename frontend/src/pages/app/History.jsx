import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, FileText, History as HistoryIcon, Search, Trash2, Type } from "lucide-react";
import { Button, CategoryBadge, Card, EmptyState, ErrorState, Modal, PageHeader, Skeleton } from "../../components/ui";
import { api, errMsg } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import { fmtDate, fmtMs, pct, cx } from "../../lib/utils";

const SORTS = [["created_at", "Date"], ["title", "Title"], ["ai_probability", "AI score"], ["word_count", "Length"], ["processing_ms", "Duration"]];

export default function History() {
  const toast = useToast();
  const [f, setF] = useState({ q: "", category: "", status: "", source: "", date_from: "", date_to: "", sort: "created_at", order: "desc", page: 1 });
  const [qInput, setQInput] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [del, setDel] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { document.title = "Detection History — Veritas"; }, []);
  useEffect(() => { const t = setTimeout(() => setF((x) => (x.q === qInput ? x : { ...x, q: qInput, page: 1 })), 350); return () => clearTimeout(t); }, [qInput]);

  const load = useCallback(() => {
    setLoading(true); setError(null);
    const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));
    api.listAnalyses({ ...params, page_size: 10 }).then(setData).catch((e) => setError(errMsg(e))).finally(() => setLoading(false));
  }, [f]);
  useEffect(load, [load]);
  // keep polling while anything is still processing
  useEffect(() => { if (!data?.items.some((i) => i.status === "processing")) return; const t = setTimeout(load, 1500); return () => clearTimeout(t); }, [data, load]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v, page: 1 }));
  const confirmDelete = async () => {
    setDeleting(true);
    try { await api.deleteAnalysis(del.id); toast.success("Analysis deleted."); setDel(null); if (data.items.length === 1 && f.page > 1) setF((x) => ({ ...x, page: x.page - 1 })); else load(); }
    catch (e) { toast.error(errMsg(e)); } finally { setDeleting(false); }
  };
  const filtered = f.q || f.category || f.status || f.source || f.date_from || f.date_to;

  return (
    <div>
      <PageHeader title="Detection History" subtitle="Every analysis you've run, stored privately to your account." />
      <Card className="mb-5 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-[1.6fr_repeat(3,1fr)_auto_auto]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input aria-label="Search history" placeholder="Search title, file or text…" className="field !pl-9" value={qInput} onChange={(e) => setQInput(e.target.value)} /></div>
          <select aria-label="Category" className="field" value={f.category} onChange={(e) => set("category", e.target.value)}><option value="">All categories</option><option value="ai">AI-generated</option><option value="mixed">Mixed / uncertain</option><option value="human">Human-written</option></select>
          <select aria-label="Status" className="field" value={f.status} onChange={(e) => set("status", e.target.value)}><option value="">All statuses</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="failed">Failed</option></select>
          <select aria-label="Source" className="field" value={f.source} onChange={(e) => set("source", e.target.value)}><option value="">Text & documents</option><option value="text">Text only</option><option value="document">Documents only</option></select>
          <div className="flex gap-2"><input type="date" aria-label="From date" className="field min-w-0" value={f.date_from} max={f.date_to || undefined} onChange={(e) => set("date_from", e.target.value)} /><input type="date" aria-label="To date" className="field min-w-0" value={f.date_to} min={f.date_from || undefined} onChange={(e) => set("date_to", e.target.value)} /></div>
          <div className="flex gap-2">
            <select aria-label="Sort by" className="field min-w-0" value={f.sort} onChange={(e) => set("sort", e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <button aria-label={f.order === "desc" ? "Descending" : "Ascending"} onClick={() => set("order", f.order === "desc" ? "asc" : "desc")} className="grid w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 hover:bg-white/10">{f.order === "desc" ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}</button>
          </div>
        </div>
        {filtered && <button className="mt-3 text-xs text-blue hover:underline" onClick={() => { setQInput(""); setF((x) => ({ ...x, q: "", category: "", status: "", source: "", date_from: "", date_to: "", page: 1 })); }}>Clear all filters</button>}
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : (
        <Card className="overflow-hidden">
          {loading && !data ? <div className="space-y-3 p-5">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
            : !data.items.length ? <EmptyState icon={HistoryIcon} title={filtered ? "No matching analyses" : "No analyses yet"} text={filtered ? "Try adjusting or clearing your filters." : "Run your first detection and it will appear here."} action={!filtered && <Button to="/app/detector">Open AI Detector</Button>} />
            : (<>
              <div className="hidden grid-cols-[2.2fr_1fr_1.1fr_.8fr_.8fr_auto] gap-4 border-b border-white/5 px-5 py-3 text-xs font-medium uppercase tracking-wider text-muted lg:grid"><span>Analysis</span><span>Date</span><span>Category</span><span>AI score</span><span>Duration</span><span className="w-20 text-right">Actions</span></div>
              <ul className={cx("transition-opacity", loading && "opacity-60")}>
                <AnimatePresence initial={false}>
                  {data.items.map((a) => (
                    <motion.li key={a.id} layout exit={{ opacity: 0, height: 0 }} className="grid items-center gap-x-4 gap-y-2 border-b border-white/5 px-5 py-4 last:border-0 hover:bg-white/[.03] lg:grid-cols-[2.2fr_1fr_1.1fr_.8fr_.8fr_auto]">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5">{a.source === "document" ? <FileText className="h-4 w-4 text-blue" /> : <Type className="h-4 w-4 text-violet" />}</div>
                        <div className="min-w-0"><p className="truncate font-medium">{a.title}</p><p className="truncate text-xs text-muted">{a.word_count.toLocaleString()} words{a.source === "document" ? " · original file not retained" : ""}{a.status === "failed" && a.error ? ` · ${a.error}` : ""}</p></div>
                      </div>
                      <span className="text-sm text-muted">{fmtDate(a.created_at)}</span>
                      <span><CategoryBadge category={a.category} status={a.status} /></span>
                      <span className="text-sm font-medium">{pct(a.ai_probability, 1)}</span>
                      <span className="text-sm text-muted">{fmtMs(a.processing_ms)}</span>
                      <div className="flex justify-end gap-1">
                        {a.status === "completed" && <Link to={`/app/reports/${a.id}`} aria-label={`View report for ${a.title}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-snow"><Eye className="h-4 w-4" /></Link>}
                        <button aria-label={`Delete ${a.title}`} onClick={() => setDel(a)} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-ai/10 hover:text-ai"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              <div className="flex items-center justify-between gap-3 border-t border-white/5 px-5 py-3 text-sm text-muted">
                <span>{data.total.toLocaleString()} result{data.total !== 1 && "s"} · Page {data.page} of {data.pages}</span>
                <div className="flex gap-2"><Button variant="secondary" size="sm" icon={ChevronLeft} disabled={f.page <= 1} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))}>Prev</Button><Button variant="secondary" size="sm" disabled={f.page >= data.pages} onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))}>Next<ChevronRight className="h-4 w-4" /></Button></div>
              </div>
            </>)}
        </Card>
      )}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this analysis?" footer={<><Button variant="ghost" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" loading={deleting} onClick={confirmDelete}>Delete permanently</Button></>}>
        <p>“{del?.title}” and its stored text, scores and report will be permanently removed. This can't be undone.</p>
      </Modal>
    </div>
  );
}
