import { Component, Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Float, OrbitControls, RoundedBox, Text, useAnimations, useGLTF } from "@react-three/drei";

class ModelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function GltfCharacter({ url }) {
  const group = useRef();
  const { scene, animations } = useGLTF(url);
  const { actions } = useAnimations(animations, group);
  useFrame(() => {
    const idle = actions?.Idle || actions?.idle || Object.values(actions || {})[0];
    if (idle && !idle.isRunning()) idle.reset().fadeIn(0.25).play();
  });
  return <primitive ref={group} object={scene} scale={1.45} position={[0, -1.35, 0]} />;
}

function Mascot({ compact = false }) {
  const group = useRef();
  useFrame((state) => {
    if (group.current) group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.18;
  });
  return (
    <Float speed={1.7} rotationIntensity={0.25} floatIntensity={0.8}>
      <group ref={group} scale={compact ? 0.72 : 1}>
        <RoundedBox args={[2.15, 2.15, 1.8]} radius={1} smoothness={8} position={[0, 0.2, 0]}><meshStandardMaterial color="#1687ff" roughness={0.25} /></RoundedBox>
        <mesh position={[0, 0.7, 0.92]}><sphereGeometry args={[0.87, 32, 32]} /><meshStandardMaterial color="#f8fbff" /></mesh>
        <mesh position={[-0.28, 1.18, 1.12]}><sphereGeometry args={[0.25, 24, 24]} /><meshStandardMaterial color="#fff" /></mesh>
        <mesh position={[0.28, 1.18, 1.12]}><sphereGeometry args={[0.25, 24, 24]} /><meshStandardMaterial color="#fff" /></mesh>
        <mesh position={[-0.24, 1.18, 1.34]}><sphereGeometry args={[0.07, 16, 16]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0.24, 1.18, 1.34]}><sphereGeometry args={[0.07, 16, 16]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0, 0.99, 1.36]}><sphereGeometry args={[0.12, 20, 20]} /><meshStandardMaterial color="#ff3d67" /></mesh>
        <mesh position={[0, 0.42, 1.05]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.26, 0.06, 12, 32]} /><meshStandardMaterial color="#ff3d67" /></mesh>
        <mesh position={[-1.15, -0.35, 0]}><sphereGeometry args={[0.42, 24, 24]} /><meshStandardMaterial color="#1687ff" /></mesh>
        <mesh position={[1.15, -0.35, 0]}><sphereGeometry args={[0.42, 24, 24]} /><meshStandardMaterial color="#1687ff" /></mesh>
        <Text position={[0, -1.48, 0]} fontSize={0.22} color="#071a3f" anchorX="center">ORIGINAL MASCOT</Text>
      </group>
    </Float>
  );
}

const characterStyles = {
  doraemon: { primary: "#1687ff", accent: "#f8fbff", shape: "companion" },
  nobita: { primary: "#f5c84c", accent: "#fff4c7", shape: "dreamer" },
  shizuka: { primary: "#ff8db3", accent: "#fff0f6", shape: "kind" },
  gian: { primary: "#f97316", accent: "#fed7aa", shape: "powerhouse" },
  suneo: { primary: "#22c55e", accent: "#dcfce7", shape: "stylish" },
  dekisugi: { primary: "#8b5cf6", accent: "#ede9fe", shape: "scholar" },
};

function CharacterPlaceholder({ slug, compact = false }) {
  const group = useRef();
  const style = characterStyles[slug] || characterStyles.doraemon;
  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.55) * 0.22;
    group.current.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.08;
  });
  return (
    <Float speed={1.35} rotationIntensity={0.18} floatIntensity={0.35}>
      <group ref={group} scale={compact ? 0.72 : 1}>
        <RoundedBox args={[1.9, 2.15, 1.55]} radius={0.75} smoothness={8} position={[0, 0.1, 0]}>
          <meshStandardMaterial color={style.primary} roughness={0.28} metalness={0.08} />
        </RoundedBox>
        <mesh position={[0, 0.72, 0.83]} scale={[1, 0.9, 0.8]}>
          <sphereGeometry args={[0.82, 32, 32]} />
          <meshStandardMaterial color={style.accent} roughness={0.35} />
        </mesh>
        <mesh position={[-0.28, 1.02, 1.36]}><sphereGeometry args={[0.11, 20, 20]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0.28, 1.02, 1.36]}><sphereGeometry args={[0.11, 20, 20]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0, 0.68, 1.43]}><sphereGeometry args={[0.08, 16, 16]} /><meshStandardMaterial color={style.primary} /></mesh>
        {style.shape === "powerhouse" && <><mesh position={[-1.08, 0.1, 0]}><sphereGeometry args={[0.48, 24, 24]} /><meshStandardMaterial color={style.primary} /></mesh><mesh position={[1.08, 0.1, 0]}><sphereGeometry args={[0.48, 24, 24]} /><meshStandardMaterial color={style.primary} /></mesh></>}
        {style.shape === "stylish" && <mesh position={[0, 1.55, 0]} rotation={[0, 0, Math.PI / 8]}><coneGeometry args={[0.55, 0.8, 24]} /><meshStandardMaterial color={style.primary} /></mesh>}
        {style.shape === "scholar" && <><mesh position={[-0.32, 1.03, 1.48]}><torusGeometry args={[0.18, 0.035, 12, 24]} /><meshStandardMaterial color="#071a3f" /></mesh><mesh position={[0.32, 1.03, 1.48]}><torusGeometry args={[0.18, 0.035, 12, 24]} /><meshStandardMaterial color="#071a3f" /></mesh></>}
        <Text position={[0, -1.48, 0]} fontSize={0.22} color="#071a3f" anchorX="center">{slug.toUpperCase()} ORIGINAL</Text>
      </group>
    </Float>
  );
}

export default function ThreeScene({ compact = false, interactive = true, modelUrl, characterSlug = "doraemon" }) {
  return (
    <Canvas camera={{ position: [0, 0.2, 5], fov: 42 }} dpr={[1, 1.5]}>
      <ambientLight intensity={1.2} />
      <directionalLight position={[4, 6, 4]} intensity={2} />
      <Suspense fallback={null}>
        {modelUrl ? <ModelBoundary fallback={<CharacterPlaceholder slug={characterSlug} compact={compact} />}><GltfCharacter url={modelUrl} /></ModelBoundary> : <CharacterPlaceholder slug={characterSlug} compact={compact} />}
        <Environment preset="city" />
      </Suspense>
      <ContactShadows position={[0, -1.7, 0]} opacity={0.35} scale={6} blur={2.8} />
      {interactive && <OrbitControls enablePan={false} minDistance={3.5} maxDistance={7} />}
    </Canvas>
  );
}

