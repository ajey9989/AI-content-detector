import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, ExternalLink, Info, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { api, downloadReport, errMsg } from "../api/client";
import { Button, Card, Counter } from "./ui";
import { useToast } from "../context/ToastContext";
import { CATEGORY, cx, fmtMs, pct } from "../lib/utils";

export const STEPS = [
  { key: "init", label: "Initializing detection engine", stages: ["queued", "initializing"] },
  { key: "proc", label: "Processing text", stages: ["preprocessing"] },
  { key: "ling", label: "Evaluating linguistic patterns", stages: ["scoring_chunks"] },
  { key: "sent", label: "Analyzing sentence characteristics", stages: ["scoring_sentences"] },
  { key: "gen", label: "Generating detection results", stages: ["finalizing"] },
];
const stepIndex = (stage) => Math.max(0, STEPS.findIndex((s) => s.stages.includes(stage)));

/** Creates an analysis then polls the backend; `stage` is the pipeline stage the server actually reports. */
export function useAnalysisRunner({ onDone } = {}) {
  const toast = useToast();
  const [state, setState] = useState({ phase: "idle", stage: null, result: null, error: null });
  const timer = useRef(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; clearTimeout(timer.current); }, []);

  const poll = useCallback(async (id) => {
    try {
      const a = await api.getAnalysis(id);
      if (!alive.current) return;
      if (a.status === "completed") { setState({ phase: "done", stage: "completed", result: a, error: null }); onDone?.(a); return; }
      if (a.status === "failed") { setState({ phase: "error", stage: "failed", result: null, error: a.error || "Analysis failed." }); return; }
      setState((s) => ({ ...s, stage: a.stage }));
      timer.current = setTimeout(() => poll(id), 350);
    } catch (e) {
      if (alive.current) setState({ phase: "error", stage: null, result: null, error: errMsg(e) });
    }
  }, [onDone]);

  const run = useCallback(async (payload) => {
    clearTimeout(timer.current);
    setState({ phase: "running", stage: "queued", result: null, error: null });
    try { const a = await api.createAnalysis(payload); poll(a.id); } catch (e) {
      const m = errMsg(e); setState({ phase: "error", stage: null, result: null, error: m }); toast.error(m);
    }
  }, [poll, toast]);

  const reset = useCallback(() => { clearTimeout(timer.current); setState({ phase: "idle", stage: null, result: null, error: null }); }, []);
  return { ...state, run, reset };
}

