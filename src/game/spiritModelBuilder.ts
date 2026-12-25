import * as THREE from 'three';
import { SkillKind, SpiritId } from '../types/game.ts';

export interface FighterRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  cape: THREE.Mesh;
  legPivotL: THREE.Group;
  legPivotR: THREE.Group;
  armPivotL: THREE.Group;
  armPivotR: THREE.Group;
  weaponGlow: THREE.Mesh;
}

export interface StandRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  chest: THREE.Mesh;
  head: THREE.Mesh;
  crest: THREE.Mesh;
  shoulderL: THREE.Mesh;
  shoulderR: THREE.Mesh;
  armPivotL: THREE.Group;
  armPivotR: THREE.Group;
  auraRing: THREE.Mesh;
  auraRingOuter: THREE.Mesh;
}

export function buildArticulatedFighterRig(
  primaryHex: string,
  trimHex: string,
  team: 'blue' | 'red',
): FighterRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.45,
    metalness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.22,
    metalness: 0.78,
    emissive: trimHex,
    emissiveIntensity: 0.28,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#e5b899',
    roughness: 0.65,
    metalness: 0.05,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: team === 'blue' ? '#1e293b' : '#450a0a',
    roughness: 0.5,
    metalness: 0.2,
  });

  // Hip-pivoted Legs for smooth stride animation
  const legGeo = new THREE.CapsuleGeometry(0.18, 0.48, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.26, 0.18, 0.36);

  const legPivotL = new THREE.Group();
  legPivotL.position.set(-0.23, 0.88, 0);
  const legMeshL = new THREE.Mesh(legGeo, bodyMat);
  legMeshL.position.set(0, -0.34, 0);
  legMeshL.castShadow = true;
  const bootL = new THREE.Mesh(bootGeo, trimMat);
  bootL.position.set(0, -0.76, 0.06);
  legPivotL.add(legMeshL, bootL);

  const legPivotR = new THREE.Group();
  legPivotR.position.set(0.23, 0.88, 0);
  const legMeshR = new THREE.Mesh(legGeo, bodyMat);
  legMeshR.position.set(0, -0.34, 0);
  legMeshR.castShadow = true;
  const bootR = new THREE.Mesh(bootGeo, trimMat);
  bootR.position.set(0, -0.76, 0.06);
  legPivotR.add(legMeshR, bootR);

  // Torso & Belt
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.33, 0.92, 8), bodyMat);
  torso.position.y = 1.32;
  torso.castShadow = true;

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8), trimMat);
  belt.position.y = 0.92;

  // Cape pivoted from upper back
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.08), trimMat);
  cape.position.set(0, 1.24, -0.34);
  cape.rotation.x = 0.12;

  // Shoulder-pivoted Arms + Pauldrons + Gauntlets
  const armGeo = new THREE.CapsuleGeometry(0.13, 0.44, 4, 8);
  const pauldronGeo = new THREE.BoxGeometry(0.32, 0.24, 0.36);
  const gauntletGeo = new THREE.BoxGeometry(0.22, 0.24, 0.26);

  const armPivotL = new THREE.Group();
  armPivotL.position.set(-0.52, 1.66, 0);
  const pL = new THREE.Mesh(pauldronGeo, trimMat);
  const armMeshL = new THREE.Mesh(armGeo, bodyMat);
  armMeshL.position.set(0, -0.34, 0);
  const gauntL = new THREE.Mesh(gauntletGeo, trimMat);
  gauntL.position.set(0, -0.64, 0.08);
  armPivotL.add(pL, armMeshL, gauntL);

  const armPivotR = new THREE.Group();
  armPivotR.position.set(0.52, 1.66, 0);
  const pR = new THREE.Mesh(pauldronGeo, trimMat);
  const armMeshR = new THREE.Mesh(armGeo, bodyMat);
  armMeshR.position.set(0, -0.34, 0);
  const gauntR = new THREE.Mesh(gauntletGeo, trimMat);
  gauntR.position.set(0, -0.64, 0.08);
  const weaponGlow = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.65, 4),
    new THREE.MeshStandardMaterial({
      color: trimHex,
      emissive: trimHex,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
  );
  weaponGlow.rotation.x = Math.PI / 2;
  weaponGlow.position.set(0, -0.66, 0.45);
  armPivotR.add(pR, armMeshR, gauntR, weaponGlow);

  // Head + Visor + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), skinMat);
  head.position.y = 2.08;
  head.castShadow = true;

  const hair = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 6), hairMat);
  hair.position.set(0, 2.34, -0.04);

  bodyPivot.add(legPivotL, legPivotR, torso, belt, cape, armPivotL, armPivotR, head, hair);

  return {
    group,
    bodyPivot,
    torso,
    head,
    cape,
    legPivotL,
    legPivotR,
    armPivotL,
    armPivotR,
    weaponGlow,
  };
}

