import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileText, Play, UploadCloud, X } from "lucide-react";
import { Button, Card, PageHeader } from "../../components/ui";
import { FailedNote, ResultPanel, ScanOverlay, Stat, useAnalysisRunner } from "../../components/Analysis";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { api, errMsg } from "../../api/client";
import { cx, fmtBytes } from "../../lib/utils";

const EXT = [".pdf", ".docx", ".txt"];

export default function Documents() {
  const toast = useToast();
  const { user } = useAuth();
  const input = useRef(null);
  const resultRef = useRef(null);
  const [limits, setLimits] = useState({ max_upload_mb: 10, min_words: 40 });
  const [sync, setSync] = useState(false);
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [up, setUp] = useState({ status: "idle", progress: 0, data: null, error: null }); // idle|uploading|extracting|ready|error
  const runner = useAnalysisRunner({
    onDone: (a) => { if (user.settings.notifications.analysis_complete) toast.success(`Document analyzed — ${Math.round(a.ai_probability * 100)}% AI likelihood.`); setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 150); },
  });
  useEffect(() => { document.title = "Document Analysis — Veritas"; api.health().then((h) => { setLimits({ max_upload_mb: h.max_upload_mb, min_words: h.min_words }); setSync(h.analysis_mode === "sync"); }).catch(() => {}); }, []);

  const reset = () => { setFile(null); setUp({ status: "idle", progress: 0, data: null, error: null }); runner.reset(); if (input.current) input.current.value = ""; };

  const choose = useCallback(async (f) => {
    runner.reset();
    const ext = "." + f.name.split(".").pop().toLowerCase();
    setFile(f);
    if (!EXT.includes(ext)) return setUp({ status: "error", progress: 0, data: null, error: `Unsupported file type "${ext}". Use PDF, DOCX or TXT.` });
    if (f.size === 0) return setUp({ status: "error", progress: 0, data: null, error: "This file is empty." });
    if (f.size > limits.max_upload_mb * 1048576) return setUp({ status: "error", progress: 0, data: null, error: `File is larger than ${limits.max_upload_mb} MB.` });
    setUp({ status: "uploading", progress: 0, data: null, error: null });
    try {
      const data = await api.extract(f, (p) => setUp((s) => ({ ...s, progress: p, status: p >= 1 ? "extracting" : "uploading" })));
      setUp({ status: "ready", progress: 1, data, error: null });
    } catch (e) { setUp({ status: "error", progress: 0, data: null, error: errMsg(e) }); }
  }, [limits, runner]);

  const onDrop = (e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) choose(f); };
  const d = up.data;
  const short = d && d.stats.word_count < limits.min_words;
  const analyze = () => runner.run({ text: d.text, title: d.filename, source: "document", filename: d.filename, file_type: d.file_type });
  const busy = runner.phase === "running";

  return (
    <div>
      <PageHeader title="Document Analysis" subtitle="Upload a PDF, DOCX or TXT file. We extract the text, show you a preview, then analyze it." />
      <Card className="relative p-4 md:p-6">
        {busy && <ScanOverlay stage={runner.stage} label="Analyzing document" indeterminate={sync} />}
        {!file ? (
          <div role="button" tabIndex={0} aria-label="Upload a document" onClick={() => input.current.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
            className={cx("flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-20 text-center transition-all", drag ? "scale-[1.01] border-blue bg-blue/5" : "border-white/15 hover:border-violet/60 hover:bg-white/[.03]")}>
            <motion.div animate={{ y: drag ? -6 : 0 }} className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-violet/30 to-blue/20 ring-1 ring-white/10"><UploadCloud className="h-8 w-8" /></motion.div>
            <p className="font-display text-xl font-semibold">Drag & drop a document</p>
            <p className="mt-1 text-sm text-muted">or click to browse · PDF, DOCX, TXT · up to {limits.max_upload_mb} MB</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.03] p-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-violet/15"><FileText className="h-6 w-6 text-violet" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{file.name}</p>
                <p className="text-xs text-muted">{fmtBytes(file.size)} · {up.status === "uploading" ? `Uploading ${Math.round(up.progress * 100)}%` : up.status === "extracting" ? "Extracting text…" : up.status === "ready" ? "Text extracted" : up.status === "error" ? "Failed" : ""}</p>
                {(up.status === "uploading" || up.status === "extracting") && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><motion.div className={cx("h-full rounded-full bg-gradient-to-r from-violet to-blue", up.status === "extracting" && "animate-pulse")} animate={{ width: `${Math.max(4, up.progress * 100)}%` }} /></div>)}
              </div>
              {up.status === "ready" && <CheckCircle2 className="h-5 w-5 shrink-0 text-human" />}
              <button onClick={reset} aria-label="Remove file" className="rounded-lg p-2 text-muted hover:bg-white/5 hover:text-snow"><X className="h-5 w-5" /></button>
            </div>
            {up.status === "error" && <FailedNote message={up.error} onRetry={reset} />}
            <AnimatePresence>
              {d && (
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Stat label="Words" value={d.stats.word_count.toLocaleString()} /><Stat label="Sentences" value={d.stats.sentence_count} />
                    <Stat label="Type" value={d.file_type.toUpperCase()} sub={d.meta.pages ? `${d.meta.pages} pages` : undefined} /><Stat label="Characters" value={d.stats.char_count.toLocaleString()} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium">Extracted text preview{d.truncated && <span className="ml-2 text-xs text-unsure">(truncated to the character limit)</span>}</p>
                    <div className="scroll-thin max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/5 bg-ink/50 p-4 text-sm leading-7 text-snow/85">{d.text.slice(0, 4000)}{d.text.length > 4000 && <span className="text-muted">… ({(d.text.length - 4000).toLocaleString()} more characters)</span>}</div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className={cx("text-sm", short ? "text-unsure" : "text-muted")}>{short ? `Too short to analyze: ${d.stats.word_count} words (minimum ${limits.min_words}).` : "Text extracted successfully. Ready to analyze."}</p>
                    <Button size="lg" icon={Play} onClick={analyze} disabled={short || busy} loading={busy}>Analyze document</Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        <input ref={input} type="file" accept=".pdf,.docx,.txt" hidden onChange={(e) => e.target.files[0] && choose(e.target.files[0])} />
      </Card>
      <div ref={resultRef} className="mt-6 scroll-mt-24">
        {runner.phase === "error" && <FailedNote message={runner.error} onRetry={runner.reset} />}
        {runner.phase === "done" && <><p className="mb-3 text-sm text-muted">Result for <b className="text-snow">{file?.name}</b></p><ResultPanel result={runner.result} text={d?.text} /></>}
      </div>
    </div>
  );
}
