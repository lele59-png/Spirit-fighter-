import * as THREE from 'three';
import { ArenaStageId } from '../types/game.ts';
import { STAGE_HALF_X } from './fighterSim.ts';

export interface ArenaStageHandles {
  stageGroup: THREE.Group;
  eclipseDisc: THREE.Mesh | null;
  searchBeamL: THREE.Mesh | null;
  searchBeamR: THREE.Mesh | null;
  flamePillars: THREE.Mesh[];
  monoliths: { mesh: THREE.Mesh; baseY: number; phase: number }[];
  wallGlowL: THREE.Mesh | null;
  wallGlowR: THREE.Mesh | null;
  lavaMesh: THREE.Mesh | null;
  emberColors: [string, string];
  baseRimL: number;
  baseRimR: number;
  emberVyMin: number;
  emberVySpan: number;
  emberGravity: number;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimLColor: string;
  rimRColor: string;
}

function createStageFloorTextures(
  stageId: ArenaStageId,
  maxAnisotropy: number,
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  if (stageId === 'bandar_malam') {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.58);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.55, '#0f172a');
    grad.addColorStop(1, '#070b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Helipad concrete grid panels
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 16; i++) {
      const p = (i / 16) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Subtle rain-speckle asphalt variation
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 24 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgba(${v},${v + 12},${v + 30},0.18)`;
      ctx.fillRect(x, y, 2 + Math.random() * 5, 2 + Math.random() * 5);
    }

    // Neon center emblem
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(56,189,248,0.85)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(236,72,153,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    // Diagonal hazard edge chevrons
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-size * 0.44, -size * 0.34);
    ctx.lineTo(size * 0.44, -size * 0.34);
    ctx.moveTo(-size * 0.44, size * 0.34);
    ctx.lineTo(size * 0.44, size * 0.34);
    ctx.stroke();
    ctx.restore();
  } else if (stageId === 'kuil_purba') {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.58);
    grad.addColorStop(0, '#44372c');
    grad.addColorStop(0.55, '#2b221c');
    grad.addColorStop(1, '#181210');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Carved courtyard stone tiles
    ctx.strokeStyle = 'rgba(15,10,8,0.58)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 10; i++) {
      const p = (i / 10) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Subtle stone weathering & moss specks
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const isMoss = Math.random() > 0.82;
      ctx.fillStyle = isMoss
        ? 'rgba(54,83,42,0.16)'
        : `rgba(${68 + Math.floor(Math.random() * 28)},${55 + Math.floor(Math.random() * 22)},${40 + Math.floor(Math.random() * 18)},0.16)`;
      ctx.fillRect(x, y, 2 + Math.random() * 6, 2 + Math.random() * 6);
    }

    // Golden sacred temple mandala
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(245,158,11,0.78)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.31, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220,38,38,0.68)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253,224,71,0.5)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (k * Math.PI) / 4;
        const px = Math.cos(a) * size * 0.25;
        const py = Math.sin(a) * size * 0.25;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // gunung_berapi — cracked obsidian & glowing lava seams
    const grad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.56);
    grad.addColorStop(0, '#1e1b22');
    grad.addColorStop(0.55, '#131118');
    grad.addColorStop(1, '#09070b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 16; i++) {
      const p = (i / 16) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 14 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgba(${v},${v},${v + 5},0.16)`;
      ctx.fillRect(x, y, 1 + Math.random() * 5, 1 + Math.random() * 5);
    }

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(220,38,38,0.68)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.31, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245,158,11,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.27, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(239,68,68,0.34)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (k * Math.PI) / 4;
        const px = Math.cos(a) * size * 0.27;
        const py = Math.sin(a) * size * 0.27;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    // Glowing magma fissures near outer deck edges
    ctx.strokeStyle = 'rgba(249,115,22,0.62)';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 20; i++) {
      const startX =
        i % 2 === 0 ? size * (0.04 + Math.random() * 0.22) : size * (0.74 + Math.random() * 0.22);
      let x = startX;
      let y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (Math.random() - 0.5) * 75;
        y += (Math.random() - 0.5) * 75;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = stageId === 'bandar_malam' ? '#3d3d3d' : stageId === 'kuil_purba' ? '#a6a6a6' : '#585858';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 95; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rad = 18 + Math.random() * 64;
    const g = rctx.createRadialGradient(px, py, 2, px, py, rad);
    const dark = Math.random() > 0.45;
    g.addColorStop(0, dark ? 'rgba(22,22,22,0.72)' : 'rgba(185,185,185,0.45)');
    g.addColorStop(1, 'rgba(90,90,90,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);

  return { map, roughnessMap };
}

function createSkyscraperWindowTexture(accentHex: string, secondaryHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, 256, 512);

  for (let r = 2; r < 30; r++) {
    for (let col = 1; col < 9; col++) {
      const lit = Math.random() > 0.42;
      if (!lit) continue;
      const pick = Math.random();
      ctx.fillStyle =
        pick > 0.72
          ? accentHex
          : pick > 0.52
            ? secondaryHex
            : pick > 0.25
              ? '#e0f2fe'
              : '#fde68a';
      ctx.globalAlpha = 0.55 + Math.random() * 0.45;
      ctx.fillRect(col * 25 + 3, r * 16 + 3, 14, 9);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArenaStage(
  scene: THREE.Scene,
  stageId: ArenaStageId,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): ArenaStageHandles {
  const stageGroup = new THREE.Group();
  scene.add(stageGroup);
  const { map, roughnessMap } = createStageFloorTextures(stageId, maxAnisotropy);

  const deckGeo = new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 1.2, 9.6);
  const deckMat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: stageId === 'bandar_malam' ? 0.34 : stageId === 'kuil_purba' ? 0.74 : 0.46,
    metalness: stageId === 'bandar_malam' ? 0.48 : stageId === 'kuil_purba' ? 0.08 : 0.32,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, -0.6, 0);
  deck.receiveShadow = true;
  stageGroup.add(deck);

  const flamePillars: THREE.Mesh[] = [];
  const monoliths: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  let eclipseDisc: THREE.Mesh | null = null;
  let searchBeamL: THREE.Mesh | null = null;
  let searchBeamR: THREE.Mesh | null = null;
  let wallGlowL: THREE.Mesh | null = null;
  let wallGlowR: THREE.Mesh | null = null;
  let lavaMesh: THREE.Mesh | null = null;

  if (stageId === 'bandar_malam') {
    // Deep city canyon below rooftop helipad
    const floorVoid = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 140),
      new THREE.MeshStandardMaterial({ color: '#050814', roughness: 0.9, metalness: 0.2 }),
    );
    floorVoid.rotation.x = -Math.PI / 2;
    floorVoid.position.set(0, -14, -30);
    stageGroup.add(floorVoid);

    // Front neon edge strip
    const frontStrip = new THREE.Mesh(
      new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 0.12, 0.16),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 1.75,
        metalness: 0.6,
        roughness: 0.2,
      }),
    );
    frontStrip.position.set(0, -0.02, 4.8);
    stageGroup.add(frontStrip);

    // Corner rooftop steel frames with cyan & magenta light bars
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.3,
      metalness: 0.88,
    });
    const wallGlowMatL = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.7,
      roughness: 0.15,
    });
    const wallGlowMatR = new THREE.MeshStandardMaterial({
      color: '#f472b6',
      emissive: '#db2777',
      emissiveIntensity: 1.7,
      roughness: 0.15,
    });

    [-1, 1].forEach((side) => {
      const wx = side * (STAGE_HALF_X + 0.95);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.6, 1.3), steelMat);
      pillar.position.set(wx, 3.3, -1.6);
      pillar.castShadow = !isSoftwareGl;
      stageGroup.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.8), steelMat);
      cap.position.set(wx, 6.65, -1.6);
      stageGroup.add(cap);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.55, 2.2), steelMat);
      base.position.set(wx, 0.275, -1.6);
      stageGroup.add(base);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 5.8, 0.24),
        side < 0 ? wallGlowMatL : wallGlowMatR,
      );
      strip.position.set(wx - side * 0.44, 3.0, -0.95);
      stageGroup.add(strip);
      if (side < 0) wallGlowL = strip;
      else wallGlowR = strip;
    });

    // Back neon billboard arch frame
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -9.2);
    [-6.2, 6.2].forEach((ax) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 11.4, 0.95), steelMat);
      pylon.position.set(ax, 5.7, 0);
      archGroup.add(pylon);
    });
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.7, 0.9), steelMat);
    beamTop.position.set(0, 10.6, 0);
    archGroup.add(beamTop);
    const neonSign = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.26, 0.35),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    );
    neonSign.position.set(0, 10.15, 0.35);
    const neonSignLower = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.18, 0.3),
      new THREE.MeshBasicMaterial({ color: '#ec4899' }),
    );
    neonSignLower.position.set(0, 9.7, 0.35);
    archGroup.add(neonSign, neonSignLower);
    stageGroup.add(archGroup);

    // Dense Night City Skyline with glowing window grids
    const winTexA = createSkyscraperWindowTexture('#38bdf8', '#f472b6');
    const winTexB = createSkyscraperWindowTexture('#818cf8', '#fde047');
    const bldgData: [number, number, number, number, number][] = [
      [-26, -24, 5.8, 28, -5],
      [-19, -22, 4.6, 22, -4],
      [-13, -27, 6.2, 34, -6],
      [-7, -23, 4.8, 25, -4],
      [0, -31, 7.6, 38, -7],
      [7, -24, 5.2, 27, -5],
      [13, -28, 6.4, 33, -6],
      [19, -21, 4.8, 23, -4],
      [26, -25, 6.0, 30, -5],
      [-16, -15, 3.6, 14, -4],
      [16, -15, 3.8, 15, -4],
    ];
    bldgData.forEach(([bx, bz, bw, bh, baseOffset], idx) => {
      const mat = new THREE.MeshStandardMaterial({
        map: idx % 2 === 0 ? winTexA : winTexB,
        emissiveMap: idx % 2 === 0 ? winTexA : winTexB,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.72,
        roughness: 0.4,
        metalness: 0.7,
      });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw * 0.78), mat);
      tower.position.set(bx, bh * 0.5 + baseOffset - 6, bz);
      stageGroup.add(tower);

      // Rooftop beacon
      if (idx % 3 === 0) {
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? '#ef4444' : '#38bdf8' }),
        );
        beacon.position.set(bx, bh + baseOffset - 5.6, bz);
        stageGroup.add(beacon);
      }
    });

    // Night cyan moon halo
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, 7.4, -22);
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 36),
      new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
    );
    const moonRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.14, 10, 48),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 }),
    );
    moonGroup.add(moonDisc, moonRing);
    stageGroup.add(moonGroup);
    eclipseDisc = moonRing;

    // Floating holographic drone beacons
    const holoMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.8,
    });
    [
      [-9.5, 4.6, -7.2, 0.3],
      [9.5, 4.8, -7.2, 3.4],
    ].forEach(([mx, my, mz, phase]) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), holoMat);
      m.position.set(mx, my, mz);
      stageGroup.add(m);
      monoliths.push({ mesh: m, baseY: my, phase });
    });

    // Sweeping city searchlights
    const beamGeo = new THREE.ConeGeometry(2.1, 28, 16, 1, true);
    searchBeamL = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    searchBeamL.position.set(-9.5, 11, -13);
    searchBeamL.rotation.z = -0.24;
    stageGroup.add(searchBeamL);

    searchBeamR = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#ec4899',
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    searchBeamR.position.set(9.5, 11, -13);
    searchBeamR.rotation.z = 0.24;
    stageGroup.add(searchBeamR);

    return {
      stageGroup,
      eclipseDisc,
      searchBeamL,
      searchBeamR,
      flamePillars,
      monoliths,
      wallGlowL,
      wallGlowR,
      lavaMesh,
      emberColors: ['#38bdf8', '#f472b6'],
      baseRimL: 2.15,
      baseRimR: 2.15,
      emberVyMin: -4.2,
      emberVySpan: -2.0,
      emberGravity: 0,
      skyColor: '#050918',
      fogColor: '#091026',
      fogDensity: 0.016,
      hemiSky: '#7dd3fc',
      hemiGround: '#1e1b4b',
      hemiIntensity: 0.78,
      keyColor: '#e0f2fe',
      keyIntensity: 2.35,
      rimLColor: '#38bdf8',
      rimRColor: '#ec4899',
    };
  }

  if (stageId === 'kuil_purba') {
    // Extended misty temple courtyard terrace
    const terrace = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 130),
      new THREE.MeshStandardMaterial({ color: '#1b1412', roughness: 0.94, metalness: 0.05 }),
    );
    terrace.rotation.x = -Math.PI / 2;
    terrace.position.set(0, -1.35, -18);
    stageGroup.add(terrace);

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      emissive: '#92400e',
      emissiveIntensity: 0.65,
      metalness: 0.85,
      roughness: 0.28,
    });
    const crimsonWoodMat = new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      roughness: 0.56,
      metalness: 0.14,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#44403c',
      roughness: 0.86,
      metalness: 0.06,
    });

    const frontEdge = new THREE.Mesh(
      new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 0.16, 0.22),
      goldMat,
    );
    frontEdge.position.set(0, -0.02, 4.8);
    stageGroup.add(frontEdge);

    // Side Carved Stone Columns with warm lantern glows
    const wallGlowMatL = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#d97706',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const wallGlowMatR = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#dc2626',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });

    [-1, 1].forEach((side) => {
      const wx = side * (STAGE_HALF_X + 0.95);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 6.2, 8), crimsonWoodMat);
      col.position.set(wx, 3.1, -1.6);
      col.castShadow = !isSoftwareGl;
      stageGroup.add(col);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.7, 1.8), stoneMat);
      base.position.set(wx, 0.35, -1.6);
      stageGroup.add(base);

      const eave = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.32, 2.0), stoneMat);
      eave.position.set(wx, 6.25, -1.6);
      stageGroup.add(eave);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 1.4, 0.32),
        side < 0 ? wallGlowMatL : wallGlowMatR,
      );
      strip.position.set(wx - side * 0.48, 3.9, -1.0);
      stageGroup.add(strip);
      if (side < 0) wallGlowL = strip;
      else wallGlowR = strip;
    });

    // Monumental Ancient Torii / Pagoda Temple Gate
    const torii = new THREE.Group();
    torii.position.set(0, 0, -9.8);
    [-6.2, 6.2].forEach((gx) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.76, 11.8, 12), crimsonWoodMat);
      pillar.position.set(gx, 5.9, 0);
      torii.add(pillar);
      const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 1.2, 8), stoneMat);
      stoneBase.position.set(gx, 0.6, 0);
      torii.add(stoneBase);
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.09, 8, 24), goldMat);
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.set(gx, 2.8, 0);
      torii.add(goldBand);
    });
    const kasagiTop = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.95, 1.5), stoneMat);
    kasagiTop.position.set(0, 11.4, 0);
    const kasagiGold = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.28, 1.65), goldMat);
    kasagiGold.position.set(0, 11.95, 0);
    const nukiBeam = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.65, 0.9), crimsonWoodMat);
    nukiBeam.position.set(0, 8.9, 0);
    const crestPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.45), goldMat);
    crestPlaque.position.set(0, 10.15, 0.45);
    torii.add(kasagiTop, kasagiGold, nukiBeam, crestPlaque);
    stageGroup.add(torii);

    // Traditional Stone Lanterns (Toro) along back edge
    [-8.2, -3.6, 3.6, 8.2].forEach((lx) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.55, 6), stoneMat);
      stand.position.set(lx, 0.775, -5.0);
      stageGroup.add(stand);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.65, 0.68),
        new THREE.MeshBasicMaterial({ color: '#fde047' }),
      );
      box.position.set(lx, 1.85, -5.0);
      stageGroup.add(box);
      flamePillars.push(box);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.52, 4), stoneMat);
      roof.position.set(lx, 2.4, -5.0);
      roof.rotation.y = Math.PI / 4;
      stageGroup.add(roof);
    });

    // Golden rising harvest moon + drifting spirit rune rings
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, 6.9, -18.5);
    const moonCore = new THREE.Mesh(
      new THREE.CircleGeometry(4.0, 36),
      new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
    );
    const moonHalo = new THREE.Mesh(
      new THREE.TorusGeometry(4.75, 0.14, 10, 48),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.72 }),
    );
    moonGroup.add(moonCore, moonHalo);
    stageGroup.add(moonGroup);
    eclipseDisc = moonHalo;

    // 4 Floating Golden Temple Seal Monoliths
    const sealMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.24,
    });
    [
      [-9.8, 4.5, -9.0, 0.6],
      [-6.5, 6.5, -13.0, 1.9],
      [6.5, 6.5, -13.0, 3.2],
      [9.8, 4.5, -9.0, 4.7],
    ].forEach(([mx, my, mz, phase]) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), sealMat);
      m.scale.set(0.65, 1.9, 0.65);
      m.position.set(mx, my, mz);
      stageGroup.add(m);
      monoliths.push({ mesh: m, baseY: my, phase });
    });

    // Distant misty pagoda mountains
    const hillMat = new THREE.MeshStandardMaterial({ color: '#21181c', roughness: 0.96 });
    [
      [-20, -29, 14, 18],
      [-10, -33, 12, 16],
      [0, -36, 16, 20],
      [11, -32, 13, 17],
      [21, -28, 15, 19],
    ].forEach(([x, z, r, h]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      m.position.set(x, h * 0.4 - 2.5, z);
      stageGroup.add(m);
    });

    return {
      stageGroup,
      eclipseDisc,
      searchBeamL,
      searchBeamR,
      flamePillars,
      monoliths,
      wallGlowL,
      wallGlowR,
      lavaMesh,
      emberColors: ['#fde047', '#f59e0b'],
      baseRimL: 1.85,
      baseRimR: 2.0,
      emberVyMin: 0.55,
      emberVySpan: 1.15,
      emberGravity: 0,
      skyColor: '#140c14',
      fogColor: '#1d1217',
      fogDensity: 0.018,
      hemiSky: '#fde68a',
      hemiGround: '#451a03',
      hemiIntensity: 0.85,
      keyColor: '#fef3c7',
      keyIntensity: 2.4,
      rimLColor: '#fbbf24',
      rimRColor: '#dc2626',
    };
  }

  // Default: gunung_berapi — Volcanic Caldera Peak
  const canyonMat = new THREE.MeshStandardMaterial({
    color: '#11090d',
    roughness: 0.9,
    metalness: 0.1,
  });
  const canyon = new THREE.Mesh(new THREE.PlaneGeometry(160, 130), canyonMat);
  canyon.rotation.x = -Math.PI / 2;
  canyon.position.set(0, -4.5, -20);
  stageGroup.add(canyon);

  const magmaMat = new THREE.MeshBasicMaterial({
    color: '#dc2626',
    transparent: true,
    opacity: 0.72,
  });
  lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(64, 24), magmaMat);
  lavaMesh.rotation.x = -Math.PI / 2;
  lavaMesh.position.set(0, -3.1, -13);
  stageGroup.add(lavaMesh);

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#991b1b',
    emissiveIntensity: 1.35,
    metalness: 0.78,
    roughness: 0.24,
  });
  const frontRail = new THREE.Mesh(new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 0.1, 0.14), trimMat);
  frontRail.position.set(0, -0.02, 4.8);
  stageGroup.add(frontRail);

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#201a1e',
    roughness: 0.36,
    metalness: 0.82,
  });
  const wallGlowMatL = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#ea580c',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const wallGlowMatR = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#b91c1c',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  [-1, 1].forEach((side) => {
    const wx = side * (STAGE_HALF_X + 0.95);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 1.4), steelMat);
    pillar.position.set(wx, 3.1, -1.6);
    pillar.castShadow = !isSoftwareGl;
    stageGroup.add(pillar);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.2), steelMat);
    base.position.set(wx, 0.275, -1.6);
    stageGroup.add(base);

    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 5.4, 0.24),
      side < 0 ? wallGlowMatL : wallGlowMatR,
    );
    strip.position.set(wx - side * 0.46, 2.9, -0.95);
    stageGroup.add(strip);
    if (side < 0) wallGlowL = strip;
    else wallGlowR = strip;
  });

  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, -9.8);
  const gateMat = new THREE.MeshStandardMaterial({
    color: '#1c1416',
    roughness: 0.44,
    metalness: 0.68,
  });
  [-5.8, 5.8].forEach((gx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.78, 12.2, 8), gateMat);
    col.position.set(gx, 5.8, 0);
    gateGroup.add(col);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.1, 8, 20), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(gx, 2.6, 0);
    gateGroup.add(ring);
  });
  const lintelTop = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.9, 1.3), gateMat);
  lintelTop.position.set(0, 11.4, 0);
  const lintelMid = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.55, 0.95), trimMat);
  lintelMid.position.set(0, 9.2, 0);
  gateGroup.add(lintelTop, lintelMid);
  stageGroup.add(gateGroup);

  const eclipseGroup = new THREE.Group();
  eclipseGroup.position.set(0, 6.2, -16.5);
  const moonCore = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 36),
    new THREE.MeshBasicMaterial({ color: '#140608' }),
  );
  const moonRim = new THREE.Mesh(
    new THREE.TorusGeometry(4.35, 0.28, 12, 48),
    new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.95 }),
  );
  const moonOuter = new THREE.Mesh(
    new THREE.TorusGeometry(5.15, 0.08, 8, 48),
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.65 }),
  );
  eclipseGroup.add(moonCore, moonRim, moonOuter);
  stageGroup.add(eclipseGroup);
  eclipseDisc = moonOuter;

  const monoMat = new THREE.MeshStandardMaterial({
    color: '#1b1116',
    roughness: 0.35,
    metalness: 0.85,
    emissive: '#9a3412',
    emissiveIntensity: 0.58,
  });
  [
    [-10.2, 4.4, -10.5, 0.4],
    [-6.8, 6.2, -14.0, 1.7],
    [6.8, 6.0, -14.0, 3.1],
    [10.2, 4.6, -10.5, 4.5],
  ].forEach(([mx, my, mz, phase]) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), monoMat);
    m.scale.set(0.7, 2.2, 0.7);
    m.position.set(mx, my, mz);
    stageGroup.add(m);
    monoliths.push({ mesh: m, baseY: my, phase });
  });

  const flameMat = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.92 });
  [-7.8, -3.4, 3.4, 7.8].forEach((bx) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 1.35, 6), steelMat);
    ped.position.set(bx, 0.675, -5.1);
    stageGroup.add(ped);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.05, 6), flameMat);
    flame.position.set(bx, 1.75, -5.1);
    stageGroup.add(flame);
    flamePillars.push(flame);
  });

  const beamGeo = new THREE.ConeGeometry(1.9, 26, 16, 1, true);
  searchBeamL = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  searchBeamL.position.set(-8.5, 11, -13);
  searchBeamL.rotation.z = -0.25;
  stageGroup.add(searchBeamL);

  searchBeamR = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  searchBeamR.position.set(8.5, 11, -13);
  searchBeamR.rotation.z = 0.25;
  stageGroup.add(searchBeamR);

  const peakMat = new THREE.MeshStandardMaterial({ color: '#1b0d0e', roughness: 0.95 });
  [
    [-18, -28, 12, 20],
    [-9, -31, 10, 16],
    [0, -34, 15, 24],
    [11, -30, 11, 18],
    [20, -27, 13, 22],
  ].forEach(([x, z, r, h]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), peakMat);
    cone.position.set(x, h * 0.42 - 4, z);
    cone.rotation.y = x * 0.2;
    stageGroup.add(cone);
  });

  return {
    stageGroup,
    eclipseDisc,
    searchBeamL,
    searchBeamR,
    flamePillars,
    monoliths,
    wallGlowL,
    wallGlowR,
    lavaMesh,
    emberColors: ['#ef4444', '#f97316'],
    baseRimL: 1.95,
    baseRimR: 2.35,
    emberVyMin: 1.4,
    emberVySpan: 2.1,
    emberGravity: 0,
    skyColor: '#120506',
    fogColor: '#1b0809',
    fogDensity: 0.02,
    hemiSky: '#fb923c',
    hemiGround: '#450a0a',
    hemiIntensity: 0.72,
    keyColor: '#fed7aa',
    keyIntensity: 2.5,
    rimLColor: '#f97316',
    rimRColor: '#ef4444',
  };
}
