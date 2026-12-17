import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Faction, ModelKind } from '../game/types';

// Procedurally assembled "miniatures". Every model is built from primitives,
// vertex-coloured and merged into two geometries (painted body + glowing bits)
// so each figure is only two draw calls.

type V3 = [number, number, number];

const tmpColor = new THREE.Color();

export class Builder {
  body: THREE.BufferGeometry[] = [];
  glow: THREE.BufferGeometry[] = [];

  part(geo: THREE.BufferGeometry, color: string, p: V3, r: V3 = [0, 0, 0], s: V3 = [1, 1, 1], glow = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    tmpColor.set(color);
    const n = g.getAttribute('position').count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = tmpColor.r;
      cols[i * 3 + 1] = tmpColor.g;
      cols[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    (glow ? this.glow : this.body).push(g);
    geo.dispose();
    return this;
  }
  box(w: number, h: number, d: number, color: string, p: V3, r?: V3, glow = false) {
    return this.part(new THREE.BoxGeometry(w, h, d), color, p, r, [1, 1, 1], glow);
  }
  sphere(rad: number, color: string, p: V3, s: V3 = [1, 1, 1], glow = false, seg = 12) {
    return this.part(new THREE.SphereGeometry(rad, seg, Math.max(6, seg - 4)), color, p, [0, 0, 0], s, glow);
  }
  cyl(rt: number, rb: number, h: number, color: string, p: V3, r?: V3, seg = 10, glow = false) {
    return this.part(new THREE.CylinderGeometry(rt, rb, h, seg), color, p, r, [1, 1, 1], glow);
  }
  cone(rad: number, h: number, color: string, p: V3, r?: V3, seg = 8, glow = false) {
    return this.part(new THREE.ConeGeometry(rad, h, seg), color, p, r, [1, 1, 1], glow);
  }
  octa(rad: number, color: string, p: V3, s: V3 = [1, 1, 1], glow = false) {
    return this.part(new THREE.OctahedronGeometry(rad), color, p, [0, 0, 0], s, glow);
  }
  build() {
    return {
      body: mergeGeometries(this.body)!,
      glow: this.glow.length ? mergeGeometries(this.glow)! : null,
    };
  }
}

const METAL = '#2c2b2d';
const BASE_TOP = '#3b342c';
const BONE = '#d9cfb2';

function base(b: Builder, r: number) {
  b.cyl(r * 0.97, r, 0.12, '#121110', [0, 0.06, 0], undefined, 28);
  b.cyl(r * 0.9, r * 0.95, 0.03, BASE_TOP, [0, 0.13, 0], undefined, 28);
  // a few pebbles on the base
  b.box(r * 0.18, 0.06, r * 0.14, '#5a5148', [r * 0.45, 0.16, -r * 0.3], [0, 0.6, 0]);
  b.box(r * 0.12, 0.05, r * 0.1, '#4a4239', [-r * 0.5, 0.155, r * 0.25], [0, 1.1, 0]);
}

// ---------------------------------------------------------------- Ashen Legion

function warden(f: Faction, b: Builder, opts: { scale?: number; heavy?: boolean; banner?: boolean; glaive?: boolean } = {}) {
  const { primary, secondary, accent, glow } = f.colors;
  const k = opts.scale ?? 1;
  const y0 = 0.14;
  // legs
  for (const sx of [-1, 1]) {
    b.box(0.2 * k, 0.46 * k, 0.24 * k, primary, [sx * 0.13 * k, y0 + 0.23 * k, 0]);
    b.box(0.22 * k, 0.12 * k, 0.32 * k, METAL, [sx * 0.13 * k, y0 + 0.06 * k, 0.04 * k]);
    b.sphere(0.1 * k, secondary, [sx * 0.13 * k, y0 + 0.42 * k, 0.1 * k]);
  }
  // hips & torso
  b.box(0.5 * k, 0.14 * k, 0.3 * k, secondary, [0, y0 + 0.53 * k, 0]);
  b.box(0.56 * k, 0.42 * k, 0.36 * k, primary, [0, y0 + 0.8 * k, 0]);
  b.box(0.34 * k, 0.22 * k, 0.06 * k, accent, [0, y0 + 0.86 * k, 0.19 * k]);
  b.box(0.08 * k, 0.16 * k, 0.07 * k, glow, [0, y0 + 0.86 * k, 0.215 * k], undefined, true);
  // shoulder pads
  for (const sx of [-1, 1]) {
    b.sphere(0.2 * k, primary, [sx * 0.37 * k, y0 + 0.98 * k, 0], [1, 0.8, 1.05]);
    b.cyl(0.21 * k, 0.21 * k, 0.04 * k, secondary, [sx * 0.37 * k, y0 + 0.9 * k, 0], undefined, 12);
    b.box(0.13 * k, 0.32 * k, 0.15 * k, primary, [sx * 0.36 * k, y0 + 0.72 * k, 0.04 * k]);
  }
  // head
  b.sphere(0.15 * k, primary, [0, y0 + 1.12 * k, 0.02 * k]);
  b.box(0.2 * k, 0.05 * k, 0.06 * k, glow, [0, y0 + 1.13 * k, 0.14 * k], undefined, true);
  b.box(0.06 * k, 0.12 * k, 0.24 * k, secondary, [0, y0 + 1.24 * k, -0.01 * k]);
  // backpack with exhausts
  b.box(0.44 * k, 0.36 * k, 0.2 * k, secondary, [0, y0 + 0.9 * k, -0.27 * k]);
  for (const sx of [-1, 1]) {
    b.cyl(0.05 * k, 0.05 * k, 0.24 * k, METAL, [sx * 0.13 * k, y0 + 1.1 * k, -0.32 * k]);
    b.cyl(0.035 * k, 0.035 * k, 0.03 * k, glow, [sx * 0.13 * k, y0 + 1.23 * k, -0.32 * k], undefined, 8, true);
  }
  if (opts.glaive) {
    b.cyl(0.035 * k, 0.035 * k, 1.9 * k, METAL, [0.34 * k, y0 + 0.95 * k, 0.22 * k], [0.25, 0, 0]);
    b.box(0.05 * k, 0.5 * k, 0.16 * k, accent, [0.34 * k, y0 + 1.92 * k, 0.46 * k], [0.25, 0, 0]);
    b.box(0.02 * k, 0.46 * k, 0.03 * k, glow, [0.34 * k, y0 + 1.92 * k, 0.55 * k], [0.25, 0, 0], true);
    b.box(0.12 * k, 0.5 * k, 0.04 * k, secondary, [0, y0 + 0.66 * k, -0.4 * k], [-0.15, 0, 0]);
  } else if (opts.heavy) {
    // shoulder-mounted pyre lance
    b.cyl(0.1 * k, 0.12 * k, 1.05 * k, METAL, [0.32 * k, y0 + 1.03 * k, 0.25 * k], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.13 * k, 0.13 * k, 0.12 * k, secondary, [0.32 * k, y0 + 1.03 * k, 0.05 * k], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.07 * k, 0.07 * k, 0.05 * k, glow, [0.32 * k, y0 + 1.03 * k, 0.79 * k], [Math.PI / 2, 0, 0], 10, true);
    b.box(0.2 * k, 0.2 * k, 0.3 * k, secondary, [0.32 * k, y0 + 0.86 * k, -0.05 * k]);
  } else {
    // cinder rifle held across the body
    b.box(0.1 * k, 0.14 * k, 0.72 * k, METAL, [0.2 * k, y0 + 0.78 * k, 0.34 * k], [0.12, -0.12, 0]);
    b.box(0.08 * k, 0.2 * k, 0.12 * k, secondary, [0.2 * k, y0 + 0.68 * k, 0.24 * k], [0.12, -0.12, 0]);
    b.box(0.05 * k, 0.05 * k, 0.06 * k, glow, [0.25 * k, y0 + 0.74 * k, 0.7 * k], [0.12, -0.12, 0], true);
  }
  if (opts.banner) {
    b.cyl(0.03 * k, 0.03 * k, 2.3 * k, METAL, [-0.1 * k, y0 + 1.6 * k, -0.36 * k]);
    b.box(0.6 * k, 0.04 * k, 0.04 * k, secondary, [-0.1 * k, y0 + 2.6 * k, -0.36 * k]);
    b.box(0.56 * k, 0.8 * k, 0.03 * k, '#6e1d14', [-0.1 * k, y0 + 2.18 * k, -0.37 * k]);
    b.octa(0.12 * k, glow, [-0.1 * k, y0 + 2.2 * k, -0.34 * k], [1, 1.4, 0.3], true);
    b.box(0.5 * k, 0.75 * k, 0.03 * k, '#4b1510', [0, y0 + 0.72 * k, -0.4 * k], [-0.12, 0, 0]);
    // sword
    b.box(0.05 * k, 0.8 * k, 0.1 * k, accent, [0.32 * k, y0 + 0.8 * k, 0.3 * k], [1.1, 0, 0]);
    b.box(0.02 * k, 0.75 * k, 0.03 * k, glow, [0.32 * k, y0 + 0.82 * k, 0.33 * k], [1.1, 0, 0], true);
  }
}

function walker(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  for (const sx of [-1, 1]) {
    b.box(0.4, 1.1, 0.45, primary, [sx * 0.55, 0.85, 0], [0.15, 0, 0]);
    b.box(0.38, 0.9, 0.4, primary, [sx * 0.55, 1.65, -0.1], [-0.25, 0, 0]);
    b.box(0.6, 0.18, 0.85, METAL, [sx * 0.55, 0.24, 0.1]);
    b.sphere(0.24, secondary, [sx * 0.55, 1.28, 0.1]);
  }
  b.box(1.5, 1.1, 1.2, primary, [0, 2.45, 0]);
  b.box(1.3, 0.3, 1.0, secondary, [0, 1.95, 0]);
  b.box(1.6, 0.18, 1.3, secondary, [0, 3.05, 0]);
  b.box(0.9, 0.12, 0.08, glow, [0, 2.6, 0.62], undefined, true);
  b.box(0.7, 0.4, 0.08, accent, [0, 2.25, 0.62]);
  for (const sx of [-1, 1]) {
    b.cyl(0.08, 0.1, 0.8, METAL, [sx * 0.45, 3.4, -0.45]);
    b.cyl(0.07, 0.07, 0.04, glow, [sx * 0.45, 3.81, -0.45], undefined, 8, true);
  }
  // right arm: twin autocannon
  b.box(0.5, 0.5, 0.6, secondary, [1.0, 2.55, 0]);
  for (const dx of [-0.1, 0.1]) b.cyl(0.07, 0.07, 1.3, METAL, [1.0 + dx, 2.5, 0.85], [Math.PI / 2, 0, 0]);
  // left arm: siege fist with flamer
  b.box(0.5, 0.5, 0.6, secondary, [-1.0, 2.55, 0]);
  b.box(0.44, 0.9, 0.44, primary, [-1.05, 1.95, 0.2]);
  b.box(0.55, 0.5, 0.55, METAL, [-1.05, 1.35, 0.3]);
  b.cyl(0.08, 0.12, 0.6, METAL, [-1.05, 2.0, 0.6], [Math.PI / 2, 0, 0]);
  b.cyl(0.07, 0.07, 0.05, glow, [-1.05, 2.0, 0.92], [Math.PI / 2, 0, 0], 8, true);
}

// ---------------------------------------------------------------- Verdant Maw

function skitter(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  b.sphere(0.3, primary, [0, 0.45, -0.05], [1, 0.75, 1.35]);
  b.sphere(0.27, secondary, [0, 0.55, -0.1], [1.05, 0.55, 1.3]);
  for (let i = 0; i < 3; i++) b.cone(0.05, 0.22, accent, [0, 0.72, -0.25 + i * 0.16], [-0.5, 0, 0]);
  b.sphere(0.15, primary, [0, 0.55, 0.38], [1, 0.85, 1.2]);
  b.sphere(0.04, glow, [0.07, 0.6, 0.5], [1, 1, 1], true, 6);
  b.sphere(0.04, glow, [-0.07, 0.6, 0.5], [1, 1, 1], true, 6);
  b.cone(0.03, 0.18, BONE, [0.06, 0.48, 0.52], [1.9, 0, 0]);
  b.cone(0.03, 0.18, BONE, [-0.06, 0.48, 0.52], [1.9, 0, 0]);
  b.cone(0.08, 0.45, secondary, [0, 0.42, -0.55], [-1.9, 0, 0]);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -0.2 + i * 0.22;
      b.cyl(0.025, 0.02, 0.5, secondary, [sx * 0.32, 0.32, z], [0, 0, sx * 0.9]);
      b.cyl(0.02, 0.012, 0.34, accent, [sx * 0.48, 0.16, z + 0.02], [0, 0, -sx * 0.3]);
    }
  }
  // spine flinger sack
  b.sphere(0.09, glow, [0, 0.66, 0.12], [1, 0.8, 1], true, 8);
}

