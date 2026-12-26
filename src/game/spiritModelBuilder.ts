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

/**
 * Generates an organic LatheGeometry from [radius, y] control points interpolated
 * smoothly via CatmullRomCurve3 so torsos, muscles, calves, and limbs look sculpted
 * rather than blocky stacked boxes or cylinders.
 */
function createSculptedLathe(
  points: Array<[number, number]>,
  radialSegs = 20,
  curveSamples = 18,
  scaleX = 1,
  scaleZ = 1,
): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)));
  const sampled = curve.getPoints(curveSamples);
  const geo = new THREE.LatheGeometry(sampled, radialSegs);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted human martial-artist hand with palm, thumb, and 4 articulated fingers */
function buildAnatomicalHand(
  skinMat: THREE.Material,
  wrapMat: THREE.Material,
  side: -1 | 1,
  scale = 1,
): THREE.Group {
  const hand = new THREE.Group();
  hand.scale.setScalar(scale);

  // Tapered palm
  const palmGeo = new THREE.SphereGeometry(0.088, 14, 10);
  palmGeo.scale(0.85, 1.15, 0.52);
  const palm = new THREE.Mesh(palmGeo, wrapMat);
  palm.position.set(0, -0.05, 0);
  hand.add(palm);

  // Knuckle ridge
  const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.09, 6, 10), wrapMat);
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.set(0, -0.105, 0.014);
  hand.add(knuckle);

  // 4 Slightly curled combat fingers
  const fingerOffsets = [-0.048, -0.016, 0.016, 0.048];
  const fingerLens = [0.072, 0.084, 0.078, 0.062];
  fingerOffsets.forEach((fx, idx) => {
    const fGeo = new THREE.CapsuleGeometry(0.015, fingerLens[idx], 5, 8);
    const f = new THREE.Mesh(fGeo, skinMat);
    f.position.set(fx, -0.135 - fingerLens[idx] * 0.25, 0.028);
    f.rotation.x = 0.55;
    hand.add(f);
  });

  // Opposable Thumb tucked into combat fist
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.065, 5, 8), skinMat);
  thumb.position.set(-side * 0.068, -0.075, 0.045);
  thumb.rotation.set(0.45, 0, side * 0.65);
  hand.add(thumb);

  return hand;
}

/** Sculpted anatomical combat boot with rounded heel, contoured instep, arched sole & curved toe box */
function buildAnatomicalBoot(
  bootMat: THREE.Material,
  soleMat: THREE.Material,
  trimMat: THREE.Material,
): THREE.Group {
  const foot = new THREE.Group();

  // Ankle collar & heel cup
  const ankle = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.095, 0.14],
        [0.09, 0.06],
        [0.105, 0.0],
      ],
      16,
      10,
      0.92,
      1.12,
    ),
    bootMat,
  );
  ankle.position.set(0, -0.02, -0.02);
  foot.add(ankle);

  // Sculpted foot bridge & rounded toe box
  const upperGeo = new THREE.CapsuleGeometry(0.092, 0.19, 8, 14);
  upperGeo.scale(0.95, 0.72, 1.0);
  const upper = new THREE.Mesh(upperGeo, bootMat);
  upper.rotation.x = Math.PI / 2 + 0.06;
  upper.position.set(0, -0.035, 0.085);
  foot.add(upper);

  // Tapered athletic sole with heel drop
  const soleGeo = new THREE.CapsuleGeometry(0.098, 0.21, 6, 14);
  soleGeo.scale(1.0, 0.34, 1.0);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.rotation.x = Math.PI / 2;
  sole.position.set(0, -0.076, 0.082);
  foot.add(sole);

  // Sleek shin-guard strap
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.016, 6, 16), trimMat);
  strap.rotation.x = Math.PI / 2 - 0.15;
  strap.position.set(0, 0.07, 0.01);
  foot.add(strap);

  return foot;
}

