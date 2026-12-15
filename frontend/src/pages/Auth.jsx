import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Card, Field, Logo } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api, errMsg } from "../api/client";

function Shell({ title, subtitle, children, footer }) {
  useEffect(() => { document.title = `${title} — Veritas`; }, [title]);
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-5">
      <div className="aurora" /><div className="bg-grid absolute inset-0" />
      <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="relative z-10 w-full max-w-md">
        <Link to="/" className="mb-7 flex justify-center" aria-label="Veritas home"><Logo className="text-2xl" /></Link>
        <Card className="p-7 sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1><p className="mb-6 mt-1 text-sm text-muted">{subtitle}</p>
          {children}
        </Card>
        <p className="mt-5 text-center text-sm text-muted">{footer}</p>
      </motion.div>
    </div>
  );
}

export function SignIn() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const dest = loc.state?.from || "/app";
  if (user) return <Navigate to={dest} replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await login(f.email, f.password); toast.success("Signed in."); nav(dest, { replace: true }); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Sign in to your detection workspace." footer={<>New here? <Link className="text-blue hover:underline" to="/register">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email"><input id="email" type="email" required autoComplete="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password" htmlFor="password"><input id="password" type="password" required autoComplete="current-password" className="field" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {err && <p className="rounded-lg border border-ai/30 bg-ai/10 px-3 py-2 text-sm text-ai" role="alert">{err}</p>}
        <div className="text-right"><Link to="/forgot-password" className="text-xs text-blue hover:underline">Forgot password?</Link></div>
        <Button type="submit" loading={busy} className="w-full" disabled={!f.email || !f.password}>Sign in</Button>
      </form>
    </Shell>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (user) return <Navigate to="/app" replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await register(f.name, f.email, f.password); toast.success("Account created. Welcome!"); nav("/app", { replace: true }); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your account" subtitle="Start analyzing content in under a minute." footer={<>Already registered? <Link className="text-blue hover:underline" to="/signin">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" htmlFor="name"><input id="name" required autoComplete="name" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" type="email" required autoComplete="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters."><input id="password" type="password" required minLength={8} autoComplete="new-password" className="field" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {err && <p className="rounded-lg border border-ai/30 bg-ai/10 px-3 py-2 text-sm text-ai" role="alert">{err}</p>}
        <Button type="submit" loading={busy} className="w-full" disabled={!f.name || !f.email || f.password.length < 8}>Create account</Button>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { setMsg((await api.forgot({ email })).message); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Reset your password" subtitle="Enter your email and we'll issue a reset link." footer={<Link className="text-blue hover:underline" to="/signin">Back to sign in</Link>}>
      {msg ? <p className="rounded-lg border border-human/30 bg-human/10 px-3 py-3 text-sm text-human" role="status">{msg}</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email" htmlFor="email"><input id="email" type="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {err && <p className="text-sm text-ai" role="alert">{err}</p>}
          <Button type="submit" loading={busy} className="w-full" disabled={!email}>Send reset link</Button>
        </form>)}
    </Shell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const token = sp.get("token");
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.reset({ token, password: pw }); toast.success("Password updated. Please sign in."); nav("/signin"); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Choose a new password" subtitle="Your reset link is single-use." footer={<Link className="text-blue hover:underline" to="/signin">Back to sign in</Link>}>
      {!token ? <p className="text-sm text-ai">This reset link is missing its token.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" htmlFor="pw" hint="At least 8 characters."><input id="pw" type="password" minLength={8} required autoComplete="new-password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          {err && <p className="text-sm text-ai" role="alert">{err}</p>}
          <Button type="submit" loading={busy} className="w-full" disabled={pw.length < 8}>Update password</Button>
        </form>)}
    </Shell>
  );
}
