import * as THREE from 'three';
import { SkillKind, SpiritId } from '../types/game.ts';
import {
  getFighterSuitTextures,
  getHairTexture,
  getHumanFaceTexture,
  getStandArmorTextures,
} from './fighterTextures.ts';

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

/**
 * Generates a continuous organic LatheGeometry from [radius, y] control points
 * with smooth SplineCurve interpolation.
 */
function createSculptedLathe(
  points: Array<[number, number]>,
  radialSegs = 16,
  curveSamples = 12,
  scaleX = 1,
  scaleZ = 1,
): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(
    points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)),
  );
  const sampled = curve.getPoints(curveSamples);
  const geo = new THREE.LatheGeometry(sampled, radialSegs);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a single continuous vertex-sculpted anatomical torso (pectoral fullness,
 * ribcage sweep, tapered waist, lat flare, sculpted back spine valley) — zero glued spheres!
 */
function createSculptedTorsoGeo(
  scaleX: number,
  scaleZ: number,
  height: number,
  waistR: number,
  chestR: number,
): THREE.BufferGeometry {
  const geo = createSculptedLathe(
    [
      [waistR * 0.92, 0],
      [waistR, height * 0.22],
      [chestR * 0.88, height * 0.48],
      [chestR * 1.04, height * 0.72],
      [chestR * 0.96, height * 0.88],
      [waistR * 0.62, height],
    ],
    22,
    14,
    scaleX,
    scaleZ,
  );

  // Align Lathe u=0.5 cleanly to front (+Z) and sculpt pectorals, abs, & back curve into vertices
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const yn = y / Math.max(0.01, height);
    const frontFactor = z > 0 ? z / Math.max(0.01, chestR * scaleZ) : 0;

    if (frontFactor > 0.1) {
      // Sculpt natural pectoral swell (upper chest)
      const pecY = Math.exp(-Math.pow((yn - 0.72) / 0.16, 2));
      const pecX = Math.exp(-Math.pow((Math.abs(x) - chestR * scaleX * 0.44) / (chestR * scaleX * 0.42), 2));
      z += pecY * pecX * 0.068 * scaleZ;

      // Subtle sternum groove between pectorals
      const sternum = Math.exp(-Math.pow(x / (chestR * scaleX * 0.14), 2));
      z -= pecY * sternum * 0.025 * scaleZ;

      // Natural abdominal taper & fullness
      const abY = Math.exp(-Math.pow((yn - 0.34) / 0.2, 2));
      const abX = Math.exp(-Math.pow(x / (waistR * scaleX * 0.62), 2));
      z += abY * abX * 0.028 * scaleZ;
    } else if (z < 0) {
      // Subtle sculpted shoulder blades & spine valley on back
      const bladeY = Math.exp(-Math.pow((yn - 0.72) / 0.18, 2));
      const spine = Math.exp(-Math.pow(x / (chestR * scaleX * 0.16), 2));
      z += bladeY * spine * 0.022 * scaleZ;
    }

    // Subtle heroic clavicle / deltoid slope widening
    if (yn > 0.62 && yn < 0.88) {
      x *= 1 + Math.sin(((yn - 0.62) / 0.26) * Math.PI) * 0.07;
    }

    pos.setXYZ(i, x, y, z);
    // Remap UV so front (+Z) sits squarely at u=0.5 for crisp chest emblems & lapels
    const angle = Math.atan2(x, z);
    uv.setX(i, 0.5 + angle / (Math.PI * 2));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Single continuous vertex-sculpted humanoid head mapped so the painted face texture
 * (nose, lips, glowing eyes, brows, cheekbones) sits accurately across +Z front.
 */
function createSculptedHeadGeo(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 22, 18);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yn = y / radius; // -1 chin .. +1 crown
    const zn = z / radius;
    const xn = x / radius;

    // Human ovoid proportions
    x *= 0.86;
    y *= 1.09;
    z *= 0.96;

    // Taper lower jaw into chiseled anime/Tekken chin (zero balloon sphere!)
    if (yn < 0.05) {
      const jawT = Math.min(1, (0.05 - yn) / 1.05);
      x *= 1 - jawT * 0.34;
      if (zn > 0) {
        z += Math.pow(jawT, 1.3) * (1 - Math.abs(xn)) * radius * 0.14;
      } else {
        // Tuck underside of skull smoothly into neck
        z *= 1 - jawT * 0.28;
      }
    }

    // Push out subtle brow ridge & nose bridge directly inside head vertices
    if (zn > 0.25) {
      const noseH = Math.exp(-Math.pow((yn - -0.08) / 0.24, 2));
      const noseW = Math.exp(-Math.pow(xn / 0.2, 2));
      z += noseH * noseW * radius * 0.2;

      const browH = Math.exp(-Math.pow((yn - 0.24) / 0.11, 2));
      const browW = Math.exp(-Math.pow(xn / 0.56, 2));
      z += browH * browW * radius * 0.08;

      // Subtle cheekbone contour
      const cheekH = Math.exp(-Math.pow((yn - -0.1) / 0.18, 2));
      const cheekW = Math.exp(-Math.pow((Math.abs(xn) - 0.48) / 0.22, 2));
      z += cheekH * cheekW * radius * 0.05;
    }

    pos.setXYZ(i, x, y, z);

    // Front planar UV projection for crisp face painting across front hemisphere
    const angle = Math.atan2(x, Math.max(0.0001, z));
    const u = THREE.MathUtils.clamp(0.5 + (angle / Math.PI) * 0.85, 0.02, 0.98);
    const v = THREE.MathUtils.clamp(0.5 + (yn * 0.48), 0.02, 0.98);
    uv.setXY(i, u, v);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Swept beveled ExtrudeGeometry wing feather / blade for armored Spirits & weapons */
function createExtrudedBladeGeo(length: number, width: number, curveOffset: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width * 0.9, length * 0.35, curveOffset, length);
  s.quadraticCurveTo(-width * 0.35, length * 0.55, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: depth * 0.4,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.center();
  return g;
}

/** Beveled curved armor plate (gauntlet / shield / pauldron trim) */
function createArmorShieldGeo(w: number, h: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, h * 0.5);
  s.lineTo(w * 0.5, h * 0.22);
  s.quadraticCurveTo(w * 0.46, -h * 0.25, 0, -h * 0.5);
  s.quadraticCurveTo(-w * 0.46, -h * 0.25, -w * 0.5, h * 0.22);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.38,
    bevelSize: depth * 0.32,
    bevelSegments: 2,
  });
  g.center();
  return g;
}

