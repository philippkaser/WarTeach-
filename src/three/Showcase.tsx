import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DATASHEETS, FACTIONS } from '../game/data/factions';
import { formationOffsets } from '../game/geometry';
import { Embers } from './Effects';
import { HOVERS, MODEL_HEIGHT, modelGeometry } from './models';

const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(3, 3, 3) });

function Mini({ dsId, position, rotation = 0, scale = 1 }: { dsId: string; position: [number, number, number]; rotation?: number; scale?: number }) {
  const ds = DATASHEETS[dsId];
  const geo = modelGeometry(ds.modelKind, FACTIONS[ds.faction], ds.baseRadius);
  const ref = useRef<THREE.Group>(null);
  const hover = HOVERS[ds.modelKind] ?? 0;
  const phase = useMemo(() => Math.random() * 6, []);
  useFrame((s) => {
    if (ref.current && hover) ref.current.position.y = position[1] + hover + Math.sin(s.clock.elapsedTime * 2 + phase) * hover * 0.6;
  });
  return (
    <group ref={ref} position={position} rotation={[0, rotation, 0]} scale={scale}>
      <mesh geometry={geo.body} material={bodyMat} castShadow receiveShadow />
      {geo.glow && <mesh geometry={geo.glow} material={glowMat} />}
    </group>
  );
}

function Turntable({ children, speed = 0.12 }: { children: React.ReactNode; speed?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * speed;
  });
  return <group ref={ref}>{children}</group>;
}

function Stage({ radius = 7 }: { radius?: number }) {
  return (
    <group>
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius + 0.4, 0.5, 64]} />
        <meshStandardMaterial color="#2a241e" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius - 0.3, radius - 0.15, 96]} />
        <meshBasicMaterial color={new THREE.Color('#d6a24a').multiplyScalar(2)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[radius - 0.35, 64]} />
        <meshStandardMaterial color="#3b332a" roughness={0.95} />
      </mesh>
    </group>
  );
}

function Lights() {
  return (
    <>
      <hemisphereLight args={['#93a4bd', '#2a1d14', 0.5]} />
      <directionalLight position={[-6, 14, 8]} intensity={2.6} color="#ffd9ad" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10} />
      <directionalLight position={[8, 5, -8]} intensity={1.4} color="#6f8cff" />
      <pointLight position={[0, 3, 4]} intensity={25} distance={20} color="#ff8a3c" />
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.5} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} color="#ffdfb8" />
        <Lightformer intensity={0.8} position={[-10, 3, 5]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} color="#ff9a55" />
      </Environment>
    </>
  );
}

/** Hero scene behind the main menu: one squad of every faction on a rotating plinth. */
export function MenuScene() {
  const ring: { id: string; a: number; r: number }[] = [
    { id: 'pyrewalker', a: 0.2, r: 3.6 },
    { id: 'ash_castellan', a: 0.65, r: 2.2 },
    { id: 'oathsworn', a: 0.95, r: 4.4 },
    { id: 'ember_knights', a: 1.4, r: 3.4 },
    { id: 'bilegut', a: 2.3, r: 3.7 },
    { id: 'brood_matriarch', a: 2.9, r: 2.3 },
    { id: 'skitterlings', a: 3.45, r: 4.4 },
    { id: 'rendclaws', a: 3.9, r: 3.6 },
    { id: 'colossus', a: 4.6, r: 3.6 },
    { id: 'overseer', a: 5.15, r: 2.2 },
    { id: 'automatons', a: 5.5, r: 4.5 },
    { id: 'gilded_lancers', a: 5.95, r: 3.3 },
  ];
  return (
    <Canvas shadows="percentage" dpr={[1, 2]} camera={{ position: [4.5, 4.2, 11.5], fov: 36 }}>
      <color attach="background" args={['#0c0a09']} />
      <fog attach="fog" args={['#0c0a09', 14, 30]} />
      <Lights />
      <group position={[2.6, -1.2, 0]}>
        <Turntable>
          <Stage radius={6.2} />
          {ring.map(({ id, a, r }) => {
            const ds = DATASHEETS[id];
            const offs = formationOffsets(Math.min(ds.models, 5), ds.baseRadius * 0.9);
            const cx = Math.cos(a) * r;
            const cz = Math.sin(a) * r;
            const face = Math.atan2(-cx, -cz) + Math.PI;
            return offs.map((o, i) => <Mini key={`${id}-${i}`} dsId={id} position={[cx + o.x * 0.9, 0, cz + o.y * 0.9]} rotation={face + Math.PI} />);
          })}
        </Turntable>
      </group>
      <Embers count={160} w={30} h={20} />
      <EffectComposer multisampling={4}>
        <Bloom intensity={1.1} luminanceThreshold={1} mipmapBlur />
        <Vignette offset={0.2} darkness={0.8} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}

/** Large rotating preview of one datasheet's models. */
export function UnitPreview({ dsId }: { dsId: string }) {
  const ds = DATASHEETS[dsId];
  const offs = formationOffsets(ds.models, ds.baseRadius);
  const span = Math.max(...offs.map((o) => Math.hypot(o.x, o.y))) + ds.baseRadius;
  const h = MODEL_HEIGHT[ds.modelKind];
  const dist = Math.max(4.5, span * 2.3 + h * 1.2);
  return (
    <Canvas shadows="percentage" dpr={[1, 2]} camera={{ position: [0, dist * 0.55, dist], fov: 35 }} key={dsId}>
      <color attach="background" args={['#120f0c']} />
      <Lights />
      <Turntable speed={0.3}>
        <Stage radius={span + 0.8} />
        {offs.map((o, i) => (
          <Mini key={i} dsId={dsId} position={[o.x, 0, -o.y]} rotation={0} />
        ))}
      </Turntable>
      <OrbitControls enablePan={false} target={[0, h * 0.4, 0]} minDistance={2} maxDistance={30} maxPolarAngle={1.45} />
      <EffectComposer>
        <Bloom intensity={1} luminanceThreshold={1} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
