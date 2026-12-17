import { Html, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { chargeChance } from '../game/ai';
import { rangedWeapons } from '../game/combat';
import { DATASHEETS } from '../game/data/factions';
import { footprintRadius } from '../game/geometry';
import {
  chargeNeed,
  edgeDist,
  enemiesOf,
  engagedEnemies,
  expectedActor,
  findUnit,
  getDs,
  getWeapon,
  hasAbility,
  isEngaged,
  moveAllowance,
  objectiveControl,
  obstructingPieces,
  onBoard,
  shotInfo,
  unitCanCharge,
  unitR,
  validateMove,
  validatePosition,
  visibility,
} from '../game/queries';
import type { GameState, UnitState } from '../game/types';
import { useStore } from '../store';
import { PLAYER_COLORS } from '../ui/theme';
import { toWorld } from './coords';

const Y = 0.035;

export function Ring({ g, x, y, r, w = 0.12, color, opacity = 0.6, yOff = 0 }: { g: GameState; x: number; y: number; r: number; w?: number; color: string; opacity?: number; yOff?: number }) {
  const [X, Z] = toWorld(g, x, y);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[X, Y + yOff, Z]} renderOrder={2}>
      <ringGeometry args={[Math.max(0, r - w), r, 96]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

export function Disc({ g, x, y, r, color, opacity = 0.15, yOff = 0 }: { g: GameState; x: number; y: number; r: number; color: string; opacity?: number; yOff?: number }) {
  const [X, Z] = toWorld(g, x, y);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[X, Y - 0.01 + yOff, Z]} renderOrder={1}>
      <circleGeometry args={[r, 96]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function DashedCircle({ g, x, y, r, color, opacity = 0.8 }: { g: GameState; x: number; y: number; r: number; color: string; opacity?: number }) {
  const pts = useMemo(() => {
    const out: [number, number, number][] = [];
    const [X, Z] = toWorld(g, x, y);
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      out.push([X + Math.cos(a) * r, Y + 0.01, Z + Math.sin(a) * r]);
    }
    return out;
  }, [g, x, y, r]);
  return <Line points={pts} color={color} lineWidth={1.6} dashed dashSize={0.5} gapSize={0.35} transparent opacity={opacity} />;
}

function Label({ g, x, y, h = 0.6, children, tone = 'neutral' }: { g: GameState; x: number; y: number; h?: number; children: React.ReactNode; tone?: 'good' | 'bad' | 'warn' | 'neutral' }) {
  const [X, Z] = toWorld(g, x, y);
  return (
    <Html position={[X, h, Z]} center zIndexRange={[30, 10]} style={{ pointerEvents: 'none' }}>
      <div className={`world-label ${tone}`}>{children}</div>
    </Html>
  );
}

function SegLine({ g, a, b, color, width = 2.5, dashed = false, h = 0.8 }: { g: GameState; a: { x: number; y: number }; b: { x: number; y: number }; color: string; width?: number; dashed?: boolean; h?: number }) {
  const [ax, az] = toWorld(g, a.x, a.y);
  const [bx, bz] = toWorld(g, b.x, b.y);
  return <Line points={[[ax, h, az], [bx, h, bz]]} color={color} lineWidth={width} dashed={dashed} dashSize={0.4} gapSize={0.25} transparent opacity={0.95} />;
}

// ---------------------------------------------------------------------------

export function DeployZones({ g }: { g: GameState }) {
  const deploy = g.phase === 'deploy';
  const zones = [0, 1].map((p) => {
    const y0 = p === 0 ? 0 : g.board.h - g.deployDepth;
    const [X, Z] = toWorld(g, g.board.w / 2, y0 + g.deployDepth / 2);
    const active = deploy && g.deployNext === p;
    return (
      <group key={p}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[X, 0.012, Z]}>
          <planeGeometry args={[g.board.w, g.deployDepth]} />
          <meshBasicMaterial color={PLAYER_COLORS[p]} transparent opacity={active ? 0.16 : deploy ? 0.06 : 0.025} depthWrite={false} toneMapped={false} />
        </mesh>
        <SegLine g={g} a={{ x: 0, y: p === 0 ? g.deployDepth : g.board.h - g.deployDepth }} b={{ x: g.board.w, y: p === 0 ? g.deployDepth : g.board.h - g.deployDepth }} color={PLAYER_COLORS[p]} width={active ? 3 : 1.5} dashed h={0.03} />
      </group>
    );
  });
  return <group>{zones}</group>;
}

// ---------------------------------------------------------------------------

function Beacon({ color, height }: { color: string; height: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(s.clock.elapsedTime * 2) * 0.05;
  });
  return (
    <mesh ref={ref} position={[0, height / 2, 0]}>
      <cylinderGeometry args={[0.35, 0.65, height, 16, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.18} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

export function Objectives({ g }: { g: GameState }) {
  const control = objectiveControl(g);
  return (
    <group>
      {g.objectives.map((o) => {
        const st = control.find((c) => c.id === o.id)!;
        const color = st.owner === null ? (st.oc[0] + st.oc[1] > 0 ? '#e8c26a' : '#cfc6b0') : PLAYER_COLORS[st.owner];
        const [X, Z] = toWorld(g, o.x, o.y);
        return (
          <group key={o.id}>
            <group position={[X, 0, Z]}>
              <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.78, 0.9, 0.2, 6]} />
                <meshStandardMaterial color="#2a2622" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.45, 0.65, 6]} />
                <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.2)} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.6, 0]} rotation={[0, 0, 0]}>
                <octahedronGeometry args={[0.22]} />
                <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.5)} toneMapped={false} />
              </mesh>
              <Beacon color={color} height={5} />
              <Html position={[0, 1.3, 0]} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
                <div className="obj-label" style={{ borderColor: color }}>
                  <b>{o.label}</b>
                  {(st.oc[0] > 0 || st.oc[1] > 0) && (
                    <span>
                      <i style={{ color: PLAYER_COLORS[0] }}>{st.oc[0]}</i>:<i style={{ color: PLAYER_COLORS[1] }}>{st.oc[1]}</i>
                    </span>
                  )}
                </div>
              </Html>
            </group>
            <Disc g={g} x={o.x} y={o.y} r={3} color={color} opacity={0.06} />
            <DashedCircle g={g} x={o.x} y={o.y} r={3} color={color} opacity={0.55} />
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------