export function ProgressSteps({ stage }) {
  const cur = stepIndex(stage);
  return (
    <ol className="space-y-3" aria-live="polite" aria-label="Analysis progress">
      {STEPS.map((s, i) => {
        const done = i < cur, active = i === cur;
        return (
          <motion.li key={s.key} initial={{ opacity: 0, x: -12 }} animate={{ opacity: i <= cur ? 1 : 0.35, x: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center gap-3">
            <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs", done ? "border-human/40 bg-human/15 text-human" : active ? "border-blue/50 bg-blue/15 text-blue" : "border-white/10 text-muted")}>
              {done ? <Check className="h-4 w-4" /> : active ? <Loader2 className="h-4 w-4 animate-spin" /> : i + 1}
            </span>
            <span className={cx("text-sm", active ? "font-medium text-snow" : done ? "text-snow/70" : "text-muted")}>{s.label}{active && "…"}</span>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** Scanning overlay shown while a request is genuinely in flight. */
export function ScanOverlay({ stage, label = "Analyzing", indeterminate = false }) {
  return (
    <div className="glass absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 overflow-hidden !rounded-2xl !bg-ink/80 p-6">
      <div className="scanline" />
      <div className="relative"><div className="absolute inset-0 animate-ping rounded-full bg-violet/30" /><div className="relative grid h-14 w-14 place-items-center rounded-full border border-violet/50 bg-navy"><Loader2 className="h-6 w-6 animate-spin text-cyan" /></div></div>
      <p className="font-display text-xl font-semibold">{label}</p>
      {indeterminate ? <p className="max-w-xs text-center text-sm text-muted">Running the detection model on the server. This usually takes a few seconds.</p> : <ProgressSteps stage={stage} />}
    </div>
  );
}

export function Gauge({ value, category, size = 220 }) {
  const color = CATEGORY[category]?.color || "#7957FF";
  const r = size / 2 - 16, c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`AI likelihood ${pct(value)}`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={color} /><stop offset="1" stopColor="#42BFFF" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(146,156,181,.14)" strokeWidth="12" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#gg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} style={{ filter: `drop-shadow(0 0 10px ${color}88)` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><Counter value={Math.round(value * 100)} suffix="%" className="font-display text-5xl font-bold" /><p className="mt-1 text-xs uppercase tracking-widest text-muted">AI likelihood</p></div>
      </div>
    </div>
  );
}

const SENT_CLS = { ai: "sent-ai", human: "sent-human", mixed: "sent-unsure" };

export function HighlightedText({ text, sentences }) {
  const [sel, setSel] = useState(null);
  if (!text) {
    const sc = (sentences || []).filter((x) => x.scored);
    const n = (k) => sc.filter((x) => x.label === k).length;
    return (
      <div>
        <p className="mb-4 text-sm text-muted">The original text isn't stored (text retention is off), so it can't be re-displayed. Only the sentence scores were saved:</p>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Higher AI likelihood" value={n("ai")} /><Stat label="Uncertain" value={n("mixed")} /><Stat label="Higher human likelihood" value={n("human")} />
        </div>
        <p className="mt-3 text-xs text-muted">{sc.length} of {(sentences || []).length} sentences were long enough to score individually. Run a new analysis to see highlights.</p>
      </div>
    );
  }
  const parts = [];
  let pos = 0;
  (sentences || []).forEach((s, i) => {
    if (s.start < pos || s.end > text.length) return;
    if (s.start > pos) parts.push(<span key={`g${i}`}>{text.slice(pos, s.start)}</span>);
    const body = text.slice(s.start, s.end);
    parts.push(s.scored
      ? <mark key={i} tabIndex={0} onMouseEnter={() => setSel(s)} onFocus={() => setSel(s)} onClick={() => setSel(s)} aria-label={`${body}. AI likelihood ${pct(s.ai_probability)}`}
          className={cx("cursor-pointer rounded px-0.5 text-snow transition-[filter] hover:brightness-150", SENT_CLS[s.label], sel === s && "ring-1 ring-white/40")}>{body}</mark>
      : <span key={i} className="text-snow/70">{body}</span>);
    pos = s.end;
  });
  if (pos < text.length) parts.push(<span key="tail">{text.slice(pos)}</span>);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {[["ai", "Higher AI likelihood (≥70%)"], ["mixed", "Uncertain"], ["human", "Higher human likelihood (≤30%)"]].map(([k, l]) => <span key={k} className="flex items-center gap-1.5"><i className={cx("h-2.5 w-2.5 rounded-sm", SENT_CLS[k])} />{l}</span>)}
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm border border-white/20" />Too short to score</span>
      </div>
      <div className="scroll-thin max-h-[380px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/5 bg-ink/50 p-4 text-[15px] leading-8">{parts}</div>
      <p className="mt-2 min-h-5 text-xs text-muted" aria-live="polite">
        {sel ? <>Selected sentence — AI likelihood <b className="text-snow">{pct(sel.ai_probability, 1)}</b> · Human likelihood <b className="text-snow">{pct(1 - sel.ai_probability, 1)}</b> ({CATEGORY[sel.label].label.toLowerCase()})</> : "Hover or focus a highlighted sentence to see its model score."}
      </p>
    </div>
  );
}

export function Stat({ label, value, sub }) {
  return <div className="rounded-xl border border-white/5 bg-white/[.03] p-3.5"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-display text-xl font-semibold">{value}</p>{sub && <p className="text-[11px] text-muted">{sub}</p>}</div>;
}

export function Disclaimer({ className }) {
  return <p className={cx("flex gap-2 rounded-xl border border-unsure/25 bg-unsure/5 p-3 text-xs leading-relaxed text-unsure/90", className)}><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />AI detection is probabilistic and not definitive proof of authorship. Scores can be wrong, especially for short, edited, technical or non-native writing.</p>;
}

export function ResultPanel({ result, text }) {
  const toast = useToast();
  const [dl, setDl] = useState(false);
  const cat = CATEGORY[result.category];
  const stats = result.details?.stats || {};
  const scored = (result.sentences || []).filter((s) => s.scored);
  const download = async () => { setDl(true); try { await downloadReport(result.id); } catch (e) { toast.error(errMsg(e), "Download failed"); } finally { setDl(false); } };
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="space-y-5">
      <Card className="p-6 md:p-8">
        <div className="flex flex-col items-center gap-8 md:flex-row">
          <Gauge value={result.ai_probability} category={result.category} />
          <div className="w-full flex-1">
            <span className={cx("inline-flex rounded-full border px-3 py-1 text-sm font-semibold", cat.cls)}>{cat.label}</span>
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="AI likelihood" value={pct(result.ai_probability, 1)} />
              <Stat label="Human likelihood" value={pct(result.human_probability, 1)} sub="1 − AI (two-class model)" />
              <Stat label="Processing time" value={fmtMs(result.processing_ms)} />
              <Stat label="Scored sentences" value={`${scored.length}/${result.sentence_count}`} sub="≥8 words each" />
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button to={`/app/reports/${result.id}`} variant="secondary" size="sm" icon={ExternalLink}>View report</Button>
              <Button onClick={download} loading={dl} size="sm" icon={Download}>Download PDF</Button>
            </div>
          </div>
        </div>
        <p className="mt-6 flex items-start gap-2 text-xs text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" />Likelihoods are the model's raw output probabilities and are not calibrated confidence values. Category thresholds: ≥70% AI, ≤30% human, otherwise mixed/uncertain.</p>
      </Card>
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-6"><h3 className="mb-4 text-lg font-semibold">Sentence-level analysis</h3><HighlightedText text={text || result.text} sentences={result.sentences} /></Card>
        <Card className="p-6">
          <h3 className="mb-4 text-lg font-semibold">Text statistics</h3>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Words" value={result.word_count.toLocaleString()} /><Stat label="Characters" value={result.char_count.toLocaleString()} />
            <Stat label="Sentences" value={stats.sentence_count ?? result.sentence_count} /><Stat label="Paragraphs" value={stats.paragraph_count ?? "—"} />
            <Stat label="Avg sentence" value={`${stats.avg_sentence_words ?? "—"} w`} /><Stat label="Avg word" value={`${stats.avg_word_length ?? "—"} ch`} />
            <Stat label="Unique words" value={stats.unique_word_ratio != null ? pct(stats.unique_word_ratio) : "—"} />
            <Stat label="Provider" value={result.provider} />
          </div>
          <p className="mt-4 break-words text-xs text-muted">Model: {result.model_name}</p>
          <Disclaimer className="mt-4" />
        </Card>
      </div>
    </motion.div>
  );
}

export function FailedNote({ message, onRetry }) {
  return (
    <Card className="border-ai/30 p-6" role="alert">
      <div className="flex items-start gap-3"><XCircle className="mt-0.5 h-5 w-5 shrink-0 text-ai" /><div><p className="font-semibold text-ai">Analysis failed</p><p className="mt-1 text-sm text-muted">{message}</p>{onRetry && <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>Dismiss</Button>}</div></div>
    </Card>
  );
}