/** Sculpted human head with defined cranium, jawline, cheekbones, nose, brow, ears, eyes & layered hair */
function buildSculptedHumanHead(opts: {
  skinMat: THREE.Material;
  hairMat: THREE.Material;
  trimMat: THREE.Material;
  eyeGlowMat: THREE.Material;
  spiritId: SpiritId;
  isChallenger: boolean;
  scale?: number;
}): { headPivot: THREE.Group; headMesh: THREE.Mesh } {
  const { skinMat, hairMat, trimMat, eyeGlowMat, spiritId, isChallenger, scale = 1 } = opts;

  const headPivot = new THREE.Group();
  headPivot.scale.setScalar(scale);

  // Anatomical neck sternocleidomastoid column
  const neck = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.125, -0.02],
        [0.102, 0.07],
        [0.108, 0.15],
      ],
      16,
      8,
      0.95,
      1.05,
    ),
    skinMat,
  );
  headPivot.add(neck);

  // Sculpted Cranium (ovoid, slightly elongated back-to-front)
  const craniumGeo = new THREE.SphereGeometry(0.225, 22, 18);
  craniumGeo.scale(0.88, 1.04, 0.98);
  const headMesh = new THREE.Mesh(craniumGeo, skinMat);
  headMesh.position.set(0, 0.275, 0.01);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Sculpted Jawline & Chin (distinct anime/Tekken chiseled jaw rather than ball head)
  const jawGeo = createSculptedLathe(
    [
      [0.055, -0.08],
      [0.135, -0.02],
      [0.185, 0.06],
      [0.195, 0.12],
    ],
    18,
    10,
    0.84,
    0.98,
  );
  const jaw = new THREE.Mesh(jawGeo, skinMat);
  jaw.position.set(0, 0.175, 0.028);
  jaw.rotation.x = 0.08;
  headPivot.add(jaw);

  // Sculpted Nose Bridge + Tip
  const noseGeo = new THREE.ConeGeometry(0.026, 0.088, 8);
  noseGeo.scale(0.75, 1, 1.15);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.245, 0.228);
  nose.rotation.x = 0.36;
  headPivot.add(nose);

  // Defined Brow Ridge + Intense Martial Eyebrows
  const browMat = hairMat;
  [-1, 1].forEach((side) => {
    const eyeSocket = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#09090d' }),
    );
    eyeSocket.scale.set(1.25, 0.62, 0.55);
    eyeSocket.position.set(side * 0.072, 0.275, 0.196);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeGlowMat);
    iris.scale.set(1.05, 0.72, 0.5);
    iris.position.set(side * 0.072, 0.275, 0.205);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.058, 4, 8), browMat);
    brow.rotation.z = Math.PI / 2 - side * 0.22;
    brow.position.set(side * 0.074, 0.304, 0.206);

    // Sculpted Ear
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    ear.scale.set(0.38, 1.12, 0.72);
    ear.position.set(side * 0.198, 0.26, -0.01);
    ear.rotation.y = side * 0.25;

    headPivot.add(eyeSocket, iris, brow, ear);
  });

  // Sculpted Hair Volume & Layered Dynamic Strands (zero single cones or cubes!)
  const hairCapGeo = new THREE.SphereGeometry(0.238, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCapGeo.scale(0.92, 1.05, 1.03);
  const hairCap = new THREE.Mesh(hairCapGeo, spiritId === 'benteng' ? trimMat : hairMat);
  hairCap.position.set(0, 0.295, -0.01);
  hairCap.rotation.x = -0.18;
  headPivot.add(hairCap);

  // Sculpted curved hair locks / bangs / martial headband
  const strandCount = spiritId === 'bayang' ? 7 : 6;
  for (let i = 0; i < strandCount; i++) {
    const t = (i / (strandCount - 1)) * 2 - 1;
    const lockGeo = createSculptedLathe(
      [
        [0.055, 0],
        [0.046, 0.1],
        [0.024, 0.21],
        [0.004, 0.28],
      ],
      10,
      8,
    );
    const lock = new THREE.Mesh(lockGeo, hairMat);
    if (spiritId === 'guruh' || spiritId === 'bara') {
      // Swept-back fierce anime warrior spikes
      lock.position.set(t * 0.13, 0.44, -0.04 - Math.abs(t) * 0.05);
      lock.rotation.set(-0.75 - Math.abs(t) * 0.2, 0, -t * 0.48);
    } else if (spiritId === 'panah') {
      // Flowing sleek ponytail/bangs
      lock.position.set(t * 0.12, 0.42, -0.08);
      lock.rotation.set(-1.15, 0, -t * 0.35);
    } else {
      // Layered assassin/grappler locks
      lock.position.set(t * 0.14, 0.42, 0.02 - Math.abs(t) * 0.08);
      lock.rotation.set(0.35 - Math.abs(t) * 0.5, 0, -t * 0.55);
    }
    headPivot.add(lock);
  }

  // Distinct Spirit Archetype Headpiece / Mask / Headband
  if (spiritId === 'guruh') {
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 8, 24), trimMat);
    headband.rotation.x = Math.PI / 2 - 0.12;
    headband.position.set(0, 0.345, 0.01);
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 1), trimMat);
    badge.scale.set(1.2, 0.85, 0.45);
    badge.position.set(0, 0.365, 0.215);
    headPivot.add(headband, badge);
  } else if (spiritId === 'bayang') {
    // Sleek stealth shinobi face-veil covering lower jaw
    const mask = new THREE.Mesh(
      createSculptedLathe(
        [
          [0.08, -0.04],
          [0.165, 0.03],
          [0.19, 0.1],
        ],
        18,
        8,
        0.88,
        1.04,
      ),
      new THREE.MeshStandardMaterial({ color: '#12121a', roughness: 0.78, metalness: 0.15 }),
    );
    mask.position.set(0, 0.165, 0.034);
    headPivot.add(mask);
  } else if (spiritId === 'benteng' || isChallenger) {
    // Curved samurai/oni brow horns
    const hornGeo = createSculptedLathe(
      [
        [0.042, 0],
        [0.028, 0.09],
        [0.012, 0.19],
        [0.003, 0.25],
      ],
      10,
      8,
    );
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, trimMat);
      horn.position.set(side * 0.145, 0.41, 0.12);
      horn.rotation.set(0.45, 0, -side * 0.52);
      headPivot.add(horn);
    });
  }

  return { headPivot, headMesh };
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

  // Realistic PBR material differentiation (cloth sheen, skin subsurface sheen, brushed armor)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    roughness: 0.56,
    metalness: 0.22,
    sheen: 0.45,
    sheenRoughness: 0.6,
  });
  const darkUnderMat = new THREE.MeshPhysicalMaterial({
    color: '#12131c',
    roughness: 0.72,
    metalness: 0.14,
    sheen: 0.25,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: trimHex,
    roughness: 0.24,
    metalness: 0.86,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    emissive: trimHex,
    emissiveIntensity: 0.22,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: isChallenger && powerScale >= 1.35 ? '#c69378' : '#e4b393',
    roughness: 0.54,
    metalness: 0.04,
    sheen: 0.2,
    sheenColor: new THREE.Color('#ffcdb2'),
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: team === 'blue' ? '#172030' : '#2d0912',
    roughness: 0.42,
    metalness: 0.18,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#09090d',
    roughness: 0.88,
    metalness: 0.08,
  });
  const eyeGlowMat = new THREE.MeshBasicMaterial({
    color: isChallenger ? '#fb7185' : '#38bdf8',
  });

  // Heroic anatomical athletic proportions per Spirit archetype
  const buildScale = spiritId === 'benteng' ? 1.18 : spiritId === 'guruh' ? 1.05 : spiritId === 'bayang' ? 0.94 : 1.0;
  const shoulderSpan = 0.38 * buildScale;

  // 1. Anatomically Sculpted Lower Body: Hip -> Muscular Quad Thigh -> Patella -> Muscular Calf -> Ankle -> Combat Boot
  const thighGeo = createSculptedLathe(
    [
      [0.095, -0.44], // Knee joint
      [0.118, -0.34],
      [0.152, -0.18], // Quad sweep
      [0.148, -0.05], // Upper hip insertion
      [0.12, 0.02],
    ],
    20,
    14,
    0.92 * buildScale,
    1.04 * buildScale,
  );
  const shinGeo = createSculptedLathe(
    [
      [0.068, -0.44], // Tapered ankle
      [0.082, -0.34],
      [0.118, -0.17], // Muscular gastrocnemius calf bulge
      [0.105, -0.05],
      [0.092, 0.02],
    ],
    20,
    14,
    0.92 * buildScale,
    1.08 * buildScale,
  );
  const greaveGeo = createSculptedLathe(
    [
      [0.078, -0.36],
      [0.096, -0.2],
      [0.105, -0.06],
    ],
    14,
    8,
    0.85,
    1.1,
  );

  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.165 * buildScale, 0.95, 0);

    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.115 * buildScale, 14, 12), darkUnderMat);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.castShadow = true;

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.088 * buildScale, 14, 10), trimMat);
    kneeCap.scale.set(0.95, 1.08, 0.82);
    kneeCap.position.set(0, -0.44, 0.055);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.44, 0);
    const shin = new THREE.Mesh(shinGeo, darkUnderMat);
    shin.castShadow = true;
    const greave = new THREE.Mesh(greaveGeo, trimMat);
    greave.position.set(0, 0, 0.025);
    const boot = buildAnatomicalBoot(bodyMat, soleMat, trimMat);
    boot.position.set(0, -0.41, 0);
    shinPivot.add(shin, greave, boot);
    legPivot.add(hipJoint, thigh, kneeCap, shinPivot);
    return { legPivot, shinPivot };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // 2. Sculpted Pelvis & Contoured Martial Sash
  const pelvisGeo = createSculptedLathe(
    [
      [0.24, -0.14],
      [0.295, -0.02],
      [0.27, 0.09],
    ],
    22,
    10,
    1.05 * buildScale,
    0.72,
  );
  const pelvis = new THREE.Mesh(pelvisGeo, darkUnderMat);
  pelvis.position.set(0, 0.94, 0);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.285 * buildScale, 0.045, 10, 24), trimMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.74, 1.0);
  belt.position.set(0, 1.01, 0);

  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), trimMat);
  buckle.scale.set(1.15, 0.85, 0.48);
  buckle.position.set(0, 1.01, 0.245);

  const buildSash = (side: -1 | 1) => {
    const sash = new THREE.Mesh(
      createSculptedLathe(
        [
          [0.08, -0.34],
          [0.105, -0.18],
          [0.09, 0.0],
        ],
        12,
        8,
        0.9,
        0.35,
      ),
      bodyMat,
    );
    sash.position.set(side * 0.26 * buildScale, 0.94, 0.02);
    sash.rotation.set(-0.08, 0, -side * 0.16);
    return sash;
  };

  // 3. Sculpted Muscular Upper Torso (V-Taper Lats, Pectorals, Abs & Clavicles)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.02, 0);

  const torsoGeo = createSculptedLathe(
    [
      [0.24, 0.0], // Waistline
      [0.255, 0.16], // Lower abs / obliques
      [0.32, 0.36], // Ribcage flare
      [0.365, 0.56], // Broad lats & chest
      [0.33, 0.7], // Upper trapezius slope
      [0.145, 0.78], // Neck base
    ],
    24,
    18,
    1.04 * buildScale,
    0.72,
  );
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.castShadow = true;

  // Contoured Pectoral Plates & Center Sternum Emblem (no boxy slabs!)
  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.16 * buildScale, 16, 12), trimMat);
    pec.scale.set(1.02, 0.74, 0.56);
    pec.position.set(side * 0.135 * buildScale, 0.51, 0.175);
    pec.rotation.y = side * 0.24;
    torsoPivot.add(pec);
  });

  // Sculpted Abdominal Muscle Segments
  for (let row = 0; row < 3; row++) {
    [-1, 1].forEach((side) => {
      const ab = new THREE.Mesh(new THREE.SphereGeometry(0.068 * buildScale, 10, 8), darkUnderMat);
      ab.scale.set(1.0, 0.76, 0.5);
      ab.position.set(side * 0.078 * buildScale, 0.34 - row * 0.105, 0.185);
      torsoPivot.add(ab);
    });
  }

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.205 * buildScale, 0.042, 10, 24), trimMat);
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.scale.set(1.08, 0.85, 1);
  collar.position.set(0, 0.73, 0.01);

  // Flowing Two-Segment Tapered Martial Coat-Tail / Cape
  const capeGeo = createSculptedLathe(
    [
      [0.38, -0.26],
      [0.32, 0.0],
      [0.24, 0.24],
    ],
    14,
    10,
    1.05,
    0.18,
  );
  const cape = new THREE.Mesh(capeGeo, trimMat);
  cape.position.set(0, 0.5, -0.24);
  cape.rotation.x = 0.14;

  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, -0.24, 0);
  const capeLower = new THREE.Mesh(capeGeo, bodyMat);
  capeLower.scale.set(1.14, 1.08, 0.9);
  capeLower.position.set(0, -0.22, -0.02);
  capeLowerPivot.add(capeLower);
  cape.add(capeLowerPivot);

  // Flowing Silk Neck Scarf Tails
  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0, 0.73, -0.18);
  const ribbonGeo = createSculptedLathe(
    [
      [0.02, -0.48],
      [0.075, -0.26],
      [0.06, 0.0],
    ],
    10,
    8,
    1.0,
    0.25,
  );
  const scarfTailA = new THREE.Mesh(ribbonGeo, trimMat);
  scarfTailA.position.set(-0.08, -0.02, -0.04);
  scarfTailA.rotation.set(0.32, 0, -0.18);
  const scarfTailB = new THREE.Mesh(ribbonGeo, bodyMat);
  scarfTailB.position.set(0.08, -0.02, -0.07);
  scarfTailB.rotation.set(0.42, 0, 0.18);
  scarfPivot.add(scarfTailA, scarfTailB);

  // 4. Anatomically Sculpted Arms: Deltoid Cap -> Bicep/Tricep Belly -> Elbow -> Tapered Forearm -> Articulated Hand
  const upperArmGeo = createSculptedLathe(
    [
      [0.068, -0.32], // Elbow
      [0.088, -0.19], // Bicep peak
      [0.095, -0.08],
      [0.082, 0.02],
    ],
    18,
    12,
    0.94 * buildScale,
    1.02 * buildScale,
  );
  const forearmGeo = createSculptedLathe(
    [
      [0.056, -0.3], // Slender wrist
      [0.074, -0.18],
      [0.086, -0.07], // Muscular forearm
      [0.07, 0.02],
    ],
    18,
    12,
    0.92 * buildScale,
    1.02 * buildScale,
  );

  // Contoured curved pauldron shoulder armor (zero boxy cubes!)
  const pauldronGeo = new THREE.SphereGeometry(0.165 * buildScale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
  pauldronGeo.scale(1.12, 0.85, 1.05);

  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * shoulderSpan, 0.64, 0);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.118 * buildScale, 16, 12), bodyMat);
    const pauldron = new THREE.Mesh(pauldronGeo, trimMat);
    pauldron.position.set(side * 0.03, 0.035, 0);
    pauldron.rotation.z = -side * 0.48;

    const upperArm = new THREE.Mesh(upperArmGeo, bodyMat);
    upperArm.castShadow = true;

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.32, 0);
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072 * buildScale, 12, 10), darkUnderMat);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;

    // Contoured Forearm Bracer Wrap
    const bracer = new THREE.Mesh(
      createSculptedLathe(
        [
          [0.064, -0.28],
          [0.078, -0.18],
          [0.086, -0.09],
        ],
        16,
        8,
        0.96 * buildScale,
        1.04 * buildScale,
      ),
      trimMat,
    );

    const hand = buildAnatomicalHand(skinMat, darkUnderMat, side, buildScale);
    hand.position.set(0, -0.31, 0);

    forearmPivot.add(elbowJoint, forearm, bracer, hand);
    armPivot.add(deltoid, pauldron, upperArm, forearmPivot);
    return { armPivot, forearmPivot, hand };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Archetype left-arm weapon / shield
  if (spiritId === 'benteng') {
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.09, 6), trimMat);
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(-0.12, -0.2, 0.08);
    armL.forearmPivot.add(buckler);
  } else if (spiritId === 'bayang') {
    const kerisBlade = new THREE.Mesh(
      createSculptedLathe(
        [
          [0.002, 0],
          [0.028, 0.16],
          [0.018, 0.36],
          [0.042, 0.48],
        ],
        10,
        10,
        0.45,
        1.1,
      ),
      trimMat,
    );
    kerisBlade.rotation.x = -Math.PI / 2;
    kerisBlade.position.set(0, -0.34, 0.56);
    armL.forearmPivot.add(kerisBlade);
  } else if (spiritId === 'panah') {
    const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 8, 22, Math.PI), trimMat);
    bowArc.rotation.y = Math.PI / 2;
    bowArc.position.set(0, -0.26, 0.24);
    armL.forearmPivot.add(bowArc);
  }

  // Right hand weapon / energy aura tip
  const weaponGlow = new THREE.Mesh(
    spiritId === 'bayang'
      ? createSculptedLathe(
          [
            [0.002, 0],
            [0.036, 0.2],
            [0.022, 0.46],
            [0.052, 0.62],
          ],
          10,
          12,
          0.45,
          1.15,
        )
      : spiritId === 'bara'
        ? new THREE.OctahedronGeometry(0.16, 1)
        : new THREE.ConeGeometry(0.085, 0.48, 8),
    new THREE.MeshStandardMaterial({
      color: trimHex,
      emissive: trimHex,
      emissiveIntensity: 1.3,
      roughness: 0.18,
    }),
  );
  weaponGlow.rotation.x = spiritId === 'bayang' ? -Math.PI / 2 : Math.PI / 2;
  weaponGlow.position.set(0, -0.34, spiritId === 'bayang' ? 0.66 : 0.36);
  armR.forearmPivot.add(weaponGlow);

  // 5. Sculpted Human Head & Face
  const { headPivot, headMesh } = buildSculptedHumanHead({
    skinMat,
    hairMat,
    trimMat,
    eyeGlowMat,
    spiritId,
    isChallenger,
  });
  headPivot.position.set(0, 0.77, 0);

  if (spiritId === 'bara') {
    const flameHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.034, 8, 24), eyeGlowMat);
    flameHalo.position.set(0, 0.56, -0.3);
    torsoPivot.add(flameHalo);
  }

  let bossHalo: THREE.Mesh | undefined;
  if (isChallenger && powerScale > 1.05) {
    bossHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.038, 8, 28),
      new THREE.MeshBasicMaterial({
        color: powerScale >= 1.4 ? '#fde047' : '#ef4444',
        transparent: true,
        opacity: 0.78,
      }),
    );
    bossHalo.position.set(0, 0.68, -0.44);
    torsoPivot.add(bossHalo);
  }

  const spiritHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.026, 8, 24),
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
    new THREE.RingGeometry(1.1, 1.82, 28, 1, -0.45, Math.PI * 1.2),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  slashArc.position.set(0, 1.38, 0.25);

  torsoPivot.add(torso, collar, cape, scarfPivot, armL.armPivot, armR.armPivot, headPivot);
  bodyPivot.add(
    legL.legPivot,
    legR.legPivot,
    pelvis,
    belt,
    buckle,
    buildSash(-1),
    buildSash(1),
    torsoPivot,
    slashArc,
  );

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

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: standPrimary,
    roughness: 0.22,
    metalness: 0.84,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    emissive: standEmissive,
    emissiveIntensity: 0.52 + (lvl - 1) * 0.05,
    transparent: true,
    opacity: 0.95,
  });

  const glowMat = new THREE.MeshPhysicalMaterial({
    color: lvl >= 10 ? '#fde047' : standEmissive,
    roughness: 0.14,
    metalness: 0.55,
    clearcoat: 0.85,
    emissive: standEmissive,
    emissiveIntensity: 1.45 + (lvl - 1) * 0.08,
    transparent: true,
    opacity: 0.96,
  });

  const faceAccentHex = lvl >= 7 ? '#fde047' : standEmissive;
  const faceGlowMat = new THREE.MeshBasicMaterial({ color: faceAccentHex });

  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: lvl >= 7 ? '#fde047' : standEmissive,
    roughness: 0.16,
    metalness: 0.92,
    clearcoat: 0.8,
    emissive: lvl >= 7 ? '#eab308' : standEmissive,
    emissiveIntensity: lvl >= 7 ? 0.55 : 0.35,
  });

  const heavyArmorMat = new THREE.MeshPhysicalMaterial({
    color: standPrimary,
    roughness: 0.25,
    metalness: 0.88,
    clearcoat: 0.5,
    emissive: standEmissive,
    emissiveIntensity: 0.24 + (lvl - 1) * 0.04,
  });

  // Heroic JoJo-Proportioned Sculpted Stand Anatomy (Zero boxy cubes!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.9, 0);
  bodyPivot.add(torsoPivot);

  const torsoScaleX = spiritId === 'benteng' ? 1.2 : spiritId === 'bayang' ? 0.92 : 1.04;
  const chestGeo = createSculptedLathe(
    [
      [0.34, -0.05], // Narrow chiseled waist
      [0.4, 0.22], // Sculpted oblique core
      [0.58, 0.6], // Ribcage sweep
      [0.72, 1.02], // Heroic broad V-taper chest
      [0.64, 1.3], // Trapezius collar
      [0.24, 1.44], // Neck base
    ],
    24,
    18,
    torsoScaleX,
    0.7,
  );
  const chest = new THREE.Mesh(chestGeo, armorMat);
  torsoPivot.add(chest);

  // Sculpted Heroic Pectoral Plates & Chiseled 6-Pack Abs
  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.28 * torsoScaleX, 16, 12), heavyArmorMat);
    pec.scale.set(1.08, 0.72, 0.54);
    pec.position.set(side * 0.25 * torsoScaleX, 0.98, 0.36);
    pec.rotation.y = side * 0.24;
    torsoPivot.add(pec);
  });
  for (let r = 0; r < 3; r++) {
    [-1, 1].forEach((side) => {
      const ab = new THREE.Mesh(new THREE.SphereGeometry(0.115 * torsoScaleX, 10, 8), glowMat);
      ab.scale.set(1.02, 0.75, 0.45);
      ab.position.set(side * 0.13 * torsoScaleX, 0.62 - r * 0.2, 0.34);
      torsoPivot.add(ab);
    });
  }

  // Tapered Ethereal Spectral Tail Wisps descending below Stand waist
  const wispPivot = new THREE.Group();
  wispPivot.position.set(0, -0.04, 0);
  for (let i = 0; i < 3; i++) {
    const wispGeo = createSculptedLathe(
      [
        [0.015, -1.05 + i * 0.18],
        [0.18 - i * 0.03, -0.45],
        [0.28 - i * 0.05, 0.0],
      ],
      14,
      10,
      0.95,
      0.65,
    );
    const wisp = new THREE.Mesh(wispGeo, i === 0 ? armorMat : glowMat);
    wisp.position.set((i - 1) * 0.22, 0, -0.07 * i);
    wispPivot.add(wisp);
  }
  torsoPivot.add(wispPivot);

  // Sculpted Curved JoJo Pauldrons
  const shGeo =
    spiritId === 'benteng'
      ? createSculptedLathe(
          [
            [0.26, -0.22],
            [0.34, 0.05],
            [0.24, 0.28],
          ],
          16,
          10,
          1.15,
          1.1,
        )
      : new THREE.SphereGeometry(0.38, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const shoulderL = new THREE.Mesh(shGeo, glowMat);
  shoulderL.position.set(-0.84 * torsoScaleX, 1.24, 0);
  shoulderL.rotation.z = spiritId === 'benteng' ? 0.28 : 0.56;
  const shoulderR = new THREE.Mesh(shGeo, glowMat);
  shoulderR.position.set(0.84 * torsoScaleX, 1.24, 0);
  shoulderR.rotation.z = spiritId === 'benteng' ? -0.28 : -0.56;
  torsoPivot.add(shoulderL, shoulderR);

  // Sculpted Humanoid Spirit Head (Jawline + Cranium + Nose-Guard + Glowing Visor Eyes + Crest)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.46, 0);
  torsoPivot.add(headPivot);

  const standNeck = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.2, 0],
        [0.165, 0.14],
        [0.175, 0.26],
      ],
      16,
      8,
    ),
    armorMat,
  );
  headPivot.add(standNeck);

  const headCranium = new THREE.SphereGeometry(0.35, 22, 18);
  headCranium.scale(0.88, 1.06, 1.0);
  const head = new THREE.Mesh(headCranium, armorMat);
  head.position.set(0, 0.44, 0.01);
  headPivot.add(head);

  // Chiseled Spirit Jawline & Helmet Nose-Guard
  const standJaw = new THREE.Mesh(
    createSculptedLathe(
      [
        [0.09, -0.12],
        [0.22, -0.02],
        [0.295, 0.12],
        [0.31, 0.22],
      ],
      18,
      10,
      0.85,
      1.02,
    ),
    heavyArmorMat,
  );
  standJaw.position.set(0, 0.28, 0.045);
  headPivot.add(standJaw);

  const noseGuard = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), goldTrimMat);
  noseGuard.position.set(0, 0.44, 0.34);
  noseGuard.rotation.x = 0.22;
  headPivot.add(noseGuard);

  // Fierce Glowing Spirit Eyes + Cheek Guard Fins
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 4, 8), faceGlowMat);
    eye.rotation.z = Math.PI / 2 - side * 0.24;
    eye.position.set(side * 0.12, 0.44, 0.325);
    headPivot.add(eye);
  });

  if (lvl >= 3) {
    const hornGeo = createSculptedLathe(
      [
        [0.075, 0],
        [0.048, 0.24],
        [0.018, 0.48],
        [0.004, 0.62 + (lvl >= 9 ? 0.18 : 0)],
      ],
      12,
      10,
    );
    const hornL = new THREE.Mesh(hornGeo, glowMat);
    hornL.position.set(-0.26, 0.62, 0.08);
    hornL.rotation.set(0.28, 0, 0.56);
    const hornR = new THREE.Mesh(hornGeo, glowMat);
    hornR.position.set(0.26, 0.62, 0.08);
    hornR.rotation.set(0.28, 0, -0.56);
    headPivot.add(hornL, hornR);
  }
  if (lvl >= 4) {
    const thirdEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), faceGlowMat);
    thirdEye.scale.set(0.85, 1.3, 0.6);
    thirdEye.position.set(0, 0.6, 0.335);
    headPivot.add(thirdEye);
  }
  if (lvl >= 5) {
    const chinGuard = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), goldTrimMat);
    chinGuard.scale.set(1.2, 0.62, 0.85);
    chinGuard.position.set(0, 0.22, 0.26);
    headPivot.add(chinGuard);
  }
  if (lvl >= 6) {
    const finGeo = createSculptedLathe(
      [
        [0.06, 0],
        [0.04, 0.22],
        [0.005, 0.44],
      ],
      10,
      8,
    );
    const finL = new THREE.Mesh(finGeo, faceGlowMat);
    finL.position.set(-0.32, 0.34, 0.1);
    finL.rotation.z = 1.05;
    const finR = new THREE.Mesh(finGeo, faceGlowMat);
    finR.position.set(0.32, 0.34, 0.1);
    finR.rotation.z = -1.05;
    headPivot.add(finL, finR);
  }
  if (lvl >= 7) {
    const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.66, 8), faceGlowMat);
    crownSpike.position.set(0, 1.02, 0.08);
    const sideSpGeo = new THREE.ConeGeometry(0.065, 0.44, 6);
    const cL = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cL.position.set(-0.2, 0.88, 0.08);
    cL.rotation.z = 0.28;
    const cR = new THREE.Mesh(sideSpGeo, faceGlowMat);
    cR.position.set(0.2, 0.88, 0.08);
    cR.rotation.z = -0.28;
    headPivot.add(crownSpike, cL, cR);
  }
  if (lvl >= 8) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.048, 8, 30), faceGlowMat);
    halo.position.set(0, 0.46, -0.34);
    headPivot.add(halo);
  }
  if (lvl >= 9) {
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.036, 8, 34), glowMat);
    outerHalo.position.set(0, 0.46, -0.44);
    headPivot.add(outerHalo);
  }
  if (lvl >= 10) {
    const starGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 1),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    starGem.position.set(0, 1.48, 0);
    headPivot.add(starGem);
  }

  const crest = new THREE.Mesh(
    spiritId === 'bara'
      ? new THREE.TorusGeometry(0.7, 0.07, 10, 28)
      : spiritId === 'bayang'
        ? new THREE.ConeGeometry(0.22, 0.92, 8)
        : spiritId === 'panah'
          ? new THREE.TorusGeometry(0.58, 0.055, 8, 22, Math.PI)
          : new THREE.ConeGeometry(0.26, 0.84, 8),
    glowMat,
  );
  crest.position.set(0, spiritId === 'bara' ? 0.45 : 0.88, spiritId === 'bara' ? -0.22 : 0);
  headPivot.add(crest);

  let coreGem: THREE.Mesh | undefined;
  if (lvl >= 2) {
    coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), faceGlowMat);
    coreGem.scale.set(1.05, 1.25, 0.55);
    coreGem.position.set(0, 0.96, 0.52);
    torsoPivot.add(coreGem);
  }

  if (lvl >= 3) {
    const guardGeo = new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    guardGeo.scale(1.1, 0.65, 1.25);
    const gL = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gL.position.set(-0.92 * torsoScaleX, 1.28, 0);
    gL.rotation.z = 0.52;
    const gR = new THREE.Mesh(guardGeo, lvl >= 7 ? goldTrimMat : heavyArmorMat);
    gR.position.set(0.92 * torsoScaleX, 1.28, 0);
    gR.rotation.z = -0.52;
    torsoPivot.add(gL, gR);
  }

  if (lvl >= 4) {
    const gorget = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.085, 8, 20),
      lvl >= 7 ? goldTrimMat : heavyArmorMat,
    );
    gorget.rotation.x = Math.PI / 2;
    gorget.position.set(0, 1.38, 0.04);
    torsoPivot.add(gorget);

    const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 10, 22), goldTrimMat);
    waistBelt.rotation.x = Math.PI / 2;
    waistBelt.scale.set(1.05, 0.78, 1);
    waistBelt.position.set(0, -0.02, 0);
    torsoPivot.add(waistBelt);
  }

  if (lvl >= 6) {
    const finBackGeo = createSculptedLathe(
      [
        [0.02, -0.1],
        [0.14, 0.35],
        [0.06, 0.88],
      ],
      10,
      8,
      0.55,
      1.15,
    );
    const fbL = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbL.position.set(-0.32, 0.52, -0.48);
    fbL.rotation.set(-0.32, -0.2, 0.16);
    const fbR = new THREE.Mesh(finBackGeo, heavyArmorMat);
    fbR.position.set(0.32, 0.52, -0.48);
    fbR.rotation.set(-0.32, 0.2, -0.16);
    torsoPivot.add(fbL, fbR);
  }

  let wingPivotL: THREE.Group | undefined;
  let wingPivotR: THREE.Group | undefined;
  if (lvl >= 7 || spiritId === 'panah' || spiritId === 'bara') {
    const bladeCount = lvl >= 9 ? 3 : lvl >= 7 ? 2 : 1;
    wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.5, 1.02, -0.48);
    wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.5, 1.02, -0.48);

    for (let i = 0; i < bladeCount; i++) {
      const len = (lvl >= 7 ? 1.58 : 1.1) - i * 0.2;
      const bladeGeo = createSculptedLathe(
        [
          [0.01, 0],
          [0.11, len * 0.35],
          [0.08, len * 0.78],
          [0.005, len],
        ],
        8,
        8,
        0.35,
        1.0,
      );
      const bL = new THREE.Mesh(bladeGeo, i === 0 && lvl >= 7 ? goldTrimMat : glowMat);
      bL.position.set(-0.1, 0.2 - i * 0.25, -0.1 * i);
      bL.rotation.z = 1.08 + i * 0.28;
      wingPivotL.add(bL);

      const bR = new THREE.Mesh(bladeGeo, i === 0 && lvl >= 7 ? goldTrimMat : glowMat);
      bR.position.set(0.1, 0.2 - i * 0.25, -0.1 * i);
      bR.rotation.z = -(1.08 + i * 0.28);
      wingPivotR.add(bR);
    }
    torsoPivot.add(wingPivotL, wingPivotR);
  }

  if (lvl >= 8) {
    const mantleGeo = createSculptedLathe(
      [
        [0.58, -1.2],
        [0.48, -0.4],
        [0.36, 0.2],
      ],
      14,
      10,
      1.1,
      0.16,
    );
    const mantle = new THREE.Mesh(mantleGeo, heavyArmorMat);
    mantle.position.set(0, 0.9, -0.48);
    mantle.rotation.x = 0.2;
    torsoPivot.add(mantle);
  }

  if (lvl >= 9) {
    const crestShield = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), goldTrimMat);
    crestShield.scale.set(1.2, 0.88, 0.38);
    crestShield.position.set(0, 0.96, 0.52);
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
        new THREE.OctahedronGeometry(lvl >= 10 ? 0.22 : 0.15, 1),
        i % 2 === 0 && lvl >= 10 ? goldTrimMat : glowMat,
      );
      shard.scale.set(0.6, 1.85, 0.42);
      shard.position.set(Math.cos(ang) * 1.62, Math.sin(ang * 2) * 0.25, Math.sin(ang) * 1.62);
      shard.rotation.y = -ang;
      armorOrbitGroup.add(shard);
    }
    torsoPivot.add(armorOrbitGroup);
  }

  // Sculpted Muscular Stand Arms + Articulated Armored Fists / Spirit Weaponry
  const upperArmStandGeo = createSculptedLathe(
    [
      [0.145, -0.46], // Elbow
      [0.195, -0.24], // Bicep bulge
      [0.185, -0.06],
      [0.14, 0.04],
    ],
    18,
    12,
    0.96,
    1.04,
  );
  const forearmStandGeo = createSculptedLathe(
    [
      [0.115, -0.44], // Wrist
      [0.165, -0.24], // Forearm muscle
      [0.18, -0.08],
      [0.145, 0.02],
    ],
    18,
    12,
    0.96,
    1.04,
  );

  const buildStandArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.92 * torsoScaleX, 1.12, 0.08);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), armorMat);
    const upperStand = new THREE.Mesh(upperArmStandGeo, armorMat);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.46, 0);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), heavyArmorMat);
    const forearm = new THREE.Mesh(forearmStandGeo, lvl >= 2 ? heavyArmorMat : armorMat);

    // Sculpted Armored Spirit Hand (fingers + knuckle ridge + glowing aura)
    const hand = buildAnatomicalHand(glowMat, lvl >= 6 ? goldTrimMat : glowMat, side, 1.75);
    hand.position.set(0, -0.46, 0.02);

    if (spiritId === 'bayang') {
      const blade = new THREE.Mesh(
        createSculptedLathe(
          [
            [0.004, 0],
            [0.075, 0.35],
            [0.055, 0.85],
            [0.1, 1.18],
          ],
          10,
          12,
          0.35,
          1.15,
        ),
        glowMat,
      );
      blade.rotation.x = -Math.PI / 2;
      blade.position.set(0, -0.52, 1.15);
      forearmPivot.add(blade);
    } else if (spiritId === 'benteng' && side === -1) {
      const bastionShield = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.16, 6), glowMat);
      bastionShield.rotation.z = Math.PI / 2;
      bastionShield.position.set(-0.22, -0.34, 0.18);
      forearmPivot.add(bastionShield);
    } else if (spiritId === 'panah') {
      if (side === -1) {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 22, Math.PI), glowMat);
        bow.rotation.y = Math.PI / 2;
        bow.position.set(0, -0.42, 0.32);
        forearmPivot.add(bow);
      } else {
        const astralArrow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.05, 8), glowMat);
        astralArrow.rotation.x = Math.PI / 2;
        astralArrow.position.set(0, -0.46, 0.62);
        forearmPivot.add(astralArrow);
      }
    }

    if (lvl >= 6) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 6), glowMat);
      spike.position.set(side * 0.24, -0.18, -0.05);
      spike.rotation.z = -side * Math.PI / 2;
      forearmPivot.add(spike);
    }

    forearmPivot.add(elbow, forearm, hand);
    armPivot.add(deltoid, upperStand, forearmPivot);
    return { armPivot, forearmPivot };
  };

  const standArmL = buildStandArm(-1);
  const standArmR = buildStandArm(1);
  torsoPivot.add(standArmL.armPivot, standArmR.armPivot);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.58, 36),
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
    new THREE.RingGeometry(1.75, 1.94, 36),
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
    rig.bodyPivot.position.y = skillSlot === 2 ? Math.abs(Math.sin(elapsed * 7.5)) * 0.68 : 0.08 + pulse * 0.04;
    rig.bodyPivot.rotation.x = skillSlot === 2 ? 0.22 : -0.1;
    rig.armPivotL.rotation.set(-1.45 + pulse * 0.24, 0, -0.4);
    rig.armPivotR.rotation.set(-1.75 - pulse * 0.28, 0, 0.4);
    rig.legPivotL.rotation.x = isMoving ? Math.sin(walkPhase) * 0.6 : -0.38;
    rig.legPivotR.rotation.x = isMoving ? -Math.sin(walkPhase) * 0.6 : 0.38;
    rig.cape.rotation.x = 0.62 + Math.sin(elapsed * 18) * 0.16;
    rig.weaponGlow.scale.setScalar(1.6);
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
    applyJoints(0.24 * swing, -0.58 * swing, swing * 0.1, -0.14, -1.25, -0.12, 0.58, 0.44, 0.5 * Math.abs(swing));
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

