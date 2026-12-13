import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, MeshDistortMaterial, Sparkles, OrbitControls, Text } from '@react-three/drei';
import { motion } from 'framer-motion';

class WebGLErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

function LotusGemCore() {
  const groupRef = useRef();
  const ring1Ref = useRef();
  const ring2Ref = useRef();

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.45;
      groupRef.current.rotation.z = Math.sin(t * 0.5) * 0.08;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = t * 0.35;
      ring1Ref.current.rotation.y = t * 0.25;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = -t * 0.28;
      ring2Ref.current.rotation.z = t * 0.4;
    }
  });

  const petals = useMemo(() => Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2), []);

  return (
    <Float speed={2} rotationIntensity={0.4} floatIntensity={0.8}>
      <group ref={groupRef}>
        {/* Central Radiant Gem */}
        <mesh>
          <octahedronGeometry args={[0.85, 1]} />
          <MeshDistortMaterial
            color="#e5b94e"
            metalness={0.92}
            roughness={0.14}
            distort={0.12}
            speed={2}
          />
        </mesh>

        {/* Blush Rose Petal Crown */}
        {petals.map((angle, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(angle) * 1.15, Math.sin(angle) * 0.2, Math.sin(angle) * 1.15]}
            rotation={[0.45, -angle, 0.35]}
          >
            <coneGeometry args={[0.26, 0.9, 6]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#f4b6c2' : '#d4af37'}
              metalness={0.78}
              roughness={0.2}
            />
          </mesh>
        ))}

        {/* Orbiting Champagne Rings */}
        <mesh ref={ring1Ref}>
          <torusGeometry args={[1.65, 0.04, 16, 80]} />
          <meshStandardMaterial color="#f2d27c" metalness={0.95} roughness={0.1} />
        </mesh>
        <mesh ref={ring2Ref}>
          <torusGeometry args={[1.95, 0.03, 16, 80]} />
          <meshStandardMaterial color="#f4b6c2" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>
    </Float>
  );
}

