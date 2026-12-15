import { cx } from "../lib/utils";

export default function DateRange({ preset, onPreset, from, to, onCustom, presets = [7, 30, 90, 365] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label="Date range">
        {presets.map((d) => (
          <button key={d} onClick={() => onPreset(d)} aria-pressed={preset === d} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium transition", preset === d ? "bg-violet text-white shadow" : "text-muted hover:text-snow")}>{d === 365 ? "1y" : `${d}d`}</button>
        ))}
      </div>
      {onCustom && <>
        <input type="date" aria-label="From date" className="field !w-auto !py-2" value={from || ""} max={to || undefined} onChange={(e) => onCustom(e.target.value, to)} />
        <span className="text-muted">→</span>
        <input type="date" aria-label="To date" className="field !w-auto !py-2" value={to || ""} min={from || undefined} onChange={(e) => onCustom(from, e.target.value)} />
      </>}
    </div>
  );
}