/** Curved flowing hair silhouette cap (cohesive anime warrior mane instead of spiky cones) */
function createFlowingHairGeo(radius: number, spiritId: SpiritId): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius * 1.08, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const angle = Math.atan2(x, z);
    const edge = Math.min(1, Math.max(0, 1 - y / radius));

    // Sculpt flowing swept locks around hairline & back
    const wave =
      spiritId === 'guruh' || spiritId === 'bara'
        ? Math.sin(angle * 7) * 0.08 + Math.max(0, -z / radius) * 0.42
        : spiritId === 'panah'
          ? Math.cos(angle * 5) * 0.06 + Math.max(0, -z / radius) * 0.55
          : Math.sin(angle * 6) * 0.07 + Math.max(0, -z / radius) * 0.28;

    x *= 0.92 + edge * 0.08;
    y *= 1.05;
    z *= 1.02 + edge * wave;
    if (z < -radius * 0.2) {
      y -= edge * (spiritId === 'panah' ? 0.16 : 0.08);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Shared cached anatomical geometries to cut creation cost & boost FPS across 5v5 fights */
function markShared<T extends THREE.BufferGeometry>(g: T): T {
  g.userData.shared = true;
  return g;
}

const _fighterHeadGeo = markShared(createSculptedHeadGeo(0.22));
const _standHeadGeo = markShared(createSculptedHeadGeo(0.32));
const _wingBladeLargeGeo = markShared(createExtrudedBladeGeo(1.75, 0.36, 0.42, 0.045));
const _wingBladeMedGeo = markShared(createExtrudedBladeGeo(1.38, 0.3, 0.32, 0.04));
const _shieldPlateGeo = markShared(createArmorShieldGeo(0.88, 1.15, 0.08));
const _chestCrestGeo = markShared(createArmorShieldGeo(0.46, 0.48, 0.06));
const _orbitPlateGeo = markShared(createArmorShieldGeo(0.28, 0.62, 0.04));
const _kerisBladeGeo = markShared(createExtrudedBladeGeo(0.76, 0.1, 0.12, 0.025));
const _standBladeGeo = markShared(createExtrudedBladeGeo(1.32, 0.18, 0.22, 0.04));
const _bowArcGeo = markShared(new THREE.TorusGeometry(0.48, 0.028, 8, 22, Math.PI));

/** Compact anatomical wrapped combat fist (1–2 smooth meshes instead of 10 tiny capsules!) */
function buildCombatFist(mat: THREE.Material, cuffMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const fistGeo = new THREE.SphereGeometry(0.088, 12, 10);
  fistGeo.scale(0.86, 1.05, 0.92);
  const fist = new THREE.Mesh(fistGeo, mat);
  fist.position.set(0, -0.055, 0.01);
  const knuckleRidge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.065), cuffMat);
  knuckleRidge.position.set(0, -0.095, 0.032);
  g.add(fist, knuckleRidge);
  return g;
}