export function LoginEmblem3D({ className = '' }) {
  return (
    <div className={`relative w-full h-full ${className}`}>
      <WebGLErrorBoundary
        fallback={
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-40 h-40 rounded-full border-2 border-champagne-400/60 bg-gradient-to-br from-champagne-400/20 to-blush-400/20 animate-pulse" />
          </div>
        }
      >
        <Canvas camera={{ position: [0, 0.4, 5.2], fov: 42 }} dpr={[1, 1.8]}>
          <ambientLight intensity={0.7} />
          <pointLight position={[5, 5, 5]} intensity={2.2} color="#f2d27c" />
          <pointLight position={[-5, -3, 4]} intensity={1.4} color="#f4b6c2" />
          <Sparkles count={45} scale={5} size={2.2} speed={0.4} color="#f2d27c" />
          <LotusGemCore />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}

function AnimatedBar({ position, height, color, label, valueText }) {
  const meshRef = useRef();
  useFrame(({ clock }) => {
    if (meshRef.current) {
      meshRef.current.position.y = height / 2 + Math.sin(clock.getElapsedTime() * 1.5 + position[0]) * 0.04;
    }
  });

  return (
    <group position={[position[0], 0, position[2]]}>
      <mesh ref={meshRef} position={[0, height / 2, 0]} castShadow>
        <boxGeometry args={[0.62, Math.max(0.15, height), 0.62]} />
        <meshStandardMaterial color={color} metalness={0.75} roughness={0.22} />
      </mesh>
      <Text position={[0, -0.32, 0.35]} fontSize={0.22} color="#fff8f3" anchorX="center">
        {label}
      </Text>
      <Text position={[0, height + 0.32, 0]} fontSize={0.2} color="#f2d27c" anchorX="center">
        {valueText}
      </Text>
    </group>
  );
}

export function Revenue3DBarScene({ data = [] }) {
  const safeData = data.length
    ? data.slice(-6)
    : [
        { label: 'Mon', revenue: 12000 },
        { label: 'Tue', revenue: 16000 },
        { label: 'Wed', revenue: 14500 },
        { label: 'Thu', revenue: 21000 },
        { label: 'Fri', revenue: 26000 },
        { label: 'Sat', revenue: 32000 },
      ];
  const maxVal = Math.max(1000, ...safeData.map((d) => Number(d.revenue || 0)));

  return (
    <div className="w-full h-64 rounded-2xl overflow-hidden bg-gradient-to-b from-velvet/70 to-obsidian/90 border border-champagne-500/20">
      <WebGLErrorBoundary
        fallback={<div className="w-full h-full flex items-center justify-center text-xs text-ivory/60">3D View Active</div>}
      >
        <Canvas camera={{ position: [0, 2.7, 6.2], fov: 42 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.75} />
          <pointLight position={[4, 6, 4]} intensity={2.1} color="#f2d27c" />
          <pointLight position={[-4, 3, -3]} intensity={1.2} color="#f4b6c2" />
          <Sparkles count={25} scale={[7, 3, 3]} size={1.6} speed={0.3} color="#f4b6c2" />
          <group position={[0, -1.1, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
              <planeGeometry args={[8.5, 3.2]} />
              <meshStandardMaterial color="#16101c" metalness={0.6} roughness={0.4} />
            </mesh>
            {safeData.map((item, idx) => {
              const x = (idx - (safeData.length - 1) / 2) * 1.15;
              const h = (Number(item.revenue || 0) / maxVal) * 2.5 + 0.18;
              const kVal = item.revenue >= 1000 ? `₹${(item.revenue / 1000).toFixed(1)}k` : `₹${item.revenue}`;
              return (
                <AnimatedBar
                  key={item.label + idx}
                  position={[x, 0, 0]}
                  height={h}
                  color={idx % 2 === 0 ? '#d4af37' : '#f4b6c2'}
                  label={String(item.label).split(' ')[0]}
                  valueText={kVal}
                />
              );
            })}
          </group>
          <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 2.1} minPolarAngle={Math.PI / 4} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}

function SpinningDonutMesh({ slices }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.45;
      ref.current.rotation.x = Math.sin(clock.getElapsedTime() * 0.4) * 0.25 + 0.4;
    }
  });
  const colors = ['#d4af37', '#f4b6c2', '#e5b94e', '#c75a74', '#fff8f3'];
  const total = Math.max(1, slices.reduce((s, x) => s + Number(x.value || 0), 0));
  let offset = 0;

  return (
    <group ref={ref}>
      {slices.slice(0, 5).map((s, idx) => {
        const arc = Math.max(0.2, (Number(s.value || 0) / total) * Math.PI * 2 - 0.08);
        const start = offset;
        offset += (Number(s.value || 0) / total) * Math.PI * 2;
        return (
          <mesh key={s.name + idx} rotation={[0, 0, start]}>
            <torusGeometry args={[1.35, 0.32, 20, 48, arc]} />
            <meshStandardMaterial color={colors[idx % colors.length]} metalness={0.82} roughness={0.18} />
          </mesh>
        );
      })}
    </group>
  );
}

export function Donut3DScene({ data = [] }) {
  const safe = data.length ? data : [{ name: 'Studio', value: 100 }];
  return (
    <div className="w-full h-52 rounded-2xl overflow-hidden bg-gradient-to-b from-velvet/70 to-obsidian/90 border border-champagne-500/20">
      <WebGLErrorBoundary fallback={null}>
        <Canvas camera={{ position: [0, 0.2, 4.3], fov: 42 }} dpr={[1, 1.5]}>
          <ambientLight intensity={0.8} />
          <pointLight position={[4, 4, 4]} intensity={2} color="#f2d27c" />
          <pointLight position={[-4, -2, 3]} intensity={1.3} color="#f4b6c2" />
          <SpinningDonutMesh slices={safe} />
          <OrbitControls enableZoom={false} enablePan={false} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}

export function Tilt3DCard({ children, className = '', onClick }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 8, ry: px * 8 });
  };

  return (
    <motion.div
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      onClick={onClick}
      animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      style={{ transformStyle: 'preserve-3d', perspective: 900 }}
      className={`glass-card-3d rounded-2xl ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function LuxuryLoader({ label = 'Preparing Glow & Go 3D Studio...' }) {
  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-obsidian px-4">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border-2 border-champagne-500/30 animate-ping" />
        <div className="w-20 h-20 rounded-full border-t-2 border-r-2 border-champagne-400 animate-spin" />
        <span className="font-display text-2xl font-bold gold-gradient-text">G&amp;G</span>
      </div>
      <p className="mt-5 text-sm tracking-widest uppercase text-champagne-200/80 text-center">{label}</p>
    </div>
  );
}
