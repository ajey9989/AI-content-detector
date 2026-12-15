import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, BarChart3, FileText, FileUp, Layers, LockKeyhole, ScanSearch, ShieldAlert, Sparkles } from "lucide-react";
import HeroVisual from "../components/three/HeroVisual";
import { Accordion, Button, Card, Magnetic } from "../components/ui";
import { usePrefersReducedMotion } from "../hooks/useReducedMotion";

gsap.registerPlugin(ScrollTrigger);

const FEATURES = [
  [ScanSearch, "Neural text detection", "A transformer classifier scores your writing and returns the model's real probability — no canned verdicts."],
  [Layers, "Sentence-level highlighting", "Every sentence long enough to score gets its own model pass, so you can see where the signal comes from."],
  [FileUp, "PDF, DOCX & TXT", "Drop a document, preview the extracted text, then analyze it. Corrupt, empty and scanned files are handled gracefully."],
  [BarChart3, "Analytics from real data", "Volume, classification mix and processing time over any date range, computed from your stored analyses."],
  [FileText, "Exportable PDF reports", "Branded reports with scores, model info, statistics and an honest limitations section."],
  [LockKeyhole, "Privacy controls", "Choose whether text is stored, keep it out of reports, set retention, and delete your data at any time."],
];
const STEPS = [
  ["01", "Submit", "Paste text or upload a PDF, DOCX or TXT file. We validate size, type and minimum length up front."],
  ["02", "Analyze", "The text is split into sentences and chunks, scored by the detection model, and aggregated. Progress shown is the pipeline's real stage."],
  ["03", "Interpret", "Review the probability, category, sentence highlights and statistics — then download a report with the caveats included."],
];
const FAQ = [
  { q: "How accurate is the detector?", a: "No AI detector is definitive. Scores are probabilities from a neural classifier and can be wrong — particularly for short, heavily edited, technical or non-native-English text, and for output from newer language models than the classifier was trained on. Treat results as one signal among many." },
  { q: "Do you store my text?", a: "By default analyses are saved to your private history so you can revisit them. In Settings you can turn text storage off (only scores and statistics are kept), exclude text from reports, set automatic retention, or delete everything." },
  { q: "Why is there a minimum length?", a: "Classifiers need enough context to be meaningful. Very short passages produce unreliable probabilities, so the platform requires a minimum word count." },
  { q: "Which model powers it?", a: "A Hugging Face sequence-classification model runs locally on the server by default. The original GPTZero integration is also supported when an API key is configured." },
];

export default function Landing() {
  const root = useRef(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    document.title = "Veritas — AI Content Detector | Know what's human. Detect what's AI.";
    if (reduced) return;
    const ctx = gsap.context(() => {
      gsap.from(".hero-line", { yPercent: 110, opacity: 0, duration: 1.1, ease: "expo.out", stagger: 0.12, delay: 0.1 });
      gsap.from(".hero-fade", { y: 24, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.1, delay: 0.55 });
      gsap.utils.toArray(".reveal").forEach((el) => gsap.from(el, { y: 44, opacity: 0, duration: 0.9, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } }));
      gsap.from(".stagger-card", { y: 50, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.09, scrollTrigger: { trigger: "#features", start: "top 70%", once: true } });
      gsap.from(".step-card", { y: 50, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.15, scrollTrigger: { trigger: "#how-it-works", start: "top 70%", once: true } });
      gsap.to(".hero-visual", { yPercent: 12, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <div ref={root}>
      <section className="hero relative flex min-h-screen items-center overflow-hidden pt-24">
        <div className="aurora" /><div className="bg-grid absolute inset-0" />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-4 px-5 lg:grid-cols-[1.05fr_1fr]">
          <div className="z-10 py-10">
            <p className="hero-fade mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-muted backdrop-blur"><Sparkles className="h-3.5 w-3.5 text-cyan" />Neural content intelligence</p>
            <h1 className="text-[clamp(2.4rem,4.9vw,4.6rem)] font-bold uppercase leading-[0.98]">
              <span className="block overflow-hidden"><span className="hero-line block">Know what's human.</span></span>
              <span className="block overflow-hidden pb-2"><span className="hero-line text-gradient block">Detect what's AI.</span></span>
            </h1>
            <p className="hero-fade mt-7 max-w-xl text-lg leading-relaxed text-muted">Advanced AI-powered content intelligence that analyzes writing patterns, evaluates textual characteristics, and helps distinguish human-written content from AI-generated text.</p>
            <div className="hero-fade mt-9 flex flex-wrap gap-3">
              <Magnetic><Button to="/register" size="lg" icon={ArrowRight}>Start Analyzing</Button></Magnetic>
              <Magnetic><Button href="#features" variant="secondary" size="lg">Explore Features</Button></Magnetic>
            </div>
            <p className="hero-fade mt-6 flex items-center gap-2 text-xs text-muted"><ShieldAlert className="h-4 w-4" />Probabilistic analysis — not proof of authorship.</p>
          </div>
          <div className="hero-visual relative z-0 h-[420px] sm:h-[520px] lg:h-[660px]"><HeroVisual /></div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
      </section>

      <section id="features" className="relative scroll-mt-20 py-28">
        <div className="mx-auto max-w-7xl px-5">
          <div className="reveal mb-14 max-w-2xl"><p className="mb-3 text-sm font-semibold uppercase tracking-widest text-violet">Features</p><h2 className="text-4xl font-bold md:text-5xl">A complete detection workspace, not a text box.</h2></div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, t, d]) => (
              <Card key={t} tilt className="stagger-card p-7">
                <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet/30 to-blue/20 ring-1 ring-white/10"><Icon className="h-6 w-6 text-snow" /></div>
                <h3 className="mb-2 text-xl font-semibold">{t}</h3><p className="leading-relaxed text-muted">{d}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="relative scroll-mt-20 py-28">
        <div className="mx-auto max-w-7xl px-5">
          <div className="reveal mb-14 max-w-2xl"><p className="mb-3 text-sm font-semibold uppercase tracking-widest text-violet">How it works</p><h2 className="text-4xl font-bold md:text-5xl">From raw text to an explainable result.</h2></div>
          <div className="grid gap-5 md:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <Card key={n} className="step-card relative overflow-hidden p-8">
                <span className="text-gradient absolute right-5 top-2 font-display text-8xl font-bold opacity-25">{n}</span>
                <h3 className="relative mb-3 mt-10 text-2xl font-semibold">{t}</h3><p className="relative leading-relaxed text-muted">{d}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="relative scroll-mt-20 py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[1fr_1.1fr]">
          <div className="reveal">
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-violet">About</p>
            <h2 className="mb-5 text-4xl font-bold md:text-5xl">Built to be honest about uncertainty.</h2>
            <p className="mb-4 leading-relaxed text-muted">Veritas started as a hackathon project and grew into a full detection platform. Every figure on screen — scores, statistics, charts — comes from the model and your stored data. Nothing is simulated.</p>
            <p className="leading-relaxed text-muted">Because detection is probabilistic, results are presented with categories, uncertainty bands and clear limitations rather than a single accusatory number.</p>
            <div className="mt-8"><Button to="/register" icon={ArrowRight}>Create free account</Button></div>
          </div>
          <div className="reveal"><Accordion items={FAQ} /></div>
        </div>
      </section>
    </div>
  );
}
