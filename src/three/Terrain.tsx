import { useMemo } from 'react';
import * as THREE from 'three';
import type { TerrainPiece } from '../game/types';
import { toWorld } from './coords';
import { Builder } from './models';

function rng(seedStr: string) {
  let s = 0;
  for (const ch of seedStr) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  s = s || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONCRETE = ['#7b746a', '#6d665c', '#837b6f', '#5f594f'];
const pick = (r: () => number, arr: string[]) => arr[Math.floor(r() * arr.length)];

function buildRuin(t: TerrainPiece) {
  const r = rng(t.id);
  const b = new Builder();
  const { w, h } = t;
  const H = t.height;
  b.box(w, 0.16, h, '#4d473f', [0, 0.08, 0]);
  // tiles
  for (let i = 0; i < 10; i++) {
    b.box(0.8 + r() * 0.8, 0.05, 0.8 + r() * 0.8, pick(r, ['#5a534a', '#625a50', '#4a443c']), [(r() - 0.5) * (w - 1), 0.18, (r() - 0.5) * (h - 1)], [0, r() * 0.4, 0]);
  }
  const wall = (len: number, along: 'x' | 'z', off: number, maxH: number) => {
    const seg = 0.7;
    const n = Math.max(2, Math.round(len / seg));
    const sl = len / n;
    const windowAt = 1 + Math.floor(r() * (n - 2));
    for (let i = 0; i < n; i++) {
      const pos = -len / 2 + sl * (i + 0.5);
      const edgeFall = 1 - Math.abs(pos) / (len / 2) * (0.25 + r() * 0.35);
      let hh = Math.max(0.5, maxH * edgeFall * (0.55 + r() * 0.45));
      if (r() < 0.15) hh *= 0.4;
      const col = pick(r, CONCRETE);
      const p = (y: number, hgt: number): [number, number, number] => (along === 'x' ? [pos, y + hgt / 2, off] : [off, y + hgt / 2, pos]);
      const size = (hgt: number): [number, number, number] => (along === 'x' ? [sl + 0.02, hgt, 0.32] : [0.32, hgt, sl + 0.02]);
      if (i === windowAt && hh > 1.6) {
        const s1 = size(0.8);
        b.box(...s1, col, p(0.16, 0.8));
        const top = hh - 1.7;
        if (top > 0.2) {
          const s2 = size(top);
          b.box(...s2, col, p(1.7, top));
        }
      } else {
        const s = size(hh);
        b.box(...s, col, p(0.16, hh));
      }
    }
  };
  // L-shaped walls with a broken third side
  const sideA = r() < 0.5 ? -1 : 1;
  const sideB = r() < 0.5 ? -1 : 1;
  wall(w, 'x', sideA * (h / 2 - 0.16), H);
  wall(h * 0.9, 'z', sideB * (w / 2 - 0.16), H * 0.9);
  wall(w * 0.45, 'x', -sideA * (h / 2 - 0.16) , H * 0.45);
  // pillars
  for (const [sx, sz] of [
    [sideB, sideA],
    [-sideB, sideA],
  ]) {
    b.box(0.45, H * (0.8 + r() * 0.25), 0.45, '#8a8276', [sx * (w / 2 - 0.25), (H * 0.9) / 2, sz * (h / 2 - 0.25)]);
  }
  // partial upper floor
  b.box(w * 0.45, 0.18, h * 0.5, '#6a6359', [sideB * w * 0.25, H * 0.55, sideA * h * 0.22], [0.04, 0, 0.03]);
  // rubble
  for (let i = 0; i < 22; i++) {
    const s = 0.12 + r() * 0.35;
    b.box(s, s * (0.5 + r()), s * (0.7 + r()), pick(r, CONCRETE), [(r() - 0.5) * (w + 0.8), 0.15 + s * 0.3, (r() - 0.5) * (h + 0.8)], [r(), r() * 3, r()]);
  }
  // rebar
  for (let i = 0; i < 5; i++) {
    b.cyl(0.03, 0.03, 0.6 + r() * 0.8, '#5a3424', [(r() - 0.5) * w * 0.8, H * 0.5, sideA * (h / 2 - 0.16)], [r() - 0.5, 0, r() - 0.5], 4);
  }
  return b.build();
}

function buildBarricade(t: TerrainPiece) {
  const r = rng(t.id);
  const b = new Builder();
  const n = Math.max(2, Math.round(t.w / 0.95));
  const sl = t.w / n;
  for (let i = 0; i < n; i++) {
    const x = -t.w / 2 + sl * (i + 0.5);
    const tilt = (r() - 0.5) * 0.15;
    b.box(sl * 0.92, 0.35, 0.6, '#77705f', [x, 0.18, 0], [0, tilt, 0]);
    b.box(sl * 0.92, 0.5, 0.3, '#857d6a', [x, 0.6, 0], [0, tilt, 0]);
    if (i % 2 === 0) b.box(sl * 0.5, 0.1, 0.31, '#c9a227', [x, 0.75, 0], [0, tilt, 0.5]);
  }
  for (let i = 0; i < 6; i++) b.box(0.2, 0.15, 0.2, '#5f584c', [(r() - 0.5) * t.w, 0.08, (r() - 0.5) * 1.2], [0, r() * 3, 0]);
  return b.build();
}

function buildRocks(t: TerrainPiece) {
  const r = rng(t.id);
  const b = new Builder();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const s = 0.6 + r() * 0.6;
    const x = (r() - 0.5) * t.w * 0.6;
    const z = (r() - 0.5) * t.h * 0.6;
    const hh = t.height * (0.5 + r() * 0.5);
    b.part(new THREE.DodecahedronGeometry(1, 0), pick(r, ['#4a4540', '#3e3a36', '#57514a']), [x, hh * 0.45, z], [r() * 3, r() * 3, r() * 3], [t.w * 0.32 * s, hh * 0.6, t.h * 0.34 * s]);
  }
  for (let i = 0; i < 10; i++) {
    const s = 0.15 + r() * 0.25;
    b.part(new THREE.DodecahedronGeometry(s, 0), '#4a4540', [(r() - 0.5) * (t.w + 1), s * 0.5, (r() - 0.5) * (t.h + 1)], [r() * 3, r() * 3, 0]);
  }
  return b.build();
}

