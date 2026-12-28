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

/** Shared cached geometries so disposal never frees reusable buffers across fighters & 5v5 teams */
function markShared<T extends THREE.BufferGeometry>(g: T): T {
  g.userData.shared = true;
  return g;
}

/** Swept beveled ExtrudeGeometry blade / horn / feather / lightning spike */
function createExtrudedBladeGeo(
  length: number,
  width: number,
  curveOffset: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width * 0.92, length * 0.34, curveOffset, length);
  s.quadraticCurveTo(-width * 0.32, length * 0.56, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: depth * 0.38,
    bevelSegments: 2,
    curveSegments: 8,
  });
  g.center();
  return g;
}

/** Sharp polygonal faceted armor shield / tasset / wing plate */
function createArmorPlateGeo(
  topW: number,
  midW: number,
  botW: number,
  h: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, h * 0.54);
  s.lineTo(topW * 0.5, h * 0.36);
  s.lineTo(midW * 0.5, -h * 0.08);
  s.lineTo(botW * 0.5, -h * 0.44);
  s.lineTo(0, -h * 0.54);
  s.lineTo(-botW * 0.5, -h * 0.44);
  s.lineTo(-midW * 0.5, -h * 0.08);
  s.lineTo(-topW * 0.5, h * 0.36);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.42,
    bevelSize: depth * 0.3,
    bevelSegments: 1,
  });
  g.center();
  return g;
}

/** Sharp lightning bolt extruded silhouette (used on Guruh fighter & Raijin spirit) */
function createLightningBoltGeo(height: number, width: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(width * 0.15, height * 0.5);
  s.lineTo(-width * 0.45, height * 0.04);
  s.lineTo(width * 0.05, height * 0.04);
  s.lineTo(-width * 0.25, -height * 0.5);
  s.lineTo(width * 0.48, -height * 0.04);
  s.lineTo(-width * 0.04, -height * 0.04);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: depth * 0.25,
    bevelSegments: 1,
  });
  g.center();
  return g;
}

/** Curved Crescent Scythe Blade for Bayang Shadow Reaper */
function createScytheBladeGeo(span: number, thickness: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(span * 0.52, span * 0.38, span, -span * 0.22);
  s.quadraticCurveTo(span * 0.54, span * 0.06, 0.06, -span * 0.12);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: thickness * 0.32,
    bevelSegments: 1,
  });
  g.center();
  return g;
}

/** Faceted Dragon Wing Membrane for Bara Wyvern Spirit */
function createDragonWingGeo(span: number, drop: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(span * 0.42, drop * 0.42);
  s.lineTo(span * 0.96, drop * 0.26);
  s.lineTo(span * 0.72, -drop * 0.16);
  s.lineTo(span * 0.88, -drop * 0.46);
  s.lineTo(span * 0.42, -drop * 0.28);
  s.lineTo(span * 0.36, -drop * 0.62);
  s.lineTo(0, -drop * 0.22);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: depth * 0.25,
    bevelSegments: 1,
  });
  return g;
}

/** Faceted Chiseled Greatbow Limb for Panah Archer & Garuda Spirit */
function createGreatbowGeo(radius: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, radius);
  s.lineTo(radius * 0.22, radius * 0.62);
  s.lineTo(radius * 0.34, 0);
  s.lineTo(radius * 0.22, -radius * 0.62);
  s.lineTo(0, -radius);
  s.lineTo(-radius * 0.08, -radius * 0.92);
  s.lineTo(radius * 0.1, -radius * 0.56);
  s.lineTo(radius * 0.2, 0);
  s.lineTo(radius * 0.1, radius * 0.56);
  s.lineTo(-radius * 0.08, radius * 0.92);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.38,
    bevelSize: depth * 0.26,
    bevelSegments: 1,
  });
  g.center();
  return g;
}

/** Faceted V-taper angular anatomical torso tailored per archetype (NOT a round balloon tube!) */
function createFacetedTorsoGeo(
  spiritId: SpiritId,
  height: number,
  radialSegs: number,
  scaleX: number,
  scaleZ: number,
): THREE.BufferGeometry {
  const shapeProfile: Record<SpiritId, Array<[number, number]>> = {
    // Lean athletic V-taper martial artist
    guruh: [
      [0.21, 0],
      [0.22, height * 0.24],
      [0.31, height * 0.52],
      [0.37, height * 0.78],
      [0.34, height * 0.92],
      [0.16, height],
    ],
    // Sleek razor-thin ninja silhouette
    bayang: [
      [0.18, 0],
      [0.19, height * 0.26],
      [0.25, height * 0.56],
      [0.31, height * 0.8],
      [0.29, height * 0.94],
      [0.14, height],
    ],
    // Broad regal volcanic warlord
    bara: [
      [0.22, 0],
      [0.26, height * 0.22],
      [0.35, height * 0.54],
      [0.42, height * 0.78],
      [0.37, height * 0.94],
      [0.19, height],
    ],
    // Massive hexagonal fortress juggernaut
    benteng: [
      [0.28, 0],
      [0.33, height * 0.24],
      [0.42, height * 0.54],
      [0.48, height * 0.8],
      [0.44, height * 0.95],
      [0.24, height],
    ],
    // Tall graceful tapered archer silhouette
    panah: [
      [0.19, 0],
      [0.18, height * 0.28],
      [0.26, height * 0.56],
      [0.33, height * 0.79],
      [0.3, height * 0.93],
      [0.14, height],
    ],
  };

  const pts = shapeProfile[spiritId].map(([r, y]) => new THREE.Vector2(r, y));
  // Lower segment count (8–10) + sculpted ridges gives crisp hard-surface superhero planes instead of mushy round tubes!
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.scale(scaleX, 1, scaleZ);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const yn = y / Math.max(0.01, height);

    // Chiseled chest ridge & angular back keel
    if (z > 0.05 && yn > 0.45 && yn < 0.88) {
      const chestBulge = Math.sin(((yn - 0.45) / 0.43) * Math.PI);
      const centerRidge = Math.max(0, 1 - Math.abs(x) / 0.24);
      z += chestBulge * (0.045 + centerRidge * 0.04) * scaleZ;
    } else if (z < -0.05 && yn > 0.5 && yn < 0.9) {
      const keel = Math.max(0, 1 - Math.abs(x) / 0.2);
      z -= keel * 0.04 * scaleZ;
    }

    // Sharpen waist taper
    if (yn > 0.14 && yn < 0.34) {
      const t = Math.sin(((yn - 0.14) / 0.2) * Math.PI);
      x *= 1 - t * 0.1;
      z *= 1 - t * 0.08;
    }

    pos.setXYZ(i, x, y, z);
    const angle = Math.atan2(x, z);
    uv.setX(i, 0.5 + angle / (Math.PI * 2));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Chiseled angular limb segment (hexagonal/octagonal tapered muscle or greave — zero balloon capsules!) */
function createFacetedLimbGeo(
  topR: number,
  midR: number,
  botR: number,
  length: number,
  segs = 8,
  scaleX = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(Math.max(0.004, botR), -length),
      new THREE.Vector2(midR, -length * 0.42),
      new THREE.Vector2(topR, 0.02),
    ],
    segs,
  );
  geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

