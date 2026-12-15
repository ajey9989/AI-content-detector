import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const VIOLET = new THREE.Color("#7957FF"), BLUE = new THREE.Color("#42BFFF"), CYAN = new THREE.Color("#64E8E8");

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function fibonacciSphere(n, radius, jitter = 0.12) {
  const pts = [], phi = Math.PI * (Math.sqrt(5) - 1);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = phi * i;
    const j = 1 + (Math.random() - 0.5) * jitter;
    pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(radius * j));
  }
  return pts;
}

/** Translucent intelligence core with an inner energy kernel. */
function Core() {
  const shell = useRef(), kernel = useRef(), wire = useRef();
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    shell.current.rotation.y += dt * 0.12;
    wire.current.rotation.y -= dt * 0.2; wire.current.rotation.x += dt * 0.08;
    kernel.current.scale.setScalar(1 + Math.sin(t * 1.8) * 0.06);
  });
  return (
    <group>
      <mesh ref={shell}>
        <icosahedronGeometry args={[1.0, 12]} />
        <meshPhysicalMaterial color="#1b1f45" transparent opacity={0.34} roughness={0.08} metalness={0.1} clearcoat={1} clearcoatRoughness={0.05}
          iridescence={1} iridescenceIOR={1.6} iridescenceThicknessRange={[200, 700]} envMapIntensity={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={wire}>
        <icosahedronGeometry args={[1.04, 2]} />
        <meshBasicMaterial color="#7957FF" wireframe transparent opacity={0.22} />
      </mesh>
      <mesh ref={kernel}>
        <icosahedronGeometry args={[0.34, 4]} />
        <meshBasicMaterial color="#8c78ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight color="#7957FF" intensity={14} distance={6} />
    </group>
  );
}

/** Network of glowing nodes joined by lines to their nearest neighbours. */
function Network({ tex }) {
  const { nodes, lines } = useMemo(() => {
    const nodes = fibonacciSphere(70, 1.75, 0.2);
    const seg = [];
    nodes.forEach((a, i) => {
      nodes.map((b, j) => ({ j, d: a.distanceTo(b) })).filter((o) => o.j > i).sort((x, y) => x.d - y.d).slice(0, 2)
        .forEach((o) => { if (o.d < 1.1) seg.push(a.x, a.y, a.z, nodes[o.j].x, nodes[o.j].y, nodes[o.j].z); });
    });
    return { nodes, lines: new Float32Array(seg) };
  }, []);
  const pos = useMemo(() => new Float32Array(nodes.flatMap((n) => [n.x, n.y, n.z])), [nodes]);
  const col = useMemo(() => new Float32Array(nodes.flatMap((_, i) => { const c = [VIOLET, BLUE, CYAN][i % 3]; return [c.r, c.g, c.b]; })), [nodes]);
  const grp = useRef();
  useFrame((_, dt) => { grp.current.rotation.y += dt * 0.07; grp.current.rotation.z += dt * 0.015; });
  return (
    <group ref={grp}>
      <lineSegments>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[lines, 3]} /></bufferGeometry>
        <lineBasicMaterial color="#5b6dff" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pos, 3]} />
          <bufferAttribute attach="attributes-color" args={[col, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.16} map={tex} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
}

/** Particles flowing from the outer shell into the core. */
function Streams({ tex, count = 90 }) {
  const ref = useRef();
  const data = useMemo(() => Array.from({ length: count }, () => ({
    from: new THREE.Vector3().setFromSphericalCoords(2.5 + Math.random() * 0.8, Math.acos(2 * Math.random() - 1), Math.random() * Math.PI * 2),
    t: Math.random(), speed: 0.12 + Math.random() * 0.18,
  })), [count]);
  const pos = useMemo(() => new Float32Array(count * 3), [count]);
  useFrame((_, dt) => {
    data.forEach((d, i) => {
      d.t += dt * d.speed; if (d.t > 1) d.t -= 1;
      const e = d.t * d.t * (3 - 2 * d.t);
      const p = d.from.clone().multiplyScalar(1 - e * 0.85);
      // swirl so streams curve inward instead of falling in a straight line
      const a = e * 1.2; const x = p.x * Math.cos(a) - p.z * Math.sin(a), z = p.x * Math.sin(a) + p.z * Math.cos(a);
      pos[i * 3] = x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = z;
    });
    ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} usage={THREE.DynamicDrawUsage} /></bufferGeometry>
      <pointsMaterial size={0.1} map={tex} color="#64E8E8" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  );
}