function buildCrater(t: TerrainPiece) {
  const r = rng(t.id);
  const b = new Builder();
  const rad = Math.max(t.w, t.h) / 2;
  b.part(new THREE.TorusGeometry(rad, 0.35, 6, 28), '#3d342a', [0, 0.05, 0], [Math.PI / 2, 0, 0], [1, 1, 0.5]);
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2;
    const s = 0.12 + r() * 0.2;
    b.box(s, s, s, '#4c4238', [Math.cos(a) * (rad + 0.2), 0.12, Math.sin(a) * (rad + 0.2)], [r(), r(), r()]);
  }
  return b.build();
}

const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, flatShading: true });

export function TerrainPieceMesh({ t, highlight }: { t: TerrainPiece; highlight?: string | null }) {
  const geo = useMemo(() => {
    switch (t.kind) {
      case 'ruin':
        return buildRuin(t);
      case 'barricade':
        return buildBarricade(t);
      case 'rocks':
        return buildRocks(t);
      default:
        return buildCrater(t);
    }
  }, [t]);
  const [X, Z] = toWorld(null, t.x, t.y);
  const outline = useMemo(() => {
    const g = new THREE.EdgesGeometry(new THREE.PlaneGeometry(t.w, t.h));
    return g;
  }, [t.w, t.h]);
  return (
    <group position={[X, 0, Z]} rotation={[0, t.rot, 0]}>
      <mesh geometry={geo.body} material={terrainMat} castShadow receiveShadow />
      {(t.kind === 'ruin' || t.kind === 'crater' || highlight) && (
        <lineSegments geometry={outline} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} onUpdate={(l) => l.computeLineDistances()}>
          <lineDashedMaterial color={highlight ?? '#d8c7a0'} transparent opacity={highlight ? 0.9 : 0.22} dashSize={0.4} gapSize={0.25} />
        </lineSegments>
      )}
    </group>
  );
}

export function TerrainLayer({ terrain, highlights }: { terrain: TerrainPiece[]; highlights?: Record<string, string> }) {
  return (
    <group>
      {terrain.map((t) => (
        <TerrainPieceMesh key={t.id} t={t} highlight={highlights?.[t.id] ?? null} />
      ))}
    </group>
  );
}
