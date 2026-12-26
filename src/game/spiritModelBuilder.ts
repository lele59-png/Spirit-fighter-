import * as THREE from 'three';
import { SkillKind, SpiritId } from '../types/game.ts';

export interface FighterRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot?: THREE.Group;
  headPivot?: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  cape: THREE.Mesh;
  capeLowerPivot?: THREE.Group;
  scarfPivot?: THREE.Group;
  legPivotL: THREE.Group;
  legPivotR: THREE.Group;
  shinPivotL?: THREE.Group;
  shinPivotR?: THREE.Group;
  armPivotL: THREE.Group;
  armPivotR: THREE.Group;
  forearmPivotL?: THREE.Group;
  forearmPivotR?: THREE.Group;
  weaponGlow: THREE.Mesh;
  slashArc?: THREE.Mesh;
  bossHalo?: THREE.Mesh;
  spiritHalo?: THREE.Mesh;
}

export interface StandRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot?: THREE.Group;
  headPivot?: THREE.Group;
  chest: THREE.Mesh;
  head: THREE.Mesh;
  crest: THREE.Mesh;
  shoulderL: THREE.Mesh;
  shoulderR: THREE.Mesh;
  armPivotL: THREE.Group;
  armPivotR: THREE.Group;
  forearmPivotL?: THREE.Group;
  forearmPivotR?: THREE.Group;
  auraRing: THREE.Mesh;
  auraRingOuter: THREE.Mesh;
  wingPivotL?: THREE.Group;
  wingPivotR?: THREE.Group;
  armorOrbitGroup?: THREE.Group;
  wispPivot?: THREE.Group;
  coreGem?: THREE.Mesh;
  spiritWeapon?: THREE.Object3D;
}

export interface FighterRigOptions {
  spiritId?: SpiritId;
  isChallenger?: boolean;
  powerScale?: number;
}

