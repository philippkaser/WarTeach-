import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { GameState, PlayerId } from '../game/types';
import { useStore } from '../store';
import { makeBoardTextures } from './boardTexture';
import { toBoard, toWorld } from './coords';
import { EffectsLayer, Embers } from './Effects';
import { DeployZones, Objectives, SelectionOverlay, UnitFootprintHint } from './Overlays';
import { TerrainLayer } from './Terrain';
import { UnitsLayer } from './Units';

function Board({ g }: { g: GameState }) {
  const { w, h } = g.board;
  const tex = useMemo(() => makeBoardTextures(g.config.mapId + ':' + w + 'x' + h, w, h, g.terrain), [g.config.mapId, w, h, g.terrain]);
  const setHoverPoint = useStore((s) => s.setHoverPoint);
  const clickBoard = useStore((s) => s.clickBoard);
  const last = useRef(0);
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const now = performance.now();
    if (now - last.current < 30) return;
    last.current = now;
    const p = toBoard(g, e.point.x, e.point.z);
    setHoverPoint({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    const p = toBoard(g, e.point.x, e.point.z);
    clickBoard(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
  };
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow onPointerMove={onMove} onPointerLeave={() => setHoverPoint(null)} onClick={onClick}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex.map} bumpMap={tex.bump} bumpScale={0.6} roughness={0.95} metalness={0.02} />
      </mesh>
      {/* Frame */}
      {[
        [0, -h / 2 - 0.3, w + 1.2, 0.6],
        [0, h / 2 + 0.3, w + 1.2, 0.6],
        [-w / 2 - 0.3, 0, 0.6, h],
        [w / 2 + 0.3, 0, 0.6, h],
      ].map(([x, z, bw, bd], i) => (
        <group key={i}>
          <mesh position={[x, 0.12, z]} castShadow receiveShadow>
            <boxGeometry args={[bw, 0.5, bd]} />
            <meshStandardMaterial color="#1d1915" roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[x, 0.38, z]}>
            <boxGeometry args={[bw * (bw > 1 ? 1 : 0.4), 0.04, bd * (bd > 1 ? 1 : 0.4)]} />
            <meshStandardMaterial color="#a8762f" roughness={0.35} metalness={0.9} />
          </mesh>
        </group>
      ))}
      {/* Table */}
      <mesh position={[0, -0.65, 0]} receiveShadow>
        <boxGeometry args={[w + 14, 1.2, h + 12]} />
        <meshStandardMaterial color="#24170f" roughness={0.7} metalness={0.05} />
      </mesh>
      <mesh position={[0, -12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#0b0908" roughness={1} />
      </mesh>
    </group>
  );
}

function CameraRig({ g }: { g: GameState }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const mode = useStore((s) => s.mode);
  const seats = useStore((s) => s.seats);
  const autoCamera = useStore((s) => s.settings.autoCamera);
  const focus = useStore((s) => s.cameraFocus);
  const side: PlayerId = mode === 'hotseat' ? (g.phase === 'deploy' ? g.deployNext : g.active) : (seats[0] ?? 0);
  const theta = side === 0 ? 0 : Math.PI;
  const animating = useRef(true);
  useEffect(() => {
    if (autoCamera) animating.current = true;
  }, [theta, autoCamera]);
  useEffect(() => {
    if (focus) animating.current = true;
  }, [focus]);
  const size = useThree((s) => s.size);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const wt = (window as unknown as { __wt?: Record<string, unknown> }).__wt;
    if (!wt) return;
    // Board inches → screen pixels, for automated browser tests.
    wt.project = (x: number, y: number, h = 0.5) => {
      const [X, Z] = toWorld(g, x, y);
      const v = new THREE.Vector3(X, h, Z).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    };
  }, [camera, size, g]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const t = c.target;
    t.x = THREE.MathUtils.clamp(t.x, -g.board.w / 2, g.board.w / 2);
    t.z = THREE.MathUtils.clamp(t.z, -g.board.h / 2, g.board.h / 2);
    if (!animating.current) return;
    const offset = camera.position.clone().sub(t);
    const sph = new THREE.Spherical().setFromVector3(offset);
    let d = theta - sph.theta;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // Aim a little towards the viewer's own edge so the HUD never hides their units.
    const tx = 0;
    const tz = theta === 0 ? 2.2 : -2.2;
    t.x += (tx - t.x) * Math.min(1, dt * 2);
    t.z += (tz - t.z) * Math.min(1, dt * 2);
    if (Math.abs(d) < 0.005 && Math.abs(t.x - tx) < 0.05 && Math.abs(t.z - tz) < 0.05) {
      animating.current = false;
      return;
    }
    sph.theta += d * Math.min(1, dt * 2.5);
    offset.setFromSpherical(sph);
    camera.position.copy(t).add(offset);
    c.update();
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={[0, 0, 0]}
      maxPolarAngle={1.32}
      minPolarAngle={0.15}
      minDistance={9}
      maxDistance={62}
      enableDamping
      dampingFactor={0.12}
      screenSpacePanning={false}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

function Lights({ shadows }: { shadows: boolean }) {
  return (
    <>
      <hemisphereLight args={['#93a4bd', '#2a1d14', 0.55]} />
      <directionalLight
        position={[-16, 30, 16]}
        intensity={2.4}
        color="#ffd9ad"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[22, 14, -20]} intensity={0.7} color="#7a95ff" />
      <pointLight position={[0, 9, 0]} intensity={30} distance={40} color="#ff9a55" decay={1.6} />
    </>
  );
}

export function Battlefield({ game }: { game: GameState }) {
  const quality = useStore((s) => s.settings.quality);
  const high = quality === 'high';
  const startZ = useStore((s) => (s.mode === 'online' && s.seats[0] === 1 ? -1 : 1));
  return (
    <Canvas
      shadows={high ? 'percentage' : false}
      dpr={high ? [1, 2] : 1}
      camera={{ position: [0, 30, 27 * startZ], fov: 42, near: 0.5, far: 400 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => useStore.getState().setHoverPoint(null)}
    >
      <color attach="background" args={['#0c0a09']} />
      <fog attach="fog" args={['#0c0a09', 60, 140]} />
      <Suspense fallback={null}>
        <Lights shadows={high} />
        <Environment resolution={64} frames={1}>
          <Lightformer intensity={1.6} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[30, 30, 1]} color="#ffdfb8" />
          <Lightformer intensity={0.8} position={[-20, 4, 10]} rotation-y={Math.PI / 2} scale={[20, 6, 1]} color="#ff9a55" />
          <Lightformer intensity={0.6} position={[20, 4, -10]} rotation-y={-Math.PI / 2} scale={[20, 6, 1]} color="#6f8cff" />
        </Environment>
        <Board g={game} />
        <DeployZones g={game} />
        <TerrainLayer terrain={game.terrain} />
        <Objectives g={game} />
        <UnitsLayer game={game} />
        <SelectionOverlay g={game} />
        <UnitFootprintHint g={game} />
        <EffectsLayer game={game} />
        {high && <Embers />}
      </Suspense>
      <CameraRig g={game} />
      {high && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.25} mipmapBlur />
          <Vignette offset={0.22} darkness={0.75} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