/** Chiseled angular fighter head (NOT a round sphere!) with sharp jawline, nose bridge, and crisp front UVs */
function createChiseledHeadGeo(radius: number, spiritId: SpiritId): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  const jawSharp = spiritId === 'bayang' || spiritId === 'panah' ? 0.42 : spiritId === 'benteng' ? 0.24 : 0.36;
  const widthScale = spiritId === 'benteng' ? 0.94 : spiritId === 'bayang' || spiritId === 'panah' ? 0.8 : 0.86;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yn = y / radius;
    const zn = z / radius;
    const xn = x / radius;

    x *= widthScale;
    y *= 1.1;
    z *= 0.98;

    // Sharp V-jaw / chin taper
    if (yn < 0.1) {
      const jawT = Math.min(1, (0.1 - yn) / 1.1);
      x *= 1 - jawT * jawSharp;
      if (zn > 0) {
        z += Math.pow(jawT, 1.4) * (1 - Math.abs(xn)) * radius * 0.18;
      } else {
        z *= 1 - jawT * 0.35;
      }
    }
    // Slight angular brow shelf & sculpted nose ridge
    if (zn > 0.25) {
      const brow = Math.exp(-Math.pow((yn - 0.22) / 0.1, 2));
      z += brow * radius * 0.12;
      const nose = Math.exp(-Math.pow((yn + 0.08) / 0.22, 2)) * Math.exp(-Math.pow(xn / 0.16, 2));
      z += nose * radius * 0.22;
    }

    pos.setXYZ(i, x, y, z);
    const angle = Math.atan2(x, Math.max(0.0001, z));
    uv.setXY(
      i,
      THREE.MathUtils.clamp(0.5 + (angle / Math.PI) * 0.85, 0.02, 0.98),
      THREE.MathUtils.clamp(0.5 + yn * 0.48, 0.02, 0.98),
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/** Elongated faceted Dragon Head for Bara Volcanic Wyvern Spirit */
function createDragonHeadGeo(scale = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.34 * scale, 0.24 * scale);
  s.lineTo(0.46 * scale, 0.16 * scale);
  s.lineTo(0.84 * scale, -0.02 * scale); // Snout tip
  s.lineTo(0.48 * scale, -0.18 * scale);
  s.lineTo(-0.28 * scale, -0.22 * scale);
  s.lineTo(-0.44 * scale, 0.04 * scale);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.46 * scale,
    bevelEnabled: true,
    bevelThickness: 0.08 * scale,
    bevelSize: 0.05 * scale,
    bevelSegments: 2,
  });
  g.center();
  // Rotate so snout faces +Z (front)
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// Shared cached geometries
const _shieldPlateGeo = markShared(createArmorPlateGeo(0.76, 0.9, 0.62, 1.18, 0.08));
const _bastionPauldronGeo = markShared(createArmorPlateGeo(0.68, 0.78, 0.48, 0.66, 0.14));
const _chestCrestGeo = markShared(createArmorPlateGeo(0.46, 0.56, 0.3, 0.52, 0.06));
const _tassetPlateGeo = markShared(createArmorPlateGeo(0.24, 0.32, 0.18, 0.46, 0.035));
const _orbitPlateGeo = markShared(createArmorPlateGeo(0.24, 0.32, 0.16, 0.62, 0.04));
const _wingBladeLargeGeo = markShared(createExtrudedBladeGeo(1.88, 0.34, 0.44, 0.042));
const _wingBladeMedGeo = markShared(createExtrudedBladeGeo(1.42, 0.28, 0.34, 0.036));
const _kerisBladeGeo = markShared(createExtrudedBladeGeo(0.84, 0.11, 0.14, 0.025));
const _standBladeGeo = markShared(createExtrudedBladeGeo(1.44, 0.2, 0.24, 0.04));
const _lightningBoltGeo = markShared(createLightningBoltGeo(0.88, 0.38, 0.045));
const _scytheBladeGeo = markShared(createScytheBladeGeo(1.65, 0.05));
const _dragonWingGeo = markShared(createDragonWingGeo(1.85, 1.45, 0.042));
const _greatbowGeo = markShared(createGreatbowGeo(0.72, 0.048));
const _dragonHeadGeo = markShared(createDragonHeadGeo(1.0));
const _spikeLockGeo = markShared(createExtrudedBladeGeo(0.36, 0.11, 0.09, 0.035));

const _fighterHeadGeoCache = new Map<SpiritId, THREE.BufferGeometry>();
const _standHeadGeoCache = new Map<SpiritId, THREE.BufferGeometry>();
const _hoodGeo = markShared(createArmorPlateGeo(0.32, 0.44, 0.34, 0.38, 0.34));
const _maskGeo = markShared(createArmorPlateGeo(0.28, 0.3, 0.16, 0.18, 0.08));
const _crownPlateGeo = markShared(createArmorPlateGeo(0.42, 0.38, 0.3, 0.18, 0.07));
const _reaperFaceGeo = markShared(createArmorPlateGeo(0.32, 0.36, 0.12, 0.46, 0.08));

function getFighterHeadGeo(spiritId: SpiritId): THREE.BufferGeometry {
  let g = _fighterHeadGeoCache.get(spiritId);
  if (!g) {
    g = markShared(createChiseledHeadGeo(0.22, spiritId));
    _fighterHeadGeoCache.set(spiritId, g);
  }
  return g;
}

function getStandHeadGeo(spiritId: SpiritId): THREE.BufferGeometry {
  let g = _standHeadGeoCache.get(spiritId);
  if (!g) {
    g = markShared(createChiseledHeadGeo(spiritId === 'guruh' ? 0.34 : 0.32, spiritId));
    _standHeadGeoCache.set(spiritId, g);
  }
  return g;
}

/** Faceted armored gauntlet fist (angular knuckles, zero round ball!) */
function buildAngularGauntletFist(mat: THREE.Material, cuffMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), mat);
  core.position.set(0, -0.055, 0.01);
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.045, 0.07), cuffMat);
  knuckle.position.set(0, -0.095, 0.05);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.07, 6), cuffMat);
  cuff.position.set(0, 0.015, 0);
  g.add(core, knuckle, cuff);
  return g;
}

/** Angular armored combat boot with chiseled toe guard */
function buildAngularCombatBoot(bootMat: THREE.Material, soleMat: THREE.Material, trimMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.28), bootMat);
  upper.position.set(0, -0.03, 0.068);
  const toe = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.14, 4), trimMat);
  toe.rotation.x = Math.PI / 2;
  toe.rotation.z = Math.PI / 4;
  toe.position.set(0, -0.035, 0.24);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.042, 0.34), soleMat);
  sole.position.set(0, -0.082, 0.082);
  g.add(upper, toe, sole);
  return g;
}

