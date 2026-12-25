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
  wingPivotL?: THREE.Group;
  wingPivotR?: THREE.Group;
  armorOrbitGroup?: THREE.Group;
  coreGem?: THREE.Mesh;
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
  spiritLevel = 1,
): StandRig {
  const lvl = Math.max(1, Math.min(10, Math.floor(spiritLevel || 1)));
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const armorMat = new THREE.MeshStandardMaterial({
    color: standPrimary,
    roughness: 0.22,
    metalness: 0.82,
    emissive: standEmissive,
    emissiveIntensity: 0.55 + (lvl - 1) * 0.05,
    transparent: true,
    opacity: 0.92,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: lvl >= 10 ? '#fde047' : standEmissive,
    roughness: 0.14,
    metalness: 0.55,
    emissive: standEmissive,
    emissiveIntensity: 1.45 + (lvl - 1) * 0.08,
    transparent: true,
    opacity: 0.95,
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

  // Sculpted Stand Head & Crest (evolves cohesively in each Spirit's element palette)
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), armorMat);
  head.position.y = 3.64;
  bodyPivot.add(head);

  const faceAccentHex = lvl >= 7 ? '#fde047' : standEmissive;
  const faceGlowMat = new THREE.MeshBasicMaterial({ color: faceAccentHex });

  // Lv.2+ Glowing Dual Eye Visors
  if (lvl >= 2) {
    const eyeGeo = new THREE.BoxGeometry(0.16, 0.06, 0.08);
    const eyeL = new THREE.Mesh(eyeGeo, faceGlowMat);
    eyeL.position.set(-0.15, 3.68, 0.36);
    eyeL.rotation.z = -0.2;
    const eyeR = new THREE.Mesh(eyeGeo, faceGlowMat);
    eyeR.position.set(0.15, 3.68, 0.36);
    eyeR.rotation.z = 0.2;
    bodyPivot.add(eyeL, eyeR);
  }

  // Lv.3+ Swept Elemental Side Horns
  if (lvl >= 3) {
    const hornGeo = new THREE.ConeGeometry(0.11, 0.62 + (lvl >= 9 ? 0.22 : 0), 5);
    const hornL = new THREE.Mesh(hornGeo, glowMat);
    hornL.position.set(-0.36, 4.02, 0.05);
    hornL.rotation.z = 0.62;
    const hornR = new THREE.Mesh(hornGeo, glowMat);
    hornR.position.set(0.36, 4.02, 0.05);
    hornR.rotation.z = -0.62;
    bodyPivot.add(hornL, hornR);
  }

  // Lv.4+ Forehead Third Eye Gem
  if (lvl >= 4) {
    const thirdEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), faceGlowMat);
    thirdEye.position.set(0, 3.87, 0.37);
    bodyPivot.add(thirdEye);
  }

  // Lv.5+ Elemental Jaw Armor Plate
  if (lvl >= 5) {
    const jawMat = new THREE.MeshStandardMaterial({
      color: standPrimary,
      roughness: 0.28,
      metalness: 0.85,
      emissive: faceAccentHex,
      emissiveIntensity: 0.42,
    });
    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.32), jawMat);
    jawPlate.position.set(0, 3.43, 0.28);
    bodyPivot.add(jawPlate);
  }

  // Lv.6+ Cheek Lightning Blade Fins
  if (lvl >= 6) {
    const finGeo = new THREE.ConeGeometry(0.08, 0.44, 4);
    const finL = new THREE.Mesh(finGeo, faceGlowMat);
    finL.position.set(-0.44, 3.58, 0.16);
    finL.rotation.z = 1.15;
    const finR = new THREE.Mesh(finGeo, faceGlowMat);
    finR.position.set(0.44, 3.58, 0.16);
    finR.rotation.z = -1.15;
    bodyPivot.add(finL, finR);
  }

  // Lv.7+ Tall Sovereign Crown Blades
  if (lvl >= 7) {
    const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 4), faceGlowMat);
    crownSpike.position.set(0, 4.35, 0.12);
    const sideSpGeo = new THREE.ConeGeometry(0.08, 0.46, 4);
    const cL = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cL.position.set(-0.22, 4.2, 0.12);
    cL.rotation.z = 0.25;
    const cR = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cR.position.set(0.22, 4.2, 0.12);
    cR.rotation.z = -0.25;
    bodyPivot.add(crownSpike, cL, cR);
  }

  // Lv.8+ Blazing Eclipse Halo Behind Head
  if (lvl >= 8) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.055, 8, 28),
      faceGlowMat,
    );
    halo.position.set(0, 3.74, -0.34);
    bodyPivot.add(halo);
  }

  // Lv.9+ Outer Sovereign Ring Around Head
  if (lvl >= 9) {
    const outerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.04, 8, 32),
      glowMat,
    );
    outerHalo.position.set(0, 3.74, -0.44);
    bodyPivot.add(outerHalo);
  }

  // Lv.10 Mythic Floating Star Crest Gem
  if (lvl >= 10) {
    const starGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    starGem.position.set(0, 4.82, 0);
    bodyPivot.add(starGem);
  }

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
    emissiveIntensity: 0.2 + (lvl - 1) * 0.04,
  });

  // Lv.2+ Chest Reactor Armor Plate & Energy Core
  let coreGem: THREE.Mesh | undefined;
  if (lvl >= 2) {
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.42), heavyArmorMat);
    chestPlate.position.set(0, 2.72, 0.38);
    coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), faceGlowMat);
    coreGem.position.set(0, 2.74, 0.62);
    bodyPivot.add(chestPlate, coreGem);
  }

  // Lv.3+ Layered Double Shoulder Armor Guards
  if (lvl >= 3) {
    const guardGeo = new THREE.BoxGeometry(0.56, 0.28, 0.82);
    const gL = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gL.position.set(-1.02, 3.04, 0);
    gL.rotation.z = 0.48;
    const gR = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gR.position.set(1.02, 3.04, 0);
    gR.rotation.z = -0.48;
    bodyPivot.add(gL, gR);
  }

  // Lv.4+ Awakened Tier: Armored Gorget Collar + Waist Belt & 4 Fauld Hip Plates + Floating Greaves
  if (lvl >= 4) {
    const gorget = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.11, 6, 12),
      lvl >= 7 ? goldTrimMat : heavyArmorMat,
    );
    gorget.rotation.x = Math.PI / 2;
    gorget.position.set(0, 3.3, 0.04);
    bodyPivot.add(gorget);

    const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.54, 0.22, 8), goldTrimMat);
    waistBelt.position.set(0, 1.82, 0);
    bodyPivot.add(waistBelt);

    const fauldGeo = new THREE.BoxGeometry(0.46, 0.58, 0.12);
    const fFrontL = new THREE.Mesh(fauldGeo, heavyArmorMat);
    fFrontL.position.set(-0.34, 1.48, 0.36);
    fFrontL.rotation.set(-0.22, 0.24, -0.1);
    const fFrontR = new THREE.Mesh(fauldGeo, heavyArmorMat);
    fFrontR.position.set(0.34, 1.48, 0.36);
    fFrontR.rotation.set(-0.22, -0.24, 0.1);
    const fSideL = new THREE.Mesh(fauldGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    fSideL.position.set(-0.58, 1.5, 0);
    fSideL.rotation.set(0, Math.PI / 2, -0.26);
    const fSideR = new THREE.Mesh(fauldGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    fSideR.position.set(0.58, 1.5, 0);
    fSideR.rotation.set(0, Math.PI / 2, 0.26);
    bodyPivot.add(fFrontL, fFrontR, fSideL, fSideR);

    // Floating Armored Greave Shields flanking lower torso
    const greaveGeo = new THREE.ConeGeometry(0.22, 0.86, 5);
    const grL = new THREE.Mesh(greaveGeo, heavyArmorMat);
    grL.position.set(-0.46, 0.9, 0.12);
    grL.rotation.x = Math.PI;
    const grR = new THREE.Mesh(greaveGeo, heavyArmorMat);
    grR.position.set(0.46, 0.9, 0.12);
    grR.rotation.x = Math.PI;
    bodyPivot.add(grL, grR);
  }

  // Lv.5+ Sculpted Chest Rib Breastplate Armor
  if (lvl >= 5) {
    const ribGeo = new THREE.BoxGeometry(1.18, 0.14, 0.46);
    const ribTop = new THREE.Mesh(ribGeo, goldTrimMat);
    ribTop.position.set(0, 2.96, 0.36);
    const ribBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.4), goldTrimMat);
    ribBot.position.set(0, 2.42, 0.32);
    bodyPivot.add(ribTop, ribBot);
  }

  // Lv.6+ Reinforced Back Spinal Thruster Armor Fins
  if (lvl >= 6) {
    const finBackGeo = new THREE.BoxGeometry(0.18, 0.92, 0.48);
    const fbL = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbL.position.set(-0.34, 2.75, -0.58);
    fbL.rotation.set(-0.28, -0.2, 0.14);
    const fbR = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbR.position.set(0.34, 2.75, -0.58);
    fbR.rotation.set(-0.28, 0.2, -0.14);
    bodyPivot.add(fbL, fbR);
  }

  // Lv.7+ Supreme Tier: Articulated Rear Wing-Blade Armor Array
  let wingPivotL: THREE.Group | undefined;
  let wingPivotR: THREE.Group | undefined;
  if (lvl >= 7) {
    const bladeCount = lvl >= 9 ? 3 : 2;
    wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.55, 2.92, -0.56);
    wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.55, 2.92, -0.56);

    for (let i = 0; i < bladeCount; i++) {
      const len = 1.65 - i * 0.22;
      const bladeGeo = new THREE.BoxGeometry(len, 0.24, 0.08);
      const bL = new THREE.Mesh(bladeGeo, i === 0 ? goldTrimMat : glowMat);
      bL.position.set(-0.72 - i * 0.1, 0.42 - i * 0.38, -0.12 * i);
      bL.rotation.z = 0.52 - i * 0.26;
      wingPivotL.add(bL);

      const bR = new THREE.Mesh(bladeGeo, i === 0 ? goldTrimMat : glowMat);
      bR.position.set(0.72 + i * 0.1, 0.42 - i * 0.38, -0.12 * i);
      bR.rotation.z = -(0.52 - i * 0.26);
      wingPivotR.add(bR);
    }
    bodyPivot.add(wingPivotL, wingPivotR);
  }

  // Lv.8+ Layered Battle Mantle / Cape Armor Plates
  if (lvl >= 8) {
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.48, 0.1), heavyArmorMat);
    mantle.position.set(0, 2.02, -0.66);
    mantle.rotation.x = 0.18;
    const mantleTrim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.13), goldTrimMat);
    mantleTrim.position.set(0, 1.32, -0.78);
    mantleTrim.rotation.x = 0.18;
    bodyPivot.add(mantle, mantleTrim);
  }

  // Lv.9+ Gilded Sovereign Chest Crest Shield Emblem
  if (lvl >= 9) {
    const crestShield = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldTrimMat);
    crestShield.scale.set(1.25, 0.9, 0.38);
    crestShield.position.set(0, 2.74, 0.62);
    bodyPivot.add(crestShield);
  }

  // Lv.10 Mythic Tier: Orbiting Astral Armor Shard Cage
  let armorOrbitGroup: THREE.Group | undefined;
  if (lvl >= 10) {
    armorOrbitGroup = new THREE.Group();
    armorOrbitGroup.position.set(0, 2.45, 0);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        i % 2 === 0 ? goldTrimMat : glowMat,
      );
      shard.scale.set(0.65, 1.9, 0.45);
      shard.position.set(Math.cos(ang) * 1.65, Math.sin(ang * 2) * 0.25, Math.sin(ang) * 1.65);
      shard.rotation.y = -ang;
      armorOrbitGroup.add(shard);
    }
    bodyPivot.add(armorOrbitGroup);
  }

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

  // Articulated Floating Stand Arm Pivots (punch / slash / bow / shield smash) + Progressive Bracer Armor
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

  // Lv.2+ Forearm Bracers & Lv.6+ Heavy Gauntlet Plates
  if (lvl >= 2) {
    const bracerGeo = new THREE.BoxGeometry(0.56, 0.34, 0.52);
    const bracerMat = lvl >= 6 ? goldTrimMat : heavyArmorMat;
    const brL = new THREE.Mesh(bracerGeo, bracerMat);
    brL.position.set(0, 0, 0.28);
    const brR = new THREE.Mesh(bracerGeo, bracerMat);
    brR.position.set(0, 0, 0.28);
    armPivotL.add(brL);
    armPivotR.add(brR);
  }
  if (lvl >= 6) {
    const spikeGeo = new THREE.ConeGeometry(0.11, 0.42, 4);
    const spL = new THREE.Mesh(spikeGeo, glowMat);
    spL.position.set(-0.34, 0.14, 0.32);
    spL.rotation.z = Math.PI / 2;
    const spR = new THREE.Mesh(spikeGeo, glowMat);
    spR.position.set(0.34, 0.14, 0.32);
    spR.rotation.z = -Math.PI / 2;
    armPivotL.add(spL);
    armPivotR.add(spR);
  }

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
      color: lvl >= 7 ? '#fde047' : standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: lvl >= 7 ? 0.62 : 0.42,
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
    wingPivotL,
    wingPivotR,
    armorOrbitGroup,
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

  if (stand.coreGem) {
    stand.coreGem.rotation.y += dt * (skillSlot === 3 ? 5.5 : 2.8);
    stand.coreGem.scale.setScalar(1 + Math.sin(elapsed * (skillSlot === 3 ? 14 : 6)) * 0.16);
  }
  if (stand.wingPivotL && stand.wingPivotR) {
    const flare = (skillSlot === 3 ? 0.36 : 0.12) + Math.sin(elapsed * (skillSlot === 3 ? 9 : 4)) * 0.14;
    stand.wingPivotL.rotation.y = flare;
    stand.wingPivotR.rotation.y = -flare;
  }
  if (stand.armorOrbitGroup) {
    stand.armorOrbitGroup.rotation.y += dt * (skillSlot === 3 ? 4.4 : 2.1);
  }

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