function rendclaw(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  for (const sx of [-1, 1]) {
    b.cyl(0.08, 0.06, 0.55, primary, [sx * 0.2, 0.45, -0.05], [0.5, 0, 0]);
    b.cyl(0.06, 0.04, 0.5, secondary, [sx * 0.2, 0.32, 0.02], [-0.6, 0, 0]);
    b.box(0.12, 0.05, 0.3, secondary, [sx * 0.2, 0.17, 0.12]);
  }
  b.sphere(0.32, primary, [0, 1.0, 0.05], [0.85, 1.25, 0.9]);
  b.sphere(0.3, secondary, [0, 1.1, -0.08], [0.9, 1.1, 0.8]);
  for (let i = 0; i < 4; i++) b.cone(0.05, 0.25, accent, [0, 1.38 - i * 0.18, -0.3], [-1.2, 0, 0]);
  b.sphere(0.17, primary, [0, 1.48, 0.22], [0.9, 0.8, 1.3]);
  b.cone(0.08, 0.35, secondary, [0, 1.58, 0.05], [-1.0, 0, 0]);
  b.sphere(0.035, glow, [0.08, 1.5, 0.4], [1, 1, 1], true, 6);
  b.sphere(0.035, glow, [-0.08, 1.5, 0.4], [1, 1, 1], true, 6);
  b.cone(0.07, 0.6, secondary, [0, 0.75, -0.55], [-2.0, 0, 0]);
  for (const sx of [-1, 1]) {
    b.cyl(0.06, 0.05, 0.45, primary, [sx * 0.32, 1.2, 0.15], [0.3, 0, sx * 0.4]);
    // scything talon
    b.box(0.05, 0.85, 0.12, BONE, [sx * 0.42, 1.35, 0.42], [1.2, 0, sx * 0.15]);
    b.cone(0.06, 0.3, BONE, [sx * 0.42, 1.55, 0.82], [1.5, 0, 0]);
  }
}