function Dust({ tex, count = 700 }) {
  const ref = useRef();
  const pos = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) new THREE.Vector3().setFromSphericalCoords(3 + Math.random() * 3.5, Math.acos(2 * Math.random() - 1), Math.random() * Math.PI * 2).toArray(a, i * 3);
    return a;
  }, [count]);
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.025; ref.current.rotation.x += dt * 0.008; });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial size={0.05} map={tex} color="#a8b4ff" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  );
}

/** Scanning rings: two tilted orbit rings plus a ring that sweeps through the core. */
function Rings() {
  const a = useRef(), b = useRef(), sweep = useRef();
  useFrame(({ clock }, dt) => {
    a.current.rotation.z += dt * 0.25; b.current.rotation.z -= dt * 0.18;
    const k = (clock.elapsedTime * 0.35) % 1;
    sweep.current.position.y = (k - 0.5) * 3.4;
    const r = Math.sqrt(Math.max(0, 1 - Math.pow((k - 0.5) * 3.4 / 1.9, 2)));
    sweep.current.scale.setScalar(Math.max(0.05, r));
    sweep.current.material.opacity = Math.sin(k * Math.PI) * 0.7;
  });
  return (
    <group>
      <mesh ref={a} rotation={[Math.PI / 2.4, 0.3, 0]}><torusGeometry args={[2.25, 0.008, 8, 160]} /><meshBasicMaterial color="#42BFFF" transparent opacity={0.55} /></mesh>
      <mesh ref={b} rotation={[Math.PI / 1.8, -0.5, 0.4]}><torusGeometry args={[2.55, 0.006, 8, 160]} /><meshBasicMaterial color="#7957FF" transparent opacity={0.5} /></mesh>
      <mesh ref={sweep} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.9, 0.012, 8, 128]} /><meshBasicMaterial color="#64E8E8" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
    </group>
  );
}

function Rig({ children, pointer }) {
  const g = useRef();
  useFrame((_, dt) => {
    const k = 1 - Math.pow(0.0015, dt);
    g.current.rotation.y += (pointer.current.x * 0.5 - g.current.rotation.y) * k;
    g.current.rotation.x += (-pointer.current.y * 0.3 - g.current.rotation.x) * k;
    g.current.position.y = Math.sin(performance.now() / 1800) * 0.08;
  });
  return <group ref={g}>{children}</group>;
}

export default function HeroScene({ animate = true, active = true, onReady }) {
  const tex = useMemo(() => glowTexture(), []);
  const pointer = useRef({ x: 0, y: 0 });
  return (
    <Canvas dpr={[1, 1.6]} camera={{ position: [0, 0, 8], fov: 42 }} frameloop={animate && active ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} onCreated={({ gl }) => { gl.setClearColor(0x000000, 0); onReady?.(); }}
      onPointerMove={(e) => { const r = e.target.getBoundingClientRect(); pointer.current = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 }; }}
      style={{ touchAction: "pan-y" }} aria-hidden="true">
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 5, 3]} intensity={1.6} color="#b6c8ff" />
      <directionalLight position={[-5, -2, -3]} intensity={1.1} color="#7957FF" />
      <Rig pointer={pointer}>
        <Core /><Network tex={tex} /><Streams tex={tex} /><Rings />
      </Rig>
      <Dust tex={tex} />
    </Canvas>
  );
}
