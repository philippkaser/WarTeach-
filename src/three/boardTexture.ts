import * as THREE from 'three';
import type { TerrainPiece } from '../game/types';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();

/** Paints a scorched-earth battle mat procedurally. */
export function makeBoardTextures(key: string, w: number, h: number, terrain: TerrainPiece[]) {
  const hit = cache.get(key);
  if (hit) return hit;
  const PX = 46; // pixels per inch
  const W = Math.round(w * PX);
  const H = Math.round(h * PX);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed);

  // Base
  const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, '#4a4136');
  g.addColorStop(1, '#2b251f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Large tonal blotches
  const tones = ['#5b5247', '#3a3028', '#4d3a2a', '#2a2622', '#585a4c', '#6a5a46'];
  for (let i = 0; i < 260; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 30 + r() * 220;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const col = tones[Math.floor(r() * tones.length)];
    gr.addColorStop(0, col + '55');
    gr.addColorStop(1, col + '00');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ruined road crossing the field
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.18);
  ctx.fillStyle = '#2f2d2a';
  ctx.globalAlpha = 0.55;
  ctx.fillRect(-W, -2.6 * PX, W * 2, 5.2 * PX);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = '#a08a5a';
  ctx.lineWidth = 6;
  ctx.setLineDash([60, 50]);
  ctx.beginPath();
  ctx.moveTo(-W, 0);
  ctx.lineTo(W, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.globalAlpha = 1;

  // Speckle / grit
  for (let i = 0; i < 60000; i++) {
    const x = r() * W;
    const y = r() * H;
    const v = r();
    ctx.fillStyle = v < 0.5 ? `rgba(20,16,12,${0.25 + r() * 0.3})` : `rgba(160,150,130,${0.08 + r() * 0.12})`;
    const s = r() < 0.9 ? 1.5 : 3;
    ctx.fillRect(x, y, s, s);
  }

  // Scorch marks
  for (let i = 0; i < 18; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 40 + r() * 120;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(8,6,5,0.75)');
    gr.addColorStop(0.5, 'rgba(20,14,10,0.35)');
    gr.addColorStop(1, 'rgba(20,14,10,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cracks
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    let x = r() * W;
    let y = r() * H;
    let a = r() * Math.PI * 2;
    const len = 8 + Math.floor(r() * 30);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * (6 + r() * 10);
      y += Math.sin(a) * (6 + r() * 10);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(10,8,6,0.7)';
    ctx.lineWidth = 1 + r() * 2.5;
    ctx.stroke();
  }

  // Craters painted under crater terrain
  for (const t of terrain) {
    if (t.kind !== 'crater') continue;
    const cx = t.x * PX;
    const cy = (h - t.y) * PX;
    const rad = (Math.max(t.w, t.h) / 2) * PX;
    const gr = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad * 1.1);
    gr.addColorStop(0, 'rgba(10,8,6,0.95)');
    gr.addColorStop(0.7, 'rgba(30,24,18,0.8)');
    gr.addColorStop(1, 'rgba(30,24,18,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Measuring grid: faint 1" lines, stronger 6" lines.
  for (let i = 0; i <= w; i++) {
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(220,200,160,0.10)' : 'rgba(220,200,160,0.035)';
    ctx.lineWidth = i % 6 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(i * PX, 0);
    ctx.lineTo(i * PX, H);
    ctx.stroke();
  }
  for (let j = 0; j <= h; j++) {
    ctx.strokeStyle = j % 6 === 0 ? 'rgba(220,200,160,0.10)' : 'rgba(220,200,160,0.035)';
    ctx.lineWidth = j % 6 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(0, j * PX);
    ctx.lineTo(W, j * PX);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // Bump map from a blurred grayscale copy
  const b = document.createElement('canvas');
  b.width = W / 2;
  b.height = H / 2;
  const bctx = b.getContext('2d')!;
  bctx.filter = 'grayscale(1) contrast(1.6)';
  bctx.drawImage(c, 0, 0, W / 2, H / 2);
  const bump = new THREE.CanvasTexture(b);

  const out = { map, bump };
  cache.set(key, out);
  return out;
}