function spitter(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.cyl(0.09, 0.06, 0.6, secondary, [sx * 0.35, 0.32, sz * 0.25], [sz * 0.3, 0, sx * 0.4]);
    }
  }
  b.sphere(0.45, primary, [0, 0.72, 0], [1, 0.8, 1.15]);
  b.sphere(0.4, secondary, [0, 0.88, -0.05], [1.05, 0.6, 1.1]);
  // venom cannon on the back
  b.cyl(0.13, 0.17, 1.1, accent, [0, 1.15, 0.2], [Math.PI / 2 - 0.25, 0, 0], 10);
  b.cyl(0.12, 0.12, 0.06, glow, [0, 1.29, 0.74], [Math.PI / 2 - 0.25, 0, 0], 10, true);
  b.sphere(0.14, glow, [0.22, 1.08, -0.2], [1, 1, 1], true, 8);
  b.sphere(0.11, glow, [-0.2, 1.05, -0.1], [1, 1, 1], true, 8);
  b.sphere(0.18, primary, [0, 0.8, 0.55], [1, 0.8, 1]);
  b.sphere(0.04, glow, [0.08, 0.86, 0.7], [1, 1, 1], true, 6);
  b.sphere(0.04, glow, [-0.08, 0.86, 0.7], [1, 1, 1], true, 6);
}

