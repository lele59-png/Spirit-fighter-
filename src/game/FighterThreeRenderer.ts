import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPIRITS } from '../data/spirits.ts';
import { FighterSimEntity, FightImpactEvent, FightSnapshot } from '../types/fighter.ts';
import { ArenaStageId, SkillKind, SpiritId } from '../types/game.ts';
import { ArenaStageHandles, buildArenaStage } from './arenaStageBuilder.ts';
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
  walkPhase: number;
  smoothVx: number;
  bobOffset: number;
  spinAngle: number;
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
  vx?: number;
  vy?: number;
  vz?: number;
  stretch?: number;
}

const _sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.68);
const _emberGeo = new THREE.OctahedronGeometry(0.13, 0);
const _flameDropGeo = new THREE.ConeGeometry(0.15, 0.62, 6);
const _trailRibbonGeo = new THREE.BoxGeometry(0.055, 0.085, 2.4);
const _ringGeo = new THREE.TorusGeometry(0.85, 0.095, 8, 28);
const _hitCoreGeo = new THREE.SphereGeometry(0.45, 12, 10);
const _hitBladeGeo = new THREE.ConeGeometry(0.11, 2.35, 4);
const _ghostGeo = new THREE.CapsuleGeometry(0.32, 0.95, 4, 8);
const _fistRushGeo = new THREE.BoxGeometry(0.34, 0.34, 0.68);
const _speedLineGeo = new THREE.BoxGeometry(0.045, 0.045, 2.2);
const _projCoreGeo = new THREE.OctahedronGeometry(0.34, 0);
const _projRingGeo = new THREE.TorusGeometry(0.54, 0.06, 6, 18);
const _debrisGeo = new THREE.DodecahedronGeometry(0.42, 0);
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _dashPalette = ['#fff7ed', '#fde047', '#fb923c', '#ea580c', '#f97316'];

/** Asymmetric wind-up coil -> crisp snap -> elastic follow-through curve (eliminates stiff sine punches) */
function whipSnap(p: number): number {
  const clamped = Math.max(0, Math.min(1, p));
  if (clamped < 0.16) {
    return -0.26 * Math.sin((clamped / 0.16) * Math.PI);
  }
  const active = (clamped - 0.16) / 0.84;
  return Math.pow(Math.sin(active * Math.PI), 0.52);
}

/** Shortest-angle exponential damping across [-PI, PI] so fighters never snap 180°/360° */
function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let delta = (target - current) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

/**
 * Exact kinematic lowest-point floor-clearance solver in bodyPivot local space.
 * Rig constants from spiritModelBuilder.ts: hipY=0.94, thigh=0.43, shin+boot=0.51 (sole at y=0.0).
 * Returns the minimum safe bp.position.y so boots, knees, torso, or head never clip below y=0.0.
 */
function computeMinSafeBodyY(p: AnimPose): number {
  const hipY = 0.94;
  const thigh = 0.43;
  const shinBoot = 0.51;
  const cp = Math.cos(p.bodyPitch);
  const sp = Math.sin(p.bodyPitch);

  const projectY = (y: number, z: number) => y * cp - z * sp;

  const legLowY = (legPitch: number, shinBend: number) => {
    const kneeY = hipY - Math.cos(legPitch) * thigh;
    const kneeZ = -Math.sin(legPitch) * thigh;
    const shinA = legPitch + shinBend;
    const footY = kneeY - Math.cos(shinA) * shinBoot;
    const footZ = kneeZ - Math.sin(shinA) * shinBoot;
    return Math.min(projectY(kneeY, kneeZ) - 0.08, projectY(footY, footZ));
  };

  const minFootL = legLowY(p.legLPitch, p.shinLBend);
  const minFootR = legLowY(p.legRPitch, p.shinRBend);
  const pelvisLow = projectY(0.92, 0) - 0.18;
  const headLow = projectY(1.68, 0) - 0.24;
  const shoulderLow = projectY(1.36, 0) - 0.22;

  const lowestLocalY = Math.min(minFootL, minFootR, pelvisLow, headLow, shoulderLow);
  return Math.max(0, -lowestLocalY * Math.max(0.75, p.squashY) + 0.015);
}