export function buildArticulatedStandRig(
  spiritId: SpiritId,
  standPrimary: string,
  standEmissive: string,
): StandRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const armorMat = new THREE.MeshStandardMaterial({
    color: standPrimary,
    roughness: 0.22,
    metalness: 0.82,
    emissive: standEmissive,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.9,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: standEmissive,
    roughness: 0.14,
    metalness: 0.55,
    emissive: standEmissive,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.94,
  });

  // Towering Spectral Torso
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.4, 1.48, 8), armorMat);
  chest.position.y = 2.55;
  bodyPivot.add(chest);

  // Broad JoJo-style Pauldrons
  const shGeo = new THREE.ConeGeometry(0.45, 0.74, 5);
  const shoulderL = new THREE.Mesh(shGeo, glowMat);
  shoulderL.position.set(-0.92, 3.16, 0);
  shoulderL.rotation.z = 0.65;
  const shoulderR = new THREE.Mesh(shGeo, glowMat);
  shoulderR.position.set(0.92, 3.16, 0);
  shoulderR.rotation.z = -0.65;
  bodyPivot.add(shoulderL, shoulderR);

  // Sculpted Stand Head & Crest
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), armorMat);
  head.position.y = 3.64;
  bodyPivot.add(head);

  const crest = new THREE.Mesh(
    spiritId === 'bara'
      ? new THREE.TorusGeometry(0.74, 0.08, 8, 24)
      : spiritId === 'bayang'
        ? new THREE.ConeGeometry(0.26, 0.98, 4)
        : new THREE.ConeGeometry(0.32, 0.88, 5),
    glowMat,
  );
  crest.position.set(0, spiritId === 'bara' ? 3.72 : 4.18, spiritId === 'bara' ? -0.2 : 0);
  bodyPivot.add(crest);

  // Articulated Floating Stand Arm Pivots (punch / slash / bow / shield smash)
  const fistGeo =
    spiritId === 'bayang'
      ? new THREE.ConeGeometry(0.22, 1.32, 4)
      : spiritId === 'panah'
        ? new THREE.TorusGeometry(0.65, 0.07, 6, 16, Math.PI)
        : new THREE.BoxGeometry(0.46, 0.46, 0.88);

  const armPivotL = new THREE.Group();
  armPivotL.position.set(-0.98, 2.55, 0.2);
  const fistL = new THREE.Mesh(fistGeo, glowMat);
  fistL.position.set(0, 0, 0.72);
  if (spiritId === 'bayang') fistL.rotation.x = Math.PI / 2;
  armPivotL.add(fistL);

  const armPivotR = new THREE.Group();
  armPivotR.position.set(0.98, 2.55, 0.2);
  const fistR = new THREE.Mesh(fistGeo, glowMat);
  fistR.position.set(0, 0, 0.72);
  if (spiritId === 'bayang') fistR.rotation.x = Math.PI / 2;
  armPivotR.add(fistR);

  bodyPivot.add(armPivotL, armPivotR);

  // Twin Spinning Spectral Aura Rings at ground level
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.55, 32),
    new THREE.MeshBasicMaterial({
      color: standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;

  const auraRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.92, 32),
    new THREE.MeshBasicMaterial({
      color: standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
    }),
  );
  auraRingOuter.rotation.x = -Math.PI / 2;
  auraRingOuter.position.y = 0.06;

  group.add(auraRing, auraRingOuter);
  return {
    group,
    bodyPivot,
    chest,
    head,
    crest,
    shoulderL,
    shoulderR,
    armPivotL,
    armPivotR,
    auraRing,
    auraRingOuter,
  };
}