function matriarch(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  for (const sx of [-1, 1]) {
    b.cyl(0.14, 0.1, 1.0, primary, [sx * 0.35, 0.65, -0.1], [0.4, 0, 0]);
    b.cyl(0.1, 0.07, 0.8, secondary, [sx * 0.35, 0.42, 0.05], [-0.5, 0, 0]);
    b.box(0.22, 0.08, 0.5, secondary, [sx * 0.35, 0.18, 0.22]);
  }
  b.sphere(0.55, primary, [0, 1.75, 0], [0.85, 1.35, 0.8]);
  b.sphere(0.5, secondary, [0, 1.9, -0.15], [0.95, 1.2, 0.75]);
  b.sphere(0.2, glow, [0, 1.85, 0.38], [1, 1.3, 0.6], true, 10);
  b.sphere(0.28, primary, [0, 2.6, 0.25], [0.9, 0.85, 1.25]);
  b.sphere(0.05, glow, [0.12, 2.65, 0.55], [1, 1, 1], true, 6);
  b.sphere(0.05, glow, [-0.12, 2.65, 0.55], [1, 1, 1], true, 6);
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    b.cone(0.07, 0.65, accent, [Math.sin(a) * 0.25, 2.95, -0.05 + Math.cos(a) * 0.05], [-0.4, 0, a * 0.8]);
  }
  for (const sx of [-1, 1]) {
    for (const lvl of [0, 1]) {
      const y = 2.1 - lvl * 0.45;
      b.cyl(0.08, 0.06, 0.7, primary, [sx * 0.6, y, 0.1], [0.3, 0, sx * (0.9 - lvl * 0.3)]);
      b.box(0.07, 1.2 - lvl * 0.2, 0.16, BONE, [sx * 0.95, y + 0.15, 0.55], [1.15, 0, sx * 0.2]);
    }
    // wings
    b.box(0.05, 1.1, 0.9, secondary, [sx * 0.55, 2.5, -0.6], [0.3, sx * 0.6, sx * 0.4]);
  }
  b.cone(0.12, 1.1, secondary, [0, 1.1, -0.8], [-2.2, 0, 0]);
}

