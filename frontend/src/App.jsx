import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import PublicLayout from "./layouts/PublicLayout";
import { Skeleton, Button } from "./components/ui";

const Landing = lazy(() => import("./pages/Landing"));
const AppLayout = lazy(() => import("./layouts/AppLayout"));
const Overview = lazy(() => import("./pages/app/Overview"));
const Detector = lazy(() => import("./pages/app/Detector"));
const Documents = lazy(() => import("./pages/app/Documents"));
const History = lazy(() => import("./pages/app/History"));
const Analytics = lazy(() => import("./pages/app/Analytics"));
const Settings = lazy(() => import("./pages/app/Settings"));
const Auth = import("./pages/Auth");
const lazyAuth = (name) => lazy(() => Auth.then((m) => ({ default: m[name] })));
const SignIn = lazyAuth("SignIn"), Register = lazyAuth("Register"), ForgotPassword = lazyAuth("ForgotPassword"), ResetPassword = lazyAuth("ResetPassword");
const ReportsList = lazy(() => import("./pages/app/Reports").then((m) => ({ default: m.ReportsList })));
const ReportView = lazy(() => import("./pages/app/Reports").then((m) => ({ default: m.ReportView })));

function Guard({ children }) {
  const { user, loading, consumeSignOut } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="p-10"><Skeleton className="h-screen" /></div>;
  if (user) return children;
  if (consumeSignOut()) return <Navigate to="/" replace />;
  return <Navigate to="/signin" replace state={{ from: loc.pathname }} />;
}

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" }), 80); return () => clearTimeout(t); }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

const NotFound = () => (
  <div className="grid min-h-screen place-items-center p-6 text-center"><div><p className="text-gradient font-display text-8xl font-bold">404</p><p className="mb-6 mt-2 text-muted">This page doesn't exist.</p><Button to="/">Back home</Button></div></div>
);

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider><ToastProvider>
        <ScrollManager />
        <Suspense fallback={<div className="grid min-h-screen place-items-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-violet border-t-transparent" /></div>}>
          <Routes>
            <Route element={<PublicLayout />}><Route index element={<Landing />} /></Route>
            <Route path="/signin" element={<SignIn />} /><Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} /><Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/app" element={<Guard><AppLayout /></Guard>}>
              <Route index element={<Overview />} /><Route path="detector" element={<Detector />} /><Route path="documents" element={<Documents />} />
              <Route path="history" element={<History />} /><Route path="analytics" element={<Analytics />} />
              <Route path="reports" element={<ReportsList />} /><Route path="reports/:id" element={<ReportView />} /><Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ToastProvider></AuthProvider>
    </BrowserRouter>
  );
}
