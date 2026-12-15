import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import { hasWebGL, usePrefersReducedMotion } from "../../hooks/useReducedMotion";
import { useAuth } from "../../context/AuthContext";

const HeroScene = lazy(() => import("./HeroScene"));

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() {}
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** CSS-only stand-in for devices without WebGL (or when 3D effects are switched off). */
export function FallbackOrb() {
  return (
    <div className="relative grid h-full w-full place-items-center" role="img" aria-label="Abstract neural intelligence core">
      <div className="absolute h-[62%] w-[62%] rounded-full bg-[radial-gradient(circle_at_35%_30%,#a99bff,#4b3bd6_45%,#101525_75%)] opacity-80 blur-[1px] shadow-[0_0_120px_20px_rgba(121,87,255,.35)]" />
      {[0.9, 1.2].map((s, i) => <div key={i} className="absolute rounded-full border border-blue/30" style={{ width: `${s * 62}%`, height: `${s * 62}%`, animation: `drift ${14 + i * 6}s linear infinite alternate` }} />)}
    </div>
  );
}

/** Lazy-loaded WebGL hero with graceful fallbacks; pauses rendering when scrolled off-screen. */
export default function HeroVisual() {
  const reduced = usePrefersReducedMotion();
  const { user } = useAuth();
  const off = user?.settings?.appearance?.reduce_effects;
  const wrap = useRef(null);
  const [active, setActive] = useState(true);
  const [gl] = useState(() => hasWebGL());
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0 });
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);
  const fb = <FallbackOrb />;
  return (
    <div ref={wrap} className="h-full w-full">
      {gl && !off ? (
        <Boundary fallback={fb}>
          <Suspense fallback={<div className="grid h-full place-items-center"><div className="h-24 w-24 animate-pulse rounded-full bg-violet/20 blur-xl" /></div>}>
            <HeroScene animate={!reduced} active={active} />
          </Suspense>
        </Boundary>
      ) : fb}
    </div>
  );
}
