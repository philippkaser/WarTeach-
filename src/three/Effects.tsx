import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATASHEETS, FACTIONS } from '../game/data/factions';
import { formationOffsets } from '../game/geometry';
import { findUnit } from '../game/queries';
import type { GameState, Resolution, UnitState } from '../game/types';
import { useStore } from '../store';
import { toWorld } from './coords';
import { MODEL_HEIGHT } from './models';

type V3 = [number, number, number];

interface Fx {
  id: number;
  kind: 'tracer' | 'spark' | 'blast' | 'arc' | 'text';
  from: V3;
  to: V3;
  color: string;
  start: number; // ms (performance.now)
  dur: number;
  size: number;
  text?: string;
}

let fxId = 1;

function modelWorldPositions(g: GameState, u: UnitState, wounds: number[]): V3[] {
  const ds = DATASHEETS[u.ds];
  const [X, Z] = toWorld(g, u.x, u.y);
  const h = MODEL_HEIGHT[ds.modelKind] * 0.6;
  return formationOffsets(Math.max(1, wounds.length), ds.baseRadius).map((o) => [X + o.x, h, Z - o.y]);
}

function TracerView({ fx }: { fx: Fx }) {
  const ref = useRef<THREE.Mesh>(null);
  const dir = useMemo(() => new THREE.Vector3(...fx.to).sub(new THREE.Vector3(...fx.from)), [fx]);
  const len = dir.length();
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), [dir]);
  const color = useMemo(() => new THREE.Color(fx.color).multiplyScalar(4), [fx.color]);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = (performance.now() - fx.start) / fx.dur;
    m.visible = t >= 0 && t <= 1;
    if (!m.visible) return;
    const p = new THREE.Vector3(...fx.from).addScaledVector(dir, t);
    m.position.copy(p);
  });
  return (
    <mesh ref={ref} quaternion={quat} visible={false}>
      <cylinderGeometry args={[fx.size, fx.size, Math.min(1.6, len * 0.3), 6]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

function SparkView({ fx }: { fx: Fx }) {
  const ref = useRef<THREE.Mesh>(null);
  const color = useMemo(() => new THREE.Color(fx.color).multiplyScalar(fx.kind === 'blast' ? 3 : 5), [fx.color, fx.kind]);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = (performance.now() - fx.start) / fx.dur;
    m.visible = t >= 0 && t <= 1;
    if (!m.visible) return;
    const s = fx.size * (0.3 + t * 1.2);
    m.scale.setScalar(s);
    (m.material as THREE.MeshBasicMaterial).opacity = 1 - t;
  });
  return (
    <mesh ref={ref} position={fx.to} visible={false}>
      <sphereGeometry args={[1, 12, 8]} />
      <meshBasicMaterial color={color} toneMapped={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

function ArcView({ fx }: { fx: Fx }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = (performance.now() - fx.start) / fx.dur;
    m.visible = t >= 0 && t <= 1;
    if (!m.visible) return;
    m.position.set(
      fx.from[0] + (fx.to[0] - fx.from[0]) * t,
      fx.from[1] + (fx.to[1] - fx.from[1]) * t + Math.sin(t * Math.PI) * 3,
      fx.from[2] + (fx.to[2] - fx.from[2]) * t,
    );
  });
  return (
    <mesh ref={ref} visible={false}>
      <sphereGeometry args={[0.12, 8, 6]} />
      <meshBasicMaterial color={new THREE.Color(fx.color).multiplyScalar(3)} toneMapped={false} />
    </mesh>
  );
}

function TextView({ fx }: { fx: Fx }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), Math.max(0, fx.start - performance.now()));
    return () => clearTimeout(t);
  }, [fx.start]);
  if (!visible) return null;
  return (
    <Html position={fx.to} center zIndexRange={[40, 30]} style={{ pointerEvents: 'none' }}>
      <div className="float-text" style={{ color: fx.color }}>
        {fx.text}
      </div>
    </Html>
  );
}

