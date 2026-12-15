"""PDF report generation (ReportLab). Only values stored from the actual analysis are printed."""
import io
from datetime import timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

VIOLET, INK, MUTED = colors.HexColor("#7957FF"), colors.HexColor("#101525"), colors.HexColor("#5b6580")
CATS = {"ai": "Likely AI-generated", "human": "Likely human-written", "mixed": "Mixed or uncertain"}
CAT_COLORS = {"ai": colors.HexColor("#c2410c"), "human": colors.HexColor("#047857"), "mixed": colors.HexColor("#a16207")}


def _clean(s: str) -> str:
    # core PDF fonts are latin-1; replace what they cannot draw instead of crashing
    return escape((s or "").encode("latin-1", "replace").decode("latin-1"))


def build_pdf(a, user, include_text: bool) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm,
                            bottomMargin=18 * mm, title=f"Detection report {str(a.id)[:8]}", author="Veritas AI Detector")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontName="Helvetica-Bold", fontSize=22, textColor=INK, alignment=0)
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], fontName="Helvetica-Bold", fontSize=12, textColor=VIOLET,
                        spaceBefore=14, spaceAfter=6)
    body = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=14, textColor=INK)
    small = ParagraphStyle("s", parent=body, fontSize=8, leading=11, textColor=MUTED)

    def kv(rows):
        t = Table([[Paragraph(f"<b>{_clean(k)}</b>", body), Paragraph(_clean(str(v)), body)] for k, v in rows],
                  colWidths=[45 * mm, 125 * mm])
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#d9deeb")),
                               ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
        return t

    el = [Paragraph("VERITAS <font color='#7957FF'>AI DETECTOR</font>", ParagraphStyle("brand", parent=body, fontName="Helvetica-Bold", fontSize=10)),
          Spacer(1, 6), Paragraph("Content Detection Report", h1),
          HRFlowable(width="100%", color=VIOLET, thickness=1.2, spaceAfter=8)]

    cat = a.category or "mixed"
    verdict = ParagraphStyle("v", parent=body, fontName="Helvetica-Bold", fontSize=15, textColor=CAT_COLORS[cat])
    el += [Paragraph(CATS[cat], verdict), Spacer(1, 4),
           Paragraph(f"AI likelihood <b>{a.ai_probability * 100:.1f}%</b> &nbsp;&nbsp;|&nbsp;&nbsp; Human likelihood "
                     f"<b>{a.human_probability * 100:.1f}%</b>", body)]

    el.append(Paragraph("Report details", h2))
    ref = f"Uploaded document: {a.filename}" if a.source == "document" else "Pasted text"
    el.append(kv([
        ("Analysis ID", str(a.id)), ("Title", a.title), ("Source", ref),
        ("Analyzed on", a.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")), ("Requested by", user.name),
        ("Processing time", f"{(a.processing_ms or 0) / 1000:.2f} s"),
    ]))
    el.append(Paragraph("Model information", h2))
    el.append(kv([("Provider", a.provider), ("Model", a.model_name),
                  ("Output", "Probability that the text is AI-generated, as returned by the model (uncalibrated).")]))

    stats = (a.details or {}).get("stats", {})
    el.append(Paragraph("Text statistics", h2))
    el.append(kv([("Words", f"{a.word_count:,}"), ("Characters", f"{a.char_count:,}"), ("Sentences", stats.get("sentence_count", "-")),
                  ("Avg. sentence length", f"{stats.get('avg_sentence_words', '-')} words"),
                  ("Avg. word length", f"{stats.get('avg_word_length', '-')} characters"),
                  ("Unique-word ratio", stats.get("unique_word_ratio", "-"))]))

    sents = [s for s in (a.sentences or []) if s.get("scored")]
    if sents:
        el.append(Paragraph("Sentence-level results", h2))
        n_ai = sum(s["label"] == "ai" for s in sents)
        n_h = sum(s["label"] == "human" for s in sents)
        el.append(Paragraph(f"{len(sents)} of {len(a.sentences)} sentences were long enough to score individually: "
                            f"{n_ai} higher AI likelihood, {n_h} higher human likelihood, {len(sents) - n_ai - n_h} uncertain.", body))
        rows = [[Paragraph("<b>Sentence</b>", small), Paragraph("<b>AI %</b>", small)]]
        for s in sorted(sents, key=lambda s: -s["ai_probability"])[:15]:
            t = s.get("text") or f"(sentence at characters {s['start']}-{s['end']}; text not retained)"
            t = t if len(t) < 220 else t[:217] + "..."
            rows.append([Paragraph(_clean(t), small), Paragraph(f"{s['ai_probability'] * 100:.0f}%", small)])
        tb = Table(rows, colWidths=[150 * mm, 20 * mm], repeatRows=1)
        tb.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef0fb")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                                ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#d9deeb"))]))
        el += [Spacer(1, 4), Paragraph("Top sentences by AI likelihood (up to 15):", small), tb]

    el.append(Paragraph("Analyzed content", h2))
    if include_text and a.text:
        excerpt = a.text if len(a.text) <= 3500 else a.text[:3500] + " ... [truncated]"
        for para in excerpt.split("\n"):
            if para.strip():
                el.append(Paragraph(_clean(para), body))
    else:
        el.append(Paragraph("The text is not included in this report (text retention is off or text is excluded in privacy settings; the original text is not stored). "
                            f"Reference: {_clean(a.title)}.", body))

    el.append(Paragraph("Limitations and disclaimer", h2))
    el.append(Paragraph(
        "AI-content detection is probabilistic. This report presents a model's estimate and is <b>not proof</b> of authorship. "
        "Detectors can produce false positives (human text flagged as AI) and false negatives, are less reliable on short, "
        "heavily edited, technical or non-native-English writing, and may not recognise output from newer language models. "
        "Do not use this result as the sole basis for academic, employment or disciplinary decisions.", body))
    doc.build(el, onFirstPage=_footer, onLaterPages=_footer)
    return buf.getvalue()


def _footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(20 * mm, 10 * mm, "Veritas AI Detector - probabilistic analysis, not proof of authorship")
    canvas.drawRightString(A4[0] - 20 * mm, 10 * mm, f"Page {doc.page}")
    canvas.restoreState()
