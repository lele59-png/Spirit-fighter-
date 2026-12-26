import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPIRITS } from '../data/spirits.ts';
import { FighterSimEntity, FightImpactEvent, FightSnapshot } from '../types/fighter.ts';
import { SkillKind, SpiritId } from '../types/game.ts';
import { STAGE_HALF_X } from './fighterSim.ts';
import {
  animateStandRig,
  buildArticulatedFighterRig,
  buildArticulatedStandRig,
  FighterRig,
  StandRig,
} from './spiritModelBuilder.ts';

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createObsidianStageTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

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
    const r = 1 + Math.random() * 5;
    const v = 14 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v},${v},${v + 5},0.16)`;
    ctx.fillRect(x, y, r, r);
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

  ctx.strokeStyle = 'rgba(239,68,68,0.52)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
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

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#555555';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rad = 18 + Math.random() * 64;
    const g = rctx.createRadialGradient(px, py, 2, px, py, rad);
    const dark = Math.random() > 0.45;
    g.addColorStop(0, dark ? 'rgba(30,30,30,0.65)' : 'rgba(180,180,180,0.45)');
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

interface AnimPose {
  bodyY: number;
  bodyPitch: number;
  bodyYaw: number;
  bodyRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  armLPitch: number;
  armLRoll: number;
  forearmLBend: number;
  armRPitch: number;
  armRRoll: number;
  forearmRBend: number;
  legLPitch: number;
  legLRoll: number;
  shinLBend: number;
  legRPitch: number;
  legRRoll: number;
  shinRBend: number;
  capePitch: number;
  capeLowerPitch: number;
  squashY: number;
  slashOpacity: number;
  slashRotX: number;
  slashRotZ: number;
  slashScale: number;
  standScale: number;
}

function createNeutralPose(): AnimPose {
  return {
    bodyY: 0,
    bodyPitch: 0,
    bodyYaw: 0,
    bodyRoll: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0,
    armLPitch: -0.95,
    armLRoll: 0.2,
    forearmLBend: -1.1,
    armRPitch: -1.1,
    armRRoll: -0.22,
    forearmRBend: -1.2,
    legLPitch: -0.28,
    legLRoll: 0.06,
    shinLBend: 0.35,
    legRPitch: 0.28,
    legRRoll: -0.06,
    shinRBend: 0.25,
    capePitch: 0.15,
    capeLowerPitch: 0.15,
    squashY: 1,
    slashOpacity: 0,
    slashRotX: 0,
    slashRotZ: 0,
    slashScale: 1,
    standScale: 0,
  };
}

interface FighterVisual {
  root: THREE.Group;
  fighterRig: FighterRig;
  standRig: StandRig;
  shadowPlane: THREE.Mesh;
  heatAuraRing: THREE.Mesh;
  visualKey: string;
  pose: AnimPose;
  afterimageTimer: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface GhostStreak {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const _sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.46);
const _emberGeo = new THREE.OctahedronGeometry(0.09, 0);
const _ringGeo = new THREE.TorusGeometry(0.85, 0.08, 8, 28);
const _ghostGeo = new THREE.CapsuleGeometry(0.32, 0.95, 4, 8);
const _projCoreGeo = new THREE.OctahedronGeometry(0.34, 0);
const _projRingGeo = new THREE.TorusGeometry(0.54, 0.06, 6, 18);
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geos.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
      else if (obj.material) mats.add(obj.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export class FighterThreeRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  private p1Vis: FighterVisual | null = null;
  private p2Vis: FighterVisual | null = null;
  private impactLight: THREE.PointLight;
  private rimLightL: THREE.DirectionalLight;
  private rimLightR: THREE.DirectionalLight;
  private eclipseDisc: THREE.Mesh | null = null;
  private searchBeamL: THREE.Mesh | null = null;
  private searchBeamR: THREE.Mesh | null = null;
  private flamePillars: THREE.Mesh[] = [];
  private monoliths: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private wallGlowL: THREE.Mesh | null = null;
  private wallGlowR: THREE.Mesh | null = null;

  private particles: Particle[] = [];
  private ghostStreaks: GhostStreak[] = [];
  private shockRings: { mesh: THREE.Mesh; life: number; maxLife: number; grow: number }[] = [];
  private projectileMeshes = new Map<number, THREE.Group>();
  private handledImpacts = new Set<number>();
  private ambientEmberTimer = 0;
  private shakeIntensity = 0;
  private latestSnapshot: FightSnapshot | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#09060b');
    this.scene.fog = new THREE.FogExp2('#0c070c', 0.022);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, Math.max(0.5, w / Math.max(1, h)), 0.1, 140);
    this.camera.position.set(0, 2.75, 11.4);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#93c5fd', '#450a0a', 0.68);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff3e0', 2.45);
    key.position.set(2.5, 12.5, 8.5);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 36;
      key.shadow.camera.left = -12;
      key.shadow.camera.right = 12;
      key.shadow.camera.top = 10;
      key.shadow.camera.bottom = -4;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    this.scene.add(key);

    this.rimLightL = new THREE.DirectionalLight('#38bdf8', 1.9);
    this.rimLightL.position.set(-10, 5.5, -7);
    this.scene.add(this.rimLightL);

    this.rimLightR = new THREE.DirectionalLight('#ef4444', 2.25);
    this.rimLightR.position.set(10, 5.5, -7);
    this.scene.add(this.rimLightR);

    this.impactLight = new THREE.PointLight('#fbbf24', 0, 14, 1.6);
    this.impactLight.position.set(0, 2.0, 2.2);
    this.scene.add(this.impactLight);

    this.buildTekken8Arena();

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private buildTekken8Arena(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 1;
    const { map, roughnessMap } = createObsidianStageTexture(maxAniso);

    const deckGeo = new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 1.2, 9.6);
    const deckMat = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      roughness: 0.42,
      metalness: 0.36,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, -0.6, 0);
    deck.receiveShadow = true;
    this.scene.add(deck);

    const canyonMat = new THREE.MeshStandardMaterial({
      color: '#11090d',
      roughness: 0.9,
      metalness: 0.1,
    });
    const canyon = new THREE.Mesh(new THREE.PlaneGeometry(140, 120), canyonMat);
    canyon.rotation.x = -Math.PI / 2;
    canyon.position.set(0, -4.5, -20);
    this.scene.add(canyon);

    const magmaMat = new THREE.MeshBasicMaterial({ color: '#b91c1c', transparent: true, opacity: 0.55 });
    const magma = new THREE.Mesh(new THREE.PlaneGeometry(44, 12), magmaMat);
    magma.rotation.x = -Math.PI / 2;
    magma.position.set(0, -3.2, -11);
    this.scene.add(magma);

    const trimMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#991b1b',
      emissiveIntensity: 1.25,
      metalness: 0.78,
      roughness: 0.24,
    });
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(STAGE_HALF_X * 2 + 4.4, 0.1, 0.14), trimMat);
    frontRail.position.set(0, -0.02, 4.8);
    this.scene.add(frontRail);

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#201e26',
      roughness: 0.34,
      metalness: 0.85,
    });
    const wallGlowMatL = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const wallGlowMatR = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    [-1, 1].forEach((side) => {
      const wx = side * (STAGE_HALF_X + 0.95);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 1.4), steelMat);
      pillar.position.set(wx, 3.1, -1.6);
      pillar.castShadow = !this.isSoftwareGl;
      this.scene.add(pillar);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.2), steelMat);
      base.position.set(wx, 0.275, -1.6);
      this.scene.add(base);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 5.4, 0.24),
        side < 0 ? wallGlowMatL : wallGlowMatR,
      );
      strip.position.set(wx - side * 0.46, 2.9, -0.95);
      this.scene.add(strip);
      if (side < 0) this.wallGlowL = strip;
      else this.wallGlowR = strip;
    });

    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, -9.8);
    const gateMat = new THREE.MeshStandardMaterial({
      color: '#1c1821',
      roughness: 0.42,
      metalness: 0.72,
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
    this.scene.add(gateGroup);

    const eclipseGroup = new THREE.Group();
    eclipseGroup.position.set(0, 6.2, -16.5);
    const moonCore = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 36),
      new THREE.MeshBasicMaterial({ color: '#14080e' }),
    );
    const moonRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.35, 0.28, 12, 48),
      new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.92 }),
    );
    const moonOuter = new THREE.Mesh(
      new THREE.TorusGeometry(5.15, 0.08, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.55 }),
    );
    eclipseGroup.add(moonCore, moonRim, moonOuter);
    this.scene.add(eclipseGroup);
    this.eclipseDisc = moonOuter;

    // 4 Floating Obsidian Rune Monoliths gently hovering behind the arena
    const monoMat = new THREE.MeshStandardMaterial({
      color: '#1b1322',
      roughness: 0.35,
      metalness: 0.85,
      emissive: '#7f1d1d',
      emissiveIntensity: 0.45,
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
      this.scene.add(m);
      this.monoliths.push({ mesh: m, baseY: my, phase });
    });

    const brazierPos = [-7.8, -3.4, 3.4, 7.8];
    const flameMat = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.88 });
    brazierPos.forEach((bx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 1.35, 6), steelMat);
      ped.position.set(bx, 0.675, -5.1);
      this.scene.add(ped);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.98, 6), flameMat);
      flame.position.set(bx, 1.72, -5.1);
      this.scene.add(flame);
      this.flamePillars.push(flame);
    });

    const beamGeo = new THREE.ConeGeometry(1.9, 26, 16, 1, true);
    const beamMatL = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamMatR = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.searchBeamL = new THREE.Mesh(beamGeo, beamMatL);
    this.searchBeamL.position.set(-8.5, 11, -13);
    this.searchBeamL.rotation.z = -0.25;
    this.scene.add(this.searchBeamL);

    this.searchBeamR = new THREE.Mesh(beamGeo, beamMatR);
    this.searchBeamR.position.set(8.5, 11, -13);
    this.searchBeamR.rotation.z = 0.25;
    this.scene.add(this.searchBeamR);

    const peakMat = new THREE.MeshStandardMaterial({ color: '#140c14', roughness: 0.95 });
    const peakData = [
      [-18, -28, 12, 19],
      [-9, -31, 10, 15],
      [0, -34, 15, 22],
      [11, -30, 11, 17],
      [20, -27, 13, 21],
    ];
    peakData.forEach(([x, z, r, h]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), peakMat);
      cone.position.set(x, h * 0.42 - 4, z);
      cone.rotation.y = x * 0.2;
      this.scene.add(cone);
    });
  }

  private ensureFighterVisual(f: FighterSimEntity, existing: FighterVisual | null): FighterVisual {
    const nextKey = `${f.skinId}:${f.spiritLevel}:${f.spiritId}:${Math.round(f.atkScale * 10)}`;
    if (existing && existing.visualKey === nextKey) {
      return existing;
    }
    if (existing) {
      this.scene.remove(existing.root);
      disposeObjectSubtree(existing.root);
    }

    const sp = SPIRITS[f.spiritId];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];
    const teamSide: 'blue' | 'red' = f.id === 'p1' ? 'blue' : 'red';
    const isChallenger = f.id === 'p2';

    const root = new THREE.Group();
    const fighterRig = buildArticulatedFighterRig(
      skin.fighterPrimary,
      skin.fighterTrim,
      teamSide,
      f.spiritId,
      { isChallenger, powerScale: f.atkScale },
    );
    const scaleBoost = isChallenger && f.atkScale > 1.2 ? Math.min(1.24, 1.12 + (f.atkScale - 1) * 0.08) : 1.12;
    fighterRig.group.scale.setScalar(scaleBoost);
    root.add(fighterRig.group);

    const standRig = buildArticulatedStandRig(f.spiritId, skin.standPrimary, skin.standEmissive, f.spiritLevel);
    standRig.group.visible = false;
    standRig.group.scale.setScalar(0.92);
    root.add(standRig.group);

    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 24),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.02;
    root.add(shadowPlane);

    const heatAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({
        color: f.id === 'p1' ? '#f59e0b' : '#ef4444',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    heatAuraRing.rotation.x = Math.PI / 2;
    heatAuraRing.position.y = 0.06;
    root.add(heatAuraRing);

    this.scene.add(root);
    return {
      root,
      fighterRig,
      standRig,
      shadowPlane,
      heatAuraRing,
      visualKey: nextKey,
      pose: createNeutralPose(),
      afterimageTimer: 0,
    };
  }

  public updateSnapshot(snap: FightSnapshot): void {
    this.latestSnapshot = snap;
  }

  private spawnAfterimage(x: number, y: number, colorHex: string): void {
    if (this.ghostStreaks.length > 16) return;
    const m = new THREE.Mesh(
      _ghostGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        wireframe: true,
      }),
    );
    m.position.set(x, y + 1.05, 0);
    this.scene.add(m);
    this.ghostStreaks.push({ mesh: m, life: 0, maxLife: 0.22 });
  }

  private spawnImpactBurst(ev: FightImpactEvent): void {
    const count =
      ev.kind === 'rage'
        ? 30
        : ev.kind === 'launcher' || ev.kind === 'wall'
          ? 20
          : ev.kind === 'parry'
            ? 18
            : ev.kind === 'dash'
              ? 8
              : 12;
    const mat = new THREE.MeshBasicMaterial({ color: ev.color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(i % 3 === 0 ? _emberGeo : _sparkGeo, mat.clone());
      m.position.set(ev.x, ev.y, 0.25 + (Math.random() - 0.5) * 0.6);
      const baseSpeed = ev.kind === 'rage' ? 11.5 : ev.kind === 'dash' ? 4.8 : 7.5;
      const speed = baseSpeed * (0.45 + Math.random() * 0.85);
      const angle = (Math.random() - 0.5) * Math.PI * 1.4;
      const vx = ev.dir * Math.abs(Math.cos(angle)) * speed + (Math.random() - 0.5) * 2.5;
      const vy = Math.sin(angle) * speed * 0.85 + 2.2;
      const vz = (Math.random() - 0.5) * 3.8;
      m.lookAt(m.position.x + vx, m.position.y + vy, m.position.z + vz);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.28,
        gravity: ev.kind === 'parry' ? -4 : -14,
      });
    }

    const ring = new THREE.Mesh(
      _ringGeo,
      new THREE.MeshBasicMaterial({ color: ev.color, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    ring.position.set(ev.x, ev.y, 0.2);
    ring.scale.setScalar(0.3);
    this.scene.add(ring);
    this.shockRings.push({
      mesh: ring,
      life: 0,
      maxLife: ev.kind === 'rage' ? 0.55 : ev.kind === 'dash' ? 0.22 : 0.32,
      grow: ev.kind === 'rage' ? 7.2 : ev.kind === 'dash' ? 2.2 : 3.8,
    });

    if (ev.kind !== 'dash') {
      this.impactLight.color.set(ev.color);
      this.impactLight.position.set(ev.x, ev.y, 2.2);
      this.impactLight.intensity =
        ev.kind === 'rage'
          ? 14
          : ev.kind === 'heavy' || ev.kind === 'launcher' || ev.kind === 'wall'
            ? 8.5
            : 5.0;
      this.shakeIntensity = Math.max(
        this.shakeIntensity,
        ev.kind === 'rage'
          ? 0.55
          : ev.kind === 'wall' || ev.kind === 'launcher'
            ? 0.32
            : ev.kind === 'block'
              ? 0.1
              : 0.18,
      );
    }
  }

  private syncProjectiles(snap: FightSnapshot, elapsed: number): void {
    const aliveIds = new Set<number>();
    snap.projectiles.forEach((p) => {
      aliveIds.add(p.id);
      let g = this.projectileMeshes.get(p.id);
      if (!g) {
        g = new THREE.Group();
        const coreMat = new THREE.MeshBasicMaterial({ color: p.color });
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.85,
        });
        const core = new THREE.Mesh(_projCoreGeo, coreMat);
        const halo = new THREE.Mesh(_projRingGeo, ringMat);
        g.add(core, halo);
        this.scene.add(g);
        this.projectileMeshes.set(p.id, g);
      }
      g.position.set(p.x, p.y, 0.25);
      g.rotation.z = elapsed * 14 * Math.sign(p.vx || 1);
      g.rotation.y = elapsed * 9;
      g.scale.setScalar(1 + Math.sin(elapsed * 20) * 0.15);
    });

    this.projectileMeshes.forEach((g, id) => {
      if (!aliveIds.has(id)) {
        this.scene.remove(g);
        disposeObjectSubtree(g);
        this.projectileMeshes.delete(id);
      }
    });
  }

  private animateFighterPose(vis: FighterVisual, f: FighterSimEntity, t: number, dt: number): void {
    const r = vis.fighterRig;
    const bp = r.bodyPivot;
    const prog = f.actionDuration > 0 ? Math.min(1, f.actionTimer / f.actionDuration) : 0;

    vis.root.position.set(f.x, 0, 0);
    const targetGroupYaw = f.facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    r.group.rotation.y = THREE.MathUtils.damp(r.group.rotation.y, targetGroupYaw, 22, dt);

    vis.shadowPlane.position.y = 0.025;
    vis.shadowPlane.scale.setScalar(Math.max(0.45, 1 - f.y * 0.14));

    const sp = SPIRITS[f.spiritId];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];

    // Spawn smooth ghost trail during high-mobility dashes & spirit bursts
    vis.afterimageTimer -= dt;
    const highSpeedMove =
      f.action === 'dash_fwd' ||
      f.action === 'dash_back' ||
      f.action === 'special1' ||
      f.action === 'special2' ||
      f.action === 'rage_art';
    if (highSpeedMove && vis.afterimageTimer <= 0) {
      vis.afterimageTimer = 0.055;
      this.spawnAfterimage(f.x, f.y, skin.auraHex);
    }

    const tgt = createNeutralPose();
    tgt.bodyY = f.y;
    const velRatio = Math.min(1.0, Math.abs(f.vx) * 0.075);
    tgt.capePitch = 0.16 + velRatio + Math.sin(t * 5.6 + (f.id === 'p1' ? 0 : 2)) * 0.1;
    tgt.capeLowerPitch = 0.18 + velRatio * 0.85 + Math.cos(t * 7.2 + (f.id === 'p1' ? 0 : 1.5)) * 0.14;

    let dampLambda = 19;
    let weaponScale = 1;
    const sideOffset = f.id === 'p1' ? 0 : 1.9;

    switch (f.action) {
      case 'idle': {
        // Distinct martial arts stance per Spirit + Opponent rhythm
        const speed = f.spiritId === 'bayang' ? 9.2 : f.spiritId === 'benteng' ? 5.6 : 7.8;
        const bob = Math.sin(t * speed + sideOffset);
        const sway = Math.cos(t * (speed * 0.5) + sideOffset);
        const isCrouchStance = f.spiritId === 'bayang';
        const isFloatStance = f.spiritId === 'bara';
        tgt.bodyY = f.y + (isFloatStance ? 0.08 + Math.sin(t * 4.5) * 0.06 : isCrouchStance ? -0.1 + Math.abs(bob) * 0.045 : Math.abs(bob) * 0.055);
        tgt.bodyPitch = isCrouchStance ? 0.16 : 0.07;
        tgt.torsoPitch = isCrouchStance ? 0.2 : f.spiritId === 'benteng' ? 0.04 : 0.08 + bob * 0.035;
        tgt.torsoYaw = f.spiritId === 'panah' ? -0.45 + sway * 0.08 : -0.26 + sway * 0.12;
        tgt.headPitch = -0.06;
        tgt.armLPitch = f.spiritId === 'benteng' ? -1.3 : f.spiritId === 'panah' ? -1.15 : -0.82 + bob * 0.08;
        tgt.armLRoll = f.spiritId === 'benteng' ? -0.22 : 0.28;
        tgt.forearmLBend = f.spiritId === 'panah' ? -0.55 : -1.35 + sway * 0.12;
        tgt.armRPitch = isFloatStance ? -0.92 + sway * 0.12 : -1.05 - bob * 0.08;
        tgt.armRRoll = -0.28;
        tgt.forearmRBend = -1.45 - sway * 0.12;
        tgt.legLPitch = isCrouchStance ? -0.55 + bob * 0.04 : -0.34 + bob * 0.05;
        tgt.shinLBend = isCrouchStance ? 0.78 : 0.44;
        tgt.legRPitch = isCrouchStance ? 0.48 - bob * 0.04 : 0.34 - bob * 0.05;
        tgt.shinRBend = isCrouchStance ? 0.65 : 0.38;
        dampLambda = 15;
        break;
      }
      case 'walk_fwd':
      case 'walk_back': {
        const dir = f.action === 'walk_fwd' ? 1 : -1;
        const cycle = t * 15 * dir + sideOffset;
        const s = Math.sin(cycle);
        const c = Math.cos(cycle);
        tgt.bodyY = f.y + Math.abs(c) * 0.085;
        tgt.torsoPitch = dir > 0 ? 0.18 : -0.06;
        tgt.torsoYaw = s * 0.24;
        tgt.legLPitch = s * 0.65 - 0.12;
        tgt.shinLBend = Math.max(0.12, 0.45 - c * 0.42);
        tgt.legRPitch = -s * 0.65 - 0.12;
        tgt.shinRBend = Math.max(0.12, 0.45 + c * 0.42);
        tgt.armLPitch = -0.95 - s * 0.38;
        tgt.forearmLBend = -1.25;
        tgt.armRPitch = -1.05 + s * 0.38;
        tgt.forearmRBend = -1.25;
        dampLambda = 20;
        break;
      }
      case 'crouch': {
        tgt.bodyY = Math.max(0, f.y) - 0.46;
        tgt.torsoPitch = 0.32;
        tgt.headPitch = -0.24;
        tgt.legLPitch = -1.15;
        tgt.shinLBend = 1.65;
        tgt.legRPitch = -0.82;
        tgt.shinRBend = 1.35;
        tgt.armLPitch = -1.05;
        tgt.forearmLBend = -1.45;
        tgt.armRPitch = -1.15;
        tgt.forearmRBend = -1.45;
        tgt.squashY = 0.88;
        dampLambda = 24;
        break;
      }
      case 'jump': {
        const rising = f.vy > 0;
        tgt.torsoPitch = rising ? -0.1 : 0.22;
        tgt.legLPitch = rising ? -0.88 : -0.52;
        tgt.shinLBend = rising ? 1.35 : 0.85;
        tgt.legRPitch = rising ? -0.35 : 0.22;
        tgt.shinRBend = rising ? 0.95 : 0.4;
        tgt.armLPitch = -1.45;
        tgt.armLRoll = 0.55;
        tgt.armRPitch = -1.05;
        tgt.armRRoll = -0.55;
        tgt.squashY = rising ? 1.09 : 0.95;
        dampLambda = 18;
        break;
      }
      case 'dash_fwd': {
        tgt.bodyPitch = 0.44;
        tgt.torsoPitch = 0.34;
        tgt.legLPitch = -0.85;
        tgt.shinLBend = 0.95;
        tgt.legRPitch = 0.72;
        tgt.shinRBend = 0.42;
        tgt.armLPitch = 0.65;
        tgt.armRPitch = 0.55;
        tgt.forearmLBend = -0.45;
        tgt.forearmRBend = -0.45;
        tgt.capePitch = 1.15;
        tgt.capeLowerPitch = 0.95;
        tgt.squashY = 0.92;
        dampLambda = 32;
        break;
      }
      case 'dash_back': {
        tgt.bodyPitch = -0.34;
        tgt.torsoPitch = -0.22;
        tgt.legLPitch = 0.55;
        tgt.shinLBend = 0.55;
        tgt.legRPitch = -0.65;
        tgt.shinRBend = 0.95;
        tgt.armLPitch = -1.25;
        tgt.armRPitch = -1.25;
        tgt.forearmLBend = -1.5;
        tgt.forearmRBend = -1.5;
        tgt.capePitch = -0.25;
        dampLambda = 32;
        break;
      }
      case 'block':
      case 'parry_flash': {
        const isParry = f.action === 'parry_flash';
        tgt.torsoPitch = -0.14;
        tgt.torsoYaw = -0.3;
        tgt.armLPitch = isParry ? -2.0 : -1.45;
        tgt.armLRoll = isParry ? 0.85 : -0.42;
        tgt.forearmLBend = isParry ? -0.4 : -1.75;
        tgt.armRPitch = isParry ? -2.0 : -1.55;
        tgt.armRRoll = isParry ? -0.85 : 0.42;
        tgt.forearmRBend = isParry ? -0.4 : -1.75;
        tgt.legLPitch = -0.42;
        tgt.shinLBend = 0.55;
        tgt.legRPitch = 0.42;
        tgt.shinRBend = 0.45;
        dampLambda = 34;
        break;
      }
      case 'crouch_block': {
        tgt.bodyY = Math.max(0, f.y) - 0.46;
        tgt.torsoPitch = 0.22;
        tgt.legLPitch = -1.1;
        tgt.shinLBend = 1.65;
        tgt.legRPitch = -0.75;
        tgt.shinRBend = 1.35;
        tgt.armLPitch = -1.55;
        tgt.armLRoll = -0.4;
        tgt.forearmLBend = -1.8;
        tgt.armRPitch = -1.6;
        tgt.armRRoll = 0.4;
        tgt.forearmRBend = -1.8;
        tgt.squashY = 0.88;
        dampLambda = 30;
        break;
      }
      case 'punch1': {
        const snap = Math.sin(prog * Math.PI);
        tgt.torsoPitch = 0.16 * snap;
        tgt.torsoYaw = 0.58 * snap;
        tgt.armLPitch = -1.65 * snap - 0.45;
        tgt.forearmLBend = -0.15;
        tgt.armRPitch = -1.0;
        tgt.forearmRBend = -1.6;
        tgt.legLPitch = -0.45;
        tgt.legRPitch = 0.45;
        tgt.slashOpacity = snap * 0.65;
        tgt.slashRotX = 0.3;
        tgt.slashRotZ = prog * 2.2;
        tgt.slashScale = 0.85;
        dampLambda = 36;
        break;
      }
      case 'punch2': {
        const snap = Math.sin(prog * Math.PI);
        tgt.torsoPitch = 0.28 * snap;
        tgt.torsoYaw = -0.72 * snap;
        tgt.armRPitch = -1.85 * snap - 0.35;
        tgt.forearmRBend = -0.12;
        tgt.armLPitch = -0.5;
        tgt.forearmLBend = -1.5;
        tgt.legLPitch = 0.45;
        tgt.legRPitch = -0.55;
        tgt.shinRBend = 0.65;
        weaponScale = 1 + snap * 1.15;
        tgt.slashOpacity = snap * 0.85;
        tgt.slashRotX = -0.4;
        tgt.slashRotZ = -prog * 3.1;
        tgt.slashScale = 1.08;
        dampLambda = 36;
        break;
      }
      case 'punch3': {
        const snap = Math.sin(prog * Math.PI);
        tgt.bodyY = f.y + snap * 0.24;
        tgt.bodyYaw = prog * Math.PI * 2;
        tgt.torsoPitch = 0.32 * snap;
        tgt.armRPitch = -1.95 * snap;
        tgt.forearmRBend = -0.1;
        tgt.armLPitch = -1.25;
        tgt.legLPitch = -0.55;
        tgt.legRPitch = 0.55;
        weaponScale = 1.2 + snap * 1.65;
        tgt.slashOpacity = snap * 0.95;
        tgt.slashRotX = 0.12;
        tgt.slashRotZ = prog * 5.2;
        tgt.slashScale = 1.38;
        dampLambda = 38;
        break;
      }
      case 'uppercut': {
        const snap = Math.sin(prog * Math.PI);
        tgt.bodyY = f.y + snap * 0.55;
        tgt.torsoPitch = -0.34 * snap;
        tgt.torsoYaw = -0.48 * snap;
        tgt.headPitch = -0.3;
        tgt.armRPitch = -2.85 * snap;
        tgt.forearmRBend = -0.35;
        tgt.armLPitch = 0.4;
        tgt.legLPitch = -0.75 * snap;
        tgt.shinLBend = 0.95;
        weaponScale = 1.3 + snap * 1.35;
        tgt.squashY = 1 + snap * 0.14;
        tgt.slashOpacity = snap * 0.92;
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = -prog * 3.6;
        tgt.slashScale = 1.28;
        dampLambda = 38;
        break;
      }
      case 'kick_high':
      case 'kick_air': {
        const snap = Math.sin(prog * Math.PI);
        tgt.torsoPitch = -0.42 * snap;
        tgt.torsoYaw = 0.68 * snap;
        tgt.legRPitch = -1.85 * snap;
        tgt.shinRBend = prog < 0.28 ? 1.45 : 0.12;
        tgt.legLPitch = 0.24;
        tgt.shinLBend = 0.25;
        tgt.armLPitch = -0.8;
        tgt.armLRoll = 0.65;
        tgt.armRPitch = -0.8;
        tgt.armRRoll = -0.65;
        tgt.slashOpacity = snap * 0.88;
        tgt.slashRotX = 0.55;
        tgt.slashRotZ = prog * 4.2;
        tgt.slashScale = 1.22;
        dampLambda = 36;
        break;
      }
      case 'kick_low': {
        const snap = Math.sin(prog * Math.PI);
        tgt.bodyY = Math.max(0, f.y) - 0.52 * snap;
        tgt.torsoPitch = -0.38 * snap;
        tgt.bodyYaw = -prog * Math.PI * 1.8;
        tgt.legRPitch = -1.55 * snap;
        tgt.shinRBend = 0.15;
        tgt.legLPitch = -0.95;
        tgt.shinLBend = 1.45;
        tgt.slashOpacity = snap * 0.82;
        tgt.slashRotX = Math.PI / 2.2;
        tgt.slashRotZ = -prog * 4.5;
        tgt.slashScale = 1.15;
        dampLambda = 34;
        break;
      }
      case 'air_slam': {
        const snap = Math.sin(prog * Math.PI);
        tgt.bodyPitch = 0.62 * snap;
        tgt.torsoPitch = 0.48 * snap;
        tgt.armLPitch = -2.25 * snap;
        tgt.armRPitch = -2.25 * snap;
        tgt.forearmLBend = -0.25;
        tgt.forearmRBend = -0.25;
        tgt.legLPitch = 0.55;
        tgt.shinLBend = 0.9;
        weaponScale = 1.35 + snap * 1.4;
        tgt.slashOpacity = snap * 0.9;
        tgt.slashRotX = Math.PI / 2.4;
        tgt.slashRotZ = prog * 3.8;
        tgt.slashScale = 1.3;
        dampLambda = 36;
        break;
      }
      case 'special_ready': {
        const pulse = Math.sin(t * 28) * 0.08;
        tgt.bodyY = Math.max(0, f.y) - 0.16 + Math.abs(pulse) * 0.35;
        tgt.torsoPitch = -0.22;
        tgt.torsoYaw = -0.82;
        tgt.headPitch = 0.18;
        tgt.armRPitch = -1.35 + pulse;
        tgt.armRRoll = -0.78;
        tgt.forearmRBend = -1.55;
        tgt.armLPitch = -1.85;
        tgt.armLRoll = 0.65;
        tgt.forearmLBend = -0.4;
        tgt.legLPitch = -0.68;
        tgt.shinLBend = 0.95;
        tgt.legRPitch = 0.62;
        tgt.shinRBend = 0.55;
        tgt.capePitch = 0.72 + Math.sin(t * 22) * 0.15;
        tgt.capeLowerPitch = 0.65;
        tgt.squashY = 0.9 + prog * 0.12;
        weaponScale = 2.0 + Math.sin(t * 30) * 0.45;
        tgt.slashOpacity = 0.48 * Math.sin(prog * Math.PI);
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = prog * 6.5;
        tgt.slashScale = 1.45 - prog * 0.35;
        dampLambda = 32;
        break;
      }
      case 'special_brace': {
        const shake = Math.sin(t * 24) * 0.03;
        tgt.bodyY = Math.max(0, f.y) - 0.24;
        tgt.torsoPitch = 0.22;
        tgt.torsoYaw = -0.44 + shake;
        tgt.headPitch = -0.18;
        tgt.armLPitch = -1.55;
        tgt.armLRoll = -0.48;
        tgt.forearmLBend = -1.8;
        tgt.armRPitch = -1.65;
        tgt.armRRoll = 0.48;
        tgt.forearmRBend = -1.8;
        tgt.legLPitch = -0.82;
        tgt.shinLBend = 1.15;
        tgt.legRPitch = 0.64;
        tgt.shinRBend = 0.55;
        tgt.capePitch = -0.35 - Math.sin(t * 18) * 0.12;
        tgt.squashY = 0.91;
        dampLambda = 28;
        break;
      }
      case 'special1':
      case 'special2': {
        const snap = Math.sin(prog * Math.PI);
        tgt.torsoPitch = f.action === 'special2' ? -0.28 * snap : 0.36 * snap;
        tgt.torsoYaw = -0.45 * snap;
        tgt.armLPitch = -1.75 * snap;
        tgt.armRPitch = -2.15 * snap;
        tgt.forearmLBend = -0.35;
        tgt.forearmRBend = -0.2;
        tgt.legLPitch = -0.58;
        tgt.shinLBend = 0.72;
        weaponScale = 1.4 + snap * 1.5;
        tgt.slashOpacity = snap;
        tgt.slashRotX = f.action === 'special2' ? Math.PI / 2 : 0.25;
        tgt.slashRotZ = prog * 6.0;
        tgt.slashScale = 1.55;
        dampLambda = 34;
        break;
      }
      case 'rage_art': {
        const snap = Math.sin(Math.min(1, prog * 1.25) * Math.PI);
        tgt.torsoPitch = 0.18 + 0.38 * snap;
        tgt.torsoYaw = prog < 0.35 ? -0.48 : 0.42;
        tgt.armLPitch = prog < 0.42 ? -2.55 : -1.85;
        tgt.armRPitch = prog < 0.42 ? -2.55 : -2.05;
        tgt.forearmLBend = -0.25;
        tgt.forearmRBend = -0.2;
        weaponScale = 1.85 + snap * 2.0;
        tgt.slashOpacity = snap;
        tgt.slashRotX = 0.35;
        tgt.slashRotZ = prog * 8.0;
        tgt.slashScale = 1.9;
        dampLambda = 32;
        break;
      }
      case 'hitstun':
      case 'hitstun_crouch': {
        tgt.torsoPitch = -0.45;
        tgt.headPitch = -0.42;
        tgt.armLPitch = -0.55;
        tgt.armLRoll = 0.65;
        tgt.armRPitch = -0.45;
        tgt.armRRoll = -0.65;
        tgt.legLPitch = -0.35;
        tgt.shinLBend = 0.65;
        dampLambda = 34;
        break;
      }
      case 'launched': {
        tgt.bodyPitch = -1.45 - Math.min(1.6, f.y * 0.25);
        tgt.armLRoll = 0.95;
        tgt.armRRoll = -0.95;
        tgt.legLPitch = -0.45;
        tgt.shinLBend = 0.85;
        tgt.legRPitch = 0.35;
        tgt.shinRBend = 0.65;
        dampLambda = 24;
        break;
      }
      case 'wall_splat': {
        tgt.bodyPitch = -0.42;
        tgt.bodyY = Math.max(0.85, f.y);
        tgt.armLRoll = 1.15;
        tgt.armRRoll = -1.15;
        dampLambda = 30;
        break;
      }
      case 'knockdown':
      case 'ko': {
        tgt.bodyY = 0.28;
        tgt.bodyPitch = -Math.PI / 2;
        tgt.armLRoll = 0.65;
        tgt.armRRoll = -0.65;
        dampLambda = 22;
        break;
      }
      case 'wakeup': {
        tgt.bodyY = prog * 0.1;
        tgt.bodyPitch = -(1 - prog) * (Math.PI / 2);
        tgt.shinLBend = 0.95 * (1 - prog);
        dampLambda = 20;
        break;
      }
      case 'victory': {
        tgt.bodyY = f.y + Math.sin(t * 5) * 0.04;
        tgt.torsoYaw = -0.38;
        tgt.armRPitch = -2.55;
        tgt.forearmRBend = -0.3;
        tgt.armLPitch = -0.5;
        tgt.forearmLBend = -1.1;
        tgt.capePitch = 0.42 + Math.sin(t * 5.5) * 0.14;
        dampLambda = 12;
        break;
      }
    }

    const p = vis.pose;
    p.bodyY = THREE.MathUtils.damp(p.bodyY, tgt.bodyY, 26, dt);
    p.bodyPitch = THREE.MathUtils.damp(p.bodyPitch, tgt.bodyPitch, dampLambda, dt);
    p.bodyYaw =
      f.action === 'punch3' || f.action === 'kick_low'
        ? tgt.bodyYaw
        : THREE.MathUtils.damp(p.bodyYaw, tgt.bodyYaw, dampLambda, dt);
    p.bodyRoll = THREE.MathUtils.damp(p.bodyRoll, tgt.bodyRoll, dampLambda, dt);
    p.torsoPitch = THREE.MathUtils.damp(p.torsoPitch, tgt.torsoPitch, dampLambda, dt);
    p.torsoYaw = THREE.MathUtils.damp(p.torsoYaw, tgt.torsoYaw, dampLambda, dt);
    p.torsoRoll = THREE.MathUtils.damp(p.torsoRoll, tgt.torsoRoll, dampLambda, dt);
    p.headPitch = THREE.MathUtils.damp(p.headPitch, tgt.headPitch, dampLambda, dt);
    p.armLPitch = THREE.MathUtils.damp(p.armLPitch, tgt.armLPitch, dampLambda, dt);
    p.armLRoll = THREE.MathUtils.damp(p.armLRoll, tgt.armLRoll, dampLambda, dt);
    p.forearmLBend = THREE.MathUtils.damp(p.forearmLBend, tgt.forearmLBend, dampLambda, dt);
    p.armRPitch = THREE.MathUtils.damp(p.armRPitch, tgt.armRPitch, dampLambda, dt);
    p.armRRoll = THREE.MathUtils.damp(p.armRRoll, tgt.armRRoll, dampLambda, dt);
    p.forearmRBend = THREE.MathUtils.damp(p.forearmRBend, tgt.forearmRBend, dampLambda, dt);
    p.legLPitch = THREE.MathUtils.damp(p.legLPitch, tgt.legLPitch, dampLambda, dt);
    p.legLRoll = THREE.MathUtils.damp(p.legLRoll, tgt.legLRoll, dampLambda, dt);
    p.shinLBend = THREE.MathUtils.damp(p.shinLBend, tgt.shinLBend, dampLambda, dt);
    p.legRPitch = THREE.MathUtils.damp(p.legRPitch, tgt.legRPitch, dampLambda, dt);
    p.legRRoll = THREE.MathUtils.damp(p.legRRoll, tgt.legRRoll, dampLambda, dt);
    p.shinRBend = THREE.MathUtils.damp(p.shinRBend, tgt.shinRBend, dampLambda, dt);
    p.capePitch = THREE.MathUtils.damp(p.capePitch, tgt.capePitch, 14, dt);
    p.capeLowerPitch = THREE.MathUtils.damp(p.capeLowerPitch, tgt.capeLowerPitch, 12, dt);
    p.squashY = THREE.MathUtils.damp(p.squashY, tgt.squashY, 18, dt);
    p.slashOpacity = THREE.MathUtils.damp(p.slashOpacity, tgt.slashOpacity, 28, dt);
    p.slashScale = THREE.MathUtils.damp(p.slashScale, tgt.slashScale, 28, dt);

    bp.position.set(0, p.bodyY, 0);
    bp.rotation.set(p.bodyPitch, p.bodyYaw, p.bodyRoll);
    const invXZ = 1 / Math.sqrt(Math.max(0.75, p.squashY));
    bp.scale.set(invXZ, p.squashY, invXZ);

    if (r.torsoPivot) {
      r.torsoPivot.rotation.set(p.torsoPitch, p.torsoYaw, p.torsoRoll);
    }
    if (r.headPivot) {
      r.headPivot.rotation.set(p.headPitch, -p.torsoYaw * 0.45, 0);
    }
    r.armPivotL.rotation.set(p.armLPitch, 0, p.armLRoll);
    r.armPivotR.rotation.set(p.armRPitch, 0, p.armRRoll);
    if (r.forearmPivotL) r.forearmPivotL.rotation.set(p.forearmLBend, 0, 0);
    if (r.forearmPivotR) r.forearmPivotR.rotation.set(p.forearmRBend, 0, 0);

    r.legPivotL.rotation.set(p.legLPitch, 0, p.legLRoll);
    r.legPivotR.rotation.set(p.legRPitch, 0, p.legRRoll);
    if (r.shinPivotL) r.shinPivotL.rotation.set(p.shinLBend, 0, 0);
    if (r.shinPivotR) r.shinPivotR.rotation.set(p.shinRBend, 0, 0);

    r.cape.rotation.x = p.capePitch;
    if (r.capeLowerPivot) r.capeLowerPivot.rotation.x = p.capeLowerPitch;
    if (r.scarfPivot) r.scarfPivot.rotation.x = p.capeLowerPitch * 0.9;
    if (r.bossHalo) r.bossHalo.rotation.z = t * 1.4;
    r.weaponGlow.scale.setScalar(weaponScale);

    if (r.slashArc) {
      r.slashArc.visible = p.slashOpacity > 0.04;
      r.slashArc.rotation.set(tgt.slashRotX, 0, tgt.slashRotZ);
      r.slashArc.scale.setScalar(p.slashScale);
      (r.slashArc.material as THREE.MeshBasicMaterial).opacity = p.slashOpacity;
    }

    const flash = f.hitFlash > 0.2;
    const mat = r.torso.material as THREE.MeshStandardMaterial;
    if (flash) {
      mat.emissive.set('#ffffff');
      mat.emissiveIntensity = 0.9 * f.hitFlash;
    } else {
      mat.emissive.set('#000000');
      mat.emissiveIntensity = 0;
    }

    const heatMat = vis.heatAuraRing.material as THREE.MeshBasicMaterial;
    const isRageReady = f.heat >= 100 || f.hp / f.maxHp <= 0.34;
    const isSpecialStance = f.action === 'special_ready' || f.action === 'special_brace';
    if ((isRageReady || isSpecialStance) && f.action !== 'ko') {
      heatMat.opacity = isSpecialStance ? 0.85 : 0.48 + Math.sin(t * 10) * 0.22;
      vis.heatAuraRing.scale.setScalar(
        isSpecialStance ? 1.18 + Math.sin(t * 22) * 0.14 : 0.95 + Math.sin(t * 12) * 0.08,
      );
    } else {
      heatMat.opacity = 0;
    }
    if (r.spiritHalo) {
      (r.spiritHalo.material as THREE.MeshBasicMaterial).opacity = isSpecialStance
        ? 0.85
        : f.heat >= 60
          ? 0.42
          : 0;
      r.spiritHalo.rotation.z = -t * 2.5;
    }

    // Active, Living Guardian Spirit ("Hantu Penjaga") synced with attacks, Heat & Specials!
    const stand = vis.standRig;
    const activeSummon = f.standTimer > 0;
    const finisherEcho = f.action === 'punch3' || f.action === 'uppercut' || f.action === 'parry_flash';
    const heatGuardianHover = f.heat >= 62 && f.action !== 'ko' && f.action !== 'knockdown';
    const showStand = activeSummon || finisherEcho || heatGuardianHover || f.action === 'special_brace';

    const targetStandScale = activeSummon
      ? f.standSlot === 3
        ? 1.28
        : 0.98
      : finisherEcho
        ? 0.84
        : f.action === 'special_brace'
          ? 0.88
          : heatGuardianHover
            ? 0.66
            : 0;
    p.standScale = THREE.MathUtils.damp(p.standScale, targetStandScale, 15, dt);

    if (showStand || p.standScale > 0.06) {
      stand.group.visible = true;
      const isUlt = f.standSlot === 3 && activeSummon;
      const offsetX = activeSummon
        ? f.standOffsetX || -f.facing * 1.35
        : finisherEcho
          ? f.facing * 0.95
          : -f.facing * 1.18;
      const targetPosX = THREE.MathUtils.damp(stand.group.position.x, offsetX, 14, dt);
      const targetPosY = THREE.MathUtils.damp(
        stand.group.position.y,
        f.y + (isUlt ? 0.45 : heatGuardianHover && !activeSummon ? 0.6 : 0.25) + Math.sin(t * 5.8 + sideOffset) * 0.14,
        14,
        dt,
      );
      stand.group.position.set(targetPosX, targetPosY, isUlt ? -0.9 : -0.55);
      stand.group.rotation.y = f.facing === 1 ? Math.PI / 2 - 0.15 : -Math.PI / 2 + 0.15;
      stand.group.scale.setScalar(Math.max(0.05, p.standScale));

      const slotIdx = Math.max(0, Math.min(2, (f.standSlot || 1) - 1));
      const skillKind: SkillKind =
        f.standSlot === 3 && f.useLatestSkill
          ? sp.latestSkill.kind
          : sp.skills[slotIdx]?.kind || 'rush';
      const hint =
        f.action === 'special_ready'
          ? 'ready'
          : f.action === 'special_brace'
            ? 'brace'
            : f.action === 'rage_art'
              ? 'rage'
              : f.action === 'victory'
                ? 'victory'
                : activeSummon || finisherEcho
                  ? 'attack'
                  : 'idle';
      animateStandRig(stand, {
        elapsed: t,
        dt,
        skillSlot: activeSummon ? f.standSlot : finisherEcho ? 1 : 0,
        skillKind,
        actionHint: hint,
      });
    } else {
      stand.group.visible = false;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      const snap = this.latestSnapshot;

      if (this.eclipseDisc) this.eclipseDisc.rotation.z = elapsed * 0.18;
      if (this.searchBeamL) this.searchBeamL.rotation.z = -0.28 + Math.sin(elapsed * 0.55) * 0.18;
      if (this.searchBeamR) this.searchBeamR.rotation.z = 0.28 - Math.sin(elapsed * 0.48) * 0.18;
      this.flamePillars.forEach((f, idx) => {
        f.scale.set(1 + Math.sin(elapsed * 14 + idx) * 0.14, 0.85 + Math.cos(elapsed * 18 + idx) * 0.25, 1);
      });
      this.monoliths.forEach((m) => {
        m.mesh.position.y = m.baseY + Math.sin(elapsed * 1.4 + m.phase) * 0.42;
        m.mesh.rotation.y += dt * 0.55;
      });

      this.ambientEmberTimer -= dt;
      if (this.ambientEmberTimer <= 0 && this.particles.length < 70) {
        this.ambientEmberTimer = 0.11;
        const m = new THREE.Mesh(
          _emberGeo,
          new THREE.MeshBasicMaterial({ color: Math.random() > 0.35 ? '#ef4444' : '#f59e0b' }),
        );
        m.position.set((Math.random() - 0.5) * 18, 0.1, -3.5 + (Math.random() - 0.5) * 5);
        m.scale.setScalar(0.55 + Math.random() * 0.6);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.8,
          vy: 1.4 + Math.random() * 2.1,
          vz: (Math.random() - 0.5) * 0.4,
          life: 0,
          maxLife: 2.2 + Math.random() * 1.4,
          gravity: 0,
        });
      }

      if (snap) {
        this.p1Vis = this.ensureFighterVisual(snap.p1, this.p1Vis);
        this.p2Vis = this.ensureFighterVisual(snap.p2, this.p2Vis);
        this.animateFighterPose(this.p1Vis, snap.p1, elapsed, dt);
        this.animateFighterPose(this.p2Vis, snap.p2, elapsed, dt);
        this.syncProjectiles(snap, elapsed);

        // Dynamic arena rim light reactivity during Special / Rage moves
        const p1Special = snap.p1.action === 'special_ready' || snap.p1.action === 'rage_art';
        const p2Special = snap.p2.action === 'special_ready' || snap.p2.action === 'rage_art';
        this.rimLightL.intensity = THREE.MathUtils.damp(this.rimLightL.intensity, p1Special ? 4.2 : 1.9, 10, dt);
        this.rimLightR.intensity = THREE.MathUtils.damp(this.rimLightR.intensity, p2Special ? 4.4 : 2.25, 10, dt);

        if (this.wallGlowL) {
          (this.wallGlowL.material as THREE.MeshStandardMaterial).emissiveIntensity =
            Math.min(snap.p1.x, snap.p2.x) < -STAGE_HALF_X + 1.4 ? 3.2 : 1.3;
        }
        if (this.wallGlowR) {
          (this.wallGlowR.material as THREE.MeshStandardMaterial).emissiveIntensity =
            Math.max(snap.p1.x, snap.p2.x) > STAGE_HALF_X - 1.4 ? 3.2 : 1.3;
        }

        snap.impacts.forEach((ev) => {
          if (!this.handledImpacts.has(ev.id)) {
            this.handledImpacts.add(ev.id);
            this.spawnImpactBurst(ev);
          }
        });
        if (this.handledImpacts.size > 120) this.handledImpacts.clear();

        // Dynamic Tekken 8 Broadcast Fighting Camera with Smooth 3D Orbit Sway
        const midX = (snap.p1.x + snap.p2.x) * 0.5;
        const midY = Math.max(snap.p1.y, snap.p2.y) * 0.35 + 1.65;
        const dist = Math.abs(snap.p1.x - snap.p2.x);
        let desiredZ = THREE.MathUtils.clamp(7.4 + dist * 0.62, 7.6, 13.8);
        let desiredY = 2.55 + Math.max(0, midY - 1.65) * 0.4;
        let focusX = midX;
        let orbitOffsetX = Math.sin(elapsed * 0.45) * 0.45;

        if (snap.phase === 'intro' || snap.phase === 'next_challenger') {
          orbitOffsetX = Math.sin(elapsed * 1.4) * 2.1;
          desiredZ -= 0.9;
        } else if (snap.cameraZoom > 0.05 && snap.cameraFocusSide) {
          const targetF = snap.cameraFocusSide === 'p1' ? snap.p1 : snap.p2;
          focusX = THREE.MathUtils.lerp(midX, targetF.x, snap.cameraZoom * 0.72);
          desiredZ -= snap.cameraZoom * 2.95;
          desiredY = THREE.MathUtils.lerp(desiredY, 1.95, snap.cameraZoom * 0.55);
          orbitOffsetX = (snap.cameraFocusSide === 'p1' ? -1.4 : 1.4) * snap.cameraZoom;
        }

        _camTarget.set(focusX, midY, 0);
        _camPos.set(focusX * 0.88 + orbitOffsetX, desiredY, desiredZ);

        if (this.shakeIntensity > 0.004) {
          _camPos.x += (Math.random() - 0.5) * this.shakeIntensity;
          _camPos.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
          this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
        } else {
          this.shakeIntensity = 0;
        }

        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPos.x, 8.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPos.y, 8.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPos.z, 7.5, dt);
        this.camera.lookAt(_camTarget);
      }

      this.impactLight.intensity = THREE.MathUtils.damp(this.impactLight.intensity, 0, 12, dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const alpha = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.05, alpha));
      }

      for (let i = this.ghostStreaks.length - 1; i >= 0; i--) {
        const g = this.ghostStreaks[i];
        g.life += dt;
        if (g.life >= g.maxLife) {
          this.scene.remove(g.mesh);
          (g.mesh.material as THREE.Material).dispose();
          this.ghostStreaks.splice(i, 1);
          continue;
        }
        const alpha = (1 - g.life / g.maxLife) * 0.42;
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
      }

      for (let i = this.shockRings.length - 1; i >= 0; i--) {
        const r = this.shockRings[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          this.scene.remove(r.mesh);
          (r.mesh.material as THREE.Material).dispose();
          this.shockRings.splice(i, 1);
          continue;
        }
        const tNorm = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.35 + tNorm * r.grow);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.9;
      }

      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };

    if (this.isSoftwareGl) this.afterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = Math.max(0.5, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    disposeObjectSubtree(this.scene);
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
