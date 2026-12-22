import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { Leaf, MapPin, Recycle, Trash2, Users } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { EcoOrbFallback } from './EcoOrbFallback';

function EcosystemMesh({ paused }: { paused: boolean }) {
  const globeRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const satRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (paused) return;
    if (globeRef.current) globeRef.current.rotation.y += delta * 0.25;
    if (ringRef.current) ringRef.current.rotation.z += delta * 0.35;
    if (satRef.current) satRef.current.rotation.y -= delta * 0.45;
  });

  return (
    <group>
      <ambientLight intensity={1.1} />
      <directionalLight position={[4, 5, 4]} intensity={1.4} color="#f7f8f1" />
      <directionalLight position={[-4, -2, -3]} intensity={0.5} color="#A7C768" />

      {/* Central stylized Earth & leaf core */}
      <group ref={globeRef}>
        <mesh>
          <icosahedronGeometry args={[1.28, 2]} />
          <meshStandardMaterial color="#28794C" roughness={0.55} metalness={0.08} />
        </mesh>
        <mesh scale={1.03}>
          <icosahedronGeometry args={[1.28, 1]} />
          <meshStandardMaterial color="#A7C768" wireframe opacity={0.35} transparent />
        </mesh>
        {/* Stylized ecological patches */}
        <mesh position={[0.75, 0.55, 0.75]}>
          <sphereGeometry args={[0.38, 16, 16]} />
          <meshStandardMaterial color="#143C2B" roughness={0.7} />
        </mesh>
        <mesh position={[-0.68, -0.42, 0.84]}>
          <sphereGeometry args={[0.32, 16, 16]} />
          <meshStandardMaterial color="#A7C768" roughness={0.6} />
        </mesh>
      </group>

      {/* Orbital cleanup loop ring */}
      <mesh ref={ringRef} rotation={[Math.PI / 2.4, 0.2, 0]}>
        <torusGeometry args={[2.05, 0.055, 16, 72]} />
        <meshStandardMaterial color="#A7C768" roughness={0.4} metalness={0.15} />
      </mesh>

      {/* Orbiting community node markers (hotspot terracotta, bin forest, volunteer leaf) */}
      <group ref={satRef}>
        <mesh position={[2.05, 0.25, 0]}>
          <sphereGeometry args={[0.18, 16, 16]} />
          <meshStandardMaterial color="#D68A49" roughness={0.45} />
        </mesh>
        <mesh position={[-1.4, -0.2, 1.45]}>
          <boxGeometry args={[0.26, 0.3, 0.26]} />
          <meshStandardMaterial color="#143C2B" roughness={0.5} />
        </mesh>
        <mesh position={[-0.5, 0.45, -1.9]}>
          <octahedronGeometry args={[0.22, 0]} />
          <meshStandardMaterial color="#28794C" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

function canRunWebGL(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) {
      return false;
    }
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function EcoOrbScene() {
  const { prefersReducedMotion } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [webglSupported] = useState(() => canRunWebGL());

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (prefersReducedMotion || !webglSupported) {
    return <EcoOrbFallback />;
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[320px] w-full overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-gradient-to-br from-[var(--bg-sage)] via-[var(--bg-surface)] to-[var(--bg-sage-muted)] shadow-sm sm:h-[360px]"
      role="img"
      aria-label="Interactive 3D CleanLoop community ecosystem showing orbital waste reporting, NSS team cleanups, and public bin loop"
    >
      <Canvas camera={{ position: [0, 0.8, 5.1], fov: 42 }} dpr={[1, 1.5]}>
        <EcosystemMesh paused={!inView} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-1 text-xs font-semibold">
          <MapPin className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" aria-hidden="true" />
          Report
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-1 text-xs font-semibold">
          <Users className="h-3.5 w-3.5 text-[var(--brand-leaf)]" aria-hidden="true" />
          NSS Action
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-1 text-xs font-semibold">
          <Trash2 className="h-3.5 w-3.5 text-[var(--brand-forest)]" aria-hidden="true" />
          Bins
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-1 text-xs font-semibold">
          <Recycle className="h-3.5 w-3.5 text-[var(--brand-leaf)]" aria-hidden="true" />
          <Leaf className="h-3.5 w-3.5 text-[var(--accent-lime)]" aria-hidden="true" />
          Close Loop
        </span>
      </div>
    </div>
  );
}
