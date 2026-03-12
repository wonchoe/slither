/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { useEffect, useRef, useState, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGameStore, globalGameState } from '../store/gameStore';
import { WORLD_SIZE, TURN_SPEED, BOOST_SPEED, BASE_SPEED, WORLD_CONFIG, clamp, type OrbVisualStyle } from '../shared/types';
import * as THREE from 'three';
import { Sphere, Grid, Text } from '@react-three/drei';

const localCollectedOrbs = new Set<string>();

function Snake({ playerId, color, isLocal, name }: { playerId: string, color: string, isLocal: boolean, name: string }) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.Mesh>(null);
  const nameRef = useRef<THREE.Object3D>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const currentPositions = useRef<{x: number, y: number}[]>([]);

  useFrame((state, delta) => {
    if (!bodyRef.current || !headRef.current) return;
    const gs = globalGameState.current;
    if (!gs) return;
    
    const player = gs.players[playerId];
    if (!player || player.segments.length === 0) {
      bodyRef.current.count = 0;
      headRef.current.visible = false;
      if (nameRef.current) {
        nameRef.current.visible = false;
      }
      return;
    }
    
    headRef.current.visible = true;
    const count = player.segments.length;
    bodyRef.current.count = Math.max(0, count - 1);
    
    while (currentPositions.current.length < count) {
      const idx = currentPositions.current.length;
      currentPositions.current.push({ 
        x: player.segments[idx]?.x || 0, 
        y: player.segments[idx]?.y || 0 
      });
    }

    for (let i = 0; i < count; i++) {
      let targetX = player.segments[i].x;
      let targetY = player.segments[i].y;
      
      const curr = currentPositions.current[i];
      if (isLocal) {
        curr.x = targetX;
        curr.y = targetY;
      } else {
        const dist = Math.abs(targetX - curr.x) + Math.abs(targetY - curr.y);
        if (dist > 10) {
          curr.x = targetX;
          curr.y = targetY;
        } else {
          const lerpFactor = 15;
          curr.x += (targetX - curr.x) * lerpFactor * delta;
          curr.y += (targetY - curr.y) * lerpFactor * delta;
        }
      }
      
      if (i === 0) {
        headRef.current.position.set(curr.x, curr.y, 0.5);
        if (!isLocal && nameRef.current) {
          nameRef.current.visible = true;
          nameRef.current.position.set(curr.x, curr.y - 1.9, 0.7);
        }
      } else {
        dummy.position.set(curr.x, curr.y, 0.5);
        dummy.updateMatrix();
        bodyRef.current.setMatrixAt(i - 1, dummy.matrix);
      }
    }
    bodyRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <Sphere ref={headRef} castShadow receiveShadow args={[0.8, 16, 16]}>
        <meshStandardMaterial
          color={color}
          roughness={0.2}
          metalness={0.8}
          toneMapped={false}
          onBeforeCompile={(shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              float fresnel = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
              totalEmissiveRadiance += diffuseColor.rgb * (0.4 + fresnel * 3.0);
              `
            );
          }}
        />
      </Sphere>
      <instancedMesh ref={bodyRef} args={[null as any, null as any, 2000]} castShadow receiveShadow frustumCulled={false}>
        <sphereGeometry args={[0.6, 16, 16]} />
        <meshStandardMaterial
          color={color}
          roughness={0.2}
          metalness={0.8}
          toneMapped={false}
          onBeforeCompile={(shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              float fresnel = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
              totalEmissiveRadiance += diffuseColor.rgb * (0.4 + fresnel * 1.5);
              `
            );
          }}
        />
      </instancedMesh>
      {!isLocal && (
        <Text
          ref={nameRef as any}
          fontSize={0.9}
          color="#f8fbff"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.08}
          outlineColor="#0b0f1f"
        >
          {name}
        </Text>
      )}
    </group>
  );
}

