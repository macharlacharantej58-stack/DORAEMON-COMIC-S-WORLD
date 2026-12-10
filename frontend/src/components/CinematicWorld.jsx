import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Float, OrbitControls, RoundedBox, Sparkles, Stars } from "@react-three/drei";
import * as THREE from "three";

function Moon() {
  return (
    <group position={[5.5, 4.8, -7]}>
      <mesh>
        <sphereGeometry args={[1.35, 48, 48]} />
        <meshStandardMaterial color="#d8efff" emissive="#91cfff" emissiveIntensity={1.8} roughness={0.35} />
      </mesh>
      <pointLight intensity={18} distance={22} color="#99d8ff" />
    </group>
  );
}

function Hills() {
  return (
    <group position={[0, -2.6, -4]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[11, 64]} />
        <meshStandardMaterial color="#153a42" roughness={0.95} />
      </mesh>
      <mesh position={[-5, 1.5, -2]} scale={[4.5, 2.6, 2]}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshStandardMaterial color="#0d2d36" roughness={1} />
      </mesh>
      <mesh position={[5, 1.7, -3]} scale={[5, 3, 2.2]}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshStandardMaterial color="#09252f" roughness={1} />
      </mesh>
    </group>
  );
}

function Grass() {
  const blades = useMemo(() => Array.from({ length: 95 }, (_, index) => {
    const angle = (index / 95) * Math.PI * 2;
    const radius = 2.4 + (index % 7) * 0.34;
    return {
      position: [Math.cos(angle) * radius, -2.45 + (index % 3) * 0.08, Math.sin(angle) * radius - 0.8],
      rotation: [0, angle, (index % 5 - 2) * 0.06],
      scale: [0.1 + (index % 4) * 0.025, 0.8 + (index % 6) * 0.12, 0.1],
    };
  }), []);
  return (
    <group>
      {blades.map((blade, index) => (
        <mesh key={index} position={blade.position} rotation={blade.rotation} scale={blade.scale}>
          <coneGeometry args={[0.35, 1.8, 5]} />
          <meshStandardMaterial color={index % 3 ? "#286b59" : "#347d67"} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function OriginalCompanion({ position, color, accent, name }) {
  const group = useRef();
  useFrame((state) => {
    if (!group.current) return;
    group.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 1.35) * 0.07;
    group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.45) * 0.12;
  });
  return (
    <Float speed={1.3} floatIntensity={0.18}>
      <group ref={group} position={position}>
        <RoundedBox args={[1.55, 1.7, 1.3]} radius={0.65} smoothness={8}>
          <meshStandardMaterial color={color} roughness={0.26} metalness={0.08} />
        </RoundedBox>
        <mesh position={[0, 0.65, 0.68]} scale={[1.05, 0.82, 0.72]}>
          <sphereGeometry args={[0.68, 32, 32]} />
          <meshStandardMaterial color={accent} roughness={0.32} />
        </mesh>
        <mesh position={[-0.22, 0.86, 1.19]}><sphereGeometry args={[0.1, 18, 18]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0.22, 0.86, 1.19]}><sphereGeometry args={[0.1, 18, 18]} /><meshStandardMaterial color="#071a3f" /></mesh>
        <mesh position={[0, 0.55, 1.23]}><sphereGeometry args={[0.07, 18, 18]} /><meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[-0.82, -0.08, 0]}><sphereGeometry args={[0.32, 24, 24]} /><meshStandardMaterial color={color} /></mesh>
        <mesh position={[0.82, -0.08, 0]}><sphereGeometry args={[0.32, 24, 24]} /><meshStandardMaterial color={color} /></mesh>
        <mesh position={[-0.38, -1.22, 0]} scale={[0.55, 0.28, 0.7]}><sphereGeometry args={[0.55, 24, 24]} /><meshStandardMaterial color={accent} /></mesh>
        <mesh position={[0.38, -1.22, 0]} scale={[0.55, 0.28, 0.7]}><sphereGeometry args={[0.55, 24, 24]} /><meshStandardMaterial color={accent} /></mesh>
        <mesh position={[0, -0.2, 0.72]}><torusGeometry args={[0.28, 0.055, 12, 32]} /><meshStandardMaterial color="#ff4f79" /></mesh>
        <mesh position={[0, -0.2, 0.78]}><sphereGeometry args={[0.12, 18, 18]} /><meshStandardMaterial color="#ffd85c" emissive="#f4a900" emissiveIntensity={0.35} /></mesh>
        <group name={name} />
      </group>
    </Float>
  );
}

function OriginalFriend({ position }) {
  const group = useRef();
  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y = -0.2 + Math.sin(state.clock.elapsedTime * 0.55) * 0.12;
    group.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 1.1 + 1) * 0.06;
  });
  return (
    <group ref={group} position={position}>
      <RoundedBox args={[1.2, 1.55, 1]} radius={0.4} smoothness={8} position={[0, 0.15, 0]}>
        <meshStandardMaterial color="#f4b64b" roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.95, 0.56]}><sphereGeometry args={[0.62, 32, 32]} /><meshStandardMaterial color="#ffd9b5" /></mesh>
      <mesh position={[-0.22, 1.06, 1.08]}><sphereGeometry args={[0.09, 18, 18]} /><meshStandardMaterial color="#071a3f" /></mesh>
      <mesh position={[0.22, 1.06, 1.08]}><sphereGeometry args={[0.09, 18, 18]} /><meshStandardMaterial color="#071a3f" /></mesh>
      <mesh position={[0, 0.72, 1.12]}><sphereGeometry args={[0.06, 18, 18]} /><meshStandardMaterial color="#d88845" /></mesh>
      <mesh position={[-0.75, 0.08, 0]}><sphereGeometry args={[0.26, 20, 20]} /><meshStandardMaterial color="#ffd9b5" /></mesh>
      <mesh position={[0.75, 0.08, 0]}><sphereGeometry args={[0.26, 20, 20]} /><meshStandardMaterial color="#ffd9b5" /></mesh>
      <mesh position={[-0.33, -1.05, 0]} scale={[0.48, 0.26, 0.65]}><sphereGeometry args={[0.55, 24, 24]} /><meshStandardMaterial color="#3d6bb3" /></mesh>
      <mesh position={[0.33, -1.05, 0]} scale={[0.48, 0.26, 0.65]}><sphereGeometry args={[0.55, 24, 24]} /><meshStandardMaterial color="#3d6bb3" /></mesh>
    </group>
  );
}