function bilegut(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.cyl(0.24, 0.18, 1.0, secondary, [sx * 0.85, 0.5, sz * 0.7], [sz * 0.25, 0, sx * 0.25]);
      b.sphere(0.25, primary, [sx * 0.9, 0.12, sz * 0.75], [1.2, 0.5, 1.3]);
    }
  }
  b.sphere(1.15, primary, [0, 1.75, 0], [1.05, 0.85, 1.2]);
  b.sphere(1.0, secondary, [0, 2.15, -0.2], [1.05, 0.65, 1.15]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.sphere(0.22, glow, [Math.cos(a) * 0.95, 1.6 + Math.sin(i) * 0.2, Math.sin(a) * 1.05], [1, 1, 1], true, 8);
  }
  // mortar tubes
  for (const sx of [-0.35, 0.35]) {
    b.cyl(0.22, 0.28, 1.2, accent, [sx, 2.9, -0.4], [-0.5, 0, 0], 10);
    b.cyl(0.18, 0.18, 0.05, glow, [sx, 3.45, -0.1], [-0.5, 0, 0], 10, true);
  }
  // maw
  b.sphere(0.45, primary, [0, 1.5, 1.15], [1.2, 0.8, 0.8]);
  b.box(0.6, 0.12, 0.1, glow, [0, 1.45, 1.48], undefined, true);
  for (let i = 0; i < 5; i++) b.cone(0.05, 0.22, BONE, [-0.3 + i * 0.15, 1.6, 1.45], [Math.PI, 0, 0]);
}

// ---------------------------------------------------------------- Gilded Concord

