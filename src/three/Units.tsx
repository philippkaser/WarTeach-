import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATASHEETS, FACTIONS } from '../game/data/factions';
import { formationOffsets, footprintRadius } from '../game/geometry';
import { expectedActor, isEngaged } from '../game/queries';
import type { GameState, UnitState } from '../game/types';
import { useStore } from '../store';
import { PLAYER_COLORS } from '../ui/theme';
import { facingToRotY, toWorld } from './coords';
import { HOVERS, MODEL_HEIGHT, modelGeometry } from './models';

const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(3, 3, 3) });
const ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1, transparent: true, opacity: 1 });
const rimMats = [0, 1].map(
  (p) => new THREE.MeshBasicMaterial({ color: new THREE.Color(PLAYER_COLORS[p]).multiplyScalar(1.6), toneMapped: false }),
);

interface Ghost {
  key: number;
  x: number;
  z: number;
  rot: number;
  t0: number;
}
let ghostKey = 1;

const tmp = new THREE.Vector3();

function Figure({ unit, index, count, rotY, lunge }: { unit: UnitState; index: number; count: number; rotY: number; lunge: number }) {
  const ds = DATASHEETS[unit.ds];
  const f = FACTIONS[ds.faction];
  const geo = modelGeometry(ds.modelKind, f, ds.baseRadius);
  const ref = useRef<THREE.Group>(null);
  const offs = formationOffsets(count, ds.baseRadius);
  const o = offs[index] ?? { x: 0, y: 0 };
  const hover = HOVERS[ds.modelKind] ?? 0;
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);
  const isBeast = ds.faction === 'maw';
  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const tx = o.x + Math.sin(rotY) * lunge;
    const tz = -o.y + Math.cos(rotY) * lunge;
    g.position.x = THREE.MathUtils.damp(g.position.x, tx, 8, dt);
    g.position.z = THREE.MathUtils.damp(g.position.z, tz, 8, dt);
    const t = state.clock.elapsedTime;
    g.position.y = hover ? hover + Math.sin(t * 2 + phase) * hover * 0.6 : 0;
    // shortest-arc rotation damping
    let d = rotY - g.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    g.rotation.y += d * Math.min(1, dt * 6);
    if (isBeast) g.scale.y = 1 + Math.sin(t * 3 + phase) * 0.025;
  });
  return (
    <group ref={ref} position={[o.x, 0, -o.y]} rotation={[0, rotY, 0]}>
      <mesh geometry={geo.body} material={bodyMat} castShadow receiveShadow />
      {geo.glow && <mesh geometry={geo.glow} material={glowMat} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} material={rimMats[unit.owner]}>
        <ringGeometry args={[ds.baseRadius * 0.98, ds.baseRadius * 1.1, 32]} />
      </mesh>
    </group>
  );
}

function GhostFigure({ g, unit }: { g: Ghost; unit: UnitState }) {
  const ds = DATASHEETS[unit.ds];
  const geo = modelGeometry(ds.modelKind, FACTIONS[ds.faction], ds.baseRadius);
  const ref = useRef<THREE.Group>(null);
  const mat = useMemo(() => ghostMat.clone(), []);
  useFrame(() => {
    const el = (performance.now() - g.t0) / 1000;
    const grp = ref.current;
    if (!grp) return;
    const fall = Math.min(1, el / 0.6);
    grp.rotation.x = fall * 1.35;
    grp.position.y = -Math.max(0, el - 1.2) * 0.6;
    mat.opacity = Math.max(0, 1 - Math.max(0, el - 1.0) / 1.2);
  });
  return (
    <group position={[g.x, 0, g.z]} rotation={[0, g.rot, 0]}>
      <group ref={ref}>
        <mesh geometry={geo.body} material={mat} castShadow />
      </group>
    </group>
  );
}