export function SelectionOverlay({ g }: { g: GameState }) {
  const selectedId = useStore((s) => s.selectedId);
  const hoverPoint = useStore((s) => s.hoverPoint);
  const hoverUnitId = useStore((s) => s.hoverUnitId);
  const weaponSel = useStore((s) => s.weaponSel);
  const deployId = useStore((s) => s.deployId);
  const seats = useStore((s) => s.seats);
  const targeting = useStore((s) => s.targeting);
  const playing = useStore((s) => s.playing);
  const actor = expectedActor(g);
  const myTurn = actor !== null && seats.includes(actor);
  const sel = findUnit(g, selectedId);
  const hoverUnit = findUnit(g, hoverUnitId);
  const out: React.ReactNode[] = [];

  if (playing) return null;

  // ---- Deployment ghost
  if (g.phase === 'deploy' && myTurn && deployId && hoverPoint) {
    const u = findUnit(g, deployId);
    if (u && !u.deployed) {
      const chk = validatePosition(g, u, hoverPoint.x, hoverPoint.y, { deploy: true });
      out.push(<Ring key="dg" g={g} x={hoverPoint.x} y={hoverPoint.y} r={unitR(u)} w={0.2} color={chk.ok ? '#7dff9a' : '#ff5a5a'} opacity={0.9} />);
      out.push(<Disc key="dgd" g={g} x={hoverPoint.x} y={hoverPoint.y} r={unitR(u)} color={chk.ok ? '#7dff9a' : '#ff5a5a'} opacity={0.15} />);
      out.push(
        <Label key="dgl" g={g} x={hoverPoint.x} y={hoverPoint.y} h={1.2} tone={chk.ok ? 'good' : 'bad'}>
          {chk.ok ? `Deploy ${getDs(u).name}` : chk.reason}
        </Label>,
      );
    }
  }

  // ---- Auras of the selected unit
  if (sel && onBoard(sel)) {
    const auraR = hasAbility(sel, 'broodLink') ? 9 : hasAbility(sel, 'rallyBanner') || hasAbility(sel, 'overseer') ? 6 : 0;
    if (auraR) out.push(<DashedCircle key="aura" g={g} x={sel.x} y={sel.y} r={auraR + unitR(sel)} color="#e8c26a" opacity={0.5} />);
  }

  if (!sel || !onBoard(sel)) return <group>{out}</group>;
  const mine = myTurn && sel.owner === actor;
  const R = unitR(sel);

  // ---- Movement
  if (g.phase === 'movement' && mine && !sel.moveDone) {
    const engaged = isEngaged(g, sel);
    const mode = sel.moved === 'advance' ? 'advance' : engaged ? 'fallback' : 'normal';
    const allow = moveAllowance(sel, mode);
    out.push(<Disc key="md" g={g} x={sel.x} y={sel.y} r={allow} color="#58e07a" opacity={0.1} />);
    out.push(<Ring key="mr" g={g} x={sel.x} y={sel.y} r={allow} w={0.1} color="#58e07a" opacity={0.85} />);
    if (sel.moved === 'none' && !engaged) out.push(<DashedCircle key="adv" g={g} x={sel.x} y={sel.y} r={allow + 6} color="#58e07a" opacity={0.3} />);
    for (const e of enemiesOf(g, sel)) {
      out.push(<Disc key={`ez${e.id}`} g={g} x={e.x} y={e.y} r={unitR(e) + 1 + R} color="#ff3b3b" opacity={0.1} />);
      out.push(<Ring key={`er${e.id}`} g={g} x={e.x} y={e.y} r={unitR(e) + 1 + R} w={0.06} color="#ff3b3b" opacity={0.5} />);
    }
    if (hoverPoint && !hoverUnit) {
      const chk = validateMove(g, sel, hoverPoint.x, hoverPoint.y, mode);
      const color = chk.ok ? '#7dff9a' : '#ff5a5a';
      out.push(<Ring key="gh" g={g} x={hoverPoint.x} y={hoverPoint.y} r={R} w={0.16} color={color} opacity={0.9} />);
      out.push(<SegLine key="gl" g={g} a={sel} b={hoverPoint} color={color} dashed h={0.08} />);
      const d = Math.hypot(hoverPoint.x - sel.x, hoverPoint.y - sel.y);
      out.push(
        <Label key="glb" g={g} x={hoverPoint.x} y={hoverPoint.y} h={1.4} tone={chk.ok ? 'good' : 'bad'}>
          {d.toFixed(1)}" / {allow}"{!chk.ok && <div className="sub">{chk.reason}</div>}
        </Label>,
      );
    }
  }

  // ---- Shooting
  if (g.phase === 'shooting' && mine && !sel.shotDone) {
    const ws = rangedWeapons(sel).filter((w) => weaponSel.includes(w.id) && !sel.firedWeapons.includes(w.id));
    const colors = ['#ffb347', '#7fd4ff', '#d68cff'];
    ws.forEach((w, i) => {
      out.push(<Ring key={`wr${w.id}`} g={g} x={sel.x} y={sel.y} r={w.range + R} w={0.08} color={colors[i % 3]} opacity={0.7} />);
      out.push(
        <Label key={`wl${w.id}`} g={g} x={sel.x} y={sel.y + w.range + R} h={0.3}>
          {w.name} {w.range}"
        </Label>,
      );
    });
    const w0 = ws[0] ?? rangedWeapons(sel).find((w) => !sel.firedWeapons.includes(w.id));
    if (w0) {
      for (const e of enemiesOf(g, sel)) {
        const info = targeting === 'grenade' ? null : shotInfo(g, sel, e, w0);
        const ok = targeting === 'grenade' ? edgeDist(sel, e) <= 8 && visibility(g, sel, e).anyVisible : info!.ok;
        out.push(<Ring key={`t${e.id}`} g={g} x={e.x} y={e.y} r={unitR(e) + 0.5} w={0.12} color={ok ? '#7dff9a' : '#ff5a5a'} opacity={0.75} />);
      }
    }
    if (targeting === 'grenade') out.push(<Ring key="gr" g={g} x={sel.x} y={sel.y} r={8 + R} w={0.1} color="#ffcf4a" opacity={0.8} />);
    if (hoverUnit && hoverUnit.owner !== sel.owner && w0) {
      const info = shotInfo(g, sel, hoverUnit, w0);
      const vis = visibility(g, sel, hoverUnit);
      const blocked = !vis.anyVisible;
      const color = blocked ? '#ff5a5a' : info.cover ? '#ffcf4a' : '#7dff9a';
      out.push(<SegLine key="los" g={g} a={sel} b={hoverUnit} color={color} width={3} h={1.0} />);
      for (const id of obstructingPieces(g, sel, hoverUnit)) {
        const t = g.terrain.find((x) => x.id === id)!;
        const [X, Z] = toWorld(g, t.x, t.y);
        out.push(
          <mesh key={`ob${id}`} position={[X, 0.05, Z]} rotation={[-Math.PI / 2, 0, t.rot]}>
            <planeGeometry args={[t.w, t.h]} />
            <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} toneMapped={false} />
          </mesh>,
        );
      }
      out.push(
        <Label key="losl" g={g} x={(sel.x + hoverUnit.x) / 2} y={(sel.y + hoverUnit.y) / 2} h={1.6} tone={info.ok ? (info.cover ? 'warn' : 'good') : 'bad'}>
          {info.ok ? (info.cover ? `${info.dist.toFixed(1)}" · target in cover (+1 save)` : `${info.dist.toFixed(1)}" · clear shot`) : info.reason}
        </Label>,
      );
    }
  }

  // ---- Charge
  if (g.phase === 'charge' && mine && !sel.chargeAttempted) {
    const why = unitCanCharge(g, sel);
    out.push(<Ring key="cr" g={g} x={sel.x} y={sel.y} r={12 + R} w={0.1} color={why ? '#ff5a5a' : '#ffcf4a'} opacity={0.7} />);
    if (!why) {
      for (const e of enemiesOf(g, sel)) {
        const inRange = edgeDist(sel, e) <= 12;
        out.push(<Ring key={`c${e.id}`} g={g} x={e.x} y={e.y} r={unitR(e) + 0.5} w={0.12} color={inRange ? '#ffcf4a' : '#555'} opacity={inRange ? 0.85 : 0.3} />);
      }
      if (hoverUnit && hoverUnit.owner !== sel.owner) {
        const d = edgeDist(sel, hoverUnit);
        if (d <= 12) {
          const need = chargeNeed(sel, hoverUnit);
          const bonus = hasAbility(sel, 'ferocious') ? 1 : 0;
          const p = chargeChance(need, bonus);
          out.push(<SegLine key="cl" g={g} a={sel} b={hoverUnit} color="#ffcf4a" width={3} dashed />);
          out.push(
            <Label key="cll" g={g} x={(sel.x + hoverUnit.x) / 2} y={(sel.y + hoverUnit.y) / 2} h={1.5} tone={p > 0.5 ? 'good' : 'warn'}>
              {d.toFixed(1)}" — need {need}+ on 2D6{bonus ? ' (+1)' : ''} · {Math.round(p * 100)}% chance
            </Label>,
          );
        }
      }
    }
  }

  // ---- Fight
  if (g.phase === 'fight' && myTurn) {
    for (const e of engagedEnemies(g, sel)) {
      out.push(<Ring key={`f${e.id}`} g={g} x={e.x} y={e.y} r={unitR(e) + 0.5} w={0.14} color="#ff7a3c" opacity={0.85} />);
    }
  }

  return <group>{out}</group>;
}

/** Shows Engagement Range (1") around a hovered enemy during movement to teach the rule. */
export function UnitFootprintHint({ g }: { g: GameState }) {
  const hoverUnitId = useStore((s) => s.hoverUnitId);
  const u = findUnit(g, hoverUnitId);
  if (!u || !onBoard(u) || g.phase === 'deploy') return null;
  return <Ring g={g} x={u.x} y={u.y} r={unitR(u) + 1} w={0.05} color="#ffffff" opacity={0.35} />;
}

export function footprintFor(u: UnitState) {
  return footprintRadius(u.wounds.length, DATASHEETS[u.ds].baseRadius);
}

export const weaponById = getWeapon;