function automaton(f: Faction, b: Builder, opts: { tall?: boolean; wings?: boolean } = {}) {
  const { primary, secondary, glow } = f.colors;
  const k = opts.tall ? 1.3 : 1;
  const y0 = opts.wings ? 0.45 : 0.14;
  if (!opts.wings) {
    for (const sx of [-1, 1]) {
      b.cyl(0.05 * k, 0.05 * k, 0.5 * k, primary, [sx * 0.12 * k, y0 + 0.25 * k, 0]);
      b.box(0.14 * k, 0.06 * k, 0.24 * k, secondary, [sx * 0.12 * k, y0 + 0.03 * k, 0.04 * k]);
      b.sphere(0.06 * k, secondary, [sx * 0.12 * k, y0 + 0.5 * k, 0]);
    }
  } else {
    b.cone(0.12, 0.5, primary, [0, y0 + 0.2, 0], [Math.PI, 0, 0], 6);
    b.cyl(0.18, 0.18, 0.03, glow, [0, y0 - 0.05, 0], undefined, 12, true);
  }
  b.box(0.3 * k, 0.1 * k, 0.18 * k, secondary, [0, y0 + 0.58 * k, 0]);
  b.cyl(0.04 * k, 0.04 * k, 0.25 * k, primary, [0, y0 + 0.72 * k, 0]);
  // ribcage torso
  b.box(0.42 * k, 0.36 * k, 0.24 * k, primary, [0, y0 + 0.96 * k, 0]);
  for (let i = 0; i < 3; i++) b.box(0.44 * k, 0.03 * k, 0.26 * k, secondary, [0, y0 + 0.86 * k + i * 0.1 * k, 0]);
  b.sphere(0.06 * k, glow, [0, y0 + 0.98 * k, 0.12 * k], [1, 1, 0.5], true, 8);
  for (const sx of [-1, 1]) {
    b.sphere(0.1 * k, secondary, [sx * 0.27 * k, y0 + 1.1 * k, 0]);
    b.cyl(0.04 * k, 0.035 * k, 0.45 * k, primary, [sx * 0.3 * k, y0 + 0.85 * k, 0.08 * k], [0.5, 0, 0]);
  }
  // skull head
  b.box(0.2 * k, 0.22 * k, 0.22 * k, primary, [0, y0 + 1.3 * k, 0.02 * k]);
  b.box(0.16 * k, 0.04 * k, 0.04 * k, glow, [0, y0 + 1.32 * k, 0.13 * k], undefined, true);
  b.box(0.26 * k, 0.06 * k, 0.26 * k, secondary, [0, y0 + 1.42 * k, 0.0]);
  if (opts.tall) {
    // crest + staff of ruin
    b.box(0.06, 0.5, 0.3, secondary, [0, y0 + 2.1, -0.05]);
    b.cyl(0.035, 0.035, 2.2, secondary, [0.4, y0 + 1.1, 0.25]);
    b.octa(0.15, glow, [0.4, y0 + 2.3, 0.25], [1, 1.5, 1], true);
    b.box(0.6, 1.0, 0.04, '#1d3a40', [0, y0 + 0.85, -0.22], [-0.08, 0, 0]);
  } else {
    // arc caster rifle
    b.box(0.07 * k, 0.1 * k, 0.75 * k, METAL, [0.18 * k, y0 + 0.9 * k, 0.32 * k], [0.1, -0.1, 0]);
    b.cyl(0.04 * k, 0.04 * k, 0.4 * k, glow, [0.18 * k, y0 + 0.95 * k, 0.36 * k], [Math.PI / 2 + 0.1, 0, 0.1], 6, true);
    b.box(0.03 * k, 0.04 * k, 0.2 * k, secondary, [0.2 * k, y0 + 0.86 * k, 0.75 * k], [0.1, -0.1, 0]);
  }
  if (opts.wings) {
    for (const sx of [-1, 1]) {
      b.box(0.04, 0.9, 0.5, secondary, [sx * 0.45, y0 + 1.25, -0.25], [0.2, sx * 0.5, sx * 0.7]);
      b.box(0.02, 0.8, 0.06, glow, [sx * 0.5, y0 + 1.25, -0.08], [0.2, sx * 0.5, sx * 0.7], true);
    }
  }
}

function lancer(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  const y = 0.55;
  b.box(0.6, 0.22, 1.5, secondary, [0, y, 0]);
  b.box(0.45, 0.12, 1.2, primary, [0, y + 0.17, -0.05]);
  b.cone(0.3, 0.5, secondary, [0, y, 0.95], [Math.PI / 2, 0, 0], 4);
  b.box(0.4, 0.04, 1.1, glow, [0, y - 0.13, 0], undefined, true);
  b.box(0.9, 0.06, 0.3, secondary, [0, y + 0.05, -0.55]);
  // rider
  b.box(0.36, 0.42, 0.24, primary, [0, y + 0.55, -0.1]);
  b.box(0.16, 0.18, 0.18, primary, [0, y + 0.85, -0.08]);
  b.box(0.13, 0.03, 0.03, glow, [0, y + 0.87, 0.02], undefined, true);
  b.box(0.22, 0.05, 0.22, accent, [0, y + 0.96, -0.08]);
  b.cyl(0.04, 0.02, 2.0, secondary, [0.28, y + 0.55, 0.5], [Math.PI / 2 - 0.15, 0, 0]);
  b.cone(0.06, 0.3, glow, [0.28, y + 0.7, 1.55], [Math.PI / 2 - 0.15, 0, 0], 6, true);
}