const UnitView = memo(function UnitView({ unit, game }: { unit: UnitState; game: GameState }) {
  const ds = DATASHEETS[unit.ds];
  const held = useStore((s) => s.heldWounds?.[unit.id]);
  const selected = useStore((s) => s.selectedId === unit.id);
  const hovered = useStore((s) => s.hoverUnitId === unit.id);
  const playing = useStore((s) => s.playing);
  const clickUnit = useStore((s) => s.clickUnit);
  const setHover = useStore((s) => s.setHover);
  const wounds = held ?? unit.wounds;
  const count = wounds.length;
  const group = useRef<THREE.Group>(null);
  const [X, Z] = toWorld(game, unit.x, unit.y);
  const R = footprintRadius(Math.max(1, count), ds.baseRadius);

  // Facing: toward the target while attacking, otherwise the unit's facing.
  let rotY = facingToRotY(unit.facing);
  let lunge = 0;
  if (playing && (playing.attackerId === unit.id || playing.targetId === unit.id)) {
    const otherId = playing.attackerId === unit.id ? playing.targetId : playing.attackerId;
    const o = game.units.find((u) => u.id === otherId);
    if (o) {
      const [ox, oz] = toWorld(game, o.x, o.y);
      rotY = Math.atan2(ox - X, oz - Z);
      if (playing.kind === 'fight' && playing.attackerId === unit.id) lunge = 0.35;
    }
  }

  // Death ghosts when the shown model count drops.
  const prevCount = useRef(count);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  useEffect(() => {
    if (count < prevCount.current) {
      const offs = formationOffsets(prevCount.current, ds.baseRadius);
      const now = performance.now();
      const newGhosts: Ghost[] = [];
      for (let i = count; i < prevCount.current; i++) {
        const o = offs[i] ?? { x: 0, y: 0 };
        newGhosts.push({ key: ghostKey++, x: o.x, z: -o.y, rot: rotY + (Math.random() - 0.5), t0: now });
      }
      setGhosts((g) => [...g, ...newGhosts]);
      const t = setTimeout(() => setGhosts((g) => g.filter((x) => !newGhosts.includes(x))), 2600);
      prevCount.current = count;
      return () => clearTimeout(t);
    }
    prevCount.current = count;
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    g.position.x = THREE.MathUtils.damp(g.position.x, X, 5, dt);
    g.position.z = THREE.MathUtils.damp(g.position.z, Z, 5, dt);
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    clickUnit(unit.id);
  };

  const done =
    (game.phase === 'movement' && unit.moveDone) ||
    (game.phase === 'shooting' && unit.shotDone) ||
    (game.phase === 'charge' && unit.chargeAttempted) ||
    (game.phase === 'fight' && unit.fought);
  const actor = expectedActor(game);
  const ringColor = selected ? '#ffd166' : hovered ? '#ffffff' : PLAYER_COLORS[unit.owner];
  const ringOpacity = selected ? 0.95 : hovered ? 0.7 : actor === unit.owner && !done ? 0.45 : 0.18;
  const height = MODEL_HEIGHT[ds.modelKind];
  const totalW = wounds.reduce((a, b) => a + b, 0);
  const maxW = unit.startModels * ds.stats.W;
  const engaged = game.phase !== 'deploy' && isEngaged(game, unit);

  if (count === 0 && ghosts.length === 0) return null;

  return (
    <group ref={group} position={[X, 0, Z]}>
      {count > 0 &&
        wounds.map((_, i) => <Figure key={`${count}-${i}`} unit={unit} index={i} count={count} rotY={rotY} lunge={lunge} />)}
      {ghosts.map((g) => (
        <GhostFigure key={g.key} g={g} unit={unit} />
      ))}
      {count > 0 && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
            <ringGeometry args={[R + 0.12, R + (selected ? 0.38 : 0.24), 48]} />
            <meshBasicMaterial color={ringColor} transparent opacity={ringOpacity} toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh
            position={[0, height / 2, 0]}
            onClick={onClick}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(unit.id);
            }}
            onPointerOut={() => setHover(null)}
          >
            <cylinderGeometry args={[R, R, height + 0.4, 16]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Html position={[0, height + 0.9, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div className={`nameplate p${unit.owner} ${selected ? 'sel' : ''} ${hovered ? 'hov' : ''} ${done ? 'done' : ''}`}>
              <div className="np-name">
                {unit.battleShocked && <span title="Battle-shocked">⚡</span>}
                {engaged && <span title="In combat">⚔</span>}
                {ds.name}
              </div>
              <div className="np-bar">
                <div style={{ width: `${(totalW / maxW) * 100}%` }} />
              </div>
            </div>
          </Html>
        </>
      )}
    </group>
  );
});

export function UnitsLayer({ game }: { game: GameState }) {
  const held = useStore((s) => s.heldWounds);
  return (
    <group>
      {game.units
        .filter((u) => u.deployed && (u.wounds.length > 0 || (held?.[u.id]?.length ?? 0) > 0))
        .map((u) => (
          <UnitView key={u.id} unit={u} game={game} />
        ))}
      <DeadKeeper game={game} />
    </group>
  );
}

/** Keeps units that were just wiped out on screen long enough to play their death animation. */
function DeadKeeper({ game }: { game: GameState }) {
  const [dying, setDying] = useState<{ u: UnitState; until: number }[]>([]);
  const prev = useRef<GameState | null>(null);
  const held = useStore((s) => s.heldWounds);
  useEffect(() => {
    if (held) return;
    const p = prev.current;
    prev.current = game;
    if (!p) return;
    const newly = game.units.filter((u) => u.wounds.length === 0 && (p.units.find((x) => x.id === u.id)?.wounds.length ?? 0) > 0);
    if (newly.length) {
      const until = performance.now() + 2600;
      setDying((d) => [...d, ...newly.map((u) => ({ u: { ...u, wounds: p.units.find((x) => x.id === u.id)!.wounds }, until }))]);
    }
  }, [game, held]);
  useFrame(() => {
    if (dying.length && dying.some((d) => d.until < performance.now())) setDying((d) => d.filter((x) => x.until >= performance.now()));
  });
  return (
    <>
      {dying.map(({ u }) => (
        <DyingUnit key={u.id} unit={u} game={game} />
      ))}
    </>
  );
}

function DyingUnit({ unit, game }: { unit: UnitState; game: GameState }) {
  const ds = DATASHEETS[unit.ds];
  const [X, Z] = toWorld(game, unit.x, unit.y);
  const ghosts = useMemo<Ghost[]>(() => {
    const offs = formationOffsets(unit.wounds.length, ds.baseRadius);
    const now = performance.now();
    return offs.map((o, i) => ({ key: ghostKey++, x: o.x, z: -o.y, rot: facingToRotY(unit.facing) + Math.sin(i) * 0.6, t0: now + i * 60 }));
  }, [unit, ds.baseRadius]);
  tmp.set(X, 0, Z);
  return (
    <group position={[X, 0, Z]}>
      {ghosts.map((g) => (
        <GhostFigure key={g.key} g={g} unit={unit} />
      ))}
    </group>
  );
}