export function buildArticulatedFighterRig(
  primaryHex: string,
  trimHex: string,
  team: 'blue' | 'red',
  spiritId: SpiritId = 'guruh',
  opts: FighterRigOptions = {},
): FighterRig {
  const isChallenger = opts.isChallenger ?? team === 'red';
  const powerScale = opts.powerScale ?? 1.0;

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.42,
    metalness: 0.34,
  });
  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: '#111118',
    roughness: 0.72,
    metalness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.22,
    metalness: 0.82,
    emissive: trimHex,
    emissiveIntensity: 0.32,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isChallenger && powerScale >= 1.35 ? '#d4a189' : '#e5b899',
    roughness: 0.62,
    metalness: 0.06,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: team === 'blue' ? '#1e293b' : '#3b0a14',
    roughness: 0.45,
    metalness: 0.22,
  });
  const eyeGlowMat = new THREE.MeshBasicMaterial({
    color: isChallenger ? '#fb7185' : '#38bdf8',
  });

  // Archetype proportions for distinct silhouette per character
  const torsoWidthScale =
    spiritId === 'benteng' ? 1.24 : spiritId === 'guruh' ? 1.08 : spiritId === 'bayang' ? 0.92 : 1.0;
  const shoulderSpan = spiritId === 'benteng' ? 0.6 : spiritId === 'bayang' ? 0.47 : 0.52;

  // Hip-pivoted Thighs + Knee-pivoted Shins + Greaves + Boots
  const thighGeo = new THREE.CapsuleGeometry(0.16, 0.26, 4, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.135, 0.28, 4, 8);
  const greavePlateGeo = new THREE.BoxGeometry(0.22, 0.32, 0.12);
  const bootGeo = new THREE.BoxGeometry(0.25, 0.16, 0.38);

  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.22, 0.92, 0);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;

    const kneeCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), trimMat);
    kneeCap.position.set(0, -0.44, 0.12);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.44, 0);
    const shin = new THREE.Mesh(shinGeo, darkUnderMat);
    shin.position.set(0, -0.21, 0);
    shin.castShadow = true;
    const greave = new THREE.Mesh(greavePlateGeo, trimMat);
    greave.position.set(0, -0.21, 0.11);
    const boot = new THREE.Mesh(bootGeo, trimMat);
    boot.position.set(0, -0.41, 0.06);
    shinPivot.add(shin, greave, boot);
    legPivot.add(thigh, kneeCap, shinPivot);
    return { legPivot, shinPivot };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Sculpted Pelvis + Martial Belt + Dual Hip Sash Plates
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37 * torsoWidthScale, 0.38 * torsoWidthScale, 0.18, 8), trimMat);
  belt.position.y = 0.92;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), trimMat);
  buckle.position.set(0, 0.92, 0.37 * torsoWidthScale);

  const sashGeo = new THREE.BoxGeometry(0.24, 0.42, 0.07);
  const sashL = new THREE.Mesh(sashGeo, bodyMat);
  sashL.position.set(-0.36 * torsoWidthScale, 0.72, 0.08);
  sashL.rotation.set(-0.14, 0, 0.24);
  const sashR = new THREE.Mesh(sashGeo, bodyMat);
  sashR.position.set(0.36 * torsoWidthScale, 0.72, 0.08);
  sashR.rotation.set(-0.14, 0, -0.24);

  // Articulated Waist / Torso Pivot (allows independent torso twist & fluid forward/back lean)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.96, 0);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.43 * torsoWidthScale, 0.32 * torsoWidthScale, 0.86, 8),
    bodyMat,
  );
  torso.position.y = 0.42;
  torso.castShadow = true;

  // Sculpted Chest Armor Core & Collar
  const chestArmor = new THREE.Mesh(
    new THREE.BoxGeometry(0.72 * torsoWidthScale, 0.42, 0.46),
    trimMat,
  );
  chestArmor.position.set(0, 0.62, 0.06);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 12), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.86, 0.02);

  // Two-Segment Articulated Flowing Cape / Coat-Tail so jumps & dashes ripple naturally!
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.07), trimMat);
  cape.position.set(0, 0.56, -0.34);
  cape.rotation.x = 0.14;

  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, -0.24, 0);
  const capeLower = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.06), bodyMat);
  capeLower.position.set(0, -0.24, -0.02);
  capeLowerPivot.add(capeLower);
  cape.add(capeLowerPivot);

  // Flowing Scarf / Headband Tail Ribbon behind Neck
  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0, 0.88, -0.26);
  const scarfTailA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.05), trimMat);
  scarfTailA.position.set(-0.1, -0.25, -0.08);
  scarfTailA.rotation.set(0.35, 0, -0.18);
  const scarfTailB = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.48, 0.05), bodyMat);
  scarfTailB.position.set(0.1, -0.22, -0.12);
  scarfTailB.rotation.set(0.45, 0, 0.18);
  scarfPivot.add(scarfTailA, scarfTailB);

  // Articulated Shoulder -> Upper Arm -> Elbow -> Forearm -> Gauntlet + Spirit Weapons
  const upperArmGeo = new THREE.CapsuleGeometry(0.12, 0.24, 4, 8);
  const forearmGeo = new THREE.CapsuleGeometry(0.11, 0.24, 4, 8);
  const pauldronGeo =
    spiritId === 'benteng'
      ? new THREE.BoxGeometry(0.42, 0.3, 0.44)
      : spiritId === 'bayang'
        ? new THREE.ConeGeometry(0.22, 0.36, 4)
        : new THREE.BoxGeometry(0.32, 0.22, 0.34);
  const gauntletGeo = new THREE.BoxGeometry(0.23, 0.24, 0.28);

  const armPivotL = new THREE.Group();
  armPivotL.position.set(-shoulderSpan, 0.72, 0);
  const pL = new THREE.Mesh(pauldronGeo, trimMat);
  if (spiritId === 'bayang') pL.rotation.z = 0.85;
  const upperArmL = new THREE.Mesh(upperArmGeo, bodyMat);
  upperArmL.position.set(0, -0.18, 0);
  const forearmPivotL = new THREE.Group();
  forearmPivotL.position.set(0, -0.36, 0);
  const forearmL = new THREE.Mesh(forearmGeo, darkUnderMat);
  forearmL.position.set(0, -0.16, 0);
  const gauntL = new THREE.Mesh(gauntletGeo, trimMat);
  gauntL.position.set(0, -0.32, 0.06);
  forearmPivotL.add(forearmL, gauntL);

  // Archetype left-arm weapon / shield
  if (spiritId === 'benteng') {
    const buckler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.54), trimMat);
    buckler.position.set(-0.16, -0.24, 0.14);
    forearmPivotL.add(buckler);
  } else if (spiritId === 'bayang') {
    const kerisL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.62, 4), trimMat);
    kerisL.rotation.x = Math.PI / 2;
    kerisL.position.set(0, -0.32, 0.38);
    forearmPivotL.add(kerisL);
  } else if (spiritId === 'panah') {
    const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 6, 16, Math.PI), trimMat);
    bowArc.rotation.y = Math.PI / 2;
    bowArc.position.set(0, -0.28, 0.25);
    forearmPivotL.add(bowArc);
  }
  armPivotL.add(pL, upperArmL, forearmPivotL);

  const armPivotR = new THREE.Group();
  armPivotR.position.set(shoulderSpan, 0.72, 0);
  const pR = new THREE.Mesh(pauldronGeo, trimMat);
  if (spiritId === 'bayang') pR.rotation.z = -0.85;
  const upperArmR = new THREE.Mesh(upperArmGeo, bodyMat);
  upperArmR.position.set(0, -0.18, 0);
  const forearmPivotR = new THREE.Group();
  forearmPivotR.position.set(0, -0.36, 0);
  const forearmR = new THREE.Mesh(forearmGeo, darkUnderMat);
  forearmR.position.set(0, -0.16, 0);
  const gauntR = new THREE.Mesh(gauntletGeo, trimMat);
  gauntR.position.set(0, -0.32, 0.06);
  const weaponGlow = new THREE.Mesh(
    spiritId === 'bayang'
      ? new THREE.ConeGeometry(0.1, 0.78, 4)
      : spiritId === 'bara'
        ? new THREE.OctahedronGeometry(0.22, 0)
        : new THREE.ConeGeometry(0.13, 0.65, 4),
    new THREE.MeshStandardMaterial({
      color: trimHex,
      emissive: trimHex,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    }),
  );
  weaponGlow.rotation.x = Math.PI / 2;
  weaponGlow.position.set(0, -0.33, 0.44);
  forearmPivotR.add(forearmR, gauntR, weaponGlow);
  armPivotR.add(pR, upperArmR, forearmPivotR);

  // Articulated Head Pivot + Combat Visor Eyes + Archetype Crown / Cowl / Hair
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.92, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), skinMat);
  head.position.y = 0.2;
  head.castShadow = true;

  // Expressive glowing eye visor slit
  const eyeVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.065, 0.12), eyeGlowMat);
  eyeVisor.position.set(0, 0.24, 0.23);

  const hair = new THREE.Mesh(
    spiritId === 'bayang'
      ? new THREE.OctahedronGeometry(0.31, 0)
      : spiritId === 'benteng'
        ? new THREE.BoxGeometry(0.46, 0.32, 0.46)
        : new THREE.ConeGeometry(0.34, 0.45, 6),
    spiritId === 'benteng' ? trimMat : hairMat,
  );
  hair.position.set(0, 0.42, -0.04);
  headPivot.add(head, eyeVisor, hair);

  // Archetype head flair + Challenger horns/crest
  if (spiritId === 'bara') {
    const flameHalo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 6, 20), eyeGlowMat);
    flameHalo.position.set(0, 0.56, -0.34);
    torsoPivot.add(flameHalo);
  } else if (spiritId === 'guruh') {
    const crestCap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 4), trimMat);
    crestCap.position.set(0, 0.52, 0.12);
    crestCap.rotation.x = 0.4;
    headPivot.add(crestCap);
  } else if (spiritId === 'benteng' || isChallenger) {
    const hornGeo = new THREE.ConeGeometry(0.065, 0.28, 4);
    const hL = new THREE.Mesh(hornGeo, trimMat);
    hL.position.set(-0.22, 0.44, 0.12);
    hL.rotation.set(0.35, 0, 0.45);
    const hR = new THREE.Mesh(hornGeo, trimMat);
    hR.position.set(0.22, 0.44, 0.12);
    hR.rotation.set(0.35, 0, -0.45);
    headPivot.add(hL, hR);
  }

  // Optional Boss Halo behind Challenger torso when Stage 2+ powerScale > 1.05
  let bossHalo: THREE.Mesh | undefined;
  if (isChallenger && powerScale > 1.05) {
    bossHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({
        color: powerScale >= 1.4 ? '#fde047' : '#ef4444',
        transparent: true,
        opacity: 0.78,
      }),
    );
    bossHalo.position.set(0, 0.72, -0.46);
    torsoPivot.add(bossHalo);
  }

  // Ambient Spirit Sync Halo (flashes smoothly during Special Stance / High Heat)
  const spiritHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.03, 6, 20),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  spiritHalo.position.set(0, 0.68, -0.36);
  torsoPivot.add(spiritHalo);

  // Curved Weapon / Kick Energy Slash Arc for dynamic kinetic arcs
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.82, 24, 1, -0.45, Math.PI * 1.2),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  slashArc.position.set(0, 1.38, 0.25);

  torsoPivot.add(torso, chestArmor, collar, cape, scarfPivot, armPivotL, armPivotR, headPivot);
  bodyPivot.add(legL.legPivot, legR.legPivot, belt, buckle, sashL, sashR, torsoPivot, slashArc);

  return {
    group,
    bodyPivot,
    torsoPivot,
    headPivot,
    torso,
    head,
    cape,
    capeLowerPivot,
    scarfPivot,
    legPivotL: legL.legPivot,
    legPivotR: legR.legPivot,
    shinPivotL: legL.shinPivot,
    shinPivotR: legR.shinPivot,
    armPivotL,
    armPivotR,
    forearmPivotL,
    forearmPivotR,
    weaponGlow,
    slashArc,
    bossHalo,
    spiritHalo,
  };
}