function spawnFor(g: GameState, r: Resolution, prevWounds: Record<string, number[]> | null, speed: number): Fx[] {
  const out: Fx[] = [];
  const now = performance.now() + 150;
  const a = findUnit(g, r.attackerId);
  const t = findUnit(g, r.targetId);
  if (!a || !t) return out;
  const aW = prevWounds?.[a.id] ?? a.wounds;
  const tW = prevWounds?.[t.id] ?? t.wounds;
  const from = modelWorldPositions(g, a, aW);
  const to = modelWorldPositions(g, t, tW);
  const color = FACTIONS[DATASHEETS[a.ds].faction].colors.glow;
  const rnd = (n: number) => Math.floor(Math.random() * n);
  const total = Math.max(1200, Math.min(3200, 2600 / speed));
  const dmg = r.weapons.reduce((s, w) => s + w.damage, 0);
  if (r.kind === 'shoot') {
    let k = 0;
    r.weapons.forEach((w, wi) => {
      const n = Math.min(14, Math.max(1, w.attacks));
      for (let i = 0; i < n; i++) {
        const f = from[rnd(from.length)];
        const tt = to[rnd(to.length)];
        const jitter: V3 = [tt[0] + (Math.random() - 0.5) * 0.6, tt[1] + (Math.random() - 0.5) * 0.4, tt[2] + (Math.random() - 0.5) * 0.6];
        const start = now + wi * 500 + i * 70;
        const flightDist = Math.hypot(jitter[0] - f[0], jitter[2] - f[2]);
        const dur = 120 + flightDist * 10;
        out.push({ id: fxId++, kind: 'spark', from: f, to: f, color, start, dur: 120, size: 0.25 });
        out.push({ id: fxId++, kind: 'tracer', from: f, to: jitter, color, start, dur, size: 0.05 });
        out.push({ id: fxId++, kind: 'spark', from: jitter, to: jitter, color: '#ffd9a0', start: start + dur, dur: 260, size: 0.35 });
        k++;
      }
    });
  } else if (r.kind === 'fight') {
    for (let i = 0; i < 10; i++) {
      const tt = to[rnd(to.length)];
      out.push({ id: fxId++, kind: 'spark', from: tt, to: [tt[0] + (Math.random() - 0.5), tt[1] + Math.random() * 0.5, tt[2] + (Math.random() - 0.5)], color: i % 2 ? color : '#ffffff', start: now + i * 110, dur: 260, size: 0.4 });
    }
  } else if (r.kind === 'grenade') {
    for (let i = 0; i < 6; i++) {
      const f = from[rnd(from.length)];
      const tt = to[rnd(to.length)];
      const land: V3 = [tt[0] + (Math.random() - 0.5) * 1.5, 0.3, tt[2] + (Math.random() - 0.5) * 1.5];
      out.push({ id: fxId++, kind: 'arc', from: f, to: land, color: '#ffcf4a', start: now + i * 90, dur: 600, size: 0.1 });
      out.push({ id: fxId++, kind: 'blast', from: land, to: land, color: '#ff8a3c', start: now + i * 90 + 600, dur: 500, size: 1.1 });
    }
  } else if (r.kind === 'charge' && r.success) {
    out.push({ id: fxId++, kind: 'blast', from: from[0], to: [from[0][0], 0.2, from[0][2]], color: '#b8a080', start: now + 300, dur: 700, size: 1.8 });
  }
  if ((r.kind === 'shoot' || r.kind === 'fight' || r.kind === 'grenade') && t) {
    const top: V3 = [to[0][0], to[0][1] + 1.6, to[0][2]];
    const slain = tW.length - t.wounds.length;
    out.push({
      id: fxId++,
      kind: 'text',
      from: top,
      to: top,
      color: dmg > 0 ? '#ff6b5a' : '#9fd4ff',
      start: now + total - 300,
      dur: 1800,
      size: 1,
      text: dmg > 0 ? `−${dmg}${slain ? ` · ${slain} slain` : ''}` : 'Saved!',
    });
  }
  return out;
}

export function EffectsLayer({ game }: { game: GameState }) {
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.settings.diceSpeed);
  const [fx, setFx] = useState<Fx[]>([]);
  const seen = useRef(0);
  useEffect(() => {
    if (!playing || playing.seq === seen.current) return;
    seen.current = playing.seq;
    const held = useStore.getState().heldWounds;
    const spawned = spawnFor(game, playing, held, speed);
    if (!spawned.length) return;
    setFx((f) => [...f, ...spawned]);
    const end = Math.max(...spawned.map((s) => s.start + s.dur)) - performance.now() + 200;
    const ids = new Set(spawned.map((s) => s.id));
    const timer = setTimeout(() => setFx((f) => f.filter((x) => !ids.has(x.id))), end);
    return () => clearTimeout(timer);
  }, [playing, game, speed]);
  return (
    <group>
      {fx.map((f) =>
        f.kind === 'tracer' ? <TracerView key={f.id} fx={f} /> : f.kind === 'arc' ? <ArcView key={f.id} fx={f} /> : f.kind === 'text' ? <TextView key={f.id} fx={f} /> : <SparkView key={f.id} fx={f} />,
      )}
    </group>
  );
}

export function Embers({ count = 220, w = 60, h = 44 }: { count?: number; w?: number; h?: number }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, speeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * w;
      positions[i * 3 + 1] = Math.random() * 16;
      positions[i * 3 + 2] = (Math.random() - 0.5) * h;
      speeds[i] = 0.3 + Math.random() * 0.8;
    }
    return { positions, speeds };
  }, [count, w, h]);
  useFrame((state, dt) => {
    const p = ref.current;
    if (!p) return;
    const arr = p.geometry.getAttribute('position') as THREE.BufferAttribute;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      let y = arr.getY(i) + speeds[i] * dt;
      let x = arr.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.3;
      if (y > 16) {
        y = 0;
        x = (Math.random() - 0.5) * w;
      }
      arr.setXYZ(i, x, y, arr.getZ(i));
    }
    arr.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.12} color={new THREE.Color('#ff8a3c').multiplyScalar(2.5)} transparent opacity={0.7} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}
