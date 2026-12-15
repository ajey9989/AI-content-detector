export const cx = (...a) => a.filter(Boolean).join(" ");
export const pct = (p, d = 0) => (p == null ? "—" : `${(p * 100).toFixed(d)}%`);
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");
export const fmtShortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—");
export const fmtMs = (ms) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`);
export const fmtBytes = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`);
export const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const CATEGORY = {
  ai: { label: "Likely AI-generated", short: "AI", color: "#FF7A59", cls: "text-ai bg-ai/10 border-ai/30" },
  human: { label: "Likely human-written", short: "Human", color: "#3DDBA4", cls: "text-human bg-human/10 border-human/30" },
  mixed: { label: "Mixed or uncertain", short: "Mixed", color: "#F2C14E", cls: "text-unsure bg-unsure/10 border-unsure/30" },
};

export const SAMPLE_TEXT =
  "Artificial intelligence has fundamentally transformed the landscape of modern education. Furthermore, it is important to note that these technologies offer numerous benefits, including personalized learning experiences, enhanced accessibility, and improved administrative efficiency. In conclusion, the integration of AI in education represents a significant opportunity for institutions seeking to foster innovation and improve student outcomes.\n\nMy grandmother never trusted calculators. She'd scribble sums on the back of envelopes at the kitchen table, muttering, and somehow she was never wrong. I tried explaining that the machine was faster; she just tapped her temple and said the brain needs its exercise too. I think about that every time I reach for my phone to split a restaurant bill.";