export function animateStandRig(
  stand: StandRig,
  opts: {
    elapsed: number;
    dt: number;
    skillSlot: 0 | 1 | 2 | 3;
    skillKind: SkillKind;
    actionHint?: 'idle' | 'ready' | 'brace' | 'attack' | 'rage' | 'victory' | 'team_combo';
  },
): void {
  const { elapsed, dt, skillSlot, skillKind, actionHint } = opts;
  stand.auraRing.rotation.z += dt * (skillSlot === 3 || actionHint === 'team_combo' ? 6.4 : 3.2);
  stand.auraRingOuter.rotation.z -= dt * (actionHint === 'team_combo' ? 4.4 : 2.5);
  stand.crest.rotation.y += dt * 3.0;

  if (stand.coreGem) {
    stand.coreGem.rotation.y += dt * (skillSlot === 3 ? 6.2 : 2.8);
    stand.coreGem.scale.setScalar(1 + Math.sin(elapsed * (skillSlot === 3 ? 16 : 6)) * 0.2);
  }
  if (stand.wingPivotL && stand.wingPivotR) {
    const flare =
      (skillSlot === 3 || actionHint === 'ready' || actionHint === 'team_combo' ? 0.48 : 0.16) +
      Math.sin(elapsed * (skillSlot === 3 ? 12 : 4.5)) * 0.18;
    stand.wingPivotL.rotation.y = flare;
    stand.wingPivotR.rotation.y = -flare;
  }
  if (stand.armorOrbitGroup) {
    stand.armorOrbitGroup.rotation.y += dt * (skillSlot === 3 || actionHint === 'team_combo' ? 5.6 : 2.2);
  }
  if (stand.wispPivot) {
    stand.wispPivot.rotation.x = 0.24 + Math.sin(elapsed * 8.2) * 0.22;
    stand.wispPivot.rotation.z = Math.cos(elapsed * 5.6) * 0.16;
  }

  const tp = stand.torsoPivot;
  const hp = stand.headPivot;
  const fl = stand.forearmPivotL;
  const fr = stand.forearmPivotR;

  if (actionHint === 'team_combo') {
    const p1 = Math.sin(elapsed * 42);
    const p2 = Math.sin(elapsed * 42 + Math.PI);
    stand.bodyPivot.position.y = 0.22 + Math.sin(elapsed * 14) * 0.14;
    if (tp) tp.rotation.set(0.32, p1 * 0.28, Math.cos(elapsed * 18) * 0.08);
    if (hp) hp.rotation.set(-0.18, -p1 * 0.16, 0);
    stand.armPivotL.rotation.set(-1.55 + p1 * 0.78, 0, 0.18);
    stand.armPivotR.rotation.set(-1.55 + p2 * 0.78, 0, -0.18);
    if (fl) fl.rotation.set(-0.35 + p1 * 0.42, 0, 0);
    if (fr) fr.rotation.set(-0.35 + p2 * 0.42, 0, 0);
    return;
  }

  if (actionHint === 'ready') {
    const pulse = Math.sin(elapsed * 18);
    stand.bodyPivot.position.y = 0.28 + pulse * 0.09;
    if (tp) tp.rotation.set(-0.2, -0.42, 0.06);
    if (hp) hp.rotation.set(0.14, 0.24, 0);
    stand.armPivotL.rotation.set(-1.22, 0, 0.72);
    stand.armPivotR.rotation.set(-1.52, 0, -0.72);
    if (fl) fl.rotation.set(-0.85, 0, 0);
    if (fr) fr.rotation.set(-1.05, 0, 0);
    return;
  }

  if (actionHint === 'brace') {
    stand.bodyPivot.position.y = 0.06;
    if (tp) tp.rotation.set(0.2, -0.28, 0);
    if (hp) hp.rotation.set(-0.14, 0.2, 0);
    stand.armPivotL.rotation.set(-1.48, 0, -0.48);
    stand.armPivotR.rotation.set(-1.58, 0, 0.48);
    if (fl) fl.rotation.set(-1.6, 0, 0);
    if (fr) fr.rotation.set(-1.6, 0, 0);
    return;
  }

  if (skillKind === 'rush' && (skillSlot > 0 || actionHint === 'attack')) {
    const p1 = Math.sin(elapsed * 36);
    const p2 = Math.sin(elapsed * 36 + Math.PI);
    stand.bodyPivot.position.y = 0.16 + Math.sin(elapsed * 12) * 0.14;
    if (tp) tp.rotation.set(0.26, p1 * 0.24, 0);
    if (hp) hp.rotation.set(-0.15, -p1 * 0.14, 0);
    stand.armPivotL.rotation.set(-1.42 + p1 * 0.68, 0, 0.14);
    stand.armPivotR.rotation.set(-1.42 + p2 * 0.68, 0, -0.14);
    if (fl) fl.rotation.set(-0.42 + p1 * 0.38, 0, 0);
    if (fr) fr.rotation.set(-0.42 + p2 * 0.38, 0, 0);
  } else if (skillKind === 'dash_slam' || skillSlot === 2) {
    const slamWave = Math.sin(elapsed * 12);
    stand.bodyPivot.position.y = 0.36 + slamWave * 0.24;
    if (tp) tp.rotation.set(0.3 + slamWave * 0.16, 0, 0);
    if (hp) hp.rotation.set(-0.16, 0, 0);
    stand.armPivotL.rotation.set(-1.28 + slamWave * 0.92, 0, 0.28);
    stand.armPivotR.rotation.set(-1.28 + slamWave * 0.92, 0, -0.28);
    if (fl) fl.rotation.set(-0.35, 0, 0);
    if (fr) fr.rotation.set(-0.35, 0, 0);
  } else if (skillKind === 'snipe_beam' || skillKind === 'projectile') {
    stand.bodyPivot.position.y = 0.24 + Math.sin(elapsed * 6.5) * 0.1;
    if (tp) tp.rotation.set(0.12, -0.48, 0);
    if (hp) hp.rotation.set(0, 0.35, 0);
    stand.armPivotL.rotation.set(-1.45, 0.25, 0.1);
    stand.armPivotR.rotation.set(-1.25, -0.35, -0.18 + Math.sin(elapsed * 14) * 0.16);
    if (fl) fl.rotation.set(-0.15, 0, 0);
    if (fr) fr.rotation.set(-1.15, 0, 0);
  } else if (skillSlot === 3 || actionHint === 'rage' || actionHint === 'victory') {
    const swell = Math.sin(elapsed * 9.5);
    stand.bodyPivot.position.y = 0.32 + swell * 0.18;
    if (tp) tp.rotation.set(-0.18, Math.sin(elapsed * 4.5) * 0.24, 0);
    if (hp) hp.rotation.set(-0.14, 0, 0);
    stand.armPivotL.rotation.set(-1.92, 0, 0.7);
    stand.armPivotR.rotation.set(-1.92, 0, -0.7);
    if (fl) fl.rotation.set(-0.4, 0, 0);
    if (fr) fr.rotation.set(-0.4, 0, 0);
  } else {
    const hover = Math.sin(elapsed * 3.8);
    stand.bodyPivot.position.y = 0.26 + hover * 0.16;
    if (tp) tp.rotation.set(0.08 + hover * 0.04, -0.2, Math.cos(elapsed * 2.2) * 0.05);
    if (hp) hp.rotation.set(-0.04, 0.14, 0);
    stand.armPivotL.rotation.set(-0.55 + hover * 0.12, 0, 0.3);
    stand.armPivotR.rotation.set(-0.65 - hover * 0.12, 0, -0.3);
    if (fl) fl.rotation.set(-0.95, 0, 0);
    if (fr) fr.rotation.set(-0.95, 0, 0);
  }
}