export function buildArticulatedStandRig(
  spiritId: SpiritId,
  standPrimary: string,
  standEmissive: string,
  spiritLevel = 1,
): StandRig {
  const lvl = Math.max(1, Math.min(10, Math.floor(spiritLevel || 1)));
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const armorMat = new THREE.MeshStandardMaterial({
    color: standPrimary,
    roughness: 0.22,
    metalness: 0.84,
    emissive: standEmissive,
    emissiveIntensity: 0.58 + (lvl - 1) * 0.05,
    transparent: true,
    opacity: 0.94,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: lvl >= 10 ? '#fde047' : standEmissive,
    roughness: 0.14,
    metalness: 0.55,
    emissive: standEmissive,
    emissiveIntensity: 1.48 + (lvl - 1) * 0.08,
    transparent: true,
    opacity: 0.96,
  });

  const faceAccentHex = lvl >= 7 ? '#fde047' : standEmissive;
  const faceGlowMat = new THREE.MeshBasicMaterial({ color: faceAccentHex });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: lvl >= 7 ? '#fde047' : standEmissive,
    roughness: 0.18,
    metalness: 0.9,
    emissive: lvl >= 7 ? '#eab308' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.55 : 0.35,
  });

  const heavyArmorMat = new THREE.MeshStandardMaterial({
    color: standPrimary,
    roughness: 0.24,
    metalness: 0.88,
    emissive: standEmissive,
    emissiveIntensity: 0.22 + (lvl - 1) * 0.04,
  });

  // Articulated Upper Torso Pivot for expressive Spirit twists, leans & floating surges
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.9, 0);
  bodyPivot.add(torsoPivot);

  const torsoScaleX = spiritId === 'benteng' ? 1.24 : spiritId === 'bayang' ? 0.88 : 1.0;
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76 * torsoScaleX, 0.38 * torsoScaleX, 1.48, 8),
    armorMat,
  );
  chest.position.y = 0.65; // world y = 2.55
  torsoPivot.add(chest);

  // Tapered Ethereal Spectral Tail Wisps descending below Spirit waist (ripples organically!)
  const wispPivot = new THREE.Group();
  wispPivot.position.set(0, -0.05, 0);
  for (let i = 0; i < 3; i++) {
    const wisp = new THREE.Mesh(
      new THREE.ConeGeometry(0.32 - i * 0.07, 1.15 - i * 0.18, 6),
      i === 0 ? armorMat : glowMat,
    );
    wisp.rotation.x = Math.PI;
    wisp.position.set((i - 1) * 0.22, -0.55 - i * 0.12, -0.08 * i);
    wispPivot.add(wisp);
  }
  torsoPivot.add(wispPivot);

  // Broad JoJo-style Pauldrons
  const shGeo =
    spiritId === 'benteng'
      ? new THREE.BoxGeometry(0.66, 0.56, 0.78)
      : new THREE.ConeGeometry(0.45, 0.74, 5);
  const shoulderL = new THREE.Mesh(shGeo, glowMat);
  shoulderL.position.set(-0.96 * torsoScaleX, 1.26, 0);
  shoulderL.rotation.z = spiritId === 'benteng' ? 0.3 : 0.65;
  const shoulderR = new THREE.Mesh(shGeo, glowMat);
  shoulderR.position.set(0.96 * torsoScaleX, 1.26, 0);
  shoulderR.rotation.z = spiritId === 'benteng' ? -0.3 : -0.65;
  torsoPivot.add(shoulderL, shoulderR);

  // Articulated Spirit Head Pivot (allows independent head snap & battle focus)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.52, 0);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(
    spiritId === 'bayang'
      ? new THREE.ConeGeometry(0.42, 0.72, 5)
      : spiritId === 'benteng'
        ? new THREE.BoxGeometry(0.62, 0.58, 0.62)
        : new THREE.OctahedronGeometry(0.42, 1),
    armorMat,
  );
  head.position.y = 0.22; // local y inside headPivot -> total ~3.64
  headPivot.add(head);

  // Spirit-specific Facial Visor / Crown (always sharp at Lv.1, evolves through Lv.10!)
  const baseEyeGeo = new THREE.BoxGeometry(0.16, 0.055, 0.08);
  const baseEyeL = new THREE.Mesh(baseEyeGeo, faceGlowMat);
  baseEyeL.position.set(-0.14, 0.25, 0.34);
  baseEyeL.rotation.z = -0.18;
  const baseEyeR = new THREE.Mesh(baseEyeGeo, faceGlowMat);
  baseEyeR.position.set(0.14, 0.25, 0.34);
  baseEyeR.rotation.z = 0.18;
  headPivot.add(baseEyeL, baseEyeR);

  if (lvl >= 3) {
    const hornGeo = new THREE.ConeGeometry(0.11, 0.62 + (lvl >= 9 ? 0.22 : 0), 5);
    const hornL = new THREE.Mesh(hornGeo, glowMat);
    hornL.position.set(-0.36, 0.6, 0.05);
    hornL.rotation.z = 0.62;
    const hornR = new THREE.Mesh(hornGeo, glowMat);
    hornR.position.set(0.36, 0.6, 0.05);
    hornR.rotation.z = -0.62;
    headPivot.add(hornL, hornR);
  }
  if (lvl >= 4) {
    const thirdEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), faceGlowMat);
    thirdEye.position.set(0, 0.45, 0.37);
    headPivot.add(thirdEye);
  }
  if (lvl >= 5) {
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.32), heavyArmorMat);
    jawPlate.position.set(0, 0.02, 0.28);
    headPivot.add(jawPlate);
  }
  if (lvl >= 6) {
    const finGeo = new THREE.ConeGeometry(0.08, 0.44, 4);
    const finL = new THREE.Mesh(finGeo, faceGlowMat);
    finL.position.set(-0.44, 0.16, 0.16);
    finL.rotation.z = 1.15;
    const finR = new THREE.Mesh(finGeo, faceGlowMat);
    finR.position.set(0.44, 0.16, 0.16);
    finR.rotation.z = -1.15;
    headPivot.add(finL, finR);
  }
  if (lvl >= 7) {
    const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 4), faceGlowMat);
    crownSpike.position.set(0, 0.92, 0.12);
    const sideSpGeo = new THREE.ConeGeometry(0.08, 0.46, 4);
    const cL = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cL.position.set(-0.22, 0.78, 0.12);
    cL.rotation.z = 0.25;
    const cR = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cR.position.set(0.22, 0.78, 0.12);
    cR.rotation.z = -0.25;
    headPivot.add(crownSpike, cL, cR);
  }
  if (lvl >= 8) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 8, 28), faceGlowMat);
    halo.position.set(0, 0.32, -0.34);
    headPivot.add(halo);
  }
  if (lvl >= 9) {
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 8, 32), glowMat);
    outerHalo.position.set(0, 0.32, -0.44);
    headPivot.add(outerHalo);
  }
  if (lvl >= 10) {
    const starGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    starGem.position.set(0, 1.38, 0);
    headPivot.add(starGem);
  }

  // Crest unique to each Guardian Spirit
  const crest = new THREE.Mesh(
    spiritId === 'bara'
      ? new THREE.TorusGeometry(0.74, 0.08, 8, 24)
      : spiritId === 'bayang'
        ? new THREE.ConeGeometry(0.26, 0.98, 4)
        : spiritId === 'panah'
          ? new THREE.TorusGeometry(0.62, 0.06, 6, 18, Math.PI)
          : new THREE.ConeGeometry(0.32, 0.88, 5),
    glowMat,
  );
  crest.position.set(0, spiritId === 'bara' ? 0.3 : 0.75, spiritId === 'bara' ? -0.22 : 0);
  headPivot.add(crest);

  // Chest Reactor & Progressive Armor attached inside torsoPivot
  let coreGem: THREE.Mesh | undefined;
  if (lvl >= 2) {
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.42), heavyArmorMat);
    chestPlate.position.set(0, 0.82, 0.38);
    coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), faceGlowMat);
    coreGem.position.set(0, 0.84, 0.62);
    torsoPivot.add(chestPlate, coreGem);
  }

  if (lvl >= 3) {
    const guardGeo = new THREE.BoxGeometry(0.56, 0.28, 0.82);
    const gL = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gL.position.set(-1.02 * torsoScaleX, 1.14, 0);
    gL.rotation.z = 0.48;
    const gR = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gR.position.set(1.02 * torsoScaleX, 1.14, 0);
    gR.rotation.z = -0.48;
    torsoPivot.add(gL, gR);
  }

  if (lvl >= 4) {
    const gorget = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.11, 6, 12),
      lvl >= 7 ? goldTrimMat : heavyArmorMat,
    );
    gorget.rotation.x = Math.PI / 2;
    gorget.position.set(0, 1.4, 0.04);
    torsoPivot.add(gorget);

    const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.54, 0.22, 8), goldTrimMat);
    waistBelt.position.set(0, -0.08, 0);
    torsoPivot.add(waistBelt);

    const fauldGeo = new THREE.BoxGeometry(0.46, 0.58, 0.12);
    const fFrontL = new THREE.Mesh(fauldGeo, heavyArmorMat);
    fFrontL.position.set(-0.34, -0.42, 0.36);
    fFrontL.rotation.set(-0.22, 0.24, -0.1);
    const fFrontR = new THREE.Mesh(fauldGeo, heavyArmorMat);
    fFrontR.position.set(0.34, -0.42, 0.36);
    fFrontR.rotation.set(-0.22, -0.24, 0.1);
    torsoPivot.add(fFrontL, fFrontR);
  }

  if (lvl >= 5) {
    const ribTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.46), goldTrimMat);
    ribTop.position.set(0, 1.06, 0.36);
    const ribBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.4), goldTrimMat);
    ribBot.position.set(0, 0.52, 0.32);
    torsoPivot.add(ribTop, ribBot);
  }

  if (lvl >= 6) {
    const finBackGeo = new THREE.BoxGeometry(0.18, 0.92, 0.48);
    const fbL = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbL.position.set(-0.34, 0.85, -0.58);
    fbL.rotation.set(-0.28, -0.2, 0.14);
    const fbR = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbR.position.set(0.34, 0.85, -0.58);
    fbR.rotation.set(-0.28, 0.2, -0.14);
    torsoPivot.add(fbL, fbR);
  }

  // Wing-Blade Array (Panah always gets celestial bow wings at Lv.1+; all Spirits unlock multi-blade wings at Lv.7+)
  let wingPivotL: THREE.Group | undefined;
  let wingPivotR: THREE.Group | undefined;
  if (lvl >= 7 || spiritId === 'panah' || spiritId === 'bara') {
    const bladeCount = lvl >= 9 ? 3 : lvl >= 7 ? 2 : 1;
    wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.55, 1.02, -0.56);
    wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.55, 1.02, -0.56);

    for (let i = 0; i < bladeCount; i++) {
      const len = (lvl >= 7 ? 1.65 : 1.15) - i * 0.22;
      const bladeGeo = new THREE.BoxGeometry(len, 0.22, 0.08);
      const bL = new THREE.Mesh(bladeGeo, i === 0 && lvl >= 7 ? goldTrimMat : glowMat);
      bL.position.set(-0.72 - i * 0.1, 0.42 - i * 0.36, -0.12 * i);
      bL.rotation.z = 0.52 - i * 0.26;
      wingPivotL.add(bL);

      const bR = new THREE.Mesh(bladeGeo, i === 0 && lvl >= 7 ? goldTrimMat : glowMat);
      bR.position.set(0.72 + i * 0.1, 0.42 - i * 0.36, -0.12 * i);
      bR.rotation.z = -(0.52 - i * 0.26);
      wingPivotR.add(bR);
    }
    torsoPivot.add(wingPivotL, wingPivotR);
  }

  if (lvl >= 8) {
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.48, 0.1), heavyArmorMat);
    mantle.position.set(0, 0.12, -0.66);
    mantle.rotation.x = 0.18;
    const mantleTrim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.13), goldTrimMat);
    mantleTrim.position.set(0, -0.58, -0.78);
    mantleTrim.rotation.x = 0.18;
    torsoPivot.add(mantle, mantleTrim);
  }

  if (lvl >= 9) {
    const crestShield = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldTrimMat);
    crestShield.scale.set(1.25, 0.9, 0.38);
    crestShield.position.set(0, 0.84, 0.62);
    torsoPivot.add(crestShield);
  }

  let armorOrbitGroup: THREE.Group | undefined;
  if (lvl >= 10 || spiritId === 'bara') {
    const shardCount = lvl >= 10 ? 6 : 3;
    armorOrbitGroup = new THREE.Group();
    armorOrbitGroup.position.set(0, 0.55, 0);
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(lvl >= 10 ? 0.24 : 0.16, 0),
        i % 2 === 0 && lvl >= 10 ? goldTrimMat : glowMat,
      );
      shard.scale.set(0.65, 1.9, 0.45);
      shard.position.set(Math.cos(ang) * 1.65, Math.sin(ang * 2) * 0.25, Math.sin(ang) * 1.65);
      shard.rotation.y = -ang;
      armorOrbitGroup.add(shard);
    }
    torsoPivot.add(armorOrbitGroup);
  }

  // Articulated Shoulder + Elbow Forearm Stand Limbs + Element Weaponry
  const upperArmStandGeo = new THREE.CapsuleGeometry(0.2, 0.42, 4, 8);
  const fistGeo =
    spiritId === 'bayang'
      ? new THREE.ConeGeometry(0.22, 1.38, 4)
      : spiritId === 'benteng'
        ? new THREE.BoxGeometry(0.34, 0.92, 0.82)
        : spiritId === 'panah'
          ? new THREE.TorusGeometry(0.72, 0.08, 6, 18, Math.PI)
          : new THREE.BoxGeometry(0.46, 0.46, 0.84);

  const armPivotL = new THREE.Group();
  armPivotL.position.set(-1.0 * torsoScaleX, 0.82, 0.15);
  const upperStandL = new THREE.Mesh(upperArmStandGeo, armorMat);
  upperStandL.position.set(0, -0.22, 0.1);
  const forearmPivotL = new THREE.Group();
  forearmPivotL.position.set(0, -0.45, 0.2);
  const fistL = new THREE.Mesh(fistGeo, glowMat);
  fistL.position.set(0, 0, 0.48);
  if (spiritId === 'bayang') fistL.rotation.x = Math.PI / 2;
  if (spiritId === 'panah') fistL.rotation.y = Math.PI / 2;
  forearmPivotL.add(fistL);
  armPivotL.add(upperStandL, forearmPivotL);

  const armPivotR = new THREE.Group();
  armPivotR.position.set(1.0 * torsoScaleX, 0.82, 0.15);
  const upperStandR = new THREE.Mesh(upperArmStandGeo, armorMat);
  upperStandR.position.set(0, -0.22, 0.1);
  const forearmPivotR = new THREE.Group();
  forearmPivotR.position.set(0, -0.45, 0.2);
  const fistR = new THREE.Mesh(
    spiritId === 'panah' ? new THREE.ConeGeometry(0.14, 1.1, 4) : fistGeo,
    glowMat,
  );
  fistR.position.set(0, 0, 0.48);
  if (spiritId === 'bayang' || spiritId === 'panah') fistR.rotation.x = Math.PI / 2;
  forearmPivotR.add(fistR);
  armPivotR.add(upperStandR, forearmPivotR);

  if (lvl >= 2) {
    const bracerGeo = new THREE.BoxGeometry(0.56, 0.34, 0.52);
    const bracerMat = lvl >= 6 ? goldTrimMat : heavyArmorMat;
    const brL = new THREE.Mesh(bracerGeo, bracerMat);
    brL.position.set(0, 0, 0.18);
    const brR = new THREE.Mesh(bracerGeo, bracerMat);
    brR.position.set(0, 0, 0.18);
    forearmPivotL.add(brL);
    forearmPivotR.add(brR);
  }
  if (lvl >= 6) {
    const spikeGeo = new THREE.ConeGeometry(0.11, 0.42, 4);
    const spL = new THREE.Mesh(spikeGeo, glowMat);
    spL.position.set(-0.34, 0.14, 0.22);
    spL.rotation.z = Math.PI / 2;
    const spR = new THREE.Mesh(spikeGeo, glowMat);
    spR.position.set(0.34, 0.14, 0.22);
    spR.rotation.z = -Math.PI / 2;
    forearmPivotL.add(spL);
    forearmPivotR.add(spR);
  }

  torsoPivot.add(armPivotL, armPivotR);

  // Twin Spinning Spectral Aura Rings at ground level
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.58, 32),
    new THREE.MeshBasicMaterial({
      color: standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;

  const auraRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.94, 32),
    new THREE.MeshBasicMaterial({
      color: lvl >= 7 ? '#fde047' : standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: lvl >= 7 ? 0.62 : 0.44,
      depthWrite: false,
    }),
  );
  auraRingOuter.rotation.x = -Math.PI / 2;
  auraRingOuter.position.y = 0.06;

  group.add(auraRing, auraRingOuter);
  return {
    group,
    bodyPivot,
    torsoPivot,
    headPivot,
    chest,
    head,
    crest,
    shoulderL,
    shoulderR,
    armPivotL,
    armPivotR,
    forearmPivotL,
    forearmPivotR,
    auraRing,
    auraRingOuter,
    wingPivotL,
    wingPivotR,
    armorOrbitGroup,
    wispPivot,
    coreGem,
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

  const applyJoints = (
    torsoPitch: number,
    torsoYaw: number,
    headPitch: number,
    foreL: number,
    foreR: number,
    shinL: number,
    shinR: number,
    capeLowerPitch: number,
  ) => {
    if (rig.torsoPivot) rig.torsoPivot.rotation.set(torsoPitch, torsoYaw, 0);
    if (rig.headPivot) rig.headPivot.rotation.set(headPitch, -torsoYaw * 0.4, 0);
    if (rig.forearmPivotL) rig.forearmPivotL.rotation.set(foreL, 0, 0);
    if (rig.forearmPivotR) rig.forearmPivotR.rotation.set(foreR, 0, 0);
    if (rig.shinPivotL) rig.shinPivotL.rotation.set(shinL, 0, 0);
    if (rig.shinPivotR) rig.shinPivotR.rotation.set(shinR, 0, 0);
    if (rig.capeLowerPivot) rig.capeLowerPivot.rotation.x = capeLowerPitch;
    if (rig.scarfPivot) rig.scarfPivot.rotation.x = capeLowerPitch * 0.9;
  };

  if (skillSlot > 0) {
    const pulse = Math.sin(elapsed * 14);
    rig.bodyPivot.position.y = skillSlot === 2 ? Math.abs(Math.sin(elapsed * 7)) * 0.65 : 0.06;
    rig.bodyPivot.rotation.x = skillSlot === 2 ? 0.2 : -0.06;
    rig.armPivotL.rotation.set(-1.35 + pulse * 0.2, 0, -0.35);
    rig.armPivotR.rotation.set(-1.65 - pulse * 0.25, 0, 0.35);
    rig.legPivotL.rotation.x = isMoving ? Math.sin(walkPhase) * 0.55 : -0.32;
    rig.legPivotR.rotation.x = isMoving ? -Math.sin(walkPhase) * 0.55 : 0.34;
    rig.cape.rotation.x = 0.55 + Math.sin(elapsed * 16) * 0.14;
    rig.weaponGlow.scale.setScalar(1.55);
    applyJoints(-0.14, Math.sin(elapsed * 5) * 0.28, -0.1, -0.6, -0.45, 0.45, 0.38, 0.45 + pulse * 0.18);
    return;
  }

  rig.weaponGlow.scale.setScalar(1.0);

  if (attackProgress > 0) {
    const swing = Math.sin(attackProgress * Math.PI);
    rig.bodyPivot.position.y = swing * 0.14;
    rig.bodyPivot.rotation.x = swing * 0.2;
    rig.bodyPivot.rotation.y = (0.5 - attackProgress) * 0.65;
    rig.armPivotR.rotation.set(-1.85 * swing, 0, 0.45 * swing);
    rig.armPivotL.rotation.set(0.45 * swing, 0, -0.2);
    rig.legPivotL.rotation.x = -0.38 * swing;
    rig.legPivotR.rotation.x = 0.4 * swing;
    rig.cape.rotation.x = 0.38 + swing * 0.32;
    applyJoints(0.22 * swing, -0.5 * swing, -0.12, -1.2, -0.15, 0.52, 0.4, 0.45 * swing);
    return;
  }

  rig.bodyPivot.rotation.y = 0;

  if (isMoving) {
    const stride = Math.sin(walkPhase);
    rig.legPivotL.rotation.x = stride * 0.68;
    rig.legPivotR.rotation.x = -stride * 0.68;
    rig.armPivotL.rotation.set(-stride * 0.58, 0, -0.16);
    rig.armPivotR.rotation.set(stride * 0.58, 0, 0.16);
    rig.bodyPivot.position.y = Math.abs(Math.cos(walkPhase)) * 0.09;
    rig.bodyPivot.rotation.x = 0.14;
    rig.cape.rotation.x = 0.42 + Math.sin(walkPhase * 2) * 0.1;
    applyJoints(0.14, stride * 0.22, -0.06, -1.1, -1.1, Math.max(0.15, 0.5 - Math.cos(walkPhase) * 0.35), Math.max(0.15, 0.5 + Math.cos(walkPhase) * 0.35), 0.32 + stride * 0.15);
  } else if (isRecalling) {
    rig.legPivotL.rotation.x = 0;
    rig.legPivotR.rotation.x = 0;
    rig.armPivotL.rotation.set(-2.3, 0, -0.4);
    rig.armPivotR.rotation.set(-2.3, 0, 0.4);
    rig.bodyPivot.position.y = 0.12 + Math.sin(elapsed * 8) * 0.08;
    rig.bodyPivot.rotation.x = 0;
    rig.cape.rotation.x = 0.25 + Math.sin(elapsed * 10) * 0.12;
    applyJoints(0, 0, -0.18, -0.35, -0.35, 0.12, 0.12, 0.25);
  } else {
    const breath = Math.sin(elapsed * 3.8);
    const sway = Math.cos(elapsed * 1.9);
    rig.legPivotL.rotation.x = -0.24 + breath * 0.04;
    rig.legPivotR.rotation.x = 0.26 - breath * 0.04;
    rig.armPivotL.rotation.set(-0.78 + breath * 0.08, 0, 0.24);
    rig.armPivotR.rotation.set(-0.98 - breath * 0.08, 0, -0.24);
    rig.bodyPivot.position.y = Math.abs(breath) * 0.045;
    rig.bodyPivot.rotation.x = 0.05;
    rig.cape.rotation.x = 0.18 + breath * 0.06;
    applyJoints(0.08 + breath * 0.03, -0.24 + sway * 0.12, -0.05, -1.25, -1.35, 0.38, 0.34, 0.16 + sway * 0.12);
  }
}