function colossus(f: Faction, b: Builder) {
  const { primary, secondary, accent, glow } = f.colors;
  const y = 0.6;
  b.cyl(0.5, 1.3, 0.25, secondary, [0, y, 0], undefined, 4);
  b.cyl(1.2, 0.5, 0.06, glow, [0, y - 0.18, 0], undefined, 4, true);
  b.cyl(0.85, 1.15, 2.6, primary, [0, y + 1.4, 0], [0, Math.PI / 4, 0], 4);
  for (let i = 0; i < 3; i++) b.cyl(1.0 - i * 0.1, 1.05 - i * 0.1, 0.1, secondary, [0, y + 0.6 + i * 0.8, 0], [0, Math.PI / 4, 0], 4);
  b.box(0.12, 1.6, 0.05, glow, [0, y + 1.4, 0.92], undefined, true);
  b.box(0.12, 1.6, 0.05, glow, [0, y + 1.4, -0.92], undefined, true);
  b.cyl(0.5, 0.85, 0.5, accent, [0, y + 2.95, 0], [0, Math.PI / 4, 0], 4);
  b.octa(0.55, glow, [0, y + 3.7, 0], [1, 1.5, 1], true);
  for (const sx of [-1, 1]) {
    b.box(0.35, 0.35, 0.9, secondary, [sx * 1.05, y + 1.9, 0.2]);
    b.cyl(0.1, 0.1, 0.5, METAL, [sx * 1.05, y + 1.9, 0.8], [Math.PI / 2, 0, 0]);
    b.cyl(0.08, 0.08, 0.04, glow, [sx * 1.05, y + 1.9, 1.06], [Math.PI / 2, 0, 0], 8, true);
  }
}

// ---------------------------------------------------------------- Registry

const cache = new Map<string, { body: THREE.BufferGeometry; glow: THREE.BufferGeometry | null }>();

export function modelGeometry(kind: ModelKind, f: Faction, baseRadius: number) {
  const key = `${kind}:${f.id}:${baseRadius}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new Builder();
  base(b, baseRadius);
  switch (kind) {
    case 'warden':
      warden(f, b);
      break;
    case 'knight':
      warden(f, b, { scale: 1.2, glaive: true });
      break;
    case 'gunner':
      warden(f, b, { heavy: true });
      break;
    case 'castellan':
      warden(f, b, { scale: 1.25, banner: true });
      break;
    case 'walker':
      walker(f, b);
      break;
    case 'skitter':
      skitter(f, b);
      break;
    case 'rendclaw':
      rendclaw(f, b);
      break;
    case 'spitter':
      spitter(f, b);
      break;
    case 'matriarch':
      matriarch(f, b);
      break;
    case 'bilegut':
      bilegut(f, b);
      break;
    case 'automaton':
      automaton(f, b);
      break;
    case 'overseer':
      automaton(f, b, { tall: true });
      break;
    case 'phasewing':
      automaton(f, b, { wings: true });
      break;
    case 'lancer':
      lancer(f, b);
      break;
    case 'colossus':
      colossus(f, b);
      break;
  }
  const out = b.build();
  out.body.computeBoundingSphere();
  cache.set(key, out);
  return out;
}

export const MODEL_HEIGHT: Record<ModelKind, number> = {
  warden: 1.5,
  knight: 2.3,
  gunner: 1.5,
  castellan: 2.9,
  walker: 3.9,
  skitter: 0.8,
  rendclaw: 1.7,
  spitter: 1.4,
  matriarch: 3.4,
  bilegut: 3.6,
  automaton: 1.6,
  overseer: 2.6,
  phasewing: 1.9,
  lancer: 1.6,
  colossus: 4.4,
};

/** Models that float and gently bob. */
export const HOVERS: Partial<Record<ModelKind, number>> = { lancer: 0.12, phasewing: 0.15, colossus: 0.1 };