/** Exact crouch foot-plant offset so bent knees sit naturally on y=0.0 without sinking */
function computeFootPlantY(p: AnimPose): number {
  const hipY = 0.94;
  const thigh = 0.43;
  const shinBoot = 0.51;
  const footL = hipY - Math.cos(p.legLPitch) * thigh - Math.cos(p.legLPitch + p.shinLBend) * shinBoot;
  const footR = hipY - Math.cos(p.legRPitch) * thigh - Math.cos(p.legRPitch + p.shinRBend) * shinBoot;
  const lowestFoot = Math.min(footL, footR);
  return Math.max(0, -lowestFoot * Math.max(0.75, p.squashY) + 0.015);
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !obj.geometry.userData?.shared) geos.add(obj.geometry);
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
  private teamStandRigs = new Map<SpiritId, StandRig>();
  private impactLight: THREE.PointLight;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLightL: THREE.DirectionalLight;
  private rimLightR: THREE.DirectionalLight;
  private eclipseDisc: THREE.Mesh | null = null;
  private searchBeamL: THREE.Mesh | null = null;
  private searchBeamR: THREE.Mesh | null = null;
  private flamePillars: THREE.Mesh[] = [];
  private monoliths: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private wallGlowL: THREE.Mesh | null = null;
  private wallGlowR: THREE.Mesh | null = null;
  private stageHandles: ArenaStageHandles | null = null;
  private currentArenaId: ArenaStageId = 'gunung_berapi';
  private lastWallBreakId = 0;

  private impactParticlePool: Particle[] = [];
  private impactParticleCursor = 0;
  private wallDebrisPool: Particle[] = [];
  private wallDebrisCursor = 0;
  private shockRingPool: { mesh: THREE.Mesh; life: number; maxLife: number; grow: number; maxOpacity: number }[] = [];
  private shockRingCursor = 0;
  private rushStreakPool: GhostStreak[] = [];
  private rushStreakCursor = 0;
  private hitBladePool: GhostStreak[] = [];
  private hitBladeCursor = 0;

  private ambientPool: Particle[] = [];
  private dashFlamePool: Particle[] = [];
  private dashFlameCursor = 0;
  private lightTrailPool: GhostStreak[] = [];
  private lightTrailCursor = 0;
  private afterimagePool: GhostStreak[] = [];
  private afterimageCursor = 0;
  private sharedParticleMats = new Map<string, THREE.MeshBasicMaterial>();
  private projectileMeshes = new Map<number, THREE.Group>();
  private handledImpacts = new Set<number>();
  private ambientEmberTimer = 0;
  private dashTrailTimerP1 = 0;
  private dashTrailTimerP2 = 0;
  private standRushTimer = 0;
  private shakeIntensity = 0;
  private smoothCamTarget = new THREE.Vector3(0, 1.65, 0);
  private camInitialized = false;
  private cameraMode: 'auto' | 'back' | 'side' = 'auto';
  private autoCameraSide = false;
  private autoCameraBlend = 0; // 0 = behind player, 1 = side view
  private autoSideHoldTimer = 0;
  private effectiveCameraView: 'back' | 'side' = 'back';
  private latestSnapshot: FightSnapshot | null = null;

  public setCameraMode(mode: 'auto' | 'back' | 'side'): void {
    this.cameraMode = mode;
    if (mode === 'back') {
      this.autoCameraSide = false;
      this.autoSideHoldTimer = 0;
    } else if (mode === 'side') {
      this.autoCameraSide = true;
    } else if (this.latestSnapshot) {
      const dist = Math.abs(this.latestSnapshot.p1.x - this.latestSnapshot.p2.x);
      this.autoCameraSide = dist <= 3.6;
      this.autoSideHoldTimer = 0;
    } else {
      this.autoCameraSide = false;
      this.autoSideHoldTimer = 0;
    }
  }

  public getEffectiveCameraView(): 'back' | 'side' {
    return this.effectiveCameraView;
  }

  constructor(container: HTMLElement, arenaId: ArenaStageId = 'gunung_berapi') {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();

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

    this.currentArenaId = arenaId;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 1;
    const handles = buildArenaStage(this.scene, arenaId, maxAniso, this.isSoftwareGl);
    this.stageHandles = handles;
    this.eclipseDisc = handles.eclipseDisc;
    this.searchBeamL = handles.searchBeamL;
    this.searchBeamR = handles.searchBeamR;
    this.flamePillars = handles.flamePillars;
    this.monoliths = handles.monoliths;
    this.wallGlowL = handles.wallGlowL;
    this.wallGlowR = handles.wallGlowR;

    this.scene.background = new THREE.Color(handles.skyColor);
    this.scene.fog = new THREE.FogExp2(handles.fogColor, handles.fogDensity);

    this.hemiLight = new THREE.HemisphereLight(handles.hemiSky, handles.hemiGround, handles.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(handles.keyColor, handles.keyIntensity);
    this.keyLight.position.set(2.5, 12.5, 8.5);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 36;
      this.keyLight.shadow.camera.left = -12;
      this.keyLight.shadow.camera.right = 12;
      this.keyLight.shadow.camera.top = 10;
      this.keyLight.shadow.camera.bottom = -4;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.keyLight);

    this.rimLightL = new THREE.DirectionalLight(handles.rimLColor, handles.baseRimL);
    this.rimLightL.position.set(-10, 5.5, -7);
    this.scene.add(this.rimLightL);

    this.rimLightR = new THREE.DirectionalLight(handles.rimRColor, handles.baseRimR);
    this.rimLightR.position.set(10, 5.5, -7);
    this.scene.add(this.rimLightR);

    this.impactLight = new THREE.PointLight('#fbbf24', 0, 14, 1.6);
    this.impactLight.position.set(0, 2.0, 2.2);
    this.scene.add(this.impactLight);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.initVfxPools();
    this.startLoop();
  }

  private initVfxPools(): void {
    // Pre-allocate zero-GC pooled flame embers for blazing dash trails
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(
        i % 2 === 0 ? _flameDropGeo : _emberGeo,
        new THREE.MeshBasicMaterial({
          color: _dashPalette[i % _dashPalette.length],
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.dashFlamePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1, gravity: 2 });
    }
    // Pre-allocate zero-GC pooled glowing light-ribbon streaks
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(
        _trailRibbonGeo,
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.lightTrailPool.push({ mesh: m, life: 1, maxLife: 1, vx: 0, vy: 0, vz: 0, stretch: 1 });
    }
    // Pre-allocate zero-GC pooled ghost afterimages
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(
        _ghostGeo,
        new THREE.MeshBasicMaterial({
          color: '#fb923c',
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          wireframe: true,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.afterimagePool.push({ mesh: m, life: 1, maxLife: 1 });
    }
    // Pre-allocate zero-GC pooled hit sparks & embers
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(
        i % 3 === 0 ? _emberGeo : _sparkGeo,
        new THREE.MeshBasicMaterial({ color: '#fde047' }),
      );
      m.visible = false;
      this.scene.add(m);
      this.impactParticlePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1, gravity: -12 });
    }
    // Pre-allocate zero-GC pooled shockwave rings
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(
        _ringGeo,
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.shockRingPool.push({ mesh: m, life: 1, maxLife: 1, grow: 4, maxOpacity: 0.92 });
    }
    // Pre-allocate zero-GC pooled hit slash blades & cores
    for (let i = 0; i < 20; i++) {
      const isCore = i % 3 === 0;
      const m = new THREE.Mesh(
        isCore ? _hitCoreGeo : _hitBladeGeo,
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.hitBladePool.push({ mesh: m, life: 1, maxLife: 1, stretch: 1 });
    }
    // Pre-allocate zero-GC pooled Stand Rush speedlines & fists
    for (let i = 0; i < 32; i++) {
      const isFist = i % 2 === 0;
      const m = new THREE.Mesh(
        isFist ? _fistRushGeo : _speedLineGeo,
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.rushStreakPool.push({ mesh: m, life: 1, maxLife: 1, vx: 0, vy: 0, vz: 0, stretch: 1 });
    }
    // Pre-allocate zero-GC pooled destructible wall rubble debris
    const debrisMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.72,
      metalness: 0.28,
      emissive: '#ea580c',
      emissiveIntensity: 0.35,
    });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(_debrisGeo, debrisMat);
      m.visible = false;
      this.scene.add(m);
      this.wallDebrisPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1, gravity: -22 });
    }
  }

  public rebuildStage(nextArenaId: ArenaStageId): void {
    if (this.currentArenaId === nextArenaId) return;
    this.currentArenaId = nextArenaId;
    if (this.stageHandles?.stageGroup) {
      this.scene.remove(this.stageHandles.stageGroup);
      disposeObjectSubtree(this.stageHandles.stageGroup);
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 1;
    const handles = buildArenaStage(this.scene, nextArenaId, maxAniso, this.isSoftwareGl);
    this.stageHandles = handles;
    this.eclipseDisc = handles.eclipseDisc;
    this.searchBeamL = handles.searchBeamL;
    this.searchBeamR = handles.searchBeamR;
    this.flamePillars = handles.flamePillars;
    this.monoliths = handles.monoliths;
    this.wallGlowL = handles.wallGlowL;
    this.wallGlowR = handles.wallGlowR;

    this.scene.background = new THREE.Color(handles.skyColor);
    this.scene.fog = new THREE.FogExp2(handles.fogColor, handles.fogDensity);
    this.hemiLight.color.set(handles.hemiSky);
    this.hemiLight.groundColor.set(handles.hemiGround);
    this.hemiLight.intensity = handles.hemiIntensity;
    this.keyLight.color.set(handles.keyColor);
    this.keyLight.intensity = handles.keyIntensity;
    this.rimLightL.color.set(handles.rimLColor);
    this.rimLightR.color.set(handles.rimRColor);
  }

  private spawnWallBreakDebris(x: number, dir: 1 | -1): void {
    for (let i = 0; i < 34; i++) {
      const slot = this.wallDebrisPool[this.wallDebrisCursor];
      this.wallDebrisCursor = (this.wallDebrisCursor + 1) % this.wallDebrisPool.length;
      slot.mesh.position.set(x, 0.7 + Math.random() * 4.5, (Math.random() - 0.5) * 3.2);
      slot.vx = dir * (6 + Math.random() * 14);
      slot.vy = 4.5 + Math.random() * 12;
      slot.vz = (Math.random() - 0.5) * 11;
      slot.life = 0;
      slot.maxLife = 0.95 + Math.random() * 0.5;
      slot.gravity = -22;
      slot.mesh.scale.set(0.65 + Math.random() * 1.25, 0.55 + Math.random() * 1.05, 0.65 + Math.random() * 1.15);
      slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      slot.mesh.visible = true;
    }
    for (let r = 0; r < 2; r++) {
      const ring = this.shockRingPool[this.shockRingCursor];
      this.shockRingCursor = (this.shockRingCursor + 1) % this.shockRingPool.length;
      ring.mesh.position.set(x, 2.2 + r * 0.6, 0);
      ring.mesh.rotation.set(0, Math.PI * 0.5, 0);
      ring.mesh.scale.setScalar(0.8);
      (ring.mesh.material as THREE.MeshBasicMaterial).color.set(r === 0 ? '#fb923c' : '#fef08a');
      ring.life = 0;
      ring.maxLife = 0.55;
      ring.grow = 14 + r * 6;
      ring.maxOpacity = 0.95;
      ring.mesh.visible = true;
    }
  }

  private spawnDashFireTrail(
    x: number,
    y: number,
    moveDir: number,
    auraHex: string,
    isBurst: boolean,
    isUpward = false,
  ): void {
    const flameCount = isBurst ? 14 : 3;
    const trailDir = moveDir === 0 ? -1 : -Math.sign(moveDir);
    for (let i = 0; i < flameCount; i++) {
      const slot = this.dashFlamePool[this.dashFlameCursor];
      this.dashFlameCursor = (this.dashFlameCursor + 1) % this.dashFlamePool.length;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      const useAura = i % 4 === 0;
      mat.color.set(useAura ? auraHex : _dashPalette[i % _dashPalette.length]);
      mat.opacity = 0.95;

      const spreadY = isBurst ? (Math.random() - 0.1) * 1.45 : Math.random() * 1.5;
      const spreadZ = (Math.random() - 0.5) * 0.85;
      slot.mesh.position.set(
        x + trailDir * (Math.random() * 0.45),
        Math.max(0.08, y + (isUpward ? Math.random() * 0.55 : spreadY)),
        spreadZ,
      );
      slot.vx = trailDir * (isBurst ? 5.5 + Math.random() * 8.5 : 2.8 + Math.random() * 4.5);
      slot.vy = isUpward
        ? -2.5 - Math.random() * 4.5
        : isBurst
          ? 0.8 + Math.random() * 4.4
          : 0.9 + Math.random() * 3.1;
      slot.vz = (Math.random() - 0.5) * (isBurst ? 3.8 : 1.8);
      slot.life = 0;
      slot.maxLife = isBurst ? 0.34 + Math.random() * 0.24 : 0.24 + Math.random() * 0.18;
      slot.gravity = isUpward ? -3.0 : 2.4;
      slot.mesh.rotation.set(
        isUpward ? Math.PI : Math.random() * 0.6,
        0,
        trailDir * (Math.PI * 0.44 + (Math.random() - 0.5) * 0.35),
      );
      slot.mesh.scale.setScalar(isBurst ? 1.15 + Math.random() * 0.65 : 0.72 + Math.random() * 0.55);
      slot.mesh.visible = true;
    }

    const streakCount = isBurst ? 7 : 2;
    for (let i = 0; i < streakCount; i++) {
      const slot = this.lightTrailPool[this.lightTrailCursor];
      this.lightTrailCursor = (this.lightTrailCursor + 1) % this.lightTrailPool.length;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(i % 2 === 0 ? auraHex : i % 3 === 0 ? '#fff7ed' : '#fb923c');
      mat.opacity = 0.88;

      const hy = isUpward ? y + Math.random() * 0.9 : y + 0.35 + (i % 3) * 0.52 + (Math.random() - 0.5) * 0.25;
      slot.mesh.position.set(
        x + trailDir * (0.25 + Math.random() * 0.55),
        Math.max(0.12, hy),
        (Math.random() - 0.5) * 0.75,
      );
      slot.mesh.rotation.set(isUpward ? Math.PI / 2 : (Math.random() - 0.5) * 0.16, Math.PI / 2, 0);
      slot.vx = trailDir * (isBurst ? 9.5 + Math.random() * 6.5 : 5.2 + Math.random() * 3.8);
      slot.vy = isUpward ? -6.5 : (Math.random() - 0.5) * 0.8;
      slot.vz = 0;
      slot.life = 0;
      slot.maxLife = isBurst ? 0.26 + Math.random() * 0.12 : 0.18 + Math.random() * 0.08;
      slot.stretch = isBurst ? 1.45 + Math.random() * 0.65 : 0.95 + Math.random() * 0.45;
      slot.mesh.scale.set(1.0, 1.0, slot.stretch);
      slot.mesh.visible = true;
    }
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
      walkPhase: f.id === 'p1' ? 0 : Math.PI * 0.65,
      smoothVx: 0,
      bobOffset: 0,
      spinAngle: 0,
    };
  }

  private getSharedParticleMat(colorHex: string): THREE.MeshBasicMaterial {
    let mat = this.sharedParticleMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.sharedParticleMats.set(colorHex, mat);
    }
    return mat;
  }

  public updateSnapshot(snap: FightSnapshot): void {
    this.latestSnapshot = snap;
  }

  private spawnAfterimage(x: number, y: number, colorHex: string): void {
    const slot = this.afterimagePool[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % this.afterimagePool.length;
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(colorHex);
    mat.opacity = 0.46;
    slot.mesh.position.set(x, y + 1.05, 0);
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.visible = true;
    slot.life = 0;
    slot.maxLife = 0.24;
  }

  private spawnStandRushBurst(x: number, y: number, dir: 1 | -1, colorHex: string, count = 4): void {
    for (let i = 0; i < count; i++) {
      const slot = this.rushStreakPool[this.rushStreakCursor];
      this.rushStreakCursor = (this.rushStreakCursor + 1) % this.rushStreakPool.length;
      const isFist = this.rushStreakCursor % 2 === 0;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(colorHex);
      mat.opacity = 0.78;
      const oy = (Math.random() - 0.5) * 1.15;
      const oz = (Math.random() - 0.5) * 1.0;
      slot.mesh.position.set(x + dir * (0.2 + Math.random() * 0.45), y + oy, oz);
      slot.mesh.rotation.set((Math.random() - 0.5) * 0.35, dir === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
      slot.life = 0;
      slot.maxLife = isFist ? 0.2 : 0.26;
      slot.vx = dir * (13 + Math.random() * 8);
      slot.vy = (Math.random() - 0.5) * 2.4;
      slot.vz = (Math.random() - 0.5) * 1.5;
      slot.stretch = isFist ? 0.75 : 1.3;
      slot.mesh.scale.set(1, 1, slot.stretch);
      slot.mesh.visible = true;
    }
  }

  private spawnRingPooled(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    maxLife: number,
    grow: number,
    rotX = 0,
    rotY = 0,
    maxOpacity = 0.92,
  ): void {
    const slot = this.shockRingPool[this.shockRingCursor];
    this.shockRingCursor = (this.shockRingCursor + 1) % this.shockRingPool.length;
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(colorHex);
    mat.opacity = maxOpacity;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.set(rotX, rotY, 0);
    slot.mesh.scale.setScalar(0.28);
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.grow = grow;
    slot.maxOpacity = maxOpacity;
    slot.mesh.visible = true;
  }

  private spawnImpactBurst(ev: FightImpactEvent): void {
    const isHit = ev.kind !== 'dash';
    const count =
      ev.kind === 'rage'
        ? 28
        : ev.kind === 'stand_rush'
          ? 20
          : ev.kind === 'launcher' || ev.kind === 'wall'
            ? 20
            : ev.kind === 'parry'
              ? 18
              : ev.kind === 'dash'
                ? 6
                : ev.kind === 'heavy'
                  ? 18
                  : 14;
    for (let i = 0; i < count; i++) {
      const slot = this.impactParticlePool[this.impactParticleCursor];
      this.impactParticleCursor = (this.impactParticleCursor + 1) % this.impactParticlePool.length;
      (slot.mesh.material as THREE.MeshBasicMaterial).color.set(ev.color);
      slot.mesh.position.set(ev.x, ev.y, 0.3 + (Math.random() - 0.5) * 0.6);
      const baseSpeed = ev.kind === 'rage' || ev.kind === 'stand_rush' ? 12.8 : ev.kind === 'dash' ? 4.8 : 9.4;
      const speed = baseSpeed * (0.5 + Math.random() * 0.9);
      const angle = (Math.random() - 0.5) * Math.PI * 1.5;
      const vx = ev.dir * Math.abs(Math.cos(angle)) * speed + (Math.random() - 0.5) * 3.0;
      const vy = Math.sin(angle) * speed * 0.9 + 2.4;
      const vz = (Math.random() - 0.5) * 4.4;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.life = 0;
      slot.maxLife = 0.26 + Math.random() * 0.24;
      slot.gravity = ev.kind === 'parry' ? -4 : -13;
      slot.mesh.scale.setScalar(1);
      slot.mesh.lookAt(ev.x + vx, ev.y + vy, slot.mesh.position.z + vz);
      slot.mesh.visible = true;
    }

    if (ev.kind === 'dash') {
      this.spawnDashFireTrail(ev.x, Math.max(0.15, ev.y - 0.35), ev.dir, ev.color, true, false);
      this.spawnRingPooled(ev.x, ev.y, 0.28, '#fff7ed', 0.24, 3.1, 0, Math.PI / 2, 0.96);
    }

    if (ev.kind === 'stand_rush' || ev.kind === 'rage' || ev.kind === 'spirit') {
      this.spawnStandRushBurst(ev.x, ev.y, ev.dir, ev.color, ev.kind === 'rage' ? 6 : 4);
    }

    if (isHit) {
      // Pooled slash blades & core starburst (zero runtime material allocation!)
      for (let b = 0; b < 3; b++) {
        const slot = this.hitBladePool[this.hitBladeCursor];
        this.hitBladeCursor = (this.hitBladeCursor + 1) % this.hitBladePool.length;
        const mat = slot.mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(b === 0 ? (ev.kind === 'block' ? '#93c5fd' : '#ffffff') : ev.color);
        mat.opacity = 0.94;
        slot.mesh.position.set(ev.x, ev.y, 0.36 + b * 0.04);
        slot.mesh.rotation.set(0, 0, b === 0 ? 0 : (b === 1 ? 0.68 : -0.82) + (Math.random() - 0.5) * 0.25);
        slot.life = 0;
        slot.maxLife = ev.kind === 'rage' ? 0.32 : 0.2;
        slot.stretch = ev.kind === 'rage' || ev.kind === 'launcher' ? 1.55 : 1.12;
        slot.mesh.scale.setScalar(slot.stretch);
        slot.mesh.visible = true;
      }

      this.spawnRingPooled(
        ev.x,
        ev.y,
        0.3,
        ev.kind === 'block' ? '#60a5fa' : '#fde047',
        ev.kind === 'rage' || ev.kind === 'stand_rush' ? 0.46 : 0.28,
        ev.kind === 'rage' ? 7.2 : 3.2,
        0.35,
        (Math.random() - 0.5) * 0.5,
        0.9,
      );

      if (ev.kind === 'rage') {
        this.spawnRingPooled(ev.x, 0.14, 0.2, ev.color, 0.6, 9.4, -Math.PI / 2, 0, 0.96);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.62);
      }
    }

    this.spawnRingPooled(
      ev.x,
      ev.y,
      0.25,
      ev.color,
      ev.kind === 'rage' || ev.kind === 'stand_rush' ? 0.56 : ev.kind === 'dash' ? 0.22 : 0.34,
      ev.kind === 'rage' ? 7.6 : ev.kind === 'stand_rush' ? 5.8 : ev.kind === 'dash' ? 2.2 : 4.2,
    );

    if (isHit) {
      this.impactLight.color.set(ev.color);
      this.impactLight.position.set(ev.x, ev.y, 2.2);
      this.impactLight.intensity =
        ev.kind === 'rage' || ev.kind === 'stand_rush'
          ? 16
          : ev.kind === 'heavy' || ev.kind === 'launcher' || ev.kind === 'wall'
            ? 10.5
            : 6.5;
      this.shakeIntensity = Math.max(
        this.shakeIntensity,
        ev.kind === 'rage'
          ? 0.65
          : ev.kind === 'stand_rush' || ev.kind === 'wall' || ev.kind === 'launcher'
            ? 0.42
            : ev.kind === 'block'
              ? 0.14
              : 0.26,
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

  private animateFighterPose(
    vis: FighterVisual,
    f: FighterSimEntity,
    otherF: FighterSimEntity,
    t: number,
    dt: number,
    soloFocusSide: 'p1' | 'p2' | null = null,
  ): void {
    const r = vis.fighterRig;
    const bp = r.bodyPivot;
    const prog = f.actionDuration > 0 ? Math.min(1, f.actionTimer / f.actionDuration) : 0;

    // Subtle Z-lane depth separation when fighters are close so limbs/torsos never fuse or Z-fight!
    const distToOther = Math.abs(f.x - otherF.x);
    const targetZLane = distToOther < 2.2 ? (f.id === 'p1' ? 0.16 : -0.16) : 0;
    vis.root.position.x = f.x;
    vis.root.position.y = 0;
    vis.root.position.z = THREE.MathUtils.damp(vis.root.position.z, targetZLane, 16, dt);
    const targetGroupYaw = f.facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    r.group.rotation.y = dampAngle(r.group.rotation.y, targetGroupYaw, 18, dt);

    // Track smoothed horizontal velocity for fluid momentum lean & ice-skate-free stride cycle
    vis.smoothVx = THREE.MathUtils.damp(vis.smoothVx, f.vx, 14, dt);
    const facingVx = vis.smoothVx * f.facing;
    const absVx = Math.abs(vis.smoothVx);
    const speedBlend = Math.min(1, absVx / 5.2);
    const strideDir = facingVx >= 0 ? 1 : -1;
    if (absVx > 0.15) {
      vis.walkPhase += absVx * 2.25 * strideDir * dt;
    }

    vis.shadowPlane.position.y = 0.025;
    vis.shadowPlane.scale.setScalar(Math.max(0.45, 1 - f.y * 0.14));

    const sp = SPIRITS[f.spiritId];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];

    // Spawn smooth zero-GC pooled ghost trail & fiery light ribbons during dashes, slides, air combos & specials
    vis.afterimageTimer -= dt;
    const isDashLike =
      f.action === 'dash_fwd' ||
      f.action === 'dash_back' ||
      f.action === 'crouch_slide' ||
      f.action === 'air_launcher';
    const highSpeedMove =
      isDashLike ||
      f.action === 'wall_jump' ||
      f.action === 'air_combo_1' ||
      f.action === 'air_combo_2' ||
      f.action === 'air_combo_3' ||
      f.action === 'air_slam' ||
      f.action === 'special1' ||
      f.action === 'special2' ||
      f.action === 'rage_art' ||
      f.action === 'team_combo' ||
      f.action === 'finisher_exec';
    if (highSpeedMove && vis.afterimageTimer <= 0) {
      vis.afterimageTimer = isDashLike ? 0.042 : 0.055;
      this.spawnAfterimage(f.x, f.y, isDashLike ? '#fb923c' : skin.auraHex);
    }

    // Continuous blazing fire embers & glowing light-ribbon streaks while dashing!
    if (isDashLike) {
      const prev = f.id === 'p1' ? this.dashTrailTimerP1 : this.dashTrailTimerP2;
      const next = prev - dt;
      if (next <= 0) {
        this.spawnDashFireTrail(
          f.x,
          f.y,
          Math.abs(f.vx) > 0.5 ? Math.sign(f.vx) : f.facing,
          skin.auraHex,
          false,
          f.action === 'air_launcher',
        );
        if (f.id === 'p1') this.dashTrailTimerP1 = 0.018;
        else this.dashTrailTimerP2 = 0.018;
      } else {
        if (f.id === 'p1') this.dashTrailTimerP1 = next;
        else this.dashTrailTimerP2 = next;
      }
    }

    const tgt = createNeutralPose();
    let bobTarget = 0;
    const velRatio = Math.min(1.0, absVx * 0.085);
    const momLean = THREE.MathUtils.clamp(facingVx * 0.028, -0.22, 0.26);
    tgt.capePitch = 0.18 + velRatio * 1.15 + Math.sin(t * 6.4 + (f.id === 'p1' ? 0 : 2)) * 0.12;
    tgt.capeLowerPitch = 0.22 + velRatio * 0.95 + Math.cos(t * 8.2 + (f.id === 'p1' ? 0 : 1.5)) * 0.16;

    let dampLambda = 16;
    let weaponScale = 1;
    const sideOffset = f.id === 'p1' ? 0 : 1.9;

    switch (f.action) {
      case 'idle': {
        // Living, breathing martial footwork & organic hip weight-shifting
        const speed = f.spiritId === 'bayang' ? 9.2 : f.spiritId === 'benteng' ? 6.0 : 7.8;
        const bob = Math.sin(t * speed + sideOffset);
        const sway = Math.cos(t * (speed * 0.5) + sideOffset);
        const microBounce = Math.sin(t * speed * 1.5 + sideOffset) * 0.032;
        const isCrouchStance = f.spiritId === 'bayang';
        const isFloatStance = f.spiritId === 'bara';
        bobTarget = isFloatStance
          ? 0.14 + Math.sin(t * 4.5) * 0.085
          : isCrouchStance
            ? 0.01 + Math.abs(bob) * 0.055
            : Math.abs(bob) * 0.075;
        tgt.bodyPitch = (isCrouchStance ? 0.17 : 0.07) + momLean * 0.65;
        tgt.bodyRoll = sway * 0.05;
        tgt.torsoPitch = (isCrouchStance ? 0.22 : f.spiritId === 'benteng' ? 0.05 : 0.1) + bob * 0.048;
        tgt.torsoYaw = (f.spiritId === 'panah' ? -0.46 : -0.26) + sway * 0.16;
        tgt.torsoRoll = sway * 0.06;
        tgt.headPitch = -0.07 + microBounce;
        tgt.armLPitch = f.spiritId === 'benteng' ? -1.35 : f.spiritId === 'panah' ? -1.18 : -0.84 + bob * 0.14;
        tgt.armLRoll = f.spiritId === 'benteng' ? -0.22 : 0.3 + sway * 0.06;
        tgt.forearmLBend = f.spiritId === 'panah' ? -0.58 : -1.34 + sway * 0.16;
        tgt.armRPitch = isFloatStance ? -0.96 + sway * 0.14 : -1.06 - bob * 0.14;
        tgt.armRRoll = -0.3 - sway * 0.06;
        tgt.forearmRBend = -1.44 - sway * 0.16;
        tgt.legLPitch = (isCrouchStance ? -0.58 : -0.36) + bob * 0.08;
        tgt.shinLBend = (isCrouchStance ? 0.84 : 0.5) + bob * 0.07;
        tgt.legRPitch = (isCrouchStance ? 0.5 : 0.36) - bob * 0.08;
        tgt.shinRBend = (isCrouchStance ? 0.7 : 0.44) - bob * 0.07;
        dampLambda = 13.5;
        break;
      }
      case 'walk_fwd':
      case 'walk_back': {
        // True velocity-scaled stride cycle blended seamlessly with stance (no ice-skating!)
        const dir = f.action === 'walk_fwd' ? 1 : -1;
        const s = Math.sin(vis.walkPhase);
        const c = Math.cos(vis.walkPhase);
        const stride = 0.28 + speedBlend * 0.72;
        bobTarget = Math.abs(c) * 0.115 * stride;
        tgt.bodyPitch = (dir > 0 ? 0.15 : -0.09) * stride + momLean * 0.5;
        tgt.bodyRoll = s * 0.065 * stride;
        tgt.torsoPitch = (dir > 0 ? 0.22 : -0.06) * stride;
        tgt.torsoYaw = s * 0.34 * stride;
        tgt.torsoRoll = -s * 0.07 * stride;
        tgt.headPitch = -0.08 + Math.abs(c) * 0.05;
        tgt.legLPitch = s * 0.78 * stride - 0.12;
        tgt.shinLBend = Math.max(0.14, 0.48 - c * 0.52 * stride);
        tgt.legRPitch = -s * 0.78 * stride - 0.12;
        tgt.shinRBend = Math.max(0.14, 0.48 + c * 0.52 * stride);
        tgt.armLPitch = -0.92 - s * 0.52 * stride;
        tgt.forearmLBend = -1.12 + s * 0.24 * stride;
        tgt.armRPitch = -1.02 + s * 0.52 * stride;
        tgt.forearmRBend = -1.18 - s * 0.24 * stride;
        dampLambda = 17;
        break;
      }
      case 'crouch': {
        const sway = Math.sin(t * 7.5 + sideOffset);
        tgt.bodyY = Math.max(0, f.y) + Math.abs(sway) * 0.02;
        tgt.torsoPitch = 0.34;
        tgt.torsoYaw = sway * 0.1;
        tgt.headPitch = -0.26;
        tgt.legLPitch = -1.08;
        tgt.shinLBend = 1.56;
        tgt.legRPitch = -0.78;
        tgt.shinRBend = 1.28;
        tgt.armLPitch = -1.08;
        tgt.forearmLBend = -1.45;
        tgt.armRPitch = -1.18;
        tgt.forearmRBend = -1.45;
        tgt.squashY = 0.89;
        dampLambda = 24;
        break;
      }
      case 'crouch_slide': {
        const lean = f.vx * f.facing >= 0 ? -0.44 : 0.38;
        tgt.bodyY = Math.max(0, f.y);
        tgt.bodyPitch = lean;
        tgt.torsoPitch = lean * 0.52;
        tgt.torsoYaw = -0.42;
        tgt.legLPitch = -1.25;
        tgt.shinLBend = 0.25;
        tgt.legRPitch = -0.72;
        tgt.shinRBend = 1.32;
        tgt.armLPitch = 0.45;
        tgt.armRPitch = -1.35;
        tgt.capePitch = 1.25;
        tgt.capeLowerPitch = 1.1;
        tgt.squashY = 0.88;
        dampLambda = 28;
        break;
      }
      case 'jump': {
        const isDoubleFlip = f.airJumpsLeft === 0;
        const rising = f.vy > 0;
        if (isDoubleFlip) {
          // Smooth continuous relative somersault on double jump (no random angle snap!)
          vis.spinAngle += 11.8 * (f.vx * f.facing >= -0.2 ? 1 : -1) * dt;
          tgt.bodyPitch = vis.spinAngle;
          tgt.torsoPitch = 0.42;
          tgt.legLPitch = -1.15;
          tgt.shinLBend = 1.6;
          tgt.legRPitch = -1.05;
          tgt.shinRBend = 1.6;
          tgt.armLPitch = -1.4;
          tgt.armRPitch = -1.4;
          tgt.squashY = 0.95;
        } else {
          vis.spinAngle = 0;
          tgt.bodyPitch = THREE.MathUtils.clamp((f.vx * f.facing) * 0.03, -0.22, 0.25);
          tgt.torsoPitch = rising ? -0.14 : 0.24;
          tgt.legLPitch = rising ? -0.92 : -0.5;
          tgt.shinLBend = rising ? 1.38 : 0.84;
          tgt.legRPitch = rising ? -0.35 : 0.26;
          tgt.shinRBend = rising ? 0.92 : 0.4;
          tgt.armLPitch = -1.5;
          tgt.armLRoll = 0.58;
          tgt.armRPitch = -1.08;
          tgt.armRRoll = -0.58;
          tgt.squashY = rising ? 1.09 : 0.95;
        }
        dampLambda = 20;
        break;
      }
      case 'wall_jump': {
        vis.spinAngle = prog * Math.PI * 2;
        tgt.bodyPitch = vis.spinAngle;
        tgt.torsoPitch = 0.35;
        tgt.legLPitch = -1.05;
        tgt.shinLBend = 1.48;
        tgt.legRPitch = -0.62;
        tgt.shinRBend = 1.1;
        tgt.armLPitch = -1.75;
        tgt.armRPitch = -1.18;
        tgt.squashY = 1.05;
        dampLambda = 24;
        break;
      }
      case 'dash_fwd': {
        tgt.bodyPitch = 0.52;
        tgt.torsoPitch = 0.38;
        tgt.legLPitch = -0.92;
        tgt.shinLBend = 1.02;
        tgt.legRPitch = 0.78;
        tgt.shinRBend = 0.44;
        tgt.armLPitch = 0.72;
        tgt.armRPitch = 0.62;
        tgt.forearmLBend = -0.45;
        tgt.forearmRBend = -0.45;
        tgt.capePitch = 1.25;
        tgt.capeLowerPitch = 1.05;
        tgt.squashY = 0.9;
        dampLambda = 36;
        break;
      }
      case 'dash_back': {
        tgt.bodyPitch = -0.4;
        tgt.torsoPitch = -0.26;
        tgt.legLPitch = 0.6;
        tgt.shinLBend = 0.58;
        tgt.legRPitch = -0.72;
        tgt.shinRBend = 1.02;
        tgt.armLPitch = -1.32;
        tgt.armRPitch = -1.32;
        tgt.forearmLBend = -1.5;
        tgt.forearmRBend = -1.5;
        tgt.capePitch = -0.32;
        dampLambda = 36;
        break;
      }
      case 'block':
      case 'parry_flash': {
        const isParry = f.action === 'parry_flash';
        tgt.torsoPitch = -0.14;
        tgt.torsoYaw = -0.32;
        tgt.armLPitch = isParry ? -2.05 : -1.45;
        tgt.armLRoll = isParry ? 0.9 : -0.42;
        tgt.forearmLBend = isParry ? -0.35 : -1.75;
        tgt.armRPitch = isParry ? -2.05 : -1.55;
        tgt.armRRoll = isParry ? -0.9 : 0.42;
        tgt.forearmRBend = isParry ? -0.35 : -1.75;
        tgt.legLPitch = -0.45;
        tgt.shinLBend = 0.6;
        tgt.legRPitch = 0.45;
        tgt.shinRBend = 0.48;
        dampLambda = 36;
        break;
      }
      case 'crouch_block': {
        tgt.bodyY = Math.max(0, f.y);
        tgt.torsoPitch = 0.24;
        tgt.legLPitch = -1.04;
        tgt.shinLBend = 1.52;
        tgt.legRPitch = -0.72;
        tgt.shinRBend = 1.25;
        tgt.armLPitch = -1.55;
        tgt.armLRoll = -0.4;
        tgt.forearmLBend = -1.8;
        tgt.armRPitch = -1.6;
        tgt.armRRoll = 0.4;
        tgt.forearmRBend = -1.8;
        tgt.squashY = 0.9;
        dampLambda = 26;
        break;
      }
      case 'punch1': {
        const snap = whipSnap(prog);
        const v = f.attackVariant % 3;
        if (v === 0) {
          // Crisp snap lead jab with full hip torque
          tgt.torsoPitch = 0.22 * snap;
          tgt.torsoYaw = 0.82 * snap;
          tgt.torsoRoll = 0.1 * snap;
          tgt.armLPitch = -1.92 * snap - 0.25;
          tgt.forearmLBend = -0.1;
          tgt.armRPitch = -1.05;
          tgt.forearmRBend = -1.65;
          tgt.slashRotX = 0.25;
          tgt.slashRotZ = prog * 3.1;
        } else if (v === 1) {
          // Whipping cross hook swinging across chest
          tgt.torsoPitch = 0.28 * snap;
          tgt.torsoYaw = -0.96 * snap;
          tgt.torsoRoll = -0.18 * snap;
          tgt.armRPitch = -1.72 * snap - 0.3;
          tgt.armRRoll = -0.68 * snap;
          tgt.forearmRBend = -0.82;
          tgt.armLPitch = -0.65;
          tgt.slashRotX = -0.22;
          tgt.slashRotZ = -prog * 3.8;
        } else {
          // Rising close-range elbow slash
          tgt.bodyY = f.y + Math.max(0, snap) * 0.12;
          tgt.torsoPitch = -0.12 * snap;
          tgt.torsoYaw = 0.72 * snap;
          tgt.armLPitch = -2.28 * snap;
          tgt.forearmLBend = -1.85;
          tgt.armRPitch = 0.28;
          tgt.slashRotX = 0.9;
          tgt.slashRotZ = prog * 4.2;
        }
        tgt.legLPitch = -0.58;
        tgt.shinLBend = 0.62;
        tgt.legRPitch = 0.52;
        tgt.slashOpacity = Math.max(0, snap) * 0.82;
        tgt.slashScale = 0.98;
        dampLambda = 42;
        break;
      }
      case 'punch2': {
        const snap = whipSnap(prog);
        const v = f.attackVariant % 3;
        if (v === 0) {
          // High-torque right cross lunge
          tgt.torsoPitch = 0.38 * snap;
          tgt.torsoYaw = -0.98 * snap;
          tgt.torsoRoll = -0.14 * snap;
          tgt.armRPitch = -2.08 * snap - 0.2;
          tgt.forearmRBend = -0.08;
          tgt.armLPitch = -0.35;
          tgt.forearmLBend = -1.5;
          tgt.slashRotX = -0.45;
          tgt.slashRotZ = -prog * 4.1;
        } else if (v === 1) {
          // Spinning backfist whip!
          tgt.bodyYaw = prog * Math.PI * 1.9;
          tgt.torsoPitch = 0.18 * snap;
          tgt.torsoYaw = -0.55 * snap;
          tgt.armRPitch = -1.65 * snap;
          tgt.armRRoll = -0.95 * snap;
          tgt.forearmRBend = -0.15;
          tgt.armLPitch = -1.1;
          tgt.slashRotX = 0.15;
          tgt.slashRotZ = prog * 5.2;
        } else {
          // Explosive double-palm ki thrust
          tgt.torsoPitch = 0.44 * snap;
          tgt.armLPitch = -1.96 * snap;
          tgt.armRPitch = -1.96 * snap;
          tgt.forearmLBend = -0.12;
          tgt.forearmRBend = -0.12;
          tgt.slashRotX = Math.PI / 2;
          tgt.slashRotZ = prog * 3.8;
        }
        tgt.legLPitch = 0.54;
        tgt.legRPitch = -0.68;
        tgt.shinRBend = 0.72;
        weaponScale = 1 + Math.max(0, snap) * 1.45;
        tgt.slashOpacity = Math.max(0, snap) * 0.94;
        tgt.slashScale = 1.22;
        dampLambda = 42;
        break;
      }
      case 'punch3': {
        const snap = whipSnap(prog);
        const v = f.attackVariant % 3;
        tgt.bodyY = f.y + Math.max(0, snap) * (v === 1 ? 0.65 : 0.34);
        if (v === 1) {
          // Leaping Superman Punch!
          tgt.bodyPitch = 0.45 * snap;
          tgt.torsoYaw = -0.82 * snap;
          tgt.armRPitch = -2.28 * snap;
          tgt.forearmRBend = -0.06;
          tgt.armLPitch = 0.65;
          tgt.legLPitch = -0.88;
          tgt.shinLBend = 1.25;
          tgt.legRPitch = 0.92;
          tgt.shinRBend = 0.35;
        } else {
          // Full-360 Cyclone Lariat / Corkscrew Haymaker!
          tgt.bodyYaw = prog * Math.PI * 2 * (v === 2 ? -1 : 1);
          tgt.torsoPitch = 0.38 * snap;
          tgt.armRPitch = -2.1 * snap;
          tgt.armRRoll = -0.5 * snap;
          tgt.forearmRBend = -0.06;
          tgt.armLPitch = -1.25;
          tgt.legLPitch = -0.68;
          tgt.legRPitch = 0.68;
        }
        weaponScale = 1.35 + Math.max(0, snap) * 1.9;
        tgt.slashOpacity = Math.max(0, snap) * 0.98;
        tgt.slashRotX = 0.16;
        tgt.slashRotZ = prog * 6.4;
        tgt.slashScale = 1.56;
        dampLambda = 42;
        break;
      }
      case 'uppercut': {
        const snap = whipSnap(prog);
        tgt.bodyY = f.y + Math.max(0, snap) * 0.68;
        tgt.torsoPitch = -0.44 * snap;
        tgt.torsoYaw = -0.68 * snap;
        tgt.headPitch = -0.34;
        tgt.armRPitch = -3.05 * snap;
        tgt.forearmRBend = -0.25;
        tgt.armLPitch = 0.55;
        tgt.legLPitch = -0.92 * Math.max(0, snap);
        tgt.shinLBend = 1.05;
        weaponScale = 1.45 + Math.max(0, snap) * 1.55;
        tgt.squashY = 1 + Math.max(0, snap) * 0.18;
        tgt.slashOpacity = Math.max(0, snap) * 0.96;
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = -prog * 4.5;
        tgt.slashScale = 1.42;
        dampLambda = 42;
        break;
      }
      case 'air_launcher': {
        // Dramatic Coiled Crouch -> Soaring Rising Dragon Knee & Spiral Uppercut Chase!
        const snap = whipSnap(prog);
        tgt.bodyY = f.y + Math.max(0, snap) * 0.35;
        tgt.bodyPitch = -0.26 * snap + (prog < 0.18 ? 0.32 : 0);
        tgt.bodyYaw = prog * Math.PI * 1.25;
        tgt.torsoPitch = -0.48 * snap;
        tgt.torsoYaw = -0.78 * snap;
        tgt.armRPitch = -3.12 * snap;
        tgt.forearmRBend = -0.2;
        tgt.armLPitch = -1.35 * snap;
        tgt.legLPitch = -1.38 * Math.max(0, snap);
        tgt.shinLBend = 1.48;
        tgt.legRPitch = 0.42;
        weaponScale = 1.7 + Math.max(0, snap) * 1.85;
        tgt.squashY = 1 + Math.max(0, snap) * 0.2;
        tgt.slashOpacity = Math.max(0, snap) * 0.98;
        tgt.slashRotX = Math.PI / 2.2;
        tgt.slashRotZ = prog * 7.2;
        tgt.slashScale = 1.62;
        dampLambda = 44;
        break;
      }
      case 'air_combo_1': {
        // Acrobatic Flying Knee Strike with Whipping Torso Twist
        const snap = whipSnap(prog);
        tgt.bodyPitch = 0.36 * snap;
        tgt.torsoPitch = 0.22 * snap;
        tgt.torsoYaw = 0.88 * snap;
        tgt.legLPitch = -1.68 * snap;
        tgt.shinLBend = 1.65;
        tgt.legRPitch = 0.55;
        tgt.shinRBend = 0.65;
        tgt.armLPitch = -1.85 * snap;
        tgt.forearmLBend = -0.25;
        tgt.armRPitch = 0.45;
        tgt.slashOpacity = Math.max(0, snap) * 0.94;
        tgt.slashRotX = 0.48;
        tgt.slashRotZ = prog * 5.6;
        tgt.slashScale = 1.38;
        dampLambda = 44;
        break;
      }
      case 'air_combo_2': {
        // Inverted Tornado Spinning Crescent Kick in Mid-Air!
        const snap = whipSnap(prog);
        tgt.bodyYaw = prog * Math.PI * 2;
        tgt.bodyPitch = -0.45 * snap;
        tgt.torsoRoll = -0.35 * snap;
        tgt.legRPitch = -2.18 * snap;
        tgt.shinRBend = 0.1;
        tgt.legLPitch = -0.65;
        tgt.shinLBend = 1.25;
        tgt.armLPitch = -0.9;
        tgt.armLRoll = 0.92;
        tgt.armRPitch = -0.9;
        tgt.armRRoll = -0.92;
        tgt.slashOpacity = Math.max(0, snap) * 0.98;
        tgt.slashRotX = 0.12;
        tgt.slashRotZ = -prog * 7.4;
        tgt.slashScale = 1.56;
        dampLambda = 44;
        break;
      }
      case 'air_combo_3': {
        // Rapid 360° Cyclone Double-Slash Air Finisher!
        const snap = whipSnap(prog);
        tgt.bodyYaw = -prog * Math.PI * 2.5;
        tgt.bodyPitch = 0.28 * Math.sin(prog * Math.PI * 2);
        tgt.torsoPitch = 0.35 * snap;
        tgt.legRPitch = -2.05 * snap;
        tgt.legLPitch = -1.25 * snap;
        tgt.shinRBend = 0.08;
        tgt.shinLBend = 1.35;
        tgt.armLPitch = -2.0 * snap;
        tgt.armRPitch = -2.0 * snap;
        weaponScale = 1.65 + Math.max(0, snap) * 1.9;
        tgt.slashOpacity = Math.max(0, snap);
        tgt.slashRotX = Math.PI / 2.6;
        tgt.slashRotZ = prog * 8.6;
        tgt.slashScale = 1.72;
        dampLambda = 44;
        break;
      }
      case 'kick_high':
      case 'kick_air': {
        const snap = whipSnap(prog);
        const v = f.attackVariant % 3;
        if (v === 1) {
          // Devastating Overhead Axe Kick Drop!
          tgt.bodyY = f.y + Math.max(0, snap) * 0.26;
          tgt.torsoPitch = -0.35 * snap + (prog > 0.45 ? 0.55 : 0);
          tgt.legRPitch = prog < 0.45 ? -2.45 * snap : -1.45;
          tgt.shinRBend = 0.06;
          tgt.legLPitch = 0.32;
          tgt.slashRotX = Math.PI / 2.05;
          tgt.slashRotZ = prog * 5.2;
        } else if (v === 2) {
          // Spinning Hook Tornado Kick!
          tgt.bodyYaw = prog * Math.PI * 2;
          tgt.torsoPitch = -0.42 * snap;
          tgt.torsoRoll = -0.26 * snap;
          tgt.legRPitch = -2.08 * snap;
          tgt.shinRBend = prog < 0.25 ? 1.45 : 0.08;
          tgt.legLPitch = 0.25;
          tgt.slashRotX = 0.2;
          tgt.slashRotZ = -prog * 6.4;
        } else {
          // Explosive High Roundhouse Whip!
          tgt.torsoPitch = -0.52 * snap;
          tgt.torsoYaw = 0.88 * snap;
          tgt.torsoRoll = -0.24 * snap;
          tgt.legRPitch = -2.1 * snap;
          tgt.shinRBend = prog < 0.22 ? 1.55 : 0.08;
          tgt.legLPitch = 0.3;
          tgt.shinLBend = 0.28;
          tgt.slashRotX = 0.55;
          tgt.slashRotZ = prog * 5.0;
        }
        tgt.armLPitch = -0.82;
        tgt.armLRoll = 0.78;
        tgt.armRPitch = -0.82;
        tgt.armRRoll = -0.78;
        tgt.slashOpacity = Math.max(0, snap) * 0.94;
        tgt.slashScale = 1.38;
        dampLambda = 42;
        break;
      }
      case 'kick_low': {
        const snap = whipSnap(prog);
        const v = f.attackVariant % 2;
        tgt.bodyY = Math.max(0, f.y);
        tgt.torsoPitch = -0.34 * snap;
        tgt.bodyYaw = (v === 0 ? -1 : 1) * prog * Math.PI * 1.9;
        tgt.legRPitch = -1.58 * snap;
        tgt.shinRBend = 0.1;
        tgt.legLPitch = -0.96;
        tgt.shinLBend = 1.42;
        tgt.slashOpacity = Math.max(0, snap) * 0.9;
        tgt.slashRotX = Math.PI / 2.2;
        tgt.slashRotZ = (v === 0 ? -1 : 1) * prog * 5.4;
        tgt.slashScale = 1.28;
        dampLambda = 34;
        break;
      }
      case 'air_slam': {
        // Somersault Meteor Heel Drop Finisher!
        const snap = whipSnap(prog);
        tgt.bodyPitch = prog * Math.PI * 1.65;
        tgt.torsoPitch = 0.56 * snap;
        tgt.armLPitch = -2.45 * snap;
        tgt.armRPitch = -2.45 * snap;
        tgt.forearmLBend = -0.2;
        tgt.forearmRBend = -0.2;
        tgt.legRPitch = -1.65 * snap;
        tgt.shinRBend = 0.1;
        tgt.legLPitch = 0.65;
        tgt.shinLBend = 1.05;
        weaponScale = 1.55 + Math.max(0, snap) * 1.65;
        tgt.slashOpacity = Math.max(0, snap) * 0.96;
        tgt.slashRotX = Math.PI / 2.4;
        tgt.slashRotZ = prog * 5.2;
        tgt.slashScale = 1.52;
        dampLambda = 42;
        break;
      }
      case 'special_ready': {
        const pulse = Math.sin(t * 28) * 0.09;
        tgt.bodyY = Math.max(0, f.y) + Math.abs(pulse) * 0.34;
        tgt.torsoPitch = -0.28;
        tgt.torsoYaw = f.attackVariant % 2 === 0 ? -0.92 : 0.92;
        tgt.torsoRoll = 0.14;
        tgt.headPitch = 0.18;
        tgt.armRPitch = -1.48 + pulse;
        tgt.armRRoll = -0.84;
        tgt.forearmRBend = -1.55;
        tgt.armLPitch = -1.96;
        tgt.armLRoll = 0.72;
        tgt.forearmLBend = -0.35;
        tgt.legLPitch = -0.68;
        tgt.shinLBend = 0.94;
        tgt.legRPitch = 0.58;
        tgt.shinRBend = 0.54;
        tgt.capePitch = 0.85 + Math.sin(t * 22) * 0.2;
        tgt.capeLowerPitch = 0.76;
        tgt.squashY = 0.92 + prog * 0.12;
        weaponScale = 2.2 + Math.sin(t * 32) * 0.45;
        tgt.slashOpacity = 0.58 * Math.sin(prog * Math.PI);
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = prog * 7.2;
        tgt.slashScale = 1.55 - prog * 0.32;
        dampLambda = 28;
        break;
      }
      case 'special_brace': {
        const shake = Math.sin(t * 24) * 0.035;
        tgt.bodyY = Math.max(0, f.y);
        tgt.torsoPitch = 0.22;
        tgt.torsoYaw = -0.44 + shake;
        tgt.headPitch = -0.2;
        tgt.armLPitch = -1.58;
        tgt.armLRoll = -0.5;
        tgt.forearmLBend = -1.8;
        tgt.armRPitch = -1.68;
        tgt.armRRoll = 0.5;
        tgt.forearmRBend = -1.8;
        tgt.legLPitch = -0.78;
        tgt.shinLBend = 1.08;
        tgt.legRPitch = 0.58;
        tgt.shinRBend = 0.52;
        tgt.capePitch = -0.38 - Math.sin(t * 18) * 0.14;
        tgt.squashY = 0.93;
        dampLambda = 26;
        break;
      }
      case 'special1':
      case 'special2': {
        const snap = whipSnap(prog);
        const isS2 = f.action === 'special2';
        if (f.spiritId === 'bayang') {
          tgt.bodyYaw = (isS2 ? -1 : 1) * prog * Math.PI * 2;
          tgt.bodyPitch = 0.32 * snap;
          tgt.torsoPitch = 0.38 * snap;
          tgt.armLPitch = -1.88 * snap;
          tgt.armLRoll = 0.72 * snap;
          tgt.armRPitch = -1.88 * snap;
          tgt.armRRoll = -0.72 * snap;
        } else if (f.spiritId === 'panah') {
          tgt.bodyY = f.y + (isS2 ? Math.sin(prog * Math.PI) * 0.85 : 0.15);
          tgt.torsoYaw = -0.92 * (1 - prog) + 0.32;
          tgt.armLPitch = -1.65;
          tgt.armRPitch = -1.52;
          tgt.forearmRBend = prog < 0.35 ? -1.45 : -0.15;
          tgt.legLPitch = -0.78;
          tgt.legRPitch = 0.78;
        } else if (f.spiritId === 'bara') {
          tgt.bodyY = f.y + Math.sin(prog * Math.PI) * 0.92;
          tgt.torsoPitch = -0.25 + 0.62 * snap;
          tgt.armLPitch = -2.42 * snap;
          tgt.armRPitch = -2.42 * snap;
        } else if (f.spiritId === 'benteng') {
          tgt.bodyY = f.y + Math.sin(prog * Math.PI) * (isS2 ? 0.68 : 0.25);
          tgt.torsoPitch = prog < 0.3 ? -0.42 : 0.62 * snap;
          tgt.armLPitch = prog < 0.3 ? -2.75 : -1.55;
          tgt.armRPitch = prog < 0.3 ? -2.75 : -1.55;
        } else {
          // Guruh: dynamic thunder rush-barrage combo!
          tgt.torsoPitch = isS2 ? -0.38 * snap : 0.44 * snap;
          tgt.torsoYaw = Math.sin(prog * Math.PI * 5) * 0.68;
          tgt.armLPitch = -1.95 - Math.sin(prog * Math.PI * 6) * 0.48;
          tgt.armRPitch = -1.95 + Math.sin(prog * Math.PI * 6) * 0.48;
        }
        tgt.forearmLBend = -0.28;
        tgt.forearmRBend = -0.18;
        tgt.legLPitch = -0.68;
        tgt.shinLBend = 0.82;
        weaponScale = 1.65 + Math.max(0, snap) * 1.75;
        tgt.slashOpacity = Math.max(0, snap);
        tgt.slashRotX = isS2 ? Math.PI / 2 : 0.28;
        tgt.slashRotZ = prog * 7.4;
        tgt.slashScale = 1.72;
        dampLambda = 40;
        break;
      }
      case 'rage_art': {
        // Multi-phase Ultimate Rage Art choreography!
        const snap = Math.sin(Math.min(1, prog * 1.25) * Math.PI);
        if (prog < 0.26) {
          const k = prog / 0.26;
          tgt.bodyY = f.y + k * 0.65;
          tgt.torsoPitch = -0.42 * k;
          tgt.torsoYaw = -0.78 * k;
          tgt.armLPitch = -2.8 * k;
          tgt.armRPitch = -2.8 * k;
          tgt.armLRoll = 0.68 * k;
          tgt.armRRoll = -0.68 * k;
        } else if (prog < 0.72) {
          const local = (prog - 0.26) / 0.46;
          tgt.bodyY = f.y + 0.65 - local * 0.45;
          tgt.bodyYaw = Math.sin(local * Math.PI * 2) * 0.65;
          tgt.torsoPitch = 0.48;
          tgt.torsoYaw = Math.sin(local * Math.PI * 6) * 0.72;
          tgt.armLPitch = -2.05 - Math.sin(local * Math.PI * 8) * 0.55;
          tgt.armRPitch = -2.05 + Math.sin(local * Math.PI * 8) * 0.55;
        } else {
          const k = (prog - 0.72) / 0.28;
          tgt.torsoPitch = 0.55 - k * 0.3;
          tgt.torsoYaw = 0.68 * (1 - k);
          tgt.armLPitch = -1.6 + k * 0.7;
          tgt.armRPitch = -2.5 + k * 1.1;
        }
        tgt.forearmLBend = -0.2;
        tgt.forearmRBend = -0.18;
        weaponScale = 2.1 + snap * 2.2;
        tgt.slashOpacity = snap;
        tgt.slashRotX = 0.38;
        tgt.slashRotZ = prog * 9.8;
        tgt.slashScale = 2.12;
        dampLambda = 38;
        break;
      }
      case 'team_combo': {
        // Dynamic Soaring Multi-Strike Flurry — Fighter rushes & strikes alongside the 5 Guardian Spirits!
        const flurry = Math.sin(t * 26);
        const kickPhase = Math.floor(prog * 5) % 2 === 1;
        tgt.bodyY = f.y + 0.14 + Math.abs(Math.sin(t * 10)) * 0.28;
        tgt.bodyPitch = kickPhase ? -0.38 + Math.sin(t * 16) * 0.18 : 0.32 + flurry * 0.12;
        tgt.bodyYaw = kickPhase ? Math.sin(t * 14) * 0.85 : Math.sin(t * 18) * 0.42;
        tgt.torsoPitch = kickPhase ? -0.25 : 0.4;
        tgt.torsoYaw = flurry * 0.72;
        tgt.torsoRoll = Math.cos(t * 14) * 0.16;
        if (kickPhase) {
          tgt.legRPitch = -1.95 - flurry * 0.25;
          tgt.shinRBend = 0.12;
          tgt.legLPitch = -0.78;
          tgt.shinLBend = 1.18;
          tgt.armLPitch = -1.2;
          tgt.armLRoll = 0.75;
          tgt.armRPitch = -1.2;
          tgt.armRRoll = -0.75;
        } else {
          tgt.armLPitch = -2.05 - flurry * 0.48;
          tgt.armRPitch = -2.05 + flurry * 0.48;
          tgt.forearmLBend = -0.18;
          tgt.forearmRBend = -0.18;
          tgt.legLPitch = -0.82;
          tgt.shinLBend = 1.02;
          tgt.legRPitch = 0.62;
          tgt.shinRBend = 0.55;
        }
        tgt.capePitch = 1.15 + Math.sin(t * 24) * 0.2;
        tgt.capeLowerPitch = 1.0;
        weaponScale = 2.15 + Math.abs(flurry) * 0.9;
        tgt.slashOpacity = 0.92;
        tgt.slashRotX = kickPhase ? 0.35 : 0.18;
        tgt.slashRotZ = t * 10.5;
        tgt.slashScale = 1.92;
        dampLambda = 30;
        break;
      }
      case 'finisher_exec': {
        // Dramatic Final Finisher Choreography: swirling high-speed Guardian Spirit barrage -> decisive final blow!
        const flurry = Math.sin(t * 32);
        const isClimax = prog > 0.82;
        if (isClimax) {
          const swing = Math.min(1, (prog - 0.82) / 0.18);
          tgt.bodyY = f.y + 0.12;
          tgt.bodyPitch = 0.28 * swing;
          tgt.torsoPitch = 0.56 * swing;
          tgt.torsoYaw = -0.5 + 1.45 * swing;
          tgt.armRPitch = -2.25;
          tgt.armRRoll = -0.25;
          tgt.forearmRBend = -0.05;
          tgt.armLPitch = -0.7;
          tgt.armLRoll = 0.55;
          tgt.legLPitch = -0.45;
          tgt.shinLBend = 0.65;
          tgt.legRPitch = 0.48;
          tgt.shinRBend = 0.32;
          tgt.capePitch = 1.4;
          tgt.capeLowerPitch = 1.25;
          weaponScale = 3.1;
          tgt.slashOpacity = 1.0;
          tgt.slashRotX = 0.2;
          tgt.slashRotZ = swing * 8.4;
          tgt.slashScale = 2.45;
          dampLambda = 42;
        } else {
          tgt.bodyY = f.y + 0.16 + Math.abs(Math.sin(t * 14)) * 0.22;
          tgt.bodyPitch = 0.26 + flurry * 0.1;
          tgt.bodyYaw = Math.sin(t * 20) * 0.48;
          tgt.torsoPitch = 0.36;
          tgt.torsoYaw = flurry * 0.82;
          tgt.torsoRoll = Math.cos(t * 16) * 0.18;
          tgt.armLPitch = -2.1 - flurry * 0.55;
          tgt.armRPitch = -2.1 + flurry * 0.55;
          tgt.forearmLBend = -0.15;
          tgt.forearmRBend = -0.15;
          tgt.legLPitch = -0.68;
          tgt.shinLBend = 0.96;
          tgt.legRPitch = 0.54;
          tgt.shinRBend = 0.46;
          tgt.capePitch = 1.25 + Math.sin(t * 26) * 0.24;
          tgt.capeLowerPitch = 1.15;
          weaponScale = 2.45 + Math.abs(flurry) * 1.1;
          tgt.slashOpacity = 0.96;
          tgt.slashRotX = 0.22;
          tgt.slashRotZ = t * 12.5;
          tgt.slashScale = 2.15;
          dampLambda = 34;
        }
        break;
      }
      case 'finisher_victim': {
        // Caught mid-air inside the Guardian Spirit barrage before final impact
        const shudder = Math.sin(t * 48) * 0.18;
        tgt.bodyY = f.y;
        tgt.bodyPitch = -0.45 + shudder;
        tgt.bodyRoll = Math.cos(t * 36) * 0.14;
        tgt.torsoPitch = -0.48 - Math.abs(shudder);
        tgt.torsoYaw = Math.sin(t * 30) * 0.34;
        tgt.headPitch = -0.42;
        tgt.armLPitch = -0.35;
        tgt.armLRoll = 1.05;
        tgt.armRPitch = -0.35;
        tgt.armRRoll = -1.05;
        tgt.legLPitch = -0.44;
        tgt.shinLBend = 0.85;
        tgt.legRPitch = 0.38;
        tgt.shinRBend = 0.65;
        dampLambda = 28;
        break;
      }
      case 'hitstun':
      case 'hitstun_crouch': {
        const recoil = Math.sin(Math.min(1, f.hitFlash * 1.4) * Math.PI * 0.5);
        const shake = Math.sin(t * 42) * 0.06 * Math.max(0.2, f.hitFlash);
        tgt.torsoPitch = -0.34 - recoil * 0.28 + shake;
        tgt.torsoYaw = 0.22 * recoil;
        tgt.headPitch = -0.32 - recoil * 0.24;
        tgt.armLPitch = -0.52;
        tgt.armLRoll = 0.72 + recoil * 0.16;
        tgt.armRPitch = -0.44;
        tgt.armRRoll = -0.72 - recoil * 0.16;
        tgt.legLPitch = -0.38;
        tgt.shinLBend = 0.68;
        dampLambda = 24;
        break;
      }
      case 'launched': {
        tgt.bodyPitch = -1.45 - Math.min(1.6, f.y * 0.25);
        tgt.armLRoll = 0.98;
        tgt.armRRoll = -0.98;
        tgt.legLPitch = -0.48;
        tgt.shinLBend = 0.88;
        tgt.legRPitch = 0.38;
        tgt.shinRBend = 0.68;
        dampLambda = 18;
        break;
      }
      case 'wall_splat': {
        tgt.bodyPitch = -0.42;
        tgt.bodyY = Math.max(0.85, f.y);
        tgt.armLRoll = 1.18;
        tgt.armRRoll = -1.18;
        dampLambda = 24;
        break;
      }
      case 'knockdown':
      case 'ko': {
        tgt.bodyY = 0.28;
        tgt.bodyPitch = -Math.PI / 2;
        tgt.armLRoll = 0.68;
        tgt.armRRoll = -0.68;
        dampLambda = 18;
        break;
      }
      case 'wakeup': {
        tgt.bodyY = prog * 0.1;
        tgt.bodyPitch = -(1 - prog) * (Math.PI / 2);
        tgt.shinLBend = 0.95 * (1 - prog);
        dampLambda = 18;
        break;
      }
      case 'victory': {
        bobTarget = Math.sin(t * 5) * 0.055;
        tgt.torsoYaw = -0.42;
        tgt.armRPitch = -2.6;
        tgt.forearmRBend = -0.28;
        tgt.armLPitch = -0.52;
        tgt.forearmLBend = -1.1;
        tgt.capePitch = 0.48 + Math.sin(t * 5.8) * 0.16;
        dampLambda = 12;
        break;
      }
    }

    // Reset spin angle whenever fighter is no longer in a flip state
    if (!(f.action === 'jump' && f.airJumpsLeft === 0) && f.action !== 'wall_jump') {
      vis.spinAngle = 0;
    }

    // Visually tilt punches & kicks to follow the player's joystick vertical aim!
    const aimY = f.aimY ?? 0;
    if (Math.abs(aimY) > 0.25) {
      if (
        f.action === 'punch1' ||
        f.action === 'punch2' ||
        f.action === 'punch3' ||
        f.action === 'uppercut'
      ) {
        tgt.torsoPitch -= aimY * 0.26;
        tgt.armLPitch -= aimY * 0.52;
        tgt.armRPitch -= aimY * 0.52;
      } else if (
        f.action === 'kick_high' ||
        f.action === 'kick_low' ||
        f.action === 'kick_air'
      ) {
        tgt.torsoPitch += aimY * 0.22;
        tgt.legRPitch -= aimY * 0.45;
      }
    }

    // Separate crisp physical altitude (f.y) from smoothly damped procedural bounce/crouch/landing offsets
    if (f.action === 'idle' || f.action === 'walk_fwd' || f.action === 'walk_back' || f.action === 'victory') {
      tgt.bodyY = Math.max(0, f.y) + bobTarget;
    }

    // Apply natural knee-bend landing compression & elastic rebound right after touching down!
    if (f.justLanded > 0 && f.y <= 0.02 && !highSpeedMove) {
      const landFactor = Math.sin((f.justLanded / 0.22) * Math.PI);
      tgt.torsoPitch += 0.18 * landFactor;
      tgt.shinLBend += 0.42 * landFactor;
      tgt.shinRBend += 0.42 * landFactor;
      tgt.squashY = Math.min(tgt.squashY, 1 - 0.11 * landFactor);
    }

    const p = vis.pose;
    // Smooth, expressive martial-arts overlapping damping with zero instant rotation snapping!
    const coreLambda = Math.min(26, Math.max(11, dampLambda * 0.78));
    const limbLambda = Math.min(28, Math.max(13, dampLambda * 0.86));
    const extLambda = Math.min(22, Math.max(10, dampLambda * 0.64));

    const targetBob = tgt.bodyY - f.y;
    vis.bobOffset = THREE.MathUtils.damp(vis.bobOffset, targetBob, 20, dt);
    p.bodyY = Math.max(0, f.y + vis.bobOffset);

    const isFlipState =
      f.action === 'wall_jump' ||
      f.action === 'air_slam' ||
      (f.action === 'jump' && f.airJumpsLeft === 0);
    p.bodyPitch = isFlipState
      ? dampAngle(p.bodyPitch, tgt.bodyPitch, 22, dt)
      : dampAngle(p.bodyPitch, tgt.bodyPitch, coreLambda, dt);
    p.bodyYaw = dampAngle(p.bodyYaw, tgt.bodyYaw, Math.max(coreLambda, 22), dt);
    p.bodyRoll = dampAngle(p.bodyRoll, tgt.bodyRoll, coreLambda, dt);
    p.torsoPitch = dampAngle(p.torsoPitch, tgt.torsoPitch, coreLambda, dt);
    p.torsoYaw = dampAngle(p.torsoYaw, tgt.torsoYaw, coreLambda, dt);
    p.torsoRoll = dampAngle(p.torsoRoll, tgt.torsoRoll, coreLambda, dt);
    p.headPitch = dampAngle(p.headPitch, tgt.headPitch, extLambda, dt);
    p.armLPitch = dampAngle(p.armLPitch, tgt.armLPitch, limbLambda, dt);
    p.armLRoll = dampAngle(p.armLRoll, tgt.armLRoll, limbLambda, dt);
    p.forearmLBend = dampAngle(p.forearmLBend, tgt.forearmLBend, extLambda, dt);
    p.armRPitch = dampAngle(p.armRPitch, tgt.armRPitch, limbLambda, dt);
    p.armRRoll = dampAngle(p.armRRoll, tgt.armRRoll, limbLambda, dt);
    p.forearmRBend = dampAngle(p.forearmRBend, tgt.forearmRBend, extLambda, dt);
    p.legLPitch = dampAngle(p.legLPitch, tgt.legLPitch, limbLambda, dt);
    p.legLRoll = dampAngle(p.legLRoll, tgt.legLRoll, limbLambda, dt);
    p.shinLBend = dampAngle(p.shinLBend, tgt.shinLBend, extLambda, dt);
    p.legRPitch = dampAngle(p.legRPitch, tgt.legRPitch, limbLambda, dt);
    p.legRRoll = dampAngle(p.legRRoll, tgt.legRRoll, limbLambda, dt);
    p.shinRBend = dampAngle(p.shinRBend, tgt.shinRBend, extLambda, dt);
    p.capePitch = dampAngle(p.capePitch, tgt.capePitch, 11, dt);
    p.capeLowerPitch = dampAngle(p.capeLowerPitch, tgt.capeLowerPitch, 9.5, dt);
    p.squashY = THREE.MathUtils.damp(p.squashY, tgt.squashY, 18, dt);
    p.slashOpacity = THREE.MathUtils.damp(p.slashOpacity, tgt.slashOpacity, 22, dt);
    p.slashScale = THREE.MathUtils.damp(p.slashScale, tgt.slashScale, 22, dt);
    p.slashRotX = THREE.MathUtils.damp(p.slashRotX, tgt.slashRotX, 24, dt);
    p.slashRotZ = THREE.MathUtils.damp(p.slashRotZ, tgt.slashRotZ, 26, dt);

    // Exact kinematic floor-clearance enforcement — guarantees ZERO floor clipping into arena deck (y = 0.0)!
    const minSafeY = computeMinSafeBodyY(p);
    const footPlantY = f.y <= 0.04 ? computeFootPlantY(p) : 0;
    const groundedTargetY = Math.max(minSafeY, footPlantY);
    const finalBodyY = f.y <= 0.04 ? Math.max(groundedTargetY, p.bodyY) : Math.max(minSafeY, p.bodyY);
    // For crouch / landing / idle grounded states, seat boots cleanly on the deck instead of floating
    const resolvedBodyY =
      f.y <= 0.04 &&
      (f.action === 'crouch' || f.action === 'crouch_block' || f.action === 'crouch_slide' || f.action === 'kick_low')
        ? minSafeY
        : finalBodyY;

    const hitRecoilJitter = f.hitFlash > 0.12 ? Math.sin(t * 95) * 0.095 * f.hitFlash : 0;
    bp.position.set(hitRecoilJitter, resolvedBodyY, 0);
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
      r.slashArc.rotation.set(p.slashRotX, 0, p.slashRotZ);
      r.slashArc.scale.setScalar(p.slashScale);
      (r.slashArc.material as THREE.MeshBasicMaterial).opacity = p.slashOpacity;
    }

    const flash = f.hitFlash > 0.14;
    const mat = r.torso.material as THREE.MeshStandardMaterial;
    const headMat = r.head.material as THREE.MeshStandardMaterial;
    if (flash) {
      mat.emissive.set('#ffffff');
      mat.emissiveIntensity = 1.15 * f.hitFlash;
      if (headMat && headMat.emissive) {
        headMat.emissive.set('#fecaca');
        headMat.emissiveIntensity = 0.85 * f.hitFlash;
      }
    } else {
      mat.emissive.set('#000000');
      mat.emissiveIntensity = 0;
      if (headMat && headMat.emissive) {
        headMat.emissive.set('#000000');
        headMat.emissiveIntensity = 0;
      }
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
    const blockedBySoloFocus = Boolean(soloFocusSide && soloFocusSide !== f.id);
    const forceSoloShow = soloFocusSide === f.id && f.action !== 'ko';
    const showStand = !blockedBySoloFocus && (forceSoloShow || activeSummon || finisherEcho || heatGuardianHover || f.action === 'special_brace');

    const targetStandScale = blockedBySoloFocus
      ? 0
      : activeSummon
        ? f.standSlot === 3
          ? 1.28
          : 0.98
        : forceSoloShow
          ? 1.02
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
      // Keep Guardian Spirit positioned cleanly behind/flanking owner and clear of opponent's body!
      let rawOffsetX = activeSummon
        ? f.standOffsetX || -f.facing * 1.55
        : finisherEcho
          ? -f.facing * 1.15
          : -f.facing * 1.42;
      if (Math.sign(rawOffsetX) === Math.sign(otherF.x - f.x) && Math.abs(f.x + rawOffsetX - otherF.x) < 1.45) {
        rawOffsetX = -f.facing * 1.6;
      }
      const targetPosX = THREE.MathUtils.damp(stand.group.position.x, rawOffsetX, 16, dt);
      // Sync Spirit Y tightly with fighter f.y (StandRig torso is already +1.88 local) so both rise together in mid-air!
      const airSyncY = Math.max(0.02, f.y + (isUlt ? 0.14 : 0.04) + Math.sin(t * 5.8 + sideOffset) * 0.07);
      const targetPosY = THREE.MathUtils.damp(stand.group.position.y, airSyncY, 18, dt);
      const targetPosZ = f.id === 'p1' ? (isUlt ? -1.15 : -0.88) : (isUlt ? -1.48 : -1.18);
      stand.group.position.set(targetPosX, targetPosY, THREE.MathUtils.damp(stand.group.position.z, targetPosZ, 14, dt));
      stand.group.rotation.y = dampAngle(stand.group.rotation.y, f.facing === 1 ? Math.PI / 2 - 0.15 : -Math.PI / 2 + 0.15, 16, dt);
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
            : f.action === 'rage_art' || f.action === 'finisher_exec'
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
        spiritId: f.spiritId,
        actionProgress: prog,
        attackVariant: f.attackVariant,
        isAirborne: f.y > 0.35,
      });
    } else {
      stand.group.visible = false;
    }
  }

  private ensureTeamStandRig(spiritId: SpiritId): StandRig {
    let rig = this.teamStandRigs.get(spiritId);
    if (!rig) {
      const sp = SPIRITS[spiritId];
      const skin = sp.skins[0];
      rig = buildArticulatedStandRig(spiritId, skin.standPrimary, skin.standEmissive, 8);
      rig.group.visible = false;
      rig.group.scale.setScalar(0.86);
      this.scene.add(rig.group);
      this.teamStandRigs.set(spiritId, rig);
    }
    return rig;
  }

  private syncTeamFormationStands(snap: FightSnapshot, elapsed: number, dt: number): void {
    const activeSpirits = new Set<SpiritId>();
    snap.alliedStands.forEach((unit) => {
      activeSpirits.add(unit.spiritId);
      const rig = this.ensureTeamStandRig(unit.spiritId);
      rig.group.visible = true;
      rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, unit.x, 18, dt);
      rig.group.position.y = THREE.MathUtils.damp(
        rig.group.position.y,
        unit.y + Math.sin(elapsed * 8 + unit.phaseOffset) * 0.16,
        18,
        dt,
      );
      rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, unit.z, 18, dt);
      const targetYaw = unit.facing === 1 ? Math.PI / 2 - 0.15 : -Math.PI / 2 + 0.15;
      rig.group.rotation.y = THREE.MathUtils.damp(rig.group.rotation.y, targetYaw, 20, dt);
      rig.group.scale.setScalar(unit.striking ? 0.96 : 0.8);

      const sp = SPIRITS[unit.spiritId];
      animateStandRig(rig, {
        elapsed: elapsed + unit.phaseOffset,
        dt,
        skillSlot: unit.slot,
        skillKind: sp.skills[0]?.kind || 'rush',
        actionHint: 'team_combo',
      });
    });

    this.teamStandRigs.forEach((rig, spiritId) => {
      if (!activeSpirits.has(spiritId)) {
        rig.group.visible = false;
      }
    });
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
      const dt = Math.min(0.033, Math.max(0.001, this.clock.getDelta()));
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

      if (this.stageHandles?.lavaMesh) {
        const lmat = this.stageHandles.lavaMesh.material as THREE.MeshBasicMaterial;
        lmat.opacity = 0.58 + Math.sin(elapsed * 2.2) * 0.16;
      }

      // Zero-GC pooled ambient embers / rain (never allocates or disposes materials in loop!)
      const sh = this.stageHandles;
      const isRain = Boolean(sh && sh.emberVyMin < 0);
      if (this.ambientPool.length === 0) {
        const c1 = sh ? sh.emberColors[0] : '#ef4444';
        const c2 = sh ? sh.emberColors[1] : '#f59e0b';
        const poolCount = 26;
        for (let i = 0; i < poolCount; i++) {
          const mat = this.getSharedParticleMat(i % 3 === 0 ? c2 : c1);
          const m = new THREE.Mesh(_emberGeo, mat);
          m.visible = false;
          this.scene.add(m);
          this.ambientPool.push({
            mesh: m,
            vx: 0,
            vy: 0,
            vz: 0,
            life: 99,
            maxLife: 1,
            gravity: sh ? sh.emberGravity : 0,
          });
        }
      }
      this.ambientEmberTimer -= dt;
      if (this.ambientEmberTimer <= 0) {
        this.ambientEmberTimer = isRain ? 0.08 : 0.12;
        const slot = this.ambientPool.find((pt) => pt.life >= pt.maxLife);
        if (slot) {
          slot.life = 0;
          slot.maxLife = isRain ? 1.8 + Math.random() * 0.55 : 2.1 + Math.random() * 1.3;
          slot.vx = isRain ? -0.45 : (Math.random() - 0.5) * 0.8;
          slot.vy = sh ? sh.emberVyMin + Math.random() * sh.emberVySpan : 1.4 + Math.random() * 2.1;
          slot.vz = (Math.random() - 0.5) * 0.4;
          slot.gravity = sh ? sh.emberGravity : 0;
          slot.mesh.position.set(
            (Math.random() - 0.5) * 18,
            isRain ? 9.5 : 0.1,
            -3.5 + (Math.random() - 0.5) * 5,
          );
          if (isRain) slot.mesh.scale.set(0.28, 3.2, 0.28);
          else slot.mesh.scale.setScalar(0.55 + Math.random() * 0.6);
          slot.mesh.visible = true;
        }
      }
      for (let i = 0; i < this.ambientPool.length; i++) {
        const p = this.ambientPool[i];
        if (p.life >= p.maxLife) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (!isRain) {
          const alpha = 1 - p.life / p.maxLife;
          p.mesh.scale.setScalar(Math.max(0.05, alpha));
        }
      }

      if (snap) {
        if (snap.arenaId && snap.arenaId !== this.currentArenaId) {
          this.rebuildStage(snap.arenaId);
        }
        if (snap.stageTransition && snap.stageTransition.id !== this.lastWallBreakId) {
          this.lastWallBreakId = snap.stageTransition.id;
          this.spawnWallBreakDebris(snap.stageTransition.dir * STAGE_HALF_X, snap.stageTransition.dir);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
        }
        this.p1Vis = this.ensureFighterVisual(snap.p1, this.p1Vis);
        this.p2Vis = this.ensureFighterVisual(snap.p2, this.p2Vis);
        this.animateFighterPose(this.p1Vis, snap.p1, snap.p2, elapsed, dt, snap.soloFocusSide ?? null);
        this.animateFighterPose(this.p2Vis, snap.p2, snap.p1, elapsed, dt, snap.soloFocusSide ?? null);
        this.syncTeamFormationStands(snap, elapsed, dt);
        this.syncProjectiles(snap, elapsed);

        // Continuous Stand Rush ghost fists & speed lines during special moves or 5v5 Team Combo
        this.standRushTimer -= dt;
        const teamActive = snap.alliedStands.length > 0;
        const p1Rushing =
          snap.p1.action === 'special1' ||
          snap.p1.action === 'special2' ||
          snap.p1.action === 'rage_art' ||
          snap.p1.action === 'team_combo' ||
          snap.p1.action === 'finisher_exec' ||
          ((snap.p1.action === 'air_combo_2' || snap.p1.action === 'air_combo_3') && snap.p1.standTimer > 0);
        const p2Rushing =
          snap.p2.action === 'special1' ||
          snap.p2.action === 'special2' ||
          snap.p2.action === 'rage_art' ||
          snap.p2.action === 'team_combo' ||
          snap.p2.action === 'finisher_exec' ||
          ((snap.p2.action === 'air_combo_2' || snap.p2.action === 'air_combo_3') && snap.p2.standTimer > 0);
        if ((p1Rushing || p2Rushing || teamActive) && this.standRushTimer <= 0) {
          this.standRushTimer = 0.065;
          if (p1Rushing) {
            const sp1 = SPIRITS[snap.p1.spiritId];
            const aura = (sp1.skins.find((k) => k.id === snap.p1.skinId) || sp1.skins[0]).auraHex;
            this.spawnStandRushBurst(snap.p1.x + snap.p1.facing * 0.8, snap.p1.y + 1.45, snap.p1.facing, aura, 2);
          }
          if (p2Rushing) {
            const sp2 = SPIRITS[snap.p2.spiritId];
            const aura = (sp2.skins.find((k) => k.id === snap.p2.skinId) || sp2.skins[0]).auraHex;
            this.spawnStandRushBurst(snap.p2.x + snap.p2.facing * 0.8, snap.p2.y + 1.45, snap.p2.facing, aura, 2);
          }
          if (teamActive) {
            const u = snap.alliedStands[Math.floor(Math.random() * snap.alliedStands.length)];
            if (u) {
              this.spawnStandRushBurst(u.x, u.y + 1.2, u.facing, SPIRITS[u.spiritId].skins[0].auraHex, 2);
            }
          }
        }

        // Dynamic arena rim light reactivity during Special / Rage / Finisher / 5v5 Team Combo
        const p1Special =
          snap.p1.action === 'special_ready' ||
          snap.p1.action === 'rage_art' ||
          snap.p1.action === 'team_combo' ||
          snap.p1.action === 'finisher_exec';
        const p2Special =
          snap.p2.action === 'special_ready' ||
          snap.p2.action === 'rage_art' ||
          snap.p2.action === 'team_combo' ||
          snap.p2.action === 'finisher_exec';
        const baseL = this.stageHandles?.baseRimL ?? 1.9;
        const baseR = this.stageHandles?.baseRimR ?? 2.25;
        this.rimLightL.intensity = THREE.MathUtils.damp(
          this.rimLightL.intensity,
          teamActive ? 5.2 : p1Special ? 4.4 : baseL,
          10,
          dt,
        );
        this.rimLightR.intensity = THREE.MathUtils.damp(
          this.rimLightR.intensity,
          teamActive ? 4.8 : p2Special ? 4.5 : baseR,
          10,
          dt,
        );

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

        // Dynamic Arena Camera:
        // - 'auto' (default): starts behind P1, sweeps to side view on close clash, returns behind P1 when moving apart
        // - 'back': always over-the-shoulder behind P1
        // - 'side': always classic side arena view
        const midX = (snap.p1.x + snap.p2.x) * 0.5;
        const avgY = (snap.p1.y + snap.p2.y) * 0.5;
        const maxY = Math.max(snap.p1.y, snap.p2.y);
        const ySpread = Math.abs(snap.p1.y - snap.p2.y);
        const midY = THREE.MathUtils.clamp(avgY * 0.65 + maxY * 0.18 + 1.65, 1.55, 7.2);
        const dist = Math.abs(snap.p1.x - snap.p2.x);

        const isClashingAction =
          snap.p1.hitFlash > 0.08 ||
          snap.p2.hitFlash > 0.08 ||
          snap.p1.action === 'hitstun' ||
          snap.p2.action === 'hitstun' ||
          snap.p1.action === 'hitstun_crouch' ||
          snap.p2.action === 'hitstun_crouch' ||
          snap.p1.action === 'block' ||
          snap.p2.action === 'block' ||
          snap.p1.action === 'crouch_block' ||
          snap.p2.action === 'crouch_block' ||
          snap.p1.action === 'parry_flash' ||
          snap.p2.action === 'parry_flash' ||
          snap.p1.action === 'launched' ||
          snap.p2.action === 'launched' ||
          snap.p1.action === 'wall_splat' ||
          snap.p2.action === 'wall_splat';

        const isCloseEngage =
          dist <= 3.6 ||
          teamActive ||
          (isClashingAction && dist <= 5.8);

        if (this.autoSideHoldTimer > 0) {
          this.autoSideHoldTimer = Math.max(0, this.autoSideHoldTimer - dt);
        }

        if (this.cameraMode === 'auto') {
          if (snap.phase === 'intro' || snap.phase === 'next_challenger') {
            this.autoCameraSide = false;
            this.autoSideHoldTimer = 0;
          } else if (isCloseEngage) {
            this.autoCameraSide = true;
            this.autoSideHoldTimer = teamActive ? 0.9 : 0.72;
          } else if (
            dist >= 4.7 &&
            this.autoSideHoldTimer <= 0 &&
            !teamActive &&
            !isClashingAction
          ) {
            this.autoCameraSide = false;
          }
        }

        const targetBlend =
          this.cameraMode === 'side' ? 1 : this.cameraMode === 'back' ? 0 : this.autoCameraSide ? 1 : 0;

        if (!this.camInitialized) {
          this.autoCameraBlend = targetBlend;
        } else {
          const blendSpeed = targetBlend > this.autoCameraBlend ? 4.8 : 3.2;
          this.autoCameraBlend = THREE.MathUtils.damp(this.autoCameraBlend, targetBlend, blendSpeed, dt);
        }
        const blend = THREE.MathUtils.clamp(this.autoCameraBlend, 0, 1);
        this.effectiveCameraView = blend < 0.45 ? 'back' : 'side';

        // Compute behind-player camera pose
        const dir = snap.p1.facing;
        const backRawX = snap.p1.x - dir * (teamActive ? 6.2 : 4.7 + ySpread * 0.25);
        const backCamX = THREE.MathUtils.clamp(backRawX, -STAGE_HALF_X - 4.4, STAGE_HALF_X + 4.4);
        const backCamY = THREE.MathUtils.clamp(
          snap.p1.y * 0.8 + (teamActive ? 2.85 : 2.38),
          1.65,
          8.4,
        );
        const backCamZ = (teamActive ? 2.35 : 1.75) + Math.sin(elapsed * 0.55) * 0.12 + ySpread * 0.18;
        const backLookX = THREE.MathUtils.lerp(snap.p1.x + dir * 2.4, snap.p2.x, 0.72);
        const backLookY = THREE.MathUtils.clamp(avgY * 0.72 + 1.52, 1.25, 7.0);

        // Compute side-arena camera pose
        let sideDesiredZ = THREE.MathUtils.clamp(7.6 + dist * 0.62 + maxY * 0.42 + ySpread * 0.55, 7.8, 15.8);
        let sideDesiredY = THREE.MathUtils.clamp(2.55 + Math.max(0, midY - 1.65) * 0.72, 2.2, 8.8);
        let sideFocusX = midX;
        let orbitOffsetX = Math.sin(elapsed * 0.45) * 0.45;

        if (snap.phase === 'intro' || snap.phase === 'next_challenger') {
          orbitOffsetX = Math.sin(elapsed * 1.4) * 2.1;
          sideDesiredZ -= 0.9;
        } else if (teamActive) {
          sideFocusX = THREE.MathUtils.lerp(midX, snap.p2.x, 0.48);
          sideDesiredZ = Math.min(13.2, sideDesiredZ + 1.2);
          sideDesiredY = Math.max(sideDesiredY, 3.15);
          orbitOffsetX = Math.sin(elapsed * 4.2) * 2.25;
        } else if (snap.cameraZoom > 0.05 && snap.cameraFocusSide) {
          const targetF = snap.cameraFocusSide === 'p1' ? snap.p1 : snap.p2;
          const isRageSlowMo = snap.slowMoScale < 0.65 && snap.cameraZoom > 0.45;
          const slowMoBoost = isRageSlowMo ? 1.85 : snap.slowMoScale < 0.75 ? 1.25 : 1.0;
          sideFocusX = THREE.MathUtils.lerp(midX, targetF.x, Math.min(0.88, snap.cameraZoom * 0.34 * slowMoBoost));
          sideDesiredZ = Math.max(4.6, sideDesiredZ - snap.cameraZoom * 1.45 * slowMoBoost);
          sideDesiredY = THREE.MathUtils.lerp(
            sideDesiredY,
            Math.max(isRageSlowMo ? 1.55 : 2.1, targetF.y + (isRageSlowMo ? 1.15 : 1.55)),
            Math.min(0.85, snap.cameraZoom * 0.45 * (isRageSlowMo ? 1.4 : 1.0)),
          );
          orbitOffsetX =
            (snap.cameraFocusSide === 'p1' ? -1 : 1) * snap.cameraZoom * (isRageSlowMo ? 1.45 : 0.65) +
            (isRageSlowMo ? Math.sin(elapsed * 3.8) * 1.1 : 0);
        }
        const sideCamX = sideFocusX * 0.88 + orbitOffsetX;

        // Smooth curved arc sweep so transitions swing outward instead of cutting across fighters
        const arcZ = Math.sin(blend * Math.PI) * 1.9;
        const smoothT = blend * blend * (3 - 2 * blend);

        if (snap.finisherCutscene) {
          // 3-Stage Dramatic Finisher Cutscene Choreography:
          // 1) clash_talk: tight hero close-ups alternating between attacker & opponent with their Spirits towering behind
          // 2) barrage: swirling kinetic angle around the soaring Guardian Spirit combo
          // 3) climax_impact: extreme zoom & heavy tremor on the final blow
          const fc = snap.finisherCutscene;
          const att = fc.attackerId === 'p1' ? snap.p1 : snap.p2;
          const vic = fc.victimId === 'p1' ? snap.p1 : snap.p2;
          if (fc.stage === 'clash_talk') {
            const speaker = fc.activeDialogueIdx === 0 ? att : vic;
            const sDir = speaker.facing;
            _camTarget.set(
              speaker.x - sDir * 0.25,
              THREE.MathUtils.clamp(speaker.y + 1.72, 1.4, 5.2),
              -0.35,
            );
            _camPos.set(
              THREE.MathUtils.clamp(speaker.x + sDir * 2.15, -STAGE_HALF_X - 3.5, STAGE_HALF_X + 3.5),
              THREE.MathUtils.clamp(speaker.y + 1.58, 1.35, 5.2),
              4.35,
            );
          } else if (fc.stage === 'barrage') {
            const orbit = Math.sin((fc.timer - 2.55) * 3.8);
            const focusX = (att.x + vic.x) * 0.5;
            const focusY = THREE.MathUtils.clamp(Math.max(att.y, vic.y) + 1.25, 1.4, 6.2);
            _camTarget.set(focusX, focusY, 0);
            _camPos.set(
              THREE.MathUtils.clamp(focusX + orbit * 2.6, -STAGE_HALF_X - 3.5, STAGE_HALF_X + 3.5),
              THREE.MathUtils.clamp(focusY + 0.9 + Math.cos(fc.timer * 4) * 0.45, 1.45, 6.8),
              5.4 - Math.abs(orbit) * 0.85,
            );
          } else {
            const climaxProg = THREE.MathUtils.clamp((fc.timer - 4.15) / 1.3, 0, 1);
            if (fc.impactApplied && climaxProg < 0.22) {
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.78);
            }
            _camTarget.set(
              THREE.MathUtils.lerp(att.x, vic.x, 0.75),
              THREE.MathUtils.clamp(vic.y + 1.22, 1.1, 6.0),
              0,
            );
            _camPos.set(
              THREE.MathUtils.clamp(
                vic.x - att.facing * THREE.MathUtils.lerp(2.8, 4.4, climaxProg),
                -STAGE_HALF_X - 4.0,
                STAGE_HALF_X + 4.0,
              ),
              THREE.MathUtils.clamp(vic.y + 1.45 + climaxProg * 0.75, 1.35, 6.5),
              THREE.MathUtils.lerp(4.15, 6.1, climaxProg),
            );
          }
        } else if (snap.stageTransition) {
          // Dramatic crash-through chase camera following the victim flying across the broken barrier!
          const tr = snap.stageTransition;
          const victim = tr.victimId === 'p1' ? snap.p1 : snap.p2;
          const prog = THREE.MathUtils.clamp(tr.timer / Math.max(0.1, tr.duration), 0, 1);
          const zoomSweep = Math.sin(prog * Math.PI);
          _camTarget.set(victim.x, THREE.MathUtils.clamp(victim.y + 1.45, 1.3, 6.5), 0);
          _camPos.set(
            victim.x - tr.dir * (3.2 + (1 - zoomSweep) * 2.4),
            THREE.MathUtils.clamp(victim.y + 2.1 - zoomSweep * 0.55, 1.35, 6.5),
            6.2 - zoomSweep * 2.1,
          );
        } else if (snap.soloFocusSide) {
          // Aerial miss or block: keep camera focused strictly on the attacking character + their Guardian Spirit only!
          const focusF = snap.soloFocusSide === 'p1' ? snap.p1 : snap.p2;
          const fDir = focusF.facing;
          _camTarget.set(
            focusF.x + fDir * 0.45,
            THREE.MathUtils.clamp(focusF.y + 1.48, 1.35, 7.2),
            0,
          );
          _camPos.set(
            THREE.MathUtils.clamp(
              focusF.x - fDir * THREE.MathUtils.lerp(4.1, 0.85, smoothT),
              -STAGE_HALF_X - 4.2,
              STAGE_HALF_X + 4.2,
            ),
            THREE.MathUtils.clamp(focusF.y + THREE.MathUtils.lerp(2.15, 2.35, smoothT), 1.65, 8.2),
            THREE.MathUtils.lerp(2.35, 6.75, smoothT),
          );
        } else {
          _camTarget.set(
            THREE.MathUtils.lerp(backLookX, sideFocusX, smoothT),
            THREE.MathUtils.lerp(backLookY, midY, smoothT),
            0,
          );
          _camPos.set(
            THREE.MathUtils.lerp(backCamX, sideCamX, smoothT),
            THREE.MathUtils.lerp(backCamY, sideDesiredY, smoothT),
            THREE.MathUtils.lerp(backCamZ, sideDesiredZ, smoothT) + arcZ,
          );
        }

        if (this.shakeIntensity > 0.004) {
          _camPos.x += (Math.random() - 0.5) * this.shakeIntensity;
          _camPos.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
          this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
        } else {
          this.shakeIntensity = 0;
        }
        _camPos.y = Math.max(1.25, _camPos.y);

        const camDamp =
          this.cameraMode === 'auto'
            ? snap.slowMoScale < 0.75
              ? 6.4
              : 8.4
            : this.cameraMode === 'back'
              ? 8.2
              : snap.slowMoScale < 0.75
                ? 6.5
                : 9.2;
        if (!this.camInitialized) {
          this.smoothCamTarget.copy(_camTarget);
          this.camera.position.copy(_camPos);
          this.camInitialized = true;
        } else {
          this.smoothCamTarget.x = THREE.MathUtils.damp(this.smoothCamTarget.x, _camTarget.x, camDamp, dt);
          this.smoothCamTarget.y = THREE.MathUtils.damp(this.smoothCamTarget.y, _camTarget.y, camDamp, dt);
          this.smoothCamTarget.z = THREE.MathUtils.damp(this.smoothCamTarget.z, _camTarget.z, camDamp, dt);
          this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPos.x, camDamp, dt);
          this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPos.y, camDamp, dt);
          this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPos.z, camDamp, dt);
        }

        this.camera.lookAt(this.smoothCamTarget);
      }

      this.impactLight.intensity = THREE.MathUtils.damp(this.impactLight.intensity, 0, 12, dt);

      // Zero-GC pooled hit sparks & impact embers
      for (let i = 0; i < this.impactParticlePool.length; i++) {
        const p = this.impactParticlePool[i];
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(Math.max(0.05, 1 - p.life / p.maxLife));
      }

      // Zero-GC pooled wall-break rubble chunks
      for (let i = 0; i < this.wallDebrisPool.length; i++) {
        const p = this.wallDebrisPool[i];
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.z += dt * 6;
        p.mesh.scale.multiplyScalar(1 - dt * 0.65);
      }

      // Zero-GC pooled rush streaks & speedlines
      for (let i = 0; i < this.rushStreakPool.length; i++) {
        const g = this.rushStreakPool[i];
        if (!g.mesh.visible) continue;
        g.life += dt;
        if (g.life >= g.maxLife) {
          g.mesh.visible = false;
          continue;
        }
        if (g.vx) g.mesh.position.x += g.vx * dt;
        if (g.vy) g.mesh.position.y += g.vy * dt;
        if (g.vz) g.mesh.position.z += g.vz * dt;
        const tNorm = g.life / g.maxLife;
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.84;
        if (g.stretch) {
          g.mesh.scale.set(1 - tNorm * 0.35, 1 - tNorm * 0.35, g.stretch * (1 + tNorm * 0.9));
        }
      }

      // Zero-GC pooled hit blades & cores
      for (let i = 0; i < this.hitBladePool.length; i++) {
        const g = this.hitBladePool[i];
        if (!g.mesh.visible) continue;
        g.life += dt;
        if (g.life >= g.maxLife) {
          g.mesh.visible = false;
          continue;
        }
        const tNorm = g.life / g.maxLife;
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.94;
        const baseS = g.stretch || 1;
        g.mesh.scale.setScalar(baseS * (1 + tNorm * 0.85));
      }

      // Zero-GC pooled shockwave rings
      for (let i = 0; i < this.shockRingPool.length; i++) {
        const r = this.shockRingPool[i];
        if (!r.mesh.visible) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.mesh.visible = false;
          continue;
        }
        const tNorm = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.32 + tNorm * r.grow);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * r.maxOpacity;
      }

      // Animate zero-GC pooled blazing dash flame & ember particles
      for (let i = 0; i < this.dashFlamePool.length; i++) {
        const p = this.dashFlamePool[i];
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        const tNorm = p.life / p.maxLife;
        p.vy += p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vx *= Math.pow(0.22, dt);
        const shrink = Math.max(0.06, 1 - tNorm * 0.85);
        p.mesh.scale.set(shrink, shrink * (1.0 + tNorm * 0.65), shrink);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.95;
      }

      // Animate zero-GC pooled glowing additive light-trail ribbons
      for (let i = 0; i < this.lightTrailPool.length; i++) {
        const g = this.lightTrailPool[i];
        if (!g.mesh.visible) continue;
        g.life += dt;
        if (g.life >= g.maxLife) {
          g.mesh.visible = false;
          continue;
        }
        const tNorm = g.life / g.maxLife;
        if (g.vx) g.mesh.position.x += g.vx * dt;
        if (g.vy) g.mesh.position.y += g.vy * dt;
        const baseStretch = g.stretch || 1.0;
        g.mesh.scale.set(Math.max(0.15, 1 - tNorm * 0.78), Math.max(0.15, 1 - tNorm * 0.78), baseStretch * (1 + tNorm * 0.95));
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.88;
      }

      // Animate zero-GC pooled afterimage ghosts
      for (let i = 0; i < this.afterimagePool.length; i++) {
        const g = this.afterimagePool[i];
        if (!g.mesh.visible) continue;
        g.life += dt;
        if (g.life >= g.maxLife) {
          g.mesh.visible = false;
          continue;
        }
        const tNorm = g.life / g.maxLife;
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.46;
        const s = 1 + tNorm * 0.14;
        g.mesh.scale.set(s, s, s);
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
    this.sharedParticleMats.forEach((m) => m.dispose());
    this.sharedParticleMats.clear();
    this.ambientPool = [];
    this.dashFlamePool = [];
    this.lightTrailPool = [];
    this.afterimagePool = [];
    this.impactParticlePool = [];
    this.wallDebrisPool = [];
    this.shockRingPool = [];
    this.rushStreakPool = [];
    this.hitBladePool = [];
    this.teamStandRigs.clear();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