/** Smooth anatomical combat boot */
function buildCombatBoot(bootMat: THREE.Material, soleMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const upperGeo = new THREE.CapsuleGeometry(0.086, 0.19, 6, 12);
  upperGeo.scale(0.95, 0.72, 1.0);
  const upper = new THREE.Mesh(upperGeo, bootMat);
  upper.rotation.x = Math.PI / 2 + 0.06;
  upper.position.set(0, -0.032, 0.082);

  const soleGeo = new THREE.CapsuleGeometry(0.092, 0.21, 5, 10);
  soleGeo.scale(1.0, 0.34, 1.0);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.rotation.x = Math.PI / 2;
  sole.position.set(0, -0.072, 0.08);
  g.add(upper, sole);
  return g;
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

  // Cached procedural PBR textures (painted face, woven cloth suit, hair strands)
  const suitTex = getFighterSuitTextures(primaryHex, trimHex, isChallenger);
  const faceTex = getHumanFaceTexture(isChallenger, spiritId, powerScale);
  const hairHex = team === 'blue' ? '#172235' : '#310a15';
  const hairTex = getHairTexture(hairHex);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: suitTex.map,
    bumpMap: suitTex.bumpMap,
    bumpScale: 0.032,
    roughness: 0.62,
    metalness: 0.18,
  });
  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: '#131520',
    roughness: 0.76,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.26,
    metalness: 0.84,
    emissive: trimHex,
    emissiveIntensity: 0.24,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isChallenger && powerScale >= 1.35 ? '#c48f74' : '#e6b797',
    roughness: 0.54,
    metalness: 0.03,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: faceTex,
    roughness: 0.52,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: hairTex,
    roughness: 0.44,
    metalness: 0.16,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#09090e',
    roughness: 0.9,
    metalness: 0.08,
  });

  const buildScale =
    spiritId === 'benteng' ? 1.15 : spiritId === 'guruh' ? 1.04 : spiritId === 'bayang' ? 0.94 : 1.0;
  const shoulderSpan = 0.37 * buildScale;

  // 1. Sculpted Seamless Legs
  const thighGeo = createSculptedLathe(
    [
      [0.095, -0.44],
      [0.12, -0.3],
      [0.152, -0.15],
      [0.142, 0.02],
    ],
    14,
    10,
    0.94 * buildScale,
    1.04 * buildScale,
  );
  const shinGeo = createSculptedLathe(
    [
      [0.068, -0.43],
      [0.088, -0.3],
      [0.118, -0.15],
      [0.094, 0.02],
    ],
    14,
    10,
    0.92 * buildScale,
    1.08 * buildScale,
  );

  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.16 * buildScale, 0.94, 0);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.castShadow = true;

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.43, 0);
    const shin = new THREE.Mesh(shinGeo, darkUnderMat);
    shin.castShadow = true;
    const boot = buildCombatBoot(bodyMat, soleMat);
    boot.position.set(0, -0.4, 0);
    shinPivot.add(shin, boot);
    legPivot.add(thigh, shinPivot);
    return { legPivot, shinPivot };
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // 2. Sculpted Pelvis & Contoured Belt
  const pelvis = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.23, -0.12],
        [0.285, 0.0],
        [0.255, 0.1],
      ],
      16,
      8,
      1.04 * buildScale,
      0.74,
    ),
    darkUnderMat,
  );
  pelvis.position.set(0, 0.94, 0);

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.27 * buildScale, 0.04, 8, 18),
    trimMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.76, 1.0);
  belt.position.set(0, 1.0, 0);

  // 3. Single Continuous Vertex-Sculpted Human Torso (textured lapels, chest & abs — ZERO glued spheres!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.0, 0);

  const torsoGeo = createSculptedTorsoGeo(1.04 * buildScale, 0.74, 0.78, 0.24, 0.36);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.castShadow = true;

  // Flowing Tapered Martial Coat-Tail / Cape
  const capeGeo = createSculptedLathe(
    [
      [0.37, -0.28],
      [0.3, 0.0],
      [0.22, 0.22],
    ],
    12,
    8,
    1.05,
    0.16,
  );
  const cape = new THREE.Mesh(capeGeo, trimMat);
  cape.position.set(0, 0.48, -0.22);
  cape.rotation.x = 0.14;

  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, -0.24, 0);
  const capeLower = new THREE.Mesh(capeGeo, bodyMat);
  capeLower.scale.set(1.12, 1.04, 0.9);
  capeLower.position.set(0, -0.2, -0.02);
  capeLowerPivot.add(capeLower);
  cape.add(capeLowerPivot);

  // Flowing Neck Scarf Tails
  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0, 0.72, -0.17);
  const ribbonGeo = createExtrudedBladeGeo(0.54, 0.14, 0.06, 0.018);
  const scarfTailA = new THREE.Mesh(ribbonGeo, trimMat);
  scarfTailA.position.set(-0.08, -0.22, -0.04);
  scarfTailA.rotation.set(0.32, 0, -0.18);
  const scarfTailB = new THREE.Mesh(ribbonGeo, bodyMat);
  scarfTailB.position.set(0.08, -0.22, -0.06);
  scarfTailB.rotation.set(0.4, 0, 0.18);
  scarfPivot.add(scarfTailA, scarfTailB);

  // 4. Sculpted Seamless Arms
  const upperArmGeo = createSculptedLathe(
    [
      [0.072, -0.32],
      [0.095, -0.16],
      [0.098, 0.02],
    ],
    14,
    8,
    0.94 * buildScale,
    1.02 * buildScale,
  );
  const forearmGeo = createSculptedLathe(
    [
      [0.056, -0.29],
      [0.08, -0.14],
      [0.076, 0.02],
    ],
    14,
    8,
    0.92 * buildScale,
    1.02 * buildScale,
  );
  const pauldronGeo = createArmorShieldGeo(0.26 * buildScale, 0.24 * buildScale, 0.06);

  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderSpan, 0.64, 0);

    const upperArm = new THREE.Mesh(upperArmGeo, bodyMat);
    upperArm.castShadow = true;

    const pauldron = new THREE.Mesh(pauldronGeo, trimMat);
    pauldron.position.set(side * 0.06, 0.03, 0);
    pauldron.rotation.set(0, side * Math.PI * 0.45, -side * 0.45);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.3, 0);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;

    const hand = buildCombatFist(skinMat, trimMat, buildScale);
    hand.position.set(0, -0.28, 0);

    forearmPivot.add(forearm, hand);
    armPivot.add(pauldron, upperArm, forearmPivot);
    return { armPivot, forearmPivot };
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Archetype left-arm weapon / beveled shield
  if (spiritId === 'benteng') {
    const buckler = new THREE.Mesh(_shieldPlateGeo, trimMat);
    buckler.scale.setScalar(0.55);
    buckler.rotation.y = -Math.PI / 2;
    buckler.position.set(-0.11, -0.18, 0.06);
    armL.forearmPivot.add(buckler);
  } else if (spiritId === 'bayang') {
    const blade = new THREE.Mesh(_kerisBladeGeo, trimMat);
    blade.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    blade.position.set(0, -0.32, 0.42);
    armL.forearmPivot.add(blade);
  } else if (spiritId === 'panah') {
    const bowArc = new THREE.Mesh(_bowArcGeo, trimMat);
    bowArc.scale.setScalar(0.84);
    bowArc.rotation.y = Math.PI / 2;
    bowArc.position.set(0, -0.24, 0.22);
    armL.forearmPivot.add(bowArc);
  }

  // Right hand beveled weapon / aura blade
  const weaponGlow = new THREE.Mesh(
    _kerisBladeGeo,
    new THREE.MeshStandardMaterial({
      color: trimHex,
      emissive: trimHex,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.7,
    }),
  );
  weaponGlow.scale.set(spiritId === 'bayang' ? 1.05 : 0.72, spiritId === 'bayang' ? 1.1 : 0.65, 1.0);
  weaponGlow.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  weaponGlow.position.set(0, -0.32, spiritId === 'bayang' ? 0.48 : 0.32);
  armR.forearmPivot.add(weaponGlow);

  // 5. Continuous Vertex-Sculpted Human Head with Painted Anime Face Texture!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.77, 0);

  const neck = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.125, -0.02],
        [0.102, 0.08],
        [0.108, 0.16],
      ],
      12,
      6,
      0.95,
      1.05,
    ),
    skinMat,
  );
  const headMesh = new THREE.Mesh(_fighterHeadGeo, faceMat);
  headMesh.position.set(0, 0.28, 0.01);
  headMesh.castShadow = true;

  const hairCap = new THREE.Mesh(createFlowingHairGeo(0.225, spiritId), hairMat);
  hairCap.position.set(0, 0.305, -0.015);
  hairCap.rotation.x = -0.14;

  headPivot.add(neck, headMesh, hairCap);

  // Compact challenger / Benteng curved brow horns
  if (spiritId === 'benteng' || isChallenger) {
    const hornGeo = createExtrudedBladeGeo(0.26, 0.06, 0.06, 0.02);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, trimMat);
      horn.position.set(side * 0.145, 0.45, 0.1);
      horn.rotation.set(0.32, side * 0.2, -side * 0.55);
      headPivot.add(horn);
    });
  }

  let bossHalo: THREE.Mesh | undefined;
  if (isChallenger && powerScale > 1.05) {
    bossHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.032, 6, 22),
      new THREE.MeshBasicMaterial({
        color: powerScale >= 1.4 ? '#fde047' : '#ef4444',
        transparent: true,
        opacity: 0.72,
      }),
    );
    bossHalo.position.set(0, 0.68, -0.44);
    torsoPivot.add(bossHalo);
  }

  const spiritHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.024, 6, 20),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  spiritHalo.position.set(0, 0.62, -0.34);
  torsoPivot.add(spiritHalo);

  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.82, 22, 1, -0.45, Math.PI * 1.2),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  slashArc.position.set(0, 1.38, 0.25);

  torsoPivot.add(torso, cape, scarfPivot, armL.armPivot, armR.armPivot, headPivot);
  bodyPivot.add(legL.legPivot, legR.legPivot, pelvis, belt, torsoPivot, slashArc);

  return {
    group,
    bodyPivot,
    torsoPivot,
    headPivot,
    torso,
    head: headMesh,
    cape,
    capeLowerPivot,
    scarfPivot,
    legPivotL: legL.legPivot,
    legPivotR: legR.legPivot,
    shinPivotL: legL.shinPivot,
    shinPivotR: legR.shinPivot,
    armPivotL: armL.armPivot,
    armPivotR: armR.armPivot,
    forearmPivotL: armL.forearmPivot,
    forearmPivotR: armR.forearmPivot,
    weaponGlow,
    slashArc,
    bossHalo,
    spiritHalo,
  };
}