export function animateFighterRig(
  rig: FighterRig,
  opts: {
    elapsed: number;
    isMoving: boolean;
    walkPhase: number;
    attackProgress: number; // 0 = none, 0..1 = active strike
    skillSlot: 0 | 1 | 2 | 3;
    isRecalling?: boolean;
  },
): void {
  const { elapsed, isMoving, walkPhase, attackProgress, skillSlot, isRecalling } = opts;

  if (skillSlot > 0) {
    // Dramatic Summoner Pose when calling Guardian Spirit
    const pulse = Math.sin(elapsed * 14);
    rig.bodyPivot.position.y = skillSlot === 2 ? Math.abs(Math.sin(elapsed * 7)) * 0.65 : 0.06;
    rig.bodyPivot.rotation.x = skillSlot === 2 ? 0.24 : -0.08;
    rig.armPivotL.rotation.set(-1.35 + pulse * 0.2, 0, -0.35);
    rig.armPivotR.rotation.set(-1.65 - pulse * 0.25, 0, 0.35);
    rig.legPivotL.rotation.x = isMoving ? Math.sin(walkPhase) * 0.55 : -0.22;
    rig.legPivotR.rotation.x = isMoving ? -Math.sin(walkPhase) * 0.55 : 0.25;
    rig.cape.rotation.x = 0.55 + Math.sin(elapsed * 16) * 0.14;
    rig.weaponGlow.scale.setScalar(1.45);
    return;
  }

  rig.weaponGlow.scale.setScalar(1.0);

  if (attackProgress > 0) {
    // Basic attack slash / thrust swing
    const swing = Math.sin(attackProgress * Math.PI);
    rig.bodyPivot.position.y = swing * 0.12;
    rig.bodyPivot.rotation.x = swing * 0.22;
    rig.bodyPivot.rotation.y = (0.5 - attackProgress) * 0.55;
    rig.armPivotR.rotation.set(-1.8 * swing, 0, 0.45 * swing);
    rig.armPivotL.rotation.set(0.45 * swing, 0, -0.2);
    rig.legPivotL.rotation.x = -0.3 * swing;
    rig.legPivotR.rotation.x = 0.35 * swing;
    rig.cape.rotation.x = 0.35 + swing * 0.3;
    return;
  }

  rig.bodyPivot.rotation.y = 0;

  if (isMoving) {
    const stride = Math.sin(walkPhase);
    rig.legPivotL.rotation.x = stride * 0.68;
    rig.legPivotR.rotation.x = -stride * 0.68;
    rig.armPivotL.rotation.set(-stride * 0.58, 0, -0.14);
    rig.armPivotR.rotation.set(stride * 0.58, 0, 0.14);
    rig.bodyPivot.position.y = Math.abs(Math.cos(walkPhase)) * 0.09;
    rig.bodyPivot.rotation.x = 0.14;
    rig.cape.rotation.x = 0.42 + Math.sin(walkPhase * 2) * 0.1;
  } else if (isRecalling) {
    rig.legPivotL.rotation.x = 0;
    rig.legPivotR.rotation.x = 0;
    rig.armPivotL.rotation.set(-2.3, 0, -0.4);
    rig.armPivotR.rotation.set(-2.3, 0, 0.4);
    rig.bodyPivot.position.y = 0.12 + Math.sin(elapsed * 8) * 0.08;
    rig.bodyPivot.rotation.x = 0;
    rig.cape.rotation.x = 0.25 + Math.sin(elapsed * 10) * 0.12;
  } else {
    // Combat idle breathing
    const breath = Math.sin(elapsed * 3.2);
    rig.legPivotL.rotation.x = -0.06;
    rig.legPivotR.rotation.x = 0.06;
    rig.armPivotL.rotation.set(-0.22 + breath * 0.06, 0, -0.16);
    rig.armPivotR.rotation.set(-0.35 - breath * 0.06, 0, 0.16);
    rig.bodyPivot.position.y = breath * 0.03;
    rig.bodyPivot.rotation.x = 0;
    rig.cape.rotation.x = 0.14 + breath * 0.05;
  }
}