function Orbs({ orbStyle }: { orbStyle: OrbVisualStyle }) {
  const dotMeshRef = useRef<THREE.InstancedMesh>(null);
  const appleCoreRef = useRef<THREE.InstancedMesh>(null);
  const appleLeftLobeRef = useRef<THREE.InstancedMesh>(null);
  const appleRightLobeRef = useRef<THREE.InstancedMesh>(null);
  const appleStemRef = useRef<THREE.InstancedMesh>(null);
  const appleLeafRef = useRef<THREE.InstancedMesh>(null);
  const appleDimpleRef = useRef<THREE.InstancedMesh>(null);
  const roomLeafBodyRef = useRef<THREE.InstancedMesh>(null);
  const roomLeafVeinRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const coreDummy = useMemo(() => new THREE.Object3D(), []);
  const leftLobeDummy = useMemo(() => new THREE.Object3D(), []);
  const rightLobeDummy = useMemo(() => new THREE.Object3D(), []);
  const stemDummy = useMemo(() => new THREE.Object3D(), []);
  const leafDummy = useMemo(() => new THREE.Object3D(), []);
  const dimpleDummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);
  const stemColor = useMemo(() => new THREE.Color('#8B5A2B'), []);
  const leafColor = useMemo(() => new THREE.Color('#4ADE80'), []);
  const dimpleColor = useMemo(() => new THREE.Color('#5a1020'), []);
  const roomLeafColor = useMemo(() => new THREE.Color('#6fd56e'), []);
  const roomLeafVeinColor = useMemo(() => new THREE.Color('#2f8f2f'), []);

  useFrame(() => {
    const useAppleStyle = orbStyle === 'apple';
    const useLeafStyle = orbStyle === 'leaf';
    const useDotStyle = !useAppleStyle && !useLeafStyle;

    const dotMesh = dotMeshRef.current;
    const coreMesh = appleCoreRef.current;
    const leftLobeMesh = appleLeftLobeRef.current;
    const rightLobeMesh = appleRightLobeRef.current;
    const roomLeafBodyMesh = roomLeafBodyRef.current;
    const roomLeafVeinMesh = roomLeafVeinRef.current;

    if (useDotStyle && !dotMesh) return;
    if (useAppleStyle && (!coreMesh || !leftLobeMesh || !rightLobeMesh)) return;
    if (useLeafStyle && (!roomLeafBodyMesh || !roomLeafVeinMesh)) return;

    const gs = globalGameState.current;
    if (!gs) return;

    const stemMesh = appleStemRef.current;
    const leafMesh = appleLeafRef.current;
    const dimpleMesh = appleDimpleRef.current;

    let i = 0;
    for (const orbId in gs.orbs) {
      if (localCollectedOrbs.has(orbId)) continue;
      const orb = gs.orbs[orbId];

      dummy.position.set(orb.x, orb.y, 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(useAppleStyle ? 1.04 : 1, 1, useAppleStyle ? 0.86 : 1);
      dummy.updateMatrix();
      colorObj.set(orb.color);

      if (useAppleStyle && coreMesh && leftLobeMesh && rightLobeMesh) {
        coreDummy.position.set(orb.x, orb.y - 0.06, 0.5);
        coreDummy.rotation.set(-1.05, 0.06, 0);
        coreDummy.scale.set(0.96, 1.08, 0.78);
        coreDummy.updateMatrix();
        coreMesh.setMatrixAt(i, coreDummy.matrix);
        coreMesh.setColorAt(i, colorObj);

        leftLobeDummy.position.set(orb.x - 0.2, orb.y + 0.08, 0.5);
        leftLobeDummy.rotation.set(-1.05, 0.08, -0.08);
        leftLobeDummy.scale.set(0.66, 0.64, 0.62);
        leftLobeDummy.updateMatrix();
        leftLobeMesh.setMatrixAt(i, leftLobeDummy.matrix);
        leftLobeMesh.setColorAt(i, colorObj);

        rightLobeDummy.position.set(orb.x + 0.2, orb.y + 0.08, 0.5);
        rightLobeDummy.rotation.set(-1.05, -0.08, 0.08);
        rightLobeDummy.scale.set(0.66, 0.64, 0.62);
        rightLobeDummy.updateMatrix();
        rightLobeMesh.setMatrixAt(i, rightLobeDummy.matrix);
        rightLobeMesh.setColorAt(i, colorObj);
      } else if (useLeafStyle && roomLeafBodyMesh && roomLeafVeinMesh) {
        const tilt = (i % 5) * 0.18;

        leafDummy.position.set(orb.x, orb.y + 0.06, 0.66);
        leafDummy.rotation.set(-1.22, 0.08, 0.55 + tilt);
        leafDummy.scale.set(0.78, 1.08, 0.45);
        leafDummy.updateMatrix();
        roomLeafBodyMesh.setMatrixAt(i, leafDummy.matrix);
        roomLeafBodyMesh.setColorAt(i, roomLeafColor);

        stemDummy.position.set(orb.x - 0.04, orb.y + 0.02, 0.65);
        stemDummy.rotation.set(-1.22, 0.08, 0.55 + tilt);
        stemDummy.scale.set(1, 1.05, 0.8);
        stemDummy.updateMatrix();
        roomLeafVeinMesh.setMatrixAt(i, stemDummy.matrix);
        roomLeafVeinMesh.setColorAt(i, roomLeafVeinColor);
      } else if (dotMesh) {
        dotMesh.setMatrixAt(i, dummy.matrix);
        dotMesh.setColorAt(i, colorObj);
      }

      if (useAppleStyle && stemMesh && leafMesh && dimpleMesh) {
        const wobble = (i % 3) * 0.13;

        stemDummy.position.set(orb.x - 0.02, orb.y + 0.15, 0.86);
        stemDummy.rotation.set(-1.28, 0.1, -0.35 + wobble * 0.25);
        stemDummy.scale.set(1, 1.12, 1);
        stemDummy.updateMatrix();
        stemMesh.setMatrixAt(i, stemDummy.matrix);
        stemMesh.setColorAt(i, stemColor);

        leafDummy.position.set(orb.x + 0.19, orb.y + 0.17, 0.87);
        leafDummy.rotation.set(-1.22, wobble * 0.2, 1.05 + wobble * 0.25);
        leafDummy.scale.set(1, 1.08, 0.62);
        leafDummy.updateMatrix();
        leafMesh.setMatrixAt(i, leafDummy.matrix);
        leafMesh.setColorAt(i, leafColor);

        dimpleDummy.position.set(orb.x, orb.y + 0.11, 0.79);
        dimpleDummy.rotation.set(-1.1, 0, 0);
        dimpleDummy.scale.set(1, 0.6, 0.45);
        dimpleDummy.updateMatrix();
        dimpleMesh.setMatrixAt(i, dimpleDummy.matrix);
        dimpleMesh.setColorAt(i, dimpleColor);
      }

      i++;
    }

    if (useAppleStyle && coreMesh && leftLobeMesh && rightLobeMesh) {
      coreMesh.count = i;
      leftLobeMesh.count = i;
      rightLobeMesh.count = i;

      coreMesh.instanceMatrix.needsUpdate = true;
      leftLobeMesh.instanceMatrix.needsUpdate = true;
      rightLobeMesh.instanceMatrix.needsUpdate = true;

      if (coreMesh.instanceColor) {
        coreMesh.instanceColor.needsUpdate = true;
      }
      if (leftLobeMesh.instanceColor) {
        leftLobeMesh.instanceColor.needsUpdate = true;
      }
      if (rightLobeMesh.instanceColor) {
        rightLobeMesh.instanceColor.needsUpdate = true;
      }
      if (roomLeafBodyMesh) roomLeafBodyMesh.count = 0;
      if (roomLeafVeinMesh) roomLeafVeinMesh.count = 0;
      if (dotMesh) dotMesh.count = 0;
    } else if (useLeafStyle && roomLeafBodyMesh && roomLeafVeinMesh) {
      roomLeafBodyMesh.count = i;
      roomLeafVeinMesh.count = i;
      roomLeafBodyMesh.instanceMatrix.needsUpdate = true;
      roomLeafVeinMesh.instanceMatrix.needsUpdate = true;
      if (roomLeafBodyMesh.instanceColor) {
        roomLeafBodyMesh.instanceColor.needsUpdate = true;
      }
      if (roomLeafVeinMesh.instanceColor) {
        roomLeafVeinMesh.instanceColor.needsUpdate = true;
      }

      if (coreMesh) coreMesh.count = 0;
      if (leftLobeMesh) leftLobeMesh.count = 0;
      if (rightLobeMesh) rightLobeMesh.count = 0;
      if (appleStemRef.current) appleStemRef.current.count = 0;
      if (appleLeafRef.current) appleLeafRef.current.count = 0;
      if (appleDimpleRef.current) appleDimpleRef.current.count = 0;
      if (dotMesh) dotMesh.count = 0;
    } else if (dotMesh) {
      dotMesh.count = i;
      dotMesh.instanceMatrix.needsUpdate = true;
      if (dotMesh.instanceColor) {
        dotMesh.instanceColor.needsUpdate = true;
      }

      if (coreMesh) coreMesh.count = 0;
      if (leftLobeMesh) leftLobeMesh.count = 0;
      if (rightLobeMesh) rightLobeMesh.count = 0;
      if (appleStemRef.current) appleStemRef.current.count = 0;
      if (appleLeafRef.current) appleLeafRef.current.count = 0;
      if (appleDimpleRef.current) appleDimpleRef.current.count = 0;
      if (roomLeafBodyMesh) roomLeafBodyMesh.count = 0;
      if (roomLeafVeinMesh) roomLeafVeinMesh.count = 0;
    }

    if (useAppleStyle && stemMesh && leafMesh && dimpleMesh) {
      stemMesh.count = i;
      leafMesh.count = i;
      dimpleMesh.count = i;
      stemMesh.instanceMatrix.needsUpdate = true;
      leafMesh.instanceMatrix.needsUpdate = true;
      dimpleMesh.instanceMatrix.needsUpdate = true;
      if (stemMesh.instanceColor) {
        stemMesh.instanceColor.needsUpdate = true;
      }
      if (leafMesh.instanceColor) {
        leafMesh.instanceColor.needsUpdate = true;
      }
      if (dimpleMesh.instanceColor) {
        dimpleMesh.instanceColor.needsUpdate = true;
      }
    }
  });

  if (orbStyle === 'apple') {
    return (
      <group>
        <instancedMesh ref={appleCoreRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <sphereGeometry args={[0.5, 18, 18]} />
          <meshStandardMaterial
            roughness={0.45}
            metalness={0.1}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                float highlight = smoothstep(0.18, 0.9, diffuseColor.r + diffuseColor.g + diffuseColor.b);
                totalEmissiveRadiance += diffuseColor.rgb * (0.62 + highlight * 0.4);
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={appleLeftLobeRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <sphereGeometry args={[0.5, 18, 18]} />
          <meshStandardMaterial
            roughness={0.45}
            metalness={0.1}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                float highlight = smoothstep(0.18, 0.9, diffuseColor.r + diffuseColor.g + diffuseColor.b);
                totalEmissiveRadiance += diffuseColor.rgb * (0.62 + highlight * 0.4);
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={appleRightLobeRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <sphereGeometry args={[0.5, 16, 16]} />
          <meshStandardMaterial
            roughness={0.45}
            metalness={0.1}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                float highlight = smoothstep(0.18, 0.9, diffuseColor.r + diffuseColor.g + diffuseColor.b);
                totalEmissiveRadiance += diffuseColor.rgb * (0.62 + highlight * 0.4);
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={appleStemRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <cylinderGeometry args={[0.05, 0.07, 0.36, 8]} />
          <meshStandardMaterial
            roughness={0.7}
            metalness={0.05}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                totalEmissiveRadiance += diffuseColor.rgb * 0.18;
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={appleLeafRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <coneGeometry args={[0.16, 0.34, 10]} />
          <meshStandardMaterial
            roughness={0.5}
            metalness={0.08}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                totalEmissiveRadiance += diffuseColor.rgb * 0.55;
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={appleDimpleRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <sphereGeometry args={[0.14, 10, 10]} />
          <meshStandardMaterial roughness={0.85} metalness={0} toneMapped={false} />
        </instancedMesh>
      </group>
    );
  }

  if (orbStyle === 'leaf') {
    return (
      <group>
        <instancedMesh ref={roomLeafBodyRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <coneGeometry args={[0.24, 0.62, 12]} />
          <meshStandardMaterial
            roughness={0.58}
            metalness={0.04}
            toneMapped={false}
            onBeforeCompile={(shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `
                #include <emissivemap_fragment>
                totalEmissiveRadiance += diffuseColor.rgb * 0.42;
                `
              );
            }}
          />
        </instancedMesh>

        <instancedMesh ref={roomLeafVeinRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
          <cylinderGeometry args={[0.02, 0.03, 0.42, 8]} />
          <meshStandardMaterial roughness={0.72} metalness={0.02} toneMapped={false} />
        </instancedMesh>
      </group>
    );
  }

  return (
    <instancedMesh ref={dotMeshRef} args={[null as any, null as any, 1000]} castShadow receiveShadow frustumCulled={false}>
      <sphereGeometry args={[0.5, 16, 16]} />
      <meshStandardMaterial
        roughness={0.4}
        metalness={0.1}
        toneMapped={false}
        onBeforeCompile={(shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
            #include <emissivemap_fragment>
            totalEmissiveRadiance += diffuseColor.rgb * 2.5;
            `
          );
        }}
      />
    </instancedMesh>
  );
}

export function GameScene() {
  const { gameState, playerId, sessionMode, currentRoomOrbStyle, sendPlayerState, sendCollectOrb } = useGameStore();
  const { camera } = useThree();
  const inputs = useRef({
    left: false,
    right: false,
    keyboardBoost: false,
    mouseBoost: false,
    mouseX: typeof window !== 'undefined' ? window.innerWidth / 2 : 0,
    mouseY: typeof window !== 'undefined' ? window.innerHeight / 2 : 0,
  });
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const [lightTarget] = useState(() => new THREE.Object3D());
  const [zoomMultiplier, setZoomMultiplier] = useState(1);
  const sessionModeRef = useRef(sessionMode);
  const spectatorViewRef = useRef({
    targetX: 0,
    targetY: 0,
    dragging: false,
    lastMouseX: 0,
    lastMouseY: 0,
  });

  const localPlayerRef = useRef<{
    active: boolean;
    segments: {x: number, y: number}[];
    score: number;
    currentAngle: number;
    isBoosting: boolean;
    lastSendTime: number;
  }>({
    active: false,
    segments: [],
    score: 10,
    currentAngle: 0,
    isBoosting: false,
    lastSendTime: 0,
  });

  useEffect(() => {
    sessionModeRef.current = sessionMode;
    if (sessionMode === 'spectating') {
      spectatorViewRef.current.targetX = 0;
      spectatorViewRef.current.targetY = 0;
      spectatorViewRef.current.dragging = false;
      setZoomMultiplier(1);
    }
  }, [sessionMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') && !inputs.current.left) { inputs.current.left = true; }
      if ((e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') && !inputs.current.right) { inputs.current.right = true; }
      if ((e.key === ' ' || e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') && !inputs.current.keyboardBoost) { inputs.current.keyboardBoost = true; }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if ((e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') && inputs.current.left) { inputs.current.left = false; }
      if ((e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') && inputs.current.right) { inputs.current.right = false; }
      if ((e.key === ' ' || e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') && inputs.current.keyboardBoost) { inputs.current.keyboardBoost = false; }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (sessionModeRef.current === 'spectating' && spectatorViewRef.current.dragging) {
        const perspectiveCamera = camera as THREE.PerspectiveCamera;
        const safeAspect = Math.max(0.4, perspectiveCamera.aspect || 1);
        const currentZ = Math.max(1, camera.position.z);
        const vFovRad = THREE.MathUtils.degToRad(perspectiveCamera.fov || 60);
        const visibleHeight = 2 * Math.tan(vFovRad * 0.5) * currentZ;
        const visibleWidth = visibleHeight * safeAspect;
        const worldPerPixelX = visibleWidth / Math.max(1, window.innerWidth);
        const worldPerPixelY = visibleHeight / Math.max(1, window.innerHeight);

        const deltaX = e.clientX - spectatorViewRef.current.lastMouseX;
        const deltaY = e.clientY - spectatorViewRef.current.lastMouseY;

        spectatorViewRef.current.targetX -= deltaX * worldPerPixelX;
        spectatorViewRef.current.targetY += deltaY * worldPerPixelY;
        spectatorViewRef.current.lastMouseX = e.clientX;
        spectatorViewRef.current.lastMouseY = e.clientY;
      }

      inputs.current.mouseX = e.clientX;
      inputs.current.mouseY = e.clientY;
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (sessionModeRef.current === 'spectating' && e.button === 0) {
        spectatorViewRef.current.dragging = true;
        spectatorViewRef.current.lastMouseX = e.clientX;
        spectatorViewRef.current.lastMouseY = e.clientY;
        return;
      }

      if (e.button === 0) {
        inputs.current.mouseBoost = true;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (sessionModeRef.current === 'spectating' && e.button === 0) {
        spectatorViewRef.current.dragging = false;
      }

      if (e.button === 0) {
        inputs.current.mouseBoost = false;
      }
    };

    const handleBlur = () => {
      inputs.current.left = false;
      inputs.current.right = false;
      inputs.current.keyboardBoost = false;
      inputs.current.mouseBoost = false;
      spectatorViewRef.current.dragging = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const direction = e.deltaY > 0 ? 1 : -1;

      const minZoom = sessionModeRef.current === 'spectating' ? 0.18 : WORLD_CONFIG.minZoom;
      const maxZoom = sessionModeRef.current === 'spectating' ? 3 : WORLD_CONFIG.maxZoom;

      setZoomMultiplier((current) =>
        clamp(current + direction * WORLD_CONFIG.zoomStep, minZoom, maxZoom)
      );
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [camera]);

  useFrame((state, delta) => {
    const gs = globalGameState.current;
    if (!gs) return;

    if (!playerId) {
      const perspectiveCamera = camera as THREE.PerspectiveCamera;
      const safeAspect = Math.max(0.4, perspectiveCamera.aspect || 1);
      const halfWorld = WORLD_SIZE * 0.5 * 1.08;
      const vFovRad = THREE.MathUtils.degToRad(perspectiveCamera.fov || 60);
      const tanHalfFov = Math.tan(vFovRad * 0.5);

      const fitHeightDistance = halfWorld / tanHalfFov;
      const fitWidthDistance = halfWorld / (tanHalfFov * safeAspect);
      const fullMapDistance = Math.max(fitHeightDistance, fitWidthDistance) + 6;
      const targetZ = clamp(fullMapDistance * zoomMultiplier, 18, 320);

      const visibleHeight = 2 * tanHalfFov * targetZ;
      const visibleWidth = visibleHeight * safeAspect;
      const maxPanX = Math.max(0, WORLD_SIZE * 0.5 - visibleWidth * 0.5);
      const maxPanY = Math.max(0, WORLD_SIZE * 0.5 - visibleHeight * 0.5);

      spectatorViewRef.current.targetX = clamp(spectatorViewRef.current.targetX, -maxPanX, maxPanX);
      spectatorViewRef.current.targetY = clamp(spectatorViewRef.current.targetY, -maxPanY, maxPanY);

      camera.position.x += (spectatorViewRef.current.targetX - camera.position.x) * 7 * delta;
      camera.position.y += (spectatorViewRef.current.targetY - camera.position.y) * 7 * delta;
      camera.position.z += (targetZ - camera.position.z) * 3 * delta;
      camera.lookAt(spectatorViewRef.current.targetX, spectatorViewRef.current.targetY, 0);

      if (lightRef.current) {
        lightRef.current.position.set(camera.position.x + 10, camera.position.y - 10, 30);
        lightTarget.position.set(spectatorViewRef.current.targetX, spectatorViewRef.current.targetY, 0);
      }
      return;
    }
    
    const serverPlayer = gs.players[playerId];
    if (serverPlayer && serverPlayer.state === 'alive') {
      
      // Initialize from server if not active
      if (!localPlayerRef.current.active && serverPlayer.segments.length > 0) {
        localPlayerRef.current.active = true;
        localPlayerRef.current.segments = [...serverPlayer.segments];
        localPlayerRef.current.score = serverPlayer.score;
        localPlayerRef.current.currentAngle = serverPlayer.currentAngle;
      }

      if (!localPlayerRef.current.active) return;

      // Local movement logic
      if (inputs.current.left) localPlayerRef.current.currentAngle += TURN_SPEED * delta;
      if (inputs.current.right) localPlayerRef.current.currentAngle -= TURN_SPEED * delta;

      const centerX = window.innerWidth * 0.5;
      const centerY = window.innerHeight * 0.5;
      const toMouseX = inputs.current.mouseX - centerX;
      const toMouseY = centerY - inputs.current.mouseY;
      const mouseDistanceSq = toMouseX * toMouseX + toMouseY * toMouseY;
      if (mouseDistanceSq > 64) {
        const targetAngle = Math.atan2(toMouseY, toMouseX);
        let angleDelta = targetAngle - localPlayerRef.current.currentAngle;
        angleDelta = Math.atan2(Math.sin(angleDelta), Math.cos(angleDelta));
        const maxTurnStep = TURN_SPEED * delta;
        if (angleDelta > maxTurnStep) angleDelta = maxTurnStep;
        if (angleDelta < -maxTurnStep) angleDelta = -maxTurnStep;
        localPlayerRef.current.currentAngle += angleDelta;
      }
      
      const boostPressed = inputs.current.keyboardBoost || inputs.current.mouseBoost;
      localPlayerRef.current.isBoosting = boostPressed && localPlayerRef.current.score > 10;
      const speed = localPlayerRef.current.isBoosting ? BOOST_SPEED : BASE_SPEED;
      
      const head = { ...localPlayerRef.current.segments[0] };
      head.x += Math.cos(localPlayerRef.current.currentAngle) * speed * delta;
      head.y += Math.sin(localPlayerRef.current.currentAngle) * speed * delta;

      // Boundary check
      const boundary = WORLD_SIZE / 2;
      if (head.x < -boundary) head.x = -boundary;
      if (head.x > boundary) head.x = boundary;
      if (head.y < -boundary) head.y = -boundary;
      if (head.y > boundary) head.y = boundary;

      localPlayerRef.current.segments.unshift(head);

      if (localPlayerRef.current.isBoosting) {
        localPlayerRef.current.score -= 2 * delta;
        if (localPlayerRef.current.score <= 10) {
          localPlayerRef.current.isBoosting = false;
          localPlayerRef.current.score = 10;
        }
      }

      const targetLength = Math.floor(localPlayerRef.current.score);
      while (localPlayerRef.current.segments.length > targetLength) {
        localPlayerRef.current.segments.pop();
      }

      // Check orb collisions
      for (const orbId in gs.orbs) {
        if (localCollectedOrbs.has(orbId)) continue;
        const orb = gs.orbs[orbId];
        const dx = head.x - orb.x;
        const dy = head.y - orb.y;
        if (dx * dx + dy * dy < 4) {
          localPlayerRef.current.score += orb.value;
          localCollectedOrbs.add(orbId);
          delete gs.orbs[orbId]; // predict locally
          sendCollectOrb(orbId);
        }
      }

      // Cleanup localCollectedOrbs occasionally
      if (Math.random() < 0.05) {
        for (const id of localCollectedOrbs) {
          if (!gs.orbs[id]) localCollectedOrbs.delete(id);
        }
      }

      // Check player collisions
      let collided = false;
      for (const otherId in gs.players) {
        if (otherId === playerId) continue;
        const other = gs.players[otherId];
        if (other.state !== 'alive') continue;
        for (const seg of other.segments) {
          const dx = head.x - seg.x;
          const dy = head.y - seg.y;
          if (dx * dx + dy * dy < 2.25) {
            collided = true;
            break;
          }
        }
        if (collided) break;
      }

      if (collided) {
        localPlayerRef.current.active = false;
        sendPlayerState({
          segments: localPlayerRef.current.segments,
          score: localPlayerRef.current.score,
          currentAngle: localPlayerRef.current.currentAngle,
          isBoosting: localPlayerRef.current.isBoosting,
          state: 'dead'
        });
        return;
      }

      // Overwrite global state for local rendering
      gs.players[playerId].segments = localPlayerRef.current.segments;
      gs.players[playerId].score = localPlayerRef.current.score;
      gs.players[playerId].currentAngle = localPlayerRef.current.currentAngle;
      gs.players[playerId].isBoosting = localPlayerRef.current.isBoosting;

      // Send state to server at 20Hz
      const now = Date.now();
      if (now - localPlayerRef.current.lastSendTime > 50) {
        sendPlayerState({
          segments: localPlayerRef.current.segments,
          score: localPlayerRef.current.score,
          currentAngle: localPlayerRef.current.currentAngle,
          isBoosting: localPlayerRef.current.isBoosting,
          state: 'alive'
        });
        localPlayerRef.current.lastSendTime = now;
      }

      const targetZ = Math.min(90, Math.max(16, (20 + localPlayerRef.current.score * 0.2) * zoomMultiplier));
      
      // Smooth camera follow predicted head
      camera.position.x += (head.x - camera.position.x) * 10 * delta;
      camera.position.y += (head.y - camera.position.y) * 10 * delta;
      camera.position.z += (targetZ - camera.position.z) * 4 * delta;
      camera.lookAt(camera.position.x, camera.position.y, 0);

      // Make the directional light follow the camera to keep shadows crisp
      if (lightRef.current) {
        lightRef.current.position.set(camera.position.x + 10, camera.position.y - 10, 30);
        lightTarget.position.set(camera.position.x, camera.position.y, 0);
      }
    } else {
      localPlayerRef.current.active = false;
    }
  });

  if (!gameState) return null;

  return (
    <>
      <ambientLight intensity={0.4} />
      
      <directionalLight
        ref={lightRef}
        target={lightTarget}
        castShadow
        intensity={2}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={0.1}
        shadow-camera-far={100}
        shadow-bias={-0.001}
      />
      <primitive object={lightTarget} />

      {/* Ground plane to receive shadows */}
      <mesh receiveShadow position={[0, 0, -0.2]}>
        <planeGeometry args={[WORLD_SIZE, WORLD_SIZE]} />
        <meshStandardMaterial color="#0a0a0a" />
      </mesh>

      <Grid
        position={[0, 0, -0.1]}
        rotation={[Math.PI / 2, 0, 0]}
        args={[WORLD_SIZE, WORLD_SIZE]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#1e3a8a"
        sectionSize={10}
        sectionThickness={1}
        sectionColor="#3b82f6"
        fadeDistance={100}
        fadeStrength={1}
      />

      <Orbs orbStyle={currentRoomOrbStyle} />

      {Object.values(gameState.players).map((player) => {
        if (player.state !== 'alive' || player.segments.length === 0) return null;
        return (
          <Snake
            key={player.id}
            playerId={player.id}
            color={player.color}
            isLocal={player.id === playerId}
            name={player.name}
          />
        );
      })}
    </>
  );
}