/**
 * Builds a textured, vertex-sculpted Guardian Spirit ("Roh Penjaga") whose visible
 * 3D armor pieces evolve at EVERY single upgrade level (Lv.1 -> Lv.10 Triple SSS!).
 */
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

  const standTex = getStandArmorTextures(standPrimary, standEmissive, lvl);

  // Rich brushed-metal + glowing rune-vein PBR materials (GPU-friendly MeshStandardMaterial)
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: standTex.map,
    bumpMap: standTex.bumpMap,
    bumpScale: 0.04,
    emissive: new THREE.Color(standEmissive),
    emissiveMap: standTex.emissiveMap,
    emissiveIntensity: 0.9 + lvl * 0.09,
    roughness: 0.28,
    metalness: 0.78,
    transparent: true,
    opacity: 0.96,
  });

  const heavyArmorMat = new THREE.MeshStandardMaterial({
    color: lvl >= 7 ? '#d9b54e' : standPrimary,
    roughness: 0.24,
    metalness: 0.88,
    emissive: lvl >= 7 ? '#ca8a04' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.42 : 0.24,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: lvl >= 10 ? '#fde047' : standEmissive,
    roughness: 0.18,
    metalness: 0.58,
    emissive: lvl >= 10 ? '#facc15' : standEmissive,
    emissiveIntensity: 1.2 + (lvl - 1) * 0.08,
    transparent: true,
    opacity: 0.95,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: lvl >= 7 ? '#fde047' : standEmissive,
    roughness: 0.18,
    metalness: 0.92,
    emissive: lvl >= 7 ? '#eab308' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.58 : 0.34,
  });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.88, 0);
  bodyPivot.add(torsoPivot);

  const torsoScaleX = spiritId === 'benteng' ? 1.18 : spiritId === 'bayang' ? 0.92 : 1.04;

  // Continuous vertex-sculpted Spirit torso with rune-engraved armor texture (ZERO glued spheres!)
  const chestGeo = createSculptedTorsoGeo(torsoScaleX, 0.72, 1.44, 0.34, 0.68);
  const chest = new THREE.Mesh(chestGeo, armorMat);
  torsoPivot.add(chest);

  // Flowing ethereal tail wisps below waist
  const wispPivot = new THREE.Group();
  wispPivot.position.set(0, -0.02, 0);
  const wispMain = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.015, -1.05],
        [0.2, -0.45],
        [0.32, 0.0],
      ],
      12,
      8,
      1.0,
      0.62,
    ),
    armorMat,
  );
  wispPivot.add(wispMain);
  torsoPivot.add(wispPivot);

  // Sculpted armored shoulders (base silhouette present at all levels, reinforced at Lv.3+)
  const shoulderGeo = createArmorShieldGeo(0.56 * torsoScaleX, 0.62, 0.12);
  const shoulderL = new THREE.Mesh(shoulderGeo, lvl >= 3 ? heavyArmorMat : armorMat);
  shoulderL.position.set(-0.8 * torsoScaleX, 1.18, 0);
  shoulderL.rotation.set(0, -Math.PI * 0.42, 0.45);
  const shoulderR = new THREE.Mesh(shoulderGeo, lvl >= 3 ? heavyArmorMat : armorMat);
  shoulderR.position.set(0.8 * torsoScaleX, 1.18, 0);
  shoulderR.rotation.set(0, Math.PI * 0.42, -0.45);
  torsoPivot.add(shoulderL, shoulderR);

  // Continuous sculpted Spirit head with glowing etched visor eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);
  torsoPivot.add(headPivot);

  const standNeck = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.2, 0],
        [0.165, 0.16],
        [0.175, 0.28],
      ],
      12,
      6,
    ),
    armorMat,
  );
  const head = new THREE.Mesh(_standHeadGeo, armorMat);
  head.position.set(0, 0.44, 0.01);

  const visorBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.036, 6, 18, Math.PI * 0.8),
    glowMat,
  );
  visorBand.rotation.set(Math.PI / 2, 0, Math.PI * 0.1);
  visorBand.position.set(0, 0.46, 0.08);

  const crest = new THREE.Mesh(
    createExtrudedBladeGeo(spiritId === 'bayang' ? 0.88 : 0.72, 0.18, 0.08, 0.035),
    glowMat,
  );
  crest.position.set(0, 0.92, -0.02);
  headPivot.add(standNeck, head, visorBand, crest);

  // === PROGRESSIVE SPIRIT ARMOR — NEW 3D ARMOR PIECE AT EVERY UPGRADE (Lv.2 -> Lv.10) ===

  // Lv.2: Pelindung Dada (Contoured Chest Cuirass & Glowing Core Gem)
  let coreGem: THREE.Mesh | undefined;
  if (lvl >= 2) {
    const cuirass = new THREE.Mesh(_chestCrestGeo, heavyArmorMat);
    cuirass.scale.set(torsoScaleX * 1.45, 1.25, 1.35);
    cuirass.position.set(0, 0.94, 0.36);
    torsoPivot.add(cuirass);

    coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    coreGem.scale.set(0.9, 1.28, 0.55);
    coreGem.position.set(0, 0.96, 0.48);
    torsoPivot.add(coreGem);
  }

  // Lv.3: Perisai Bahu (Twin Layered Curved Pauldron Plates + Curved Horn Crest)
  if (lvl >= 3) {
    const hornGeo = createExtrudedBladeGeo(0.62 + (lvl >= 9 ? 0.18 : 0), 0.13, 0.18, 0.035);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, goldTrimMat);
      horn.position.set(side * 0.32, 0.86, 0.06);
      horn.rotation.set(0.24, side * 0.25, -side * 0.62);
      headPivot.add(horn);

      const outerGuard = new THREE.Mesh(_shieldPlateGeo, goldTrimMat);
      outerGuard.scale.set(0.54, 0.58, 0.8);
      outerGuard.position.set(side * 0.96 * torsoScaleX, 1.3, 0.04);
      outerGuard.rotation.set(0, side * Math.PI * 0.4, -side * 0.64);
      torsoPivot.add(outerGuard);
    });
  }

  // Lv.4: Kolar & Sabuk Besi (Sculpted Gorget Collar & Armored Waist Sash Belt)
  if (lvl >= 4) {
    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 6, 18), goldTrimMat);
    gorget.rotation.x = Math.PI / 2;
    gorget.position.set(0, 1.36, 0.04);
    const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.08, 6, 18), goldTrimMat);
    waistBelt.rotation.x = Math.PI / 2;
    waistBelt.scale.set(1.06, 0.78, 1);
    waistBelt.position.set(0, -0.02, 0);
    torsoPivot.add(gorget, waistBelt);
  }

  // Lv.5: Visor Dagu & Pelindung Muka (Chiseled Battle Chin Guard)
  if (lvl >= 5) {
    const jawGuard = new THREE.Mesh(_chestCrestGeo, goldTrimMat);
    jawGuard.scale.set(0.75, 0.52, 1.1);
    jawGuard.position.set(0, 0.26, 0.29);
    headPivot.add(jawGuard);
  }

  // Lv.6: Sirip Tempur (Swept Cheek Fins & Back Stabilizer Blades)
  if (lvl >= 6) {
    const finGeo = createExtrudedBladeGeo(0.72, 0.16, 0.14, 0.03);
    [-1, 1].forEach((side) => {
      const bf = new THREE.Mesh(finGeo, heavyArmorMat);
      bf.position.set(side * 0.36, 0.64, -0.42);
      bf.rotation.set(-0.28, side * 0.3, -side * 0.45);
      torsoPivot.add(bf);
    });
  }

  // Lv.7: Sayap Roh Emas (Beveled Swept Extruded Energy Wings + Golden Helmet Crown)
  let wingPivotL: THREE.Group | undefined;
  let wingPivotR: THREE.Group | undefined;
  if (lvl >= 7 || spiritId === 'panah' || spiritId === 'bara') {
    const bladeCount = lvl >= 9 ? 3 : lvl >= 7 ? 2 : 1;
    wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.46, 1.02, -0.44);
    wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.46, 1.02, -0.44);

    for (let i = 0; i < bladeCount; i++) {
      const geo = i === 0 ? _wingBladeLargeGeo : _wingBladeMedGeo;
      const mat = i === 0 && lvl >= 7 ? goldTrimMat : glowMat;

      const bL = new THREE.Mesh(geo, mat);
      bL.position.set(-0.48 - i * 0.16, 0.36 - i * 0.32, -0.08 * i);
      bL.rotation.z = 1.06 + i * 0.32;
      wingPivotL.add(bL);

      const bR = new THREE.Mesh(geo, mat);
      bR.position.set(0.48 + i * 0.16, 0.36 - i * 0.32, -0.08 * i);
      bR.rotation.set(0, Math.PI, -(1.06 + i * 0.32));
      wingPivotR.add(bR);
    }
    torsoPivot.add(wingPivotL, wingPivotR);
  }

  if (lvl >= 7) {
    const crown = new THREE.Mesh(createExtrudedBladeGeo(0.68, 0.18, 0, 0.04), goldTrimMat);
    crown.position.set(0, 1.08, 0.08);
    headPivot.add(crown);
  }

  // Lv.8: Jubah Perang & Halo Rune (Armored Battle Mantle + Sacred Halo)
  if (lvl >= 8) {
    const mantle = new THREE.Mesh(
      createSculptedLathe(
        [
          [0.58, -1.2],
          [0.48, -0.42],
          [0.36, 0.18],
        ],
        12,
        6,
        1.1,
        0.16,
      ),
      heavyArmorMat,
    );
    mantle.position.set(0, 0.9, -0.48);
    mantle.rotation.x = 0.2;
    torsoPivot.add(mantle);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.042, 6, 24), goldTrimMat);
    halo.position.set(0, 0.46, -0.34);
    headPivot.add(halo);
  }

  // Lv.9: Aegis Diraja (Outer Celestial Halo + Layered Royal Breastplate)
  if (lvl >= 9) {
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.032, 6, 26), glowMat);
    outerHalo.position.set(0, 0.46, -0.44);
    headPivot.add(outerHalo);

    const aegisShield = new THREE.Mesh(_shieldPlateGeo, goldTrimMat);
    aegisShield.scale.set(0.72, 0.65, 1.0);
    aegisShield.position.set(0, 0.94, 0.46);
    torsoPivot.add(aegisShield);
  }

  // Lv.10 (Triple SSS): Regalia Maharaja + 6 Orbiting Armored Rune Shields
  let armorOrbitGroup: THREE.Group | undefined;
  if (lvl >= 10 || spiritId === 'bara') {
    const plateCount = lvl >= 10 ? 6 : 3;
    armorOrbitGroup = new THREE.Group();
    armorOrbitGroup.position.set(0, 0.56, 0);
    for (let i = 0; i < plateCount; i++) {
      const ang = (i / plateCount) * Math.PI * 2;
      const plate = new THREE.Mesh(
        _orbitPlateGeo,
        i % 2 === 0 && lvl >= 10 ? goldTrimMat : glowMat,
      );
      plate.position.set(Math.cos(ang) * 1.56, Math.sin(ang * 2) * 0.22, Math.sin(ang) * 1.56);
      plate.rotation.y = -ang + Math.PI / 2;
      armorOrbitGroup.add(plate);
    }
    torsoPivot.add(armorOrbitGroup);
  }

  // Sculpted Armored Stand Arms + Level-Scaled Gauntlets (Lv.5+)
  const upperArmStandGeo = createSculptedLathe(
    [
      [0.14, -0.45],
      [0.195, -0.22],
      [0.145, 0.04],
    ],
    14,
    8,
    0.96,
    1.04,
  );
  const forearmStandGeo = createSculptedLathe(
    [
      [0.115, -0.44],
      [0.17, -0.22],
      [0.145, 0.02],
    ],
    14,
    8,
    0.96,
    1.04,
  );

  const buildStandArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.88 * torsoScaleX, 1.1, 0.08);
    const upperStand = new THREE.Mesh(upperArmStandGeo, armorMat);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.44, 0);
    const forearm = new THREE.Mesh(forearmStandGeo, lvl >= 5 ? heavyArmorMat : armorMat);

    // Lv.5+: Armored beveled forearm gauntlet plates
    if (lvl >= 5) {
      const gauntlet = new THREE.Mesh(_orbitPlateGeo, goldTrimMat);
      gauntlet.scale.set(0.82, 0.72, 1.2);
      gauntlet.position.set(side * 0.14, -0.22, 0.02);
      gauntlet.rotation.y = side * Math.PI / 2;
      forearmPivot.add(gauntlet);
    }

    const hand = buildCombatFist(glowMat, lvl >= 6 ? goldTrimMat : glowMat, 1.58);
    hand.position.set(0, -0.44, 0.02);

    if (spiritId === 'bayang') {
      const blade = new THREE.Mesh(_standBladeGeo, glowMat);
      blade.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      blade.position.set(0, -0.5, 0.85);
      forearmPivot.add(blade);
    } else if (spiritId === 'benteng' && side === -1) {
      const bastionShield = new THREE.Mesh(_shieldPlateGeo, heavyArmorMat);
      bastionShield.rotation.y = -Math.PI / 2;
      bastionShield.position.set(-0.22, -0.32, 0.16);
      forearmPivot.add(bastionShield);
    } else if (spiritId === 'panah') {
      if (side === -1) {
        const bow = new THREE.Mesh(_bowArcGeo, glowMat);
        bow.scale.setScalar(1.48);
        bow.rotation.y = Math.PI / 2;
        bow.position.set(0, -0.4, 0.32);
        forearmPivot.add(bow);
      } else {
        const astralArrow = new THREE.Mesh(_standBladeGeo, glowMat);
        astralArrow.scale.set(0.45, 0.9, 1.0);
        astralArrow.rotation.x = Math.PI / 2;
        astralArrow.position.set(0, -0.44, 0.56);
        forearmPivot.add(astralArrow);
      }
    }

    forearmPivot.add(forearm, hand);
    armPivot.add(upperStand, forearmPivot);
    return { armPivot, forearmPivot };
  };

  const standArmL = buildStandArm(-1);
  const standArmR = buildStandArm(1);
  torsoPivot.add(standArmL.armPivot, standArmR.armPivot);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.56, 28),
    new THREE.MeshBasicMaterial({
      color: standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;

  const auraRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(1.74, 1.94, 28),
    new THREE.MeshBasicMaterial({
      color: lvl >= 7 ? '#fde047' : standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: lvl >= 7 ? 0.62 : 0.42,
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
    armPivotL: standArmL.armPivot,
    armPivotR: standArmR.armPivot,
    forearmPivotL: standArmL.forearmPivot,
    forearmPivotR: standArmR.forearmPivot,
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
    torsoRoll: number,
    headPitch: number,
    foreL: number,
    foreR: number,
    shinL: number,
    shinR: number,
    capeLowerPitch: number,
  ) => {
    if (rig.torsoPivot) rig.torsoPivot.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    if (rig.headPivot) rig.headPivot.rotation.set(headPitch, -torsoYaw * 0.45, -torsoRoll * 0.4);
    if (rig.forearmPivotL) rig.forearmPivotL.rotation.set(foreL, 0, 0);
    if (rig.forearmPivotR) rig.forearmPivotR.rotation.set(foreR, 0, 0);
    if (rig.shinPivotL) rig.shinPivotL.rotation.set(shinL, 0, 0);
    if (rig.shinPivotR) rig.shinPivotR.rotation.set(shinR, 0, 0);
    if (rig.capeLowerPivot) rig.capeLowerPivot.rotation.x = capeLowerPitch;
    if (rig.scarfPivot) rig.scarfPivot.rotation.x = capeLowerPitch * 0.92;
  };

  if (skillSlot > 0) {
    const pulse = Math.sin(elapsed * 16);
    rig.bodyPivot.position.y =
      skillSlot === 2 ? Math.abs(Math.sin(elapsed * 7.5)) * 0.68 : 0.08 + pulse * 0.04;
    rig.bodyPivot.rotation.x = skillSlot === 2 ? 0.22 : -0.1;
    rig.armPivotL.rotation.set(-1.45 + pulse * 0.24, 0, -0.4);
    rig.armPivotR.rotation.set(-1.75 - pulse * 0.28, 0, 0.4);
    rig.legPivotL.rotation.x = isMoving ? Math.sin(walkPhase) * 0.6 : -0.38;
    rig.legPivotR.rotation.x = isMoving ? -Math.sin(walkPhase) * 0.6 : 0.38;
    rig.cape.rotation.x = 0.62 + Math.sin(elapsed * 18) * 0.16;
    rig.weaponGlow.scale.setScalar(1.5);
    applyJoints(
      -0.16,
      Math.sin(elapsed * 6) * 0.34,
      Math.cos(elapsed * 5) * 0.08,
      -0.1,
      -0.55,
      -0.4,
      0.52,
      0.42,
      0.52 + pulse * 0.22,
    );
    return;
  }

  rig.weaponGlow.scale.setScalar(1.0);

  if (attackProgress > 0) {
    const swing =
      attackProgress < 0.18
        ? -0.32 * Math.sin((attackProgress / 0.18) * Math.PI)
        : Math.pow(Math.sin(Math.min(1, (attackProgress - 0.18) / 0.82) * Math.PI), 0.62);
    rig.bodyPivot.position.y = Math.max(0, swing) * 0.16;
    rig.bodyPivot.rotation.x = swing * 0.26;
    rig.bodyPivot.rotation.y = (0.45 - attackProgress) * 0.72;
    rig.armPivotR.rotation.set(-1.95 * swing, 0, 0.48 * swing);
    rig.armPivotL.rotation.set(0.5 * swing, 0, -0.25);
    rig.legPivotL.rotation.x = -0.45 * Math.abs(swing);
    rig.legPivotR.rotation.x = 0.48 * Math.abs(swing);
    rig.cape.rotation.x = 0.42 + Math.max(0, swing) * 0.36;
    applyJoints(
      0.24 * swing,
      -0.58 * swing,
      swing * 0.1,
      -0.14,
      -1.25,
      -0.12,
      0.58,
      0.44,
      0.5 * Math.abs(swing),
    );
    return;
  }

  rig.bodyPivot.rotation.y = 0;

  if (isMoving) {
    const stride = Math.sin(walkPhase);
    rig.legPivotL.rotation.x = stride * 0.72;
    rig.legPivotR.rotation.x = -stride * 0.72;
    rig.armPivotL.rotation.set(-stride * 0.64, 0, -0.18);
    rig.armPivotR.rotation.set(stride * 0.64, 0, 0.18);
    rig.bodyPivot.position.y = Math.abs(Math.cos(walkPhase)) * 0.11;
    rig.bodyPivot.rotation.x = 0.16;
    rig.cape.rotation.x = 0.48 + Math.sin(walkPhase * 2) * 0.12;
    applyJoints(
      0.16,
      stride * 0.26,
      Math.cos(walkPhase) * 0.06,
      -0.08,
      -1.05,
      -1.05,
      Math.max(0.15, 0.54 - Math.cos(walkPhase) * 0.4),
      Math.max(0.15, 0.54 + Math.cos(walkPhase) * 0.4),
      0.38 + stride * 0.18,
    );
  } else if (isRecalling) {
    rig.legPivotL.rotation.x = 0;
    rig.legPivotR.rotation.x = 0;
    rig.armPivotL.rotation.set(-2.3, 0, -0.4);
    rig.armPivotR.rotation.set(-2.3, 0, 0.4);
    rig.bodyPivot.position.y = 0.12 + Math.sin(elapsed * 8) * 0.08;
    rig.bodyPivot.rotation.x = 0;
    rig.cape.rotation.x = 0.25 + Math.sin(elapsed * 10) * 0.12;
    applyJoints(0, 0, 0, -0.18, -0.35, -0.35, 0.12, 0.12, 0.25);
  } else {
    const breath = Math.sin(elapsed * 4.4);
    const sway = Math.cos(elapsed * 2.2);
    rig.legPivotL.rotation.x = -0.28 + breath * 0.05;
    rig.legPivotR.rotation.x = 0.28 - breath * 0.05;
    rig.armPivotL.rotation.set(-0.82 + breath * 0.09, 0, 0.26);
    rig.armPivotR.rotation.set(-1.02 - breath * 0.09, 0, -0.26);
    rig.bodyPivot.position.y = Math.abs(breath) * 0.055;
    rig.bodyPivot.rotation.x = 0.06;
    rig.cape.rotation.x = 0.2 + breath * 0.07;
    applyJoints(
      0.09 + breath * 0.035,
      -0.26 + sway * 0.14,
      sway * 0.045,
      -0.06,
      -1.25,
      -1.35,
      0.42,
      0.36,
      0.18 + sway * 0.14,
    );
  }
}

function spiritWhip(p: number): number {
  const c = Math.max(0, Math.min(1, p));
  if (c < 0.2) return -0.34 * Math.sin((c / 0.2) * Math.PI);
  const a = (c - 0.2) / 0.8;
  return Math.pow(Math.sin(a * Math.PI), 0.48);
}

export function animateStandRig(
  stand: StandRig,
  opts: {
    elapsed: number;
    dt: number;
    skillSlot: 0 | 1 | 2 | 3;
    skillKind: SkillKind;
    actionHint?: 'idle' | 'ready' | 'brace' | 'attack' | 'rage' | 'victory' | 'team_combo';
    spiritId?: SpiritId;
    actionProgress?: number;
    attackVariant?: number;
    isAirborne?: boolean;
  },
): void {
  const {
    elapsed,
    dt,
    skillSlot,
    skillKind,
    actionHint,
    spiritId,
    actionProgress = 0,
    attackVariant = 0,
    isAirborne = false,
  } = opts;
  const v = ((attackVariant % 3) + 3) % 3;
  const isHighEnergy = skillSlot === 3 || actionHint === 'rage' || actionHint === 'team_combo';
  stand.auraRing.rotation.z += dt * (isHighEnergy ? 7.8 : actionHint === 'attack' ? 5.2 : 3.0);
  stand.auraRingOuter.rotation.z -= dt * (isHighEnergy ? 5.2 : 2.3);

  if (stand.coreGem) {
    const pulse = Math.sin(elapsed * (isHighEnergy ? 14 : 6.5));
    stand.coreGem.rotation.y += dt * (isHighEnergy ? 7.4 : 2.8);
    stand.coreGem.scale.set(0.9 + pulse * 0.14, 1.32 + pulse * 0.18, 0.56);
  }
  if (stand.wingPivotL && stand.wingPivotR) {
    const flare =
      (isHighEnergy || actionHint === 'ready' || actionHint === 'attack' ? 0.56 : 0.18) +
      Math.sin(elapsed * (isHighEnergy ? 13 : 4.2)) * (actionHint === 'attack' ? 0.28 : 0.15);
    stand.wingPivotL.rotation.y = THREE.MathUtils.damp(stand.wingPivotL.rotation.y, flare, 12, dt);
    stand.wingPivotR.rotation.y = THREE.MathUtils.damp(stand.wingPivotR.rotation.y, -flare, 12, dt);
  }
  if (stand.armorOrbitGroup) {
    stand.armorOrbitGroup.rotation.y += dt * (isHighEnergy ? 5.8 : actionHint === 'attack' ? 3.8 : 1.9);
  }
  if (stand.wispPivot) {
    stand.wispPivot.rotation.x = (isAirborne ? 0.52 : 0.26) + Math.sin(elapsed * 8.2) * 0.24;
    stand.wispPivot.rotation.z = Math.cos(elapsed * 5.6) * 0.18;
  }

  const tp = stand.torsoPivot;
  const hp = stand.headPivot;
  const fl = stand.forearmPivotL;
  const fr = stand.forearmPivotR;

  let tBodyY = 0.26;
  let tBodyPitch = 0;
  let tTpX = 0.08;
  let tTpY = -0.2;
  let tTpZ = 0;
  let tHpX = -0.04;
  let tHpY = 0.14;
  let tArmLX = -0.55;
  let tArmLY = 0;
  let tArmLZ = 0.3;
  let tArmRX = -0.65;
  let tArmRY = 0;
  let tArmRZ = -0.3;
  let tFlX = -0.95;
  let tFrX = -0.95;
  let dampRate = 13;

  if (actionHint === 'team_combo') {
    // Alternating whirlwind barrage with wide shoulder whip & soaring bob
    const cycle = (elapsed * 7.5) % 3;
    const snap = Math.sin(elapsed * 32);
    const oppSnap = Math.sin(elapsed * 32 + Math.PI);
    tBodyY = 0.24 + Math.sin(elapsed * 10) * 0.2;
    tBodyPitch = 0.22 + (cycle > 1.5 ? 0.18 : -0.1);
    tTpX = 0.36;
    tTpY = snap * 0.55;
    tTpZ = Math.cos(elapsed * 14) * 0.16;
    tHpX = -0.22;
    tHpY = -snap * 0.28;
    tArmLX = -1.78 + snap * 0.92;
    tArmLY = snap * 0.25;
    tArmLZ = 0.35 + (cycle > 2 ? 0.4 : 0);
    tArmRX = -1.78 + oppSnap * 0.92;
    tArmRY = oppSnap * 0.25;
    tArmRZ = -0.35 - (cycle > 2 ? 0.4 : 0);
    tFlX = -0.18 + Math.max(0, -snap) * 0.85;
    tFrX = -0.18 + Math.max(0, -oppSnap) * 0.85;
    dampRate = 24;
  } else if (actionHint === 'ready') {
    // Coiled heroic anticipation stance before unleashing skill!
    const pulse = Math.sin(elapsed * 14);
    tBodyY = 0.34 + pulse * 0.11;
    tBodyPitch = -0.12;
    tTpX = -0.28;
    tTpY = v === 1 ? 0.56 : -0.56;
    tTpZ = v === 1 ? -0.12 : 0.12;
    tHpX = 0.18;
    tHpY = v === 1 ? -0.32 : 0.32;
    tArmLX = -1.48;
    tArmLZ = 0.92;
    tArmRX = -1.85;
    tArmRZ = -0.88;
    tFlX = -0.68;
    tFrX = -0.95;
    dampRate = 15;
  } else if (actionHint === 'brace') {
    tBodyY = 0.04;
    tBodyPitch = 0.1;
    tTpX = 0.24;
    tTpY = -0.34;
    tTpZ = -0.08;
    tHpX = -0.18;
    tHpY = 0.22;
    tArmLX = -1.58;
    tArmLZ = -0.52;
    tArmRX = -1.68;
    tArmRZ = 0.52;
    tFlX = -1.65;
    tFrX = -1.65;
    dampRate = 18;
  } else if (skillSlot === 3 || actionHint === 'rage') {
    // Multi-phase Ultimate Rage choreography: ascend -> spiral strike -> explosive cross release!
    const p = Math.max(0, Math.min(1, actionProgress || ((elapsed * 0.9) % 1)));
    if (p < 0.28) {
      const k = p / 0.28;
      tBodyY = 0.25 + k * 0.58;
      tBodyPitch = -0.28 * k;
      tTpX = -0.38 * k;
      tTpY = -0.55 * k;
      tArmLX = -2.45 * k - 0.3;
      tArmLZ = 1.05 * k;
      tArmRX = -2.45 * k - 0.3;
      tArmRZ = -1.05 * k;
      tFlX = -0.55;
      tFrX = -0.55;
    } else if (p < 0.72) {
      const local = (p - 0.28) / 0.44;
      const whip = spiritWhip(local);
      tBodyY = 0.82 - local * 0.65;
      tBodyPitch = 0.38 * whip;
      tTpX = 0.46 * whip;
      tTpY = (v === 1 ? -1 : 1) * (Math.sin(local * Math.PI * 2.2) * 0.78);
      tTpZ = Math.sin(local * Math.PI * 2) * 0.2;
      tArmLX = -1.85 - Math.sin(local * Math.PI * 6) * 0.65;
      tArmRX = -1.85 + Math.sin(local * Math.PI * 6) * 0.65;
      tArmLZ = 0.25 + (1 - whip) * 0.5;
      tArmRZ = -0.25 - (1 - whip) * 0.5;
      tFlX = -0.15;
      tFrX = -0.15;
    } else {
      const k = (p - 0.72) / 0.28;
      tBodyY = 0.34 - k * 0.08;
      tBodyPitch = 0.16 * (1 - k);
      tTpX = -0.22 * (1 - k);
      tTpY = 0.42 * (1 - k);
      tArmLX = -2.15 + k * 0.65;
      tArmLZ = 0.92 - k * 0.3;
      tArmRX = -2.15 + k * 0.65;
      tArmRZ = -0.92 + k * 0.3;
      tFlX = -0.28;
      tFrX = -0.28;
    }
    dampRate = 22;
  } else if (skillKind === 'rush' && (skillSlot > 0 || actionHint === 'attack')) {
    const p = actionProgress > 0 ? actionProgress : (elapsed * 2.2) % 1;
    if (spiritId === 'bayang') {
      // Sweeping Assassin Twin-Scythe X-Slash!
      const whip = spiritWhip(p);
      tBodyY = 0.18 + Math.sin(p * Math.PI) * 0.35;
      tBodyPitch = 0.28 * whip;
      tTpX = 0.32 * whip;
      tTpY = (v === 1 ? -1 : 1) * (1.05 * whip - 0.35);
      tTpZ = 0.22 * whip;
      tArmLX = -1.7 + 0.95 * whip;
      tArmLY = 0.85 * whip;
      tArmLZ = 0.82 * (1 - whip * 0.5);
      tArmRX = -1.25 - 0.9 * whip;
      tArmRY = -0.85 * whip;
      tArmRZ = -0.88 * (1 - whip * 0.5);
      tFlX = -0.22;
      tFrX = -0.28;
    } else if (spiritId === 'bara') {
      // Solar Spiral Twin-Palm Burst
      const whip = spiritWhip(p);
      tBodyY = 0.42 + Math.sin(p * Math.PI) * 0.38;
      tBodyPitch = -0.18 + 0.36 * whip;
      tTpX = 0.26 * whip;
      tTpY = Math.sin(p * Math.PI * 2) * 0.62;
      tArmLX = -1.95 * whip - 0.3;
      tArmLZ = 0.72 * (1 - whip) + 0.15;
      tArmRX = -1.95 * whip - 0.3;
      tArmRZ = -0.72 * (1 - whip) - 0.15;
      tFlX = -0.14;
      tFrX = -0.14;
    } else {
      // Explosive Guruh/Melee Dynamic Jab-Cross-Uppercut Barrage!
      const f1 = Math.sin(elapsed * 30 + v * 1.4);
      const f2 = Math.sin(elapsed * 30 + Math.PI + v * 1.4);
      const upperWave = Math.sin(elapsed * 10);
      tBodyY = 0.18 + Math.max(0, upperWave) * 0.26;
      tBodyPitch = 0.2 + upperWave * 0.12;
      tTpX = 0.32;
      tTpY = f1 * 0.48;
      tTpZ = f2 * 0.12;
      tHpX = -0.16;
      tHpY = -f1 * 0.24;
      tArmLX = (v === 2 ? -2.25 : -1.52) + f1 * 0.85;
      tArmLY = f1 * 0.22;
      tArmLZ = 0.18 + Math.max(0, f2) * 0.28;
      tArmRX = (v === 2 ? -2.25 : -1.52) + f2 * 0.85;
      tArmRY = f2 * 0.22;
      tArmRZ = -0.18 - Math.max(0, f1) * 0.28;
      tFlX = -0.22 + Math.max(0, -f1) * 0.92;
      tFrX = -0.22 + Math.max(0, -f2) * 0.92;
    }
    dampRate = 24;
  } else if (skillKind === 'dash_slam' || skillSlot === 2) {
    // Titanic Overhead Arc -> Ground-Shattering Double-Fist Smash or Rising Dragon!
    const p = actionProgress > 0 ? actionProgress : (elapsed * 1.6) % 1;
    const isRising = isAirborne || v === 1;
    if (isRising) {
      const whip = spiritWhip(p);
      tBodyY = 0.18 + whip * 0.72;
      tBodyPitch = -0.22 + whip * 0.35;
      tTpX = -0.34 * whip;
      tTpY = (v === 2 ? -0.68 : 0.68) * whip;
      tArmRX = -2.85 * whip - 0.2;
      tArmRZ = -0.22;
      tArmLX = 0.35;
      tArmLZ = 0.68;
      tFlX = -1.15;
      tFrX = -0.12;
    } else {
      const arc = p < 0.36 ? p / 0.36 : 1 - (p - 0.36) / 0.64;
      tBodyY = 0.1 + arc * 0.68;
      tBodyPitch = -0.32 * arc + (p >= 0.36 ? 0.56 : 0);
      tTpX = -0.38 * arc + (p >= 0.36 ? 0.52 : 0);
      tTpY = spiritId === 'benteng' ? 0 : Math.sin(p * Math.PI) * 0.34;
      tArmLX = -2.55 * arc + (p >= 0.36 ? -0.82 : 0);
      tArmLZ = 0.35 + (1 - arc) * 0.2;
      tArmRX = -2.55 * arc + (p >= 0.36 ? -0.82 : 0);
      tArmRZ = -0.35 - (1 - arc) * 0.2;
      tFlX = p < 0.36 ? -0.9 : -0.14;
      tFrX = p < 0.36 ? -0.9 : -0.14;
    }
    dampRate = 22;
  } else if (skillKind === 'snipe_beam' || skillKind === 'projectile') {
    const p = actionProgress > 0 ? actionProgress : (elapsed * 1.4) % 1;
    const draw = p < 0.4 ? p / 0.4 : 1 - (p - 0.4) * 0.4;
    tBodyY = 0.32 + Math.sin(elapsed * 5.2) * 0.14;
    tBodyPitch = -0.12 + (p > 0.45 ? 0.22 : 0);
    tTpX = 0.14;
    tTpY = -0.78 * draw + (p > 0.45 ? 0.28 : 0);
    tHpX = -0.05;
    tHpY = 0.48 * draw;
    tArmLX = -1.62;
    tArmLY = 0.36;
    tArmLZ = 0.12;
    tArmRX = -1.32 - (p > 0.45 ? 0.52 : 0);
    tArmRY = -0.62 * draw;
    tArmRZ = -0.28;
    tFlX = -0.1;
    tFrX = p < 0.4 ? -1.48 : -0.15;
    dampRate = 18;
  } else if (actionHint === 'victory') {
    const swell = Math.sin(elapsed * 4.5);
    tBodyY = 0.4 + swell * 0.18;
    tTpX = -0.22;
    tTpY = Math.sin(elapsed * 2.8) * 0.32;
    tHpX = -0.16;
    tHpY = -tTpY * 0.5;
    tArmLX = -2.25;
    tArmLZ = 0.85;
    tArmRX = -1.25;
    tArmRZ = -0.58;
    tFlX = -0.25;
    tFrX = -1.15;
    dampRate = 11;
  } else {
    // Organic hovering martial breath & floating micro-sway
    const hover = Math.sin(elapsed * 4.1);
    const sway = Math.cos(elapsed * 2.6);
    tBodyY = 0.26 + hover * 0.18;
    tBodyPitch = 0.08 + sway * 0.05;
    tTpX = 0.1 + hover * 0.05;
    tTpY = -0.24 + sway * 0.18;
    tTpZ = sway * 0.07;
    tHpX = -0.06;
    tHpY = 0.18 - sway * 0.1;
    tArmLX = -0.62 + hover * 0.18;
    tArmLZ = 0.36 + sway * 0.06;
    tArmRX = -0.78 - hover * 0.18;
    tArmRZ = -0.36 - sway * 0.06;
    tFlX = -1.02 + sway * 0.12;
    tFrX = -1.02 - sway * 0.12;
    dampRate = 11;
  }

  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  stand.bodyPivot.position.y = THREE.MathUtils.damp(stand.bodyPivot.position.y, tBodyY, dampRate * 0.82, safeDt);
  stand.bodyPivot.rotation.x = THREE.MathUtils.damp(stand.bodyPivot.rotation.x, tBodyPitch, dampRate * 0.78, safeDt);
  if (tp) {
    tp.rotation.x = THREE.MathUtils.damp(tp.rotation.x, tTpX, dampRate, safeDt);
    tp.rotation.y = THREE.MathUtils.damp(tp.rotation.y, tTpY, dampRate, safeDt);
    tp.rotation.z = THREE.MathUtils.damp(tp.rotation.z, tTpZ, dampRate, safeDt);
  }
  if (hp) {
    hp.rotation.x = THREE.MathUtils.damp(hp.rotation.x, tHpX, dampRate * 0.8, safeDt);
    hp.rotation.y = THREE.MathUtils.damp(hp.rotation.y, tHpY, dampRate * 0.8, safeDt);
  }
  stand.armPivotL.rotation.x = THREE.MathUtils.damp(stand.armPivotL.rotation.x, tArmLX, dampRate, safeDt);
  stand.armPivotL.rotation.y = THREE.MathUtils.damp(stand.armPivotL.rotation.y, tArmLY, dampRate, safeDt);
  stand.armPivotL.rotation.z = THREE.MathUtils.damp(stand.armPivotL.rotation.z, tArmLZ, dampRate, safeDt);
  stand.armPivotR.rotation.x = THREE.MathUtils.damp(stand.armPivotR.rotation.x, tArmRX, dampRate, safeDt);
  stand.armPivotR.rotation.y = THREE.MathUtils.damp(stand.armPivotR.rotation.y, tArmRY, dampRate, safeDt);
  stand.armPivotR.rotation.z = THREE.MathUtils.damp(stand.armPivotR.rotation.z, tArmRZ, dampRate, safeDt);
  if (fl) fl.rotation.x = THREE.MathUtils.damp(fl.rotation.x, tFlX, dampRate * 0.88, safeDt);
  if (fr) fr.rotation.x = THREE.MathUtils.damp(fr.rotation.x, tFrX, dampRate * 0.88, safeDt);
}