/** Build distinct headgear/hair per fighter archetype so every character silhouette reads instantly */
function buildFighterHeadgear(
  spiritId: SpiritId,
  hairMat: THREE.Material,
  trimMat: THREE.Material,
  glowMat: THREE.Material,
  isChallenger: boolean,
): THREE.Group {
  const g = new THREE.Group();

  if (spiritId === 'guruh') {
    // Swept jagged lightning-spike warrior mane + glowing brow band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.055, 8), trimMat);
    band.position.set(0, 0.37, 0.01);
    band.scale.set(0.92, 1, 1.02);
    g.add(band);
    const spikes: Array<[number, number, number, number, number, number, number]> = [
      [0, 0.56, -0.05, -0.5, 0, 0, 1.25],
      [-0.12, 0.52, -0.06, -0.58, -0.35, 0.42, 1.08],
      [0.12, 0.52, -0.06, -0.58, 0.35, -0.42, 1.08],
      [-0.18, 0.44, -0.09, -0.7, -0.45, 0.72, 0.94],
      [0.18, 0.44, -0.09, -0.7, 0.45, -0.72, 0.94],
      [0, 0.45, -0.2, -1.05, 0, 0, 1.2],
    ];
    spikes.forEach(([px, py, pz, rx, ry, rz, sc]) => {
      const m = new THREE.Mesh(_spikeLockGeo, hairMat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.scale.setScalar(sc);
      g.add(m);
    });
  } else if (spiritId === 'bayang') {
    // Sharp angular shinobi hood + fox-blade ear fins + glowing half-mask
    const hood = new THREE.Mesh(_hoodGeo, hairMat);
    hood.position.set(0, 0.34, -0.04);
    g.add(hood);
    const mask = new THREE.Mesh(_maskGeo, trimMat);
    mask.position.set(0, 0.19, 0.21);
    g.add(mask);
    [-1, 1].forEach((side) => {
      const earFin = new THREE.Mesh(_spikeLockGeo, trimMat);
      earFin.position.set(side * 0.19, 0.52, -0.02);
      earFin.rotation.set(-0.32, side * 0.25, -side * 0.48);
      earFin.scale.set(0.95, 1.25, 0.9);
      g.add(earFin);
    });
  } else if (spiritId === 'bara') {
    // Regal volcanic warlord crown + flared swept flame-mane
    const crownPlate = new THREE.Mesh(_crownPlateGeo, trimMat);
    crownPlate.position.set(0, 0.42, 0.16);
    crownPlate.rotation.x = -0.22;
    g.add(crownPlate);
    const centerCrest = new THREE.Mesh(_spikeLockGeo, glowMat);
    centerCrest.position.set(0, 0.61, 0.14);
    centerCrest.scale.set(1.2, 1.35, 1.0);
    g.add(centerCrest);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(_kerisBladeGeo, trimMat);
      horn.scale.set(0.46, 0.48, 0.72);
      horn.position.set(side * 0.22, 0.56, 0.1);
      horn.rotation.set(-0.18, side * 0.32, -side * 0.62);
      g.add(horn);

      const mane = new THREE.Mesh(_spikeLockGeo, hairMat);
      mane.position.set(side * 0.16, 0.38, -0.18);
      mane.rotation.set(-1.15, side * 0.3, -side * 0.35);
      mane.scale.set(1.25, 1.45, 1.0);
      g.add(mane);
    });
  } else if (spiritId === 'benteng') {
    // Heavy angular knight great-helm with glowing T-visor slit + fortress battlement crest
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.42, 6), trimMat);
    helm.position.set(0, 0.31, 0.02);
    helm.scale.set(0.95, 1, 1.08);
    g.add(helm);
    const visorH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.08), glowMat);
    visorH.position.set(0, 0.32, 0.24);
    const visorV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.08), glowMat);
    visorV.position.set(0, 0.25, 0.24);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.48), glowMat);
    crest.position.set(0, 0.55, -0.02);
    g.add(visorH, visorV, crest);
  } else {
    // Panah: sleek winged valkyrie circlet + long high-swept archer ponytail plume
    const circlet = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.05, 6), trimMat);
    circlet.position.set(0, 0.39, 0.01);
    g.add(circlet);
    [-1, 1].forEach((side) => {
      const wingFin = new THREE.Mesh(_spikeLockGeo, glowMat);
      wingFin.position.set(side * 0.22, 0.44, -0.04);
      wingFin.rotation.set(-0.48, side * 0.5, -side * 0.72);
      wingFin.scale.set(0.85, 1.15, 0.7);
      g.add(wingFin);
    });
    const plume = new THREE.Mesh(createExtrudedBladeGeo(0.76, 0.18, 0.18, 0.032), hairMat);
    plume.position.set(0, 0.34, -0.34);
    plume.rotation.x = -0.85;
    g.add(plume);
  }

  // Extra jagged challenger crown horns
  if (isChallenger && spiritId !== 'benteng' && spiritId !== 'bara') {
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(_spikeLockGeo, trimMat);
      horn.scale.set(0.55, 0.72, 0.7);
      horn.position.set(side * 0.17, 0.52, 0.12);
      horn.rotation.set(0.28, side * 0.18, -side * 0.56);
      g.add(horn);
    });
  }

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

  const suitTex = getFighterSuitTextures(primaryHex, trimHex, isChallenger);
  const faceTex = getHumanFaceTexture(isChallenger, spiritId, powerScale);
  const hairHex = team === 'blue' ? '#142033' : '#2d0b18';
  const hairTex = getHairTexture(hairHex);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: suitTex.map,
    bumpMap: suitTex.bumpMap,
    bumpScale: 0.034,
    roughness: 0.64,
    metalness: spiritId === 'benteng' ? 0.58 : 0.18,
  });
  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: '#11141e',
    roughness: 0.78,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.22,
    metalness: 0.86,
    emissive: trimHex,
    emissiveIntensity: 0.26,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.16,
    metalness: 0.45,
    emissive: trimHex,
    emissiveIntensity: 1.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isChallenger && powerScale >= 1.35 ? '#c48f74' : '#e6b797',
    roughness: 0.52,
    metalness: 0.03,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: faceTex,
    roughness: 0.5,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: hairTex,
    roughness: 0.42,
    metalness: 0.2,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#08090d',
    roughness: 0.92,
    metalness: 0.08,
  });

  // Distinct silhouette body proportions per archetype
  const buildX =
    spiritId === 'benteng' ? 1.24 : spiritId === 'bara' ? 1.12 : spiritId === 'guruh' ? 1.04 : spiritId === 'panah' ? 0.92 : 0.9;
  const buildZ = spiritId === 'benteng' ? 1.18 : 1.0;
  const shoulderSpan = (spiritId === 'benteng' ? 0.48 : spiritId === 'bara' ? 0.43 : spiritId === 'bayang' ? 0.34 : 0.38);

  // 1. Sculpted Faceted Legs (exact kinematic lengths: hipY=0.94, thigh=0.43, shinBoot=0.51)
  const thighGeo = createFacetedLimbGeo(0.148 * buildX, 0.16 * buildX, 0.098 * buildX, 0.44, 7, 0.94, 1.06);
  const shinGeo = createFacetedLimbGeo(0.098 * buildX, 0.125 * buildX, 0.072 * buildX, 0.43, 7, 0.94, 1.12);

  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.17 * Math.max(0.96, buildX * 0.92), 0.94, 0);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.castShadow = true;

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.43, 0);
    const shin = new THREE.Mesh(shinGeo, spiritId === 'benteng' ? trimMat : darkUnderMat);
    shin.castShadow = true;

    // Sharp beveled knee guard
    const knee = new THREE.Mesh(createArmorPlateGeo(0.12, 0.14, 0.08, 0.16, 0.045), trimMat);
    knee.position.set(0, -0.02, 0.11 * buildZ);

    const boot = buildAngularCombatBoot(bodyMat, soleMat, trimMat, spiritId === 'benteng' ? 1.12 : 1.0);
    boot.position.set(0, -0.41, 0);
    shinPivot.add(shin, knee, boot);
    legPivot.add(thigh, shinPivot);
    return { legPivot, shinPivot };
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // 2. Angular Armored Pelvis & Layered Tasset Waist Flaps
  const pelvis = new THREE.Mesh(
    createFacetedLimbGeo(0.28 * buildX, 0.29 * buildX, 0.22 * buildX, 0.22, 6, 1.04, 0.78),
    darkUnderMat,
  );
  pelvis.position.set(0, 1.04, 0);

  const beltBuckle = new THREE.Mesh(createArmorPlateGeo(0.24, 0.26, 0.14, 0.14, 0.05), trimMat);
  beltBuckle.position.set(0, 1.0, 0.21 * buildZ);

  [-1, 1].forEach((side) => {
    const tasset = new THREE.Mesh(
      _tassetPlateGeo,
      spiritId === 'benteng' || spiritId === 'bara' ? trimMat : bodyMat,
    );
    tasset.scale.set(
      spiritId === 'benteng' ? 1.25 : 1.0,
      spiritId === 'bara' || spiritId === 'panah' ? 1.25 : 0.92,
      1.0,
    );
    tasset.position.set(side * 0.25 * buildX, 0.88, 0.04);
    tasset.rotation.set(0.06, side * Math.PI * 0.42, -side * 0.24);
    bodyPivot.add(tasset);
  });

  // 3. Faceted Archetype-Specific Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.0, 0);
  const torsoHeight = spiritId === 'benteng' ? 0.84 : 0.78;
  const torsoGeo = createFacetedTorsoGeo(spiritId, torsoHeight, spiritId === 'benteng' ? 6 : 8, 1.0, 0.76);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.castShadow = true;

  // Front armored sternum / chest emblem plate
  const chestPlate = new THREE.Mesh(_chestCrestGeo, trimMat);
  chestPlate.scale.set(
    spiritId === 'benteng' ? 1.25 : spiritId === 'bara' ? 1.05 : 0.72,
    spiritId === 'benteng' ? 0.96 : 0.68,
    0.85,
  );
  chestPlate.position.set(0, torsoHeight * 0.66, 0.24 * (spiritId === 'benteng' ? 1.28 : 1.0));
  torsoPivot.add(chestPlate);

  // Archetype Back Cloak / Mantle / Quiver / Thunder Ring
  const capeGeo = createArmorPlateGeo(
    spiritId === 'panah' ? 0.28 : 0.42,
    spiritId === 'bara' ? 0.66 : 0.56,
    spiritId === 'bayang' ? 0.3 : 0.48,
    0.66,
    0.032,
  );
  const cape = new THREE.Mesh(capeGeo, spiritId === 'bara' || spiritId === 'bayang' ? trimMat : bodyMat);
  cape.position.set(0, 0.46, -0.26 * buildZ);
  cape.rotation.x = 0.18;

  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, -0.28, 0);
  const capeLower = new THREE.Mesh(capeGeo, bodyMat);
  capeLower.scale.set(spiritId === 'bayang' ? 0.76 : 1.08, 1.02, 0.9);
  capeLower.position.set(0, -0.24, -0.02);
  capeLowerPivot.add(capeLower);
  cape.add(capeLowerPivot);

  // Flowing angular scarf / collar tails
  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0, torsoHeight - 0.04, -0.18);
  const ribbonGeo = createExtrudedBladeGeo(spiritId === 'bayang' ? 0.76 : 0.54, 0.14, 0.12, 0.018);
  const scarfTailA = new THREE.Mesh(ribbonGeo, trimMat);
  scarfTailA.position.set(-0.09, -0.24, -0.05);
  scarfTailA.rotation.set(0.36, 0, -0.22);
  const scarfTailB = new THREE.Mesh(ribbonGeo, bodyMat);
  scarfTailB.position.set(0.09, -0.24, -0.07);
  scarfTailB.rotation.set(0.44, 0, 0.22);
  scarfPivot.add(scarfTailA, scarfTailB);

  // Archetype-unique back ornaments!
  if (spiritId === 'guruh') {
    const boltHalo = new THREE.Group();
    boltHalo.position.set(0, 0.58, -0.34);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bolt = new THREE.Mesh(_lightningBoltGeo, glowMat);
      bolt.scale.setScalar(0.38);
      bolt.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.42, 0);
      bolt.rotation.z = ang - Math.PI / 2;
      boltHalo.add(bolt);
    }
    torsoPivot.add(boltHalo);
  } else if (spiritId === 'panah') {
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.62, 6), trimMat);
    quiver.position.set(-0.16, 0.58, -0.3);
    quiver.rotation.set(0.15, 0, 0.42);
    torsoPivot.add(quiver);
    for (let i = 0; i < 3; i++) {
      const fletch = new THREE.Mesh(_spikeLockGeo, glowMat);
      fletch.scale.set(0.38, 0.55, 0.45);
      fletch.position.set(-0.24 + i * 0.06, 0.88, -0.28 - i * 0.02);
      fletch.rotation.z = 0.42;
      torsoPivot.add(fletch);
    }
  } else if (spiritId === 'bara') {
    const collar = new THREE.Mesh(createArmorPlateGeo(0.66, 0.52, 0.34, 0.28, 0.05), trimMat);
    collar.position.set(0, torsoHeight + 0.02, -0.18);
    collar.rotation.x = -0.35;
    torsoPivot.add(collar);
  }

  // 4. Faceted Angular Arms & Distinct Archetype Pauldrons
  const upperArmGeo = createFacetedLimbGeo(0.105 * buildX, 0.1 * buildX, 0.072 * buildX, 0.32, 6, 0.94, 1.04);
  const forearmGeo = createFacetedLimbGeo(0.078 * buildX, 0.088 * buildX, 0.058 * buildX, 0.29, 6, 0.92, 1.04);

  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderSpan, torsoHeight - 0.14, 0);

    const upperArm = new THREE.Mesh(upperArmGeo, bodyMat);
    upperArm.castShadow = true;

    const pauldronScale =
      spiritId === 'benteng' ? 0.56 : spiritId === 'bara' ? 0.48 : spiritId === 'guruh' ? 0.34 : 0.3;
    const pauldron = new THREE.Mesh(
      spiritId === 'benteng' ? _bastionPauldronGeo : _shieldPlateGeo,
      trimMat,
    );
    pauldron.scale.setScalar(pauldronScale);
    pauldron.position.set(side * (spiritId === 'benteng' ? 0.12 : 0.07), 0.04, 0);
    pauldron.rotation.set(0, side * Math.PI * 0.46, -side * (spiritId === 'bara' ? 0.58 : 0.38));

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.3, 0);
    const forearm = new THREE.Mesh(forearmGeo, spiritId === 'guruh' ? skinMat : bodyMat);
    forearm.castShadow = true;

    const hand = buildAngularGauntletFist(skinMat, trimMat, spiritId === 'benteng' ? 1.18 : 1.0);
    hand.position.set(0, -0.28, 0);

    forearmPivot.add(forearm, hand);
    armPivot.add(pauldron, upperArm, forearmPivot);
    return { armPivot, forearmPivot };
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Archetype left-arm iconic weapon/shield
  if (spiritId === 'benteng') {
    const buckler = new THREE.Mesh(_shieldPlateGeo, trimMat);
    buckler.scale.set(0.68, 0.72, 1.0);
    buckler.rotation.y = -Math.PI / 2;
    buckler.position.set(-0.14, -0.18, 0.08);
    armL.forearmPivot.add(buckler);
  } else if (spiritId === 'bayang') {
    const leftBlade = new THREE.Mesh(_kerisBladeGeo, trimMat);
    leftBlade.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    leftBlade.position.set(0, -0.32, 0.42);
    armL.forearmPivot.add(leftBlade);
  } else if (spiritId === 'panah') {
    const greatbow = new THREE.Mesh(_greatbowGeo, trimMat);
    greatbow.scale.setScalar(0.84);
    greatbow.rotation.y = Math.PI / 2;
    greatbow.position.set(0, -0.24, 0.28);
    armL.forearmPivot.add(greatbow);
  } else if (spiritId === 'guruh') {
    const boltL = new THREE.Mesh(_lightningBoltGeo, glowMat);
    boltL.scale.setScalar(0.5);
    boltL.rotation.x = Math.PI / 2;
    boltL.position.set(0, -0.28, 0.28);
    armL.forearmPivot.add(boltL);
  }

  // Right-arm iconic glowing weapon
  const weaponGeo =
    spiritId === 'guruh'
      ? _lightningBoltGeo
      : spiritId === 'bara'
        ? _standBladeGeo
        : spiritId === 'benteng'
          ? _bastionPauldronGeo
          : _kerisBladeGeo;
  const weaponGlow = new THREE.Mesh(weaponGeo, glowMat);
  if (spiritId === 'guruh') {
    weaponGlow.scale.setScalar(0.62);
    weaponGlow.rotation.x = Math.PI / 2;
    weaponGlow.position.set(0, -0.3, 0.34);
  } else if (spiritId === 'bara') {
    weaponGlow.scale.set(0.64, 0.88, 0.8);
    weaponGlow.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    weaponGlow.position.set(0, -0.32, 0.62);
  } else if (spiritId === 'benteng') {
    weaponGlow.scale.set(0.45, 0.42, 1.35);
    weaponGlow.position.set(0.08, -0.34, 0.2);
  } else {
    weaponGlow.scale.set(spiritId === 'bayang' ? 1.12 : 0.72, spiritId === 'bayang' ? 1.15 : 0.65, 1.0);
    weaponGlow.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    weaponGlow.position.set(0, -0.32, spiritId === 'bayang' ? 0.48 : 0.32);
  }
  armR.forearmPivot.add(weaponGlow);

  // 5. Chiseled Head + Unique Archetype Headgear (NO balloon egg!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, torsoHeight - 0.01, 0);

  const neck = new THREE.Mesh(
    createFacetedLimbGeo(0.11, 0.105, 0.13, 0.18, 6, 0.95, 1.05),
    skinMat,
  );
  neck.position.set(0, 0.16, 0);
  const headMesh = new THREE.Mesh(getFighterHeadGeo(spiritId), faceMat);
  headMesh.position.set(0, 0.29, 0.01);
  headMesh.castShadow = true;

  const headgear = buildFighterHeadgear(spiritId, hairMat, trimMat, glowMat, isChallenger);
  headPivot.add(neck, headMesh, headgear);

  let bossHalo: THREE.Mesh | undefined;
  if (isChallenger && powerScale > 1.05) {
    bossHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.032, 4, 8),
      new THREE.MeshBasicMaterial({
        color: powerScale >= 1.4 ? '#fde047' : '#ef4444',
        transparent: true,
        opacity: 0.76,
      }),
    );
    bossHalo.position.set(0, 0.7, -0.44);
    torsoPivot.add(bossHalo);
  }

  const spiritHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.025, 4, 6),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  spiritHalo.position.set(0, 0.64, -0.34);
  torsoPivot.add(spiritHalo);

  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.88, 22, 1, -0.45, Math.PI * 1.2),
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
  bodyPivot.add(legL.legPivot, legR.legPivot, pelvis, beltBuckle, torsoPivot, slashArc);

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
 * Builds 5 radically DISTINCT, angular/mythical Guardian Spirits ("Roh Penjaga"):
 * - guruh: Raijin Dewa Petir (Horned Kabuto Striker + Hex Thunder-Drum Halo)
 * - bayang: Phantom Reaper (Jagged Cloaked Wraith + Scythe + Raven Wings)
 * - bara: Naga Api (TRUE Dragon Head + Articulated Wyvern Wings + Flame Tail)
 * - benteng: Golem Kota (Monolithic Citadel Titan + Castle Crown + Twin Shields)
 * - panah: Garuda Bintang (Avian Beak-Visor Phoenix + Tiered Crystal Wings + Greatbow)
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

  const armorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: standTex.map,
    bumpMap: standTex.bumpMap,
    bumpScale: 0.045,
    emissive: new THREE.Color(standEmissive),
    emissiveMap: standTex.emissiveMap,
    emissiveIntensity: 0.85 + lvl * 0.09,
    roughness: 0.28,
    metalness: 0.8,
    transparent: true,
    opacity: 0.96,
  });

  const heavyArmorMat = new THREE.MeshStandardMaterial({
    color: lvl >= 7 ? '#d9b54e' : standPrimary,
    roughness: 0.22,
    metalness: 0.9,
    emissive: lvl >= 7 ? '#ca8a04' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.44 : 0.26,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: lvl >= 10 ? '#fde047' : standEmissive,
    roughness: 0.16,
    metalness: 0.56,
    emissive: lvl >= 10 ? '#facc15' : standEmissive,
    emissiveIntensity: 1.25 + (lvl - 1) * 0.08,
    transparent: true,
    opacity: 0.96,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: lvl >= 7 ? '#fde047' : standEmissive,
    roughness: 0.16,
    metalness: 0.94,
    emissive: lvl >= 7 ? '#eab308' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.6 : 0.36,
  });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.88, 0);
  bodyPivot.add(torsoPivot);

  const torsoScaleX =
    spiritId === 'benteng' ? 1.28 : spiritId === 'bara' ? 1.15 : spiritId === 'bayang' ? 0.86 : 1.04;

  // 1. Distinct Archetype Torso Silhouette
  const chestGeo =
    spiritId === 'benteng'
      ? new THREE.CylinderGeometry(0.92, 0.56, 1.48, 6)
      : spiritId === 'bayang'
        ? createFacetedTorsoGeo('bayang', 1.52, 6, 1.55, 0.92)
        : spiritId === 'bara'
          ? createFacetedTorsoGeo('bara', 1.48, 7, 1.72, 1.06)
          : spiritId === 'panah'
            ? createFacetedTorsoGeo('panah', 1.46, 6, 1.52, 0.88)
            : createFacetedTorsoGeo('guruh', 1.48, 8, 1.76, 1.02);

  const chest = new THREE.Mesh(chestGeo, armorMat);
  if (spiritId === 'benteng') {
    chest.position.set(0, 0.74, 0);
    chest.scale.set(1.06, 1.0, 0.78);
  }
  torsoPivot.add(chest);

  // 2. Distinct Lower Wisp / Dragon Tail / Shadow Cloak Ribbons
  const wispPivot = new THREE.Group();
  wispPivot.position.set(0, 0.0, 0);
  if (spiritId === 'bara') {
    // Segmented curling volcanic dragon tail!
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(
        new THREE.ConeGeometry(0.24 - i * 0.04, 0.55, 5),
        i % 2 === 0 ? heavyArmorMat : glowMat,
      );
      seg.position.set(0, -0.22 - i * 0.34, -0.18 - i * 0.22);
      seg.rotation.x = Math.PI + 0.5 + i * 0.28;
      wispPivot.add(seg);
    }
  } else if (spiritId === 'bayang') {
    // 5 Razor jagged shadow-reaper cloak ribbons
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(_standBladeGeo, i === 0 ? heavyArmorMat : armorMat);
      rib.scale.set(0.45, 0.88 - Math.abs(i) * 0.12, 0.7);
      rib.position.set(i * 0.22, -0.58 + Math.abs(i) * 0.08, -Math.abs(i) * 0.08);
      rib.rotation.set(Math.PI, 0, i * 0.16);
      wispPivot.add(rib);
    }
  } else if (spiritId === 'benteng') {
    // Heavy angular floating fortress bastion keel
    const keel = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.15, 6), heavyArmorMat);
    keel.rotation.x = Math.PI;
    keel.position.set(0, -0.54, 0);
    wispPivot.add(keel);
  } else if (spiritId === 'panah') {
    // Twin swept phoenix comet tail feathers
    [-1, 1].forEach((side) => {
      const feather = new THREE.Mesh(_wingBladeLargeGeo, glowMat);
      feather.scale.set(0.46, 0.78, 0.8);
      feather.position.set(side * 0.2, -0.68, -0.18);
      feather.rotation.set(Math.PI - 0.32, side * 0.22, side * 0.22);
      wispPivot.add(feather);
    });
  } else {
    // Guruh: crackling lightning tail shard
    const shard = new THREE.Mesh(_lightningBoltGeo, glowMat);
    shard.scale.set(0.9, 1.35, 1.0);
    shard.position.set(0, -0.56, 0);
    wispPivot.add(shard);
  }
  torsoPivot.add(wispPivot);

  // 3. Distinct Archetype Shoulders
  const shoulderGeo =
    spiritId === 'benteng'
      ? _bastionPauldronGeo
      : spiritId === 'guruh'
        ? _lightningBoltGeo
        : _shieldPlateGeo;
  const shoulderL = new THREE.Mesh(shoulderGeo, lvl >= 3 ? heavyArmorMat : armorMat);
  const shoulderR = new THREE.Mesh(shoulderGeo, lvl >= 3 ? heavyArmorMat : armorMat);
  if (spiritId === 'benteng') {
    shoulderL.scale.set(1.18, 1.12, 1.25);
    shoulderR.scale.set(1.18, 1.12, 1.25);
    shoulderL.position.set(-1.12, 1.28, 0);
    shoulderR.position.set(1.12, 1.28, 0);
    shoulderL.rotation.set(0, -Math.PI * 0.4, 0.35);
    shoulderR.rotation.set(0, Math.PI * 0.4, -0.35);
  } else if (spiritId === 'guruh') {
    shoulderL.scale.set(1.1, 0.95, 1.1);
    shoulderR.scale.set(1.1, 0.95, 1.1);
    shoulderL.position.set(-0.92, 1.36, 0);
    shoulderR.position.set(0.92, 1.36, 0);
    shoulderL.rotation.set(0, 0, 0.72);
    shoulderR.rotation.set(0, Math.PI, -0.72);
  } else {
    shoulderL.scale.set(0.62 * torsoScaleX, 0.56, 0.95);
    shoulderR.scale.set(0.62 * torsoScaleX, 0.56, 0.95);
    shoulderL.position.set(-0.84 * torsoScaleX, 1.2, 0);
    shoulderR.position.set(0.84 * torsoScaleX, 1.2, 0);
    shoulderL.rotation.set(0, -Math.PI * 0.42, 0.48);
    shoulderR.rotation.set(0, Math.PI * 0.42, -0.48);
  }
  torsoPivot.add(shoulderL, shoulderR);

  // 4. Distinct Non-Generic Mythical Heads!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.46, 0);
  torsoPivot.add(headPivot);

  let head: THREE.Mesh;
  let crest: THREE.Mesh;

  if (spiritId === 'bara') {
    // True Elongated Volcanic Dragon Head + Curved Obsidian Horns!
    head = new THREE.Mesh(_dragonHeadGeo, heavyArmorMat);
    head.position.set(0, 0.42, 0.14);
    head.scale.setScalar(1.08);
    const eyeBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.14), glowMat);
    eyeBar.position.set(0, 0.5, 0.28);
    crest = new THREE.Mesh(_kerisBladeGeo, glowMat);
    crest.scale.set(0.85, 0.95, 1.0);
    crest.position.set(0, 0.9, -0.22);
    crest.rotation.x = -0.72;
    [-1, 1].forEach((side) => {
      const dHorn = new THREE.Mesh(_kerisBladeGeo, goldTrimMat);
      dHorn.scale.set(0.9, 1.15, 1.0);
      dHorn.position.set(side * 0.28, 0.78, -0.18);
      dHorn.rotation.set(-0.78, side * 0.35, -side * 0.46);
      headPivot.add(dHorn);
    });
    headPivot.add(head, eyeBar, crest);
  } else if (spiritId === 'bayang') {
    // Pointed Hooded Shadow Reaper Skull-Mask
    head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.92, 5), heavyArmorMat);
    head.position.set(0, 0.5, -0.02);
    head.rotation.x = -0.14;
    const facePlate = new THREE.Mesh(_reaperFaceGeo, armorMat);
    facePlate.position.set(0, 0.36, 0.22);
    const slitEye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.08), glowMat);
    slitEye.position.set(0, 0.42, 0.28);
    crest = new THREE.Mesh(_spikeLockGeo, glowMat);
    crest.position.set(0, 0.96, -0.1);
    crest.rotation.x = -0.35;
    headPivot.add(head, facePlate, slitEye, crest);
  } else if (spiritId === 'benteng') {
    // Crenellated Castle-Crown Citadel Great-Helm
    head = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.66, 6), heavyArmorMat);
    head.position.set(0, 0.42, 0.04);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.12), glowMat);
    visor.position.set(0, 0.44, 0.34);
    crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.64), goldTrimMat);
    crest.position.set(0, 0.88, 0);
    [-1, 1].forEach((side) => {
      const battlement = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.24), goldTrimMat);
      battlement.position.set(side * 0.28, 0.78, 0.1);
      headPivot.add(battlement);
    });
    headPivot.add(head, visor, crest);
  } else if (spiritId === 'panah') {
    // Avian Garuda Eagle-Mask with Sharp Golden Beak & Valkyrie Plume
    head = new THREE.Mesh(getStandHeadGeo('panah'), armorMat);
    head.position.set(0, 0.44, 0.02);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), goldTrimMat);
    beak.rotation.x = Math.PI / 2 + 0.2;
    beak.position.set(0, 0.38, 0.36);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.1), glowMat);
    visor.position.set(0, 0.5, 0.26);
    crest = new THREE.Mesh(_wingBladeMedGeo, glowMat);
    crest.scale.set(0.55, 0.68, 0.8);
    crest.position.set(0, 0.94, -0.18);
    crest.rotation.x = -0.35;
    headPivot.add(head, beak, visor, crest);
  } else {
    // Guruh: Samurai Raijin Kabuto Mask + Jagged Lightning Crest Horns
    head = new THREE.Mesh(getStandHeadGeo('guruh'), armorMat);
    head.position.set(0, 0.44, 0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.12), glowMat);
    visor.position.set(0, 0.48, 0.28);
    crest = new THREE.Mesh(_lightningBoltGeo, glowMat);
    crest.scale.set(0.75, 0.95, 1.0);
    crest.position.set(0, 1.04, 0.12);
    [-1, 1].forEach((side) => {
      const kabuto = new THREE.Mesh(_kerisBladeGeo, goldTrimMat);
      kabuto.scale.set(0.65, 0.85, 1.0);
      kabuto.position.set(side * 0.36, 0.78, 0.08);
      kabuto.rotation.set(0.18, side * 0.22, -side * 0.72);
      headPivot.add(kabuto);
    });
    headPivot.add(head, visor, crest);
  }

  // === PROGRESSIVE ARMOR UPGRADES (Lv.2 -> Lv.10 SSS!) ===
  let coreGem: THREE.Mesh | undefined;
  if (lvl >= 2 || spiritId === 'benteng') {
    const cuirass = new THREE.Mesh(_chestCrestGeo, heavyArmorMat);
    cuirass.scale.set(torsoScaleX * 1.4, 1.25, 1.35);
    cuirass.position.set(0, 0.92, 0.4);
    torsoPivot.add(cuirass);

    coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
    coreGem.scale.set(0.95, 1.3, 0.56);
    coreGem.position.set(0, 0.94, 0.54);
    torsoPivot.add(coreGem);
  }

  if (lvl >= 3) {
    [-1, 1].forEach((side) => {
      const outerGuard = new THREE.Mesh(_shieldPlateGeo, goldTrimMat);
      outerGuard.scale.set(0.56, 0.6, 0.8);
      outerGuard.position.set(side * 1.02 * torsoScaleX, 1.34, 0.06);
      outerGuard.rotation.set(0, side * Math.PI * 0.4, -side * 0.62);
      torsoPivot.add(outerGuard);
    });
  }

  // Guruh Raijin Hex Thunder-Drum Halo (signature non-round halo!)
  if (spiritId === 'guruh' || lvl >= 8) {
    const ring = new THREE.Group();
    ring.position.set(0, 0.86, -0.52);
    const drumCount = spiritId === 'guruh' ? 6 : 4;
    for (let i = 0; i < drumCount; i++) {
      const ang = (i / drumCount) * Math.PI * 2;
      const node = new THREE.Mesh(
        spiritId === 'guruh' ? _lightningBoltGeo : _orbitPlateGeo,
        i % 2 === 0 && lvl >= 7 ? goldTrimMat : glowMat,
      );
      node.scale.setScalar(spiritId === 'guruh' ? 0.52 : 0.64);
      node.position.set(Math.cos(ang) * 1.32, Math.sin(ang) * 1.32, 0);
      node.rotation.z = ang - Math.PI / 2;
      ring.add(node);
    }
    torsoPivot.add(ring);
  }

  // Archetype-Specific Wings (always visible on Bara/Panah/Bayang, unlocked at Lv.7+ for others!)
  let wingPivotL: THREE.Group | undefined;
  let wingPivotR: THREE.Group | undefined;
  if (spiritId === 'bara' || spiritId === 'panah' || spiritId === 'bayang' || lvl >= 7) {
    wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.46, 1.08, -0.44);
    wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.46, 1.08, -0.44);

    if (spiritId === 'bara') {
      const wL = new THREE.Mesh(_dragonWingGeo, heavyArmorMat);
      wL.scale.set(-1.12, 1.12, 1.0);
      wL.position.set(-0.08, 0.28, 0);
      const wR = new THREE.Mesh(_dragonWingGeo, heavyArmorMat);
      wR.scale.set(1.12, 1.12, 1.0);
      wR.position.set(0.08, 0.28, 0);
      wingPivotL.add(wL);
      wingPivotR.add(wR);
    } else if (spiritId === 'panah') {
      const count = lvl >= 9 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const bL = new THREE.Mesh(i === 0 ? _wingBladeLargeGeo : _wingBladeMedGeo, i === 0 ? goldTrimMat : glowMat);
        bL.position.set(-0.52 - i * 0.2, 0.44 - i * 0.28, -0.06 * i);
        bL.rotation.z = 1.0 + i * 0.34;
        const bR = new THREE.Mesh(i === 0 ? _wingBladeLargeGeo : _wingBladeMedGeo, i === 0 ? goldTrimMat : glowMat);
        bR.position.set(0.52 + i * 0.2, 0.44 - i * 0.28, -0.06 * i);
        bR.rotation.set(0, Math.PI, -(1.0 + i * 0.34));
        wingPivotL.add(bL);
        wingPivotR.add(bR);
      }
    } else if (spiritId === 'bayang') {
      const rL = new THREE.Mesh(_scytheBladeGeo, heavyArmorMat);
      rL.scale.set(-0.95, 0.95, 1.0);
      rL.position.set(-0.56, 0.32, 0);
      const rR = new THREE.Mesh(_scytheBladeGeo, heavyArmorMat);
      rR.scale.set(0.95, 0.95, 1.0);
      rR.position.set(0.56, 0.32, 0);
      wingPivotL.add(rL);
      wingPivotR.add(rR);
    } else {
      const bladeCount = lvl >= 9 ? 3 : 2;
      for (let i = 0; i < bladeCount; i++) {
        const mat = i === 0 && lvl >= 7 ? goldTrimMat : glowMat;
        const bL = new THREE.Mesh(_wingBladeMedGeo, mat);
        bL.position.set(-0.48 - i * 0.16, 0.32 - i * 0.28, -0.08 * i);
        bL.rotation.z = 1.08 + i * 0.32;
        const bR = new THREE.Mesh(_wingBladeMedGeo, mat);
        bR.position.set(0.48 + i * 0.16, 0.32 - i * 0.28, -0.08 * i);
        bR.rotation.set(0, Math.PI, -(1.08 + i * 0.32));
        wingPivotL.add(bL);
        wingPivotR.add(bR);
      }
    }
    torsoPivot.add(wingPivotL, wingPivotR);
  }

  // Orbiting Armored Rune Shields (Lv.10 SSS or Bara)
  let armorOrbitGroup: THREE.Group | undefined;
  if (lvl >= 10 || spiritId === 'bara') {
    const plateCount = lvl >= 10 ? 6 : 3;
    armorOrbitGroup = new THREE.Group();
    armorOrbitGroup.position.set(0, 0.62, 0);
    for (let i = 0; i < plateCount; i++) {
      const ang = (i / plateCount) * Math.PI * 2;
      const plate = new THREE.Mesh(
        spiritId === 'bara' ? _kerisBladeGeo : _orbitPlateGeo,
        i % 2 === 0 && lvl >= 10 ? goldTrimMat : glowMat,
      );
      plate.position.set(Math.cos(ang) * 1.62, Math.sin(ang * 2) * 0.24, Math.sin(ang) * 1.62);
      plate.rotation.y = -ang + Math.PI / 2;
      armorOrbitGroup.add(plate);
    }
    torsoPivot.add(armorOrbitGroup);
  }

  // 5. Distinct Faceted Spirit Arms & Iconic Mythical Weapons!
  const upperArmStandGeo = createFacetedLimbGeo(0.18, 0.21, 0.13, 0.46, 6, 0.96, 1.04);
  const forearmStandGeo = createFacetedLimbGeo(0.15, 0.18, 0.12, 0.44, 6, 0.96, 1.04);

  const buildStandArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.92 * torsoScaleX, 1.12, 0.08);
    const upperStand = new THREE.Mesh(upperArmStandGeo, armorMat);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.44, 0);
    const forearm = new THREE.Mesh(forearmStandGeo, lvl >= 5 ? heavyArmorMat : armorMat);

    const hand = buildAngularGauntletFist(glowMat, lvl >= 6 ? goldTrimMat : heavyArmorMat, 1.68);
    hand.position.set(0, -0.44, 0.02);

    if (spiritId === 'bayang' && side === 1) {
      // Giant Shadow Reaper Scythe!
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.35, 6), heavyArmorMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, -0.46, 0.55);
      const scytheHead = new THREE.Mesh(_scytheBladeGeo, glowMat);
      scytheHead.position.set(0, -0.46, 1.62);
      scytheHead.rotation.set(0, Math.PI / 2, Math.PI * 0.1);
      forearmPivot.add(shaft, scytheHead);
    } else if (spiritId === 'benteng' && side === -1) {
      const bastionShield = new THREE.Mesh(_shieldPlateGeo, heavyArmorMat);
      bastionShield.scale.set(1.22, 1.25, 1.15);
      bastionShield.rotation.y = -Math.PI / 2;
      bastionShield.position.set(-0.26, -0.32, 0.22);
      forearmPivot.add(bastionShield);
    } else if (spiritId === 'panah') {
      if (side === -1) {
        const bow = new THREE.Mesh(_greatbowGeo, glowMat);
        bow.scale.setScalar(1.48);
        bow.rotation.y = Math.PI / 2;
        bow.position.set(0, -0.4, 0.36);
        forearmPivot.add(bow);
      } else {
        const astralArrow = new THREE.Mesh(_standBladeGeo, goldTrimMat);
        astralArrow.scale.set(0.42, 1.05, 1.0);
        astralArrow.rotation.x = Math.PI / 2;
        astralArrow.position.set(0, -0.44, 0.65);
        forearmPivot.add(astralArrow);
      }
    } else if (spiritId === 'bara') {
      // Volcanic Wyvern Twin Lava Claws
      [-0.1, 0, 0.1].forEach((ox) => {
        const claw = new THREE.Mesh(_kerisBladeGeo, glowMat);
        claw.scale.set(0.55, 0.62, 0.7);
        claw.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
        claw.position.set(ox, -0.5, 0.42);
        forearmPivot.add(claw);
      });
    } else if (spiritId === 'guruh') {
      const bolt = new THREE.Mesh(_lightningBoltGeo, glowMat);
      bolt.scale.setScalar(0.88);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(0, -0.46, 0.52);
      forearmPivot.add(bolt);
    }

    forearmPivot.add(forearm, hand);
    armPivot.add(upperStand, forearmPivot);
    return { armPivot, forearmPivot };
  };

  const standArmL = buildStandArm(-1);
  const standArmR = buildStandArm(1);
  torsoPivot.add(standArmL.armPivot, standArmR.armPivot);

  // Geometric Hex/Octa Ground Aura Rings (less generic circle!)
  const ringSegs = spiritId === 'benteng' ? 6 : spiritId === 'bayang' ? 5 : 8;
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.54, ringSegs),
    new THREE.MeshBasicMaterial({
      color: standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;

  const auraRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(1.74, 1.94, ringSegs),
    new THREE.MeshBasicMaterial({
      color: lvl >= 7 ? '#fde047' : standEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: lvl >= 7 ? 0.6 : 0.4,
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
    rig.weaponGlow.scale.setScalar(1.35);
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
