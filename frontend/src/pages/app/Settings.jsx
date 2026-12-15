import { useEffect, useState } from "react";
import { Button, Card, Field, Modal, PageHeader, Toggle } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api, errMsg } from "../../api/client";
import { fmtDate } from "../../lib/utils";

function Section({ title, desc, children }) {
  return <Card className="p-6"><h2 className="text-lg font-semibold">{title}</h2>{desc && <p className="mb-4 mt-1 text-sm text-muted">{desc}</p>}{children}</Card>;
}

export default function Settings() {
  const { user, setUser, signOut } = useAuth();
  const toast = useToast();
  const s = user.settings;
  const [p, setP] = useState({ name: user.name });
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [busy, setBusy] = useState("");
  const [modal, setModal] = useState(null); // 'data' | 'account'
  const [confirmPw, setConfirmPw] = useState("");
  useEffect(() => { document.title = "Settings — Veritas"; }, []);

  const run = async (key, fn, ok) => { setBusy(key); try { await fn(); if (ok) toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); } };
  const save = (patch) => api.updateSettings(patch).then(setUser).then(() => toast.success("Settings saved.")).catch((e) => toast.error(errMsg(e)));
  const dirty = p.name !== user.name;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your profile, privacy and data." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Profile" desc="Your name appears in reports and the profile menu.">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run("profile", async () => setUser(await api.updateProfile(p)), "Profile updated."); }}>
            <Field label="Full name" htmlFor="n"><input id="n" className="field" required maxLength={80} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
            <Button type="submit" loading={busy === "profile"} disabled={!dirty || !p.name.trim()}>Save profile</Button>
          </form>
        </Section>
        <Section title="Account" desc="Account information and password.">
          <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm"><dt className="text-muted">Email</dt><dd>{user.email}</dd><dt className="text-muted">Member since</dt><dd>{fmtDate(user.created_at)}</dd></dl>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run("pw", async () => { await api.changePassword(pw); setPw({ current_password: "", new_password: "" }); }, "Password changed."); }}>
            <Field label="Current password" htmlFor="cp"><input id="cp" type="password" autoComplete="current-password" className="field" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
            <Field label="New password" htmlFor="np" hint="At least 8 characters."><input id="np" type="password" autoComplete="new-password" minLength={8} className="field" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
            <Button type="submit" variant="secondary" loading={busy === "pw"} disabled={!pw.current_password || pw.new_password.length < 8}>Change password</Button>
          </form>
        </Section>
        <Section title="Notifications" desc="In-app toasts shown when an analysis finishes or fails.">
          <div className="divide-y divide-white/5">
            <Toggle label="Analysis complete" description="Show a toast when an analysis finishes." checked={s.notifications.analysis_complete} onChange={(v) => save({ notifications: { ...s.notifications, analysis_complete: v } })} />
            <Toggle label="Analysis failed" description="Show a toast when an analysis fails." checked={s.notifications.analysis_failed} onChange={(v) => save({ notifications: { ...s.notifications, analysis_failed: v } })} />
          </div>
        </Section>
        <Section title="Privacy & appearance">
          <div className="divide-y divide-white/5">
            <Toggle label="Retain analyzed text" description="Off by default: only scores, statistics and filenames are saved and the text is discarded right after analysis. Turn on to keep the full text so sentence highlights can be redisplayed later." checked={s.privacy.retain_text} onChange={(v) => save({ privacy: { ...s.privacy, retain_text: v } })} />
            <Toggle label="Include text in reports" description="Only applies when text retention is on. Otherwise reports reference the title and never print the text." checked={s.privacy.include_text_in_reports} onChange={(v) => save({ privacy: { ...s.privacy, include_text_in_reports: v } })} />
            <Toggle label="Reduce 3D effects" description="Replaces the WebGL hero with a lightweight static visual." checked={s.appearance.reduce_effects} onChange={(v) => save({ appearance: { reduce_effects: v } })} />
          </div>
          <div className="mt-4"><Field label="Automatic data retention" htmlFor="ret" hint="Older analyses are deleted automatically when you run a new analysis or change this setting.">
            <select id="ret" className="field" value={s.retention_days} onChange={(e) => save({ retention_days: Number(e.target.value) })}>{[[0, "Keep until I delete them"], [7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
        </Section>
        <Section title="Danger zone" desc="These actions are permanent.">
          <div className="flex flex-wrap gap-3"><Button variant="danger" onClick={() => setModal("data")}>Delete all analysis history</Button><Button variant="danger" onClick={() => setModal("account")}>Delete account</Button></div>
        </Section>
      </div>
      <Modal open={modal === "data"} onClose={() => setModal(null)} title="Delete all history?" footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" loading={busy === "data"} onClick={() => run("data", async () => { const r = await api.deleteAllData(); setModal(null); toast.success(`Deleted ${r.deleted} analyses.`); })}>Delete everything</Button></>}><p>Every stored analysis, text and report will be permanently removed.</p></Modal>
      <Modal open={modal === "account"} onClose={() => { setModal(null); setConfirmPw(""); }} title="Delete your account?" footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" disabled={!confirmPw} loading={busy === "acct"} onClick={() => run("acct", async () => { await api.deleteAccount(confirmPw); signOut(); })}>Delete account</Button></>}>
        <p className="mb-3">This removes your account and all data permanently. Enter your password to confirm.</p><input type="password" aria-label="Password" className="field" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
      </Modal>
    </div>
  );
}