export function animateStandRig(
  stand: StandRig,
  opts: {
    elapsed: number;
    dt: number;
    skillSlot: 1 | 2 | 3;
    skillKind: SkillKind;
  },
): void {
  const { elapsed, dt, skillSlot, skillKind } = opts;
  stand.auraRing.rotation.z += dt * (skillSlot === 3 ? 5.2 : 3.4);
  stand.auraRingOuter.rotation.z -= dt * 2.5;
  stand.crest.rotation.y += dt * 3.2;

  if (skillKind === 'rush') {
    // Rapid JoJo ORA-ORA / Slash Barrage punches
    const p1 = Math.sin(elapsed * 32);
    const p2 = Math.sin(elapsed * 32 + Math.PI);
    stand.bodyPivot.position.y = Math.sin(elapsed * 10) * 0.15;
    stand.bodyPivot.rotation.x = 0.22;
    stand.armPivotL.position.set(-0.92, 2.55 + p1 * 0.18, 0.45 + p1 * 0.85);
    stand.armPivotR.position.set(0.92, 2.55 + p2 * 0.18, 0.45 + p2 * 0.85);
    stand.armPivotL.rotation.set(p1 * 0.25, 0, 0);
    stand.armPivotR.rotation.set(p2 * 0.25, 0, 0);
  } else if (skillKind === 'dash_slam' || skillSlot === 2) {
    // Overhead Titan Slam
    const slamWave = Math.sin(elapsed * 11);
    stand.bodyPivot.position.y = 0.3 + slamWave * 0.25;
    stand.bodyPivot.rotation.x = 0.28;
    stand.armPivotL.position.set(-0.85, 2.65 + slamWave * 0.4, 0.65);
    stand.armPivotR.position.set(0.85, 2.65 + slamWave * 0.4, 0.65);
    stand.armPivotL.rotation.set(-0.95 + slamWave * 0.8, 0, -0.2);
    stand.armPivotR.rotation.set(-0.95 + slamWave * 0.8, 0, 0.2);
  } else if (skillKind === 'snipe_beam' || skillKind === 'projectile') {
    // Focused Bow / Energy Aim Extension
    stand.bodyPivot.position.y = 0.18 + Math.sin(elapsed * 7) * 0.1;
    stand.bodyPivot.rotation.x = 0.08;
    stand.armPivotL.position.set(-0.78, 2.65, 0.72);
    stand.armPivotR.position.set(0.78, 2.65, 0.38 + Math.sin(elapsed * 12) * 0.22);
    stand.armPivotL.rotation.set(-0.35, 0.25, 0);
    stand.armPivotR.rotation.set(-0.35, -0.25, 0);
  } else {
    // Ultimate / Shield / AOE Burst Grand Awakening Pose
    const swell = Math.sin(elapsed * 9);
    stand.bodyPivot.position.y = 0.24 + swell * 0.16;
    stand.bodyPivot.rotation.x = -0.12;
    stand.armPivotL.position.set(-1.12, 2.85 + swell * 0.15, 0.42);
    stand.armPivotR.position.set(1.12, 2.85 + swell * 0.15, 0.42);
    stand.armPivotL.rotation.set(-0.65, 0, -0.55);
    stand.armPivotR.rotation.set(-0.65, 0, 0.55);
  }
}