export function animateStandRig(
  stand: StandRig,
  opts: {
    elapsed: number;
    dt: number;
    skillSlot: 0 | 1 | 2 | 3;
    skillKind: SkillKind;
    actionHint?: 'idle' | 'ready' | 'brace' | 'attack' | 'rage' | 'victory';
  },
): void {
  const { elapsed, dt, skillSlot, skillKind, actionHint } = opts;
  stand.auraRing.rotation.z += dt * (skillSlot === 3 ? 5.6 : 3.2);
  stand.auraRingOuter.rotation.z -= dt * 2.5;
  stand.crest.rotation.y += dt * 3.0;

  if (stand.coreGem) {
    stand.coreGem.rotation.y += dt * (skillSlot === 3 ? 5.8 : 2.8);
    stand.coreGem.scale.setScalar(1 + Math.sin(elapsed * (skillSlot === 3 ? 14 : 6)) * 0.18);
  }
  if (stand.wingPivotL && stand.wingPivotR) {
    const flare = (skillSlot === 3 || actionHint === 'ready' ? 0.42 : 0.16) + Math.sin(elapsed * (skillSlot === 3 ? 10 : 4.5)) * 0.16;
    stand.wingPivotL.rotation.y = flare;
    stand.wingPivotR.rotation.y = -flare;
  }
  if (stand.armorOrbitGroup) {
    stand.armorOrbitGroup.rotation.y += dt * (skillSlot === 3 ? 4.8 : 2.2);
  }
  if (stand.wispPivot) {
    stand.wispPivot.rotation.x = 0.22 + Math.sin(elapsed * 7.5) * 0.18;
    stand.wispPivot.rotation.z = Math.cos(elapsed * 5.2) * 0.14;
  }

  const tp = stand.torsoPivot;
  const hp = stand.headPivot;
  const fl = stand.forearmPivotL;
  const fr = stand.forearmPivotR;

  if (actionHint === 'ready') {
    const pulse = Math.sin(elapsed * 18);
    stand.bodyPivot.position.y = 0.26 + pulse * 0.08;
    if (tp) tp.rotation.set(-0.18, -0.35, 0);
    if (hp) hp.rotation.set(0.14, 0.22, 0);
    stand.armPivotL.rotation.set(-1.15, 0, 0.65);
    stand.armPivotR.rotation.set(-1.45, 0, -0.65);
    if (fl) fl.rotation.set(-0.85, 0, 0);
    if (fr) fr.rotation.set(-1.05, 0, 0);
    return;
  }

  if (actionHint === 'brace') {
    stand.bodyPivot.position.y = 0.06;
    if (tp) tp.rotation.set(0.18, -0.25, 0);
    if (hp) hp.rotation.set(-0.12, 0.18, 0);
    stand.armPivotL.rotation.set(-1.45, 0, -0.45);
    stand.armPivotR.rotation.set(-1.55, 0, 0.45);
    if (fl) fl.rotation.set(-1.6, 0, 0);
    if (fr) fr.rotation.set(-1.6, 0, 0);
    return;
  }

  if (skillKind === 'rush' && (skillSlot > 0 || actionHint === 'attack')) {
    const p1 = Math.sin(elapsed * 34);
    const p2 = Math.sin(elapsed * 34 + Math.PI);
    stand.bodyPivot.position.y = 0.14 + Math.sin(elapsed * 11) * 0.12;
    if (tp) tp.rotation.set(0.24, p1 * 0.22, 0);
    if (hp) hp.rotation.set(-0.15, -p1 * 0.14, 0);
    stand.armPivotL.rotation.set(-1.35 + p1 * 0.65, 0, 0.12);
    stand.armPivotR.rotation.set(-1.35 + p2 * 0.65, 0, -0.12);
    if (fl) fl.rotation.set(-0.45 + p1 * 0.35, 0, 0);
    if (fr) fr.rotation.set(-0.45 + p2 * 0.35, 0, 0);
  } else if (skillKind === 'dash_slam' || skillSlot === 2) {
    const slamWave = Math.sin(elapsed * 11);
    stand.bodyPivot.position.y = 0.34 + slamWave * 0.22;
    if (tp) tp.rotation.set(0.28 + slamWave * 0.15, 0, 0);
    if (hp) hp.rotation.set(-0.16, 0, 0);
    stand.armPivotL.rotation.set(-1.25 + slamWave * 0.9, 0, 0.25);
    stand.armPivotR.rotation.set(-1.25 + slamWave * 0.9, 0, -0.25);
    if (fl) fl.rotation.set(-0.35, 0, 0);
    if (fr) fr.rotation.set(-0.35, 0, 0);
  } else if (skillKind === 'snipe_beam' || skillKind === 'projectile') {
    stand.bodyPivot.position.y = 0.22 + Math.sin(elapsed * 6.5) * 0.1;
    if (tp) tp.rotation.set(0.1, -0.45, 0);
    if (hp) hp.rotation.set(0, 0.35, 0);
    stand.armPivotL.rotation.set(-1.45, 0.25, 0.1);
    stand.armPivotR.rotation.set(-1.25, -0.35, -0.18 + Math.sin(elapsed * 12) * 0.15);
    if (fl) fl.rotation.set(-0.15, 0, 0);
    if (fr) fr.rotation.set(-1.15, 0, 0);
  } else if (skillSlot === 3 || actionHint === 'rage' || actionHint === 'victory') {
    const swell = Math.sin(elapsed * 9);
    stand.bodyPivot.position.y = 0.3 + swell * 0.16;
    if (tp) tp.rotation.set(-0.16, Math.sin(elapsed * 4) * 0.2, 0);
    if (hp) hp.rotation.set(-0.14, 0, 0);
    stand.armPivotL.rotation.set(-1.85, 0, 0.65);
    stand.armPivotR.rotation.set(-1.85, 0, -0.65);
    if (fl) fl.rotation.set(-0.4, 0, 0);
    if (fr) fr.rotation.set(-0.4, 0, 0);
  } else {
    // Living Watchful Guardian Hover behind the Summoner
    const hover = Math.sin(elapsed * 3.6);
    stand.bodyPivot.position.y = 0.25 + hover * 0.14;
    if (tp) tp.rotation.set(0.08 + hover * 0.04, -0.18, 0);
    if (hp) hp.rotation.set(-0.04, 0.14, 0);
    stand.armPivotL.rotation.set(-0.55 + hover * 0.1, 0, 0.28);
    stand.armPivotR.rotation.set(-0.65 - hover * 0.1, 0, -0.28);
    if (fl) fl.rotation.set(-0.95, 0, 0);
    if (fr) fr.rotation.set(-0.95, 0, 0);
  }
}