function CameraRig() {
  const { camera, pointer } = useThree();
  useFrame((state) => {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointer.x * 0.55, 0.025);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.2 + pointer.y * 0.28, 0.025);
    camera.lookAt(0, -0.25, 0);
    camera.position.z = 7.6 + Math.sin(state.clock.elapsedTime * 0.18) * 0.15;
  });
  return null;
}

export default function CinematicWorld() {
  return (
    <Canvas camera={{ position: [0, 1.2, 7.6], fov: 44 }} dpr={[1, 1.6]} gl={{ antialias: true }}>
      <color attach="background" args={["#07162f"]} />
      <fog attach="fog" args={["#07162f", 8, 18]} />
      <ambientLight intensity={0.55} color="#759cff" />
      <directionalLight position={[4, 8, 5]} intensity={1.6} color="#b8dfff" />
      <pointLight position={[-4, 2, 2]} intensity={7} distance={12} color="#3d78ff" />
      <Suspense fallback={null}>
        <Stars radius={80} depth={45} count={1300} factor={3} saturation={0.2} fade speed={0.35} />
        <Sparkles count={90} scale={[13, 7, 9]} size={2.2} speed={0.25} opacity={0.6} color="#a8dcff" />
        <Moon />
        <Hills />
        <Grass />
        <OriginalFriend position={[-1.15, -1.05, 0.6]} />
        <OriginalCompanion position={[1.15, -0.85, 0.35]} color="#1687ff" accent="#edf8ff" name="Nova" />
        <ContactShadows position={[0, -2.35, 0]} opacity={0.45} scale={8} blur={2.6} far={5} />
      </Suspense>
      <CameraRig />
      <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={Math.PI / 2.8} maxPolarAngle={Math.PI / 1.8} />
    </Canvas>
  );
}
