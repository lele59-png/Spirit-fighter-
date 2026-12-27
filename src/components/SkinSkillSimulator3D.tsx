import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPIRITS } from '../data/spirits.ts';
import {
  animateFighterRig,
  animateStandRig,
  buildArticulatedFighterRig,
  buildArticulatedStandRig,
  FighterRig,
  StandRig,
} from '../game/spiritModelBuilder.ts';
import { SkillKind, SpiritId } from '../types/game.ts';

export type SimulatorAction =
  | 'idle'
  | 'walk'
  | 'attack'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'latest';

interface SkinSkillSimulator3DProps {
  spiritId: SpiritId;
  skinId: string;
  spiritLevel?: number;
  action: SimulatorAction;
  actionTriggerId: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const SkinSkillSimulator3D: React.FC<SkinSkillSimulator3DProps> = ({
  spiritId,
  skinId,
  spiritLevel = 1,
  action,
  actionTriggerId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    spiritId,
    skinId,
    spiritLevel,
    action,
    actionTriggerId,
    yaw: 0.35,
    dragging: false,
    lastPointerX: 0,
    simTimer: 0,
  });

  stateRef.current.spiritId = spiritId;
  stateRef.current.skinId = skinId;
  stateRef.current.spiritLevel = spiritLevel;
  stateRef.current.action = action;
  if (stateRef.current.actionTriggerId !== actionTriggerId) {
    stateRef.current.actionTriggerId = actionTriggerId;
    stateRef.current.simTimer = 0;
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070405');

    const w = container.clientWidth || 480;
    const h = container.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.2, 80);
    camera.position.set(0, 3.6, 8.2);
    camera.lookAt(0, 1.85, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#fca5a5', '#090406', 0.72);
    const key = new THREE.DirectionalLight('#ffe4e6', 1.75);
    key.position.set(5, 9, 7);
    const rim = new THREE.DirectionalLight('#dc2626', 1.55);
    rim.position.set(-6, 5, -5);
    scene.add(hemi, key, rim);

    // Arena Pedestal Plinth
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.95, 0.3, 32),
      new THREE.MeshStandardMaterial({
        color: '#12080a',
        roughness: 0.42,
        metalness: 0.7,
      }),
    );
    pedestal.position.y = -0.15;
    const runeRing = new THREE.Mesh(
      new THREE.RingGeometry(2.25, 2.45, 40),
      new THREE.MeshBasicMaterial({
        color: '#dc2626',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    runeRing.rotation.x = -Math.PI / 2;
    runeRing.position.y = 0.02;
    scene.add(pedestal, runeRing);

    const actorStage = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(actorStage, fxGroup);

    let loadedKey = '';
    let fighterRig: FighterRig | null = null;
    let standRig: StandRig | null = null;
    let walkPhase = 0;

    // Pre-allocated VFX meshes inside fxGroup
    const shockwaveMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 2.6, 32),
      new THREE.MeshBasicMaterial({
        color: '#a855f7',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    shockwaveMesh.rotation.x = -Math.PI / 2;
    shockwaveMesh.position.y = 0.14;

    const pillarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 0.45, 4.4, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#a855f7',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    pillarMesh.position.y = 2.2;

    const projectileMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 10),
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0,
      }),
    );

    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 6.5, 10),
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0,
      }),
    );
    beamMesh.rotation.x = Math.PI / 2;
    beamMesh.position.set(0, 1.85, 3.2);

    fxGroup.add(shockwaveMesh, pillarMesh, projectileMesh, beamMesh);

    const disposeObjectTree = (root: THREE.Object3D) => {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !obj.geometry.userData?.shared) geos.add(obj.geometry);
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => mats.add(m));
          } else if (obj.material) {
            mats.add(obj.material);
          }
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    };

    const rebuildRigIfNeeded = (spId: SpiritId, skId: string, spLevel: number) => {
      const nextKey = `${spId}:${skId}:${spLevel}`;
      if (loadedKey === nextKey) return;
      loadedKey = nextKey;

      while (actorStage.children.length > 0) {
        const child = actorStage.children[0];
        actorStage.remove(child);
        disposeObjectTree(child);
      }

      const spirit = SPIRITS[spId];
      const skin = spirit.skins.find((s) => s.id === skId) || spirit.skins[0];
      fighterRig = buildArticulatedFighterRig(skin.fighterPrimary, skin.fighterTrim, 'blue', spId);
      standRig = buildArticulatedStandRig(spId, skin.standPrimary, skin.standEmissive, spLevel);

      fighterRig.group.position.set(0, 0, 0.35);
      standRig.group.position.set(-1.15, 0.15, -0.95);
      standRig.group.scale.setScalar(0.95);

      (runeRing.material as THREE.MeshBasicMaterial).color.set(skin.auraHex);
      actorStage.add(fighterRig.group, standRig.group);
    };

    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.dragging = true;
      stateRef.current.lastPointerX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastPointerX;
      stateRef.current.lastPointerX = e.clientX;
      stateRef.current.yaw += dx * 0.012;
    };
    const onPointerUp = () => {
      stateRef.current.dragging = false;
    };

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 480;
      const nh = container.clientHeight || 300;
      if (nw <= 0 || nh <= 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = now / 1000;

      const cur = stateRef.current;
      cur.simTimer += dt;
      rebuildRigIfNeeded(cur.spiritId, cur.skinId, cur.spiritLevel);

      if (!cur.dragging && cur.action === 'idle') {
        cur.yaw += dt * 0.45;
      }
      actorStage.rotation.y = cur.yaw;
      fxGroup.rotation.y = cur.yaw;
      runeRing.rotation.z += dt * 1.1;

      const spirit = SPIRITS[cur.spiritId];
      const skin = spirit.skins.find((s) => s.id === cur.skinId) || spirit.skins[0];

      // Determine simulated action state
      let skillSlot: 0 | 1 | 2 | 3 = 0;
      let skillKind: SkillKind = 'rush';
      let skillAura = skin.auraHex;
      const isWalk = cur.action === 'walk';
      const isAttack = cur.action === 'attack';

      if (cur.action === 'skill1') {
        skillSlot = 1;
        skillKind = spirit.skills[0].kind;
        skillAura = spirit.skills[0].auraHex;
      } else if (cur.action === 'skill2') {
        skillSlot = 2;
        skillKind = spirit.skills[1].kind;
        skillAura = spirit.skills[1].auraHex;
      } else if (cur.action === 'skill3') {
        skillSlot = 3;
        skillKind = spirit.skills[2].kind;
        skillAura = spirit.skills[2].auraHex;
      } else if (cur.action === 'latest') {
        skillSlot = 3;
        skillKind = spirit.latestSkill.kind;
        skillAura = spirit.latestSkill.auraHex;
      }

      if (isWalk) walkPhase += dt * 13;
      const attackProgress = isAttack ? (elapsed * 2.2) % 1 : 0;

      if (fighterRig) {
        animateFighterRig(fighterRig, {
          elapsed,
          isMoving: isWalk,
          walkPhase,
          attackProgress,
          skillSlot,
        });
      }

      if (standRig) {
        if (skillSlot > 0) {
          standRig.group.visible = true;
          standRig.group.position.set(
            skillSlot === 3 ? 0 : -0.85,
            0.15 + Math.sin(elapsed * 7) * 0.12,
            skillSlot === 3 ? -0.95 : 0.45,
          );
          standRig.group.scale.setScalar(cur.action === 'latest' ? 1.24 : skillSlot === 3 ? 1.15 : 1.0);
          animateStandRig(standRig, {
            elapsed,
            dt,
            skillSlot: skillSlot as 1 | 2 | 3,
            skillKind,
          });
        } else {
          // Subtle ghost preview behind Pemanggil when admiring skin in idle/walk
          standRig.group.visible = true;
          standRig.group.position.set(-1.15, 0.2 + Math.sin(elapsed * 2.4) * 0.08, -1.05);
          standRig.group.scale.setScalar(0.86);
          animateStandRig(standRig, {
            elapsed: elapsed * 0.45,
            dt,
            skillSlot: 1,
            skillKind: 'shield_aura',
          });
        }
      }

      // Animate 3D Simulator VFX when simulating any skill
      const loopCycle = (cur.simTimer * 0.9) % 1;
      const swMat = shockwaveMesh.material as THREE.MeshBasicMaterial;
      const pilMat = pillarMesh.material as THREE.MeshBasicMaterial;
      const projMat = projectileMesh.material as THREE.MeshBasicMaterial;
      const beamMat = beamMesh.material as THREE.MeshBasicMaterial;

      swMat.opacity = 0;
      pilMat.opacity = 0;
      projMat.opacity = 0;
      beamMat.opacity = 0;

      if (skillSlot > 0) {
        const activeColor = cur.action === 'latest' ? spirit.latestSkill.auraHex : skillAura;
        swMat.color.set(activeColor);
        pilMat.color.set(activeColor);
        projMat.color.set(activeColor);
        beamMat.color.set(activeColor);

        if (skillKind === 'projectile') {
          projMat.opacity = Math.max(0.25, 1 - loopCycle);
          projectileMesh.position.set(0, 1.85, 0.6 + loopCycle * 4.2);
          projectileMesh.scale.setScalar(1 + Math.sin(elapsed * 14) * 0.2);
          swMat.opacity = (1 - loopCycle) * 0.55;
          shockwaveMesh.scale.setScalar(0.4 + loopCycle * 0.9);
        } else if (skillKind === 'snipe_beam') {
          beamMat.opacity = 0.72 + Math.sin(elapsed * 18) * 0.2;
          beamMesh.scale.set(1 + Math.sin(elapsed * 20) * 0.25, 1, 1);
          swMat.opacity = (1 - loopCycle) * 0.7;
          shockwaveMesh.scale.setScalar(0.5 + loopCycle * 1.1);
        } else {
          swMat.opacity = Math.max(0.15, (1 - loopCycle) * 0.85);
          shockwaveMesh.scale.setScalar(0.35 + loopCycle * (skillSlot === 3 ? 1.45 : 1.05));
          pilMat.opacity = Math.max(0.12, (1 - loopCycle) * (skillSlot === 3 ? 0.55 : 0.3));
          pillarMesh.rotation.y += dt * 3.5;
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      disposeObjectTree(scene);
      scene.environment?.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab active:cursor-grabbing select-none"
    />
  );
};
