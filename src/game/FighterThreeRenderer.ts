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
const _ringGeo = new THREE.TorusGeometry(0.85, 0.095, 8, 28);
const _hitCoreGeo = new THREE.SphereGeometry(0.45, 12, 10);
const _hitBladeGeo = new THREE.ConeGeometry(0.11, 2.35, 4);
const _ghostGeo = new THREE.CapsuleGeometry(0.32, 0.95, 4, 8);
const _fistRushGeo = new THREE.BoxGeometry(0.34, 0.34, 0.68);
const _speedLineGeo = new THREE.BoxGeometry(0.045, 0.045, 2.2);
const _projCoreGeo = new THREE.OctahedronGeometry(0.34, 0);
const _projRingGeo = new THREE.TorusGeometry(0.54, 0.06, 6, 18);
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

/** Asymmetric wind-up coil -> crisp snap -> elastic follow-through curve (eliminates stiff sine punches) */
function whipSnap(p: number): number {
  const clamped = Math.max(0, Math.min(1, p));
  if (clamped < 0.16) {
    return -0.26 * Math.sin((clamped / 0.16) * Math.PI);
  }
  const active = (clamped - 0.16) / 0.84;
  return Math.pow(Math.sin(active * Math.PI), 0.52);
}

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
  private teamStandRigs = new Map<SpiritId, StandRig>();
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
  private stageHandles: ArenaStageHandles | null = null;

  private particles: Particle[] = [];
  private ghostStreaks: GhostStreak[] = [];
  private shockRings: { mesh: THREE.Mesh; life: number; maxLife: number; grow: number }[] = [];
  private projectileMeshes = new Map<number, THREE.Group>();
  private handledImpacts = new Set<number>();
  private ambientEmberTimer = 0;
  private standRushTimer = 0;
  private shakeIntensity = 0;
  private latestSnapshot: FightSnapshot | null = null;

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

    const hemi = new THREE.HemisphereLight(handles.hemiSky, handles.hemiGround, handles.hemiIntensity);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(handles.keyColor, handles.keyIntensity);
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

    this.startLoop();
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

  private spawnStandRushBurst(x: number, y: number, dir: 1 | -1, colorHex: string, count = 4): void {
    if (this.ghostStreaks.length > 28) return;
    for (let i = 0; i < count; i++) {
      const isFist = i % 2 === 0;
      const m = new THREE.Mesh(
        isFist ? _fistRushGeo : _speedLineGeo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        }),
      );
      const oy = (Math.random() - 0.5) * 1.15;
      const oz = (Math.random() - 0.5) * 1.0;
      m.position.set(x + dir * (0.2 + Math.random() * 0.45), y + oy, oz);
      m.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      m.rotation.x = (Math.random() - 0.5) * 0.35;
      this.scene.add(m);
      this.ghostStreaks.push({
        mesh: m,
        life: 0,
        maxLife: isFist ? 0.2 : 0.26,
        vx: dir * (13 + Math.random() * 8),
        vy: (Math.random() - 0.5) * 2.4,
        vz: (Math.random() - 0.5) * 1.5,
        stretch: isFist ? 0.75 : 1.3,
      });
    }
  }

  private spawnImpactBurst(ev: FightImpactEvent): void {
    const isHit = ev.kind !== 'dash';
    const count =
      ev.kind === 'rage'
        ? 36
        : ev.kind === 'stand_rush'
          ? 28
          : ev.kind === 'launcher' || ev.kind === 'wall'
            ? 24
            : ev.kind === 'parry'
              ? 22
              : ev.kind === 'dash'
                ? 8
                : ev.kind === 'heavy'
                  ? 22
                  : 18;
    const mat = new THREE.MeshBasicMaterial({ color: ev.color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(i % 3 === 0 ? _emberGeo : _sparkGeo, mat.clone());
      m.position.set(ev.x, ev.y, 0.3 + (Math.random() - 0.5) * 0.6);
      const baseSpeed = ev.kind === 'rage' || ev.kind === 'stand_rush' ? 12.8 : ev.kind === 'dash' ? 4.8 : 9.4;
      const speed = baseSpeed * (0.5 + Math.random() * 0.9);
      const angle = (Math.random() - 0.5) * Math.PI * 1.5;
      const vx = ev.dir * Math.abs(Math.cos(angle)) * speed + (Math.random() - 0.5) * 3.0;
      const vy = Math.sin(angle) * speed * 0.9 + 2.4;
      const vz = (Math.random() - 0.5) * 4.4;
      m.lookAt(m.position.x + vx, m.position.y + vy, m.position.z + vz);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.3,
        gravity: ev.kind === 'parry' ? -4 : -13,
      });
    }

    if (ev.kind === 'stand_rush' || ev.kind === 'rage' || ev.kind === 'spirit') {
      this.spawnStandRushBurst(ev.x, ev.y, ev.dir, ev.color, ev.kind === 'rage' ? 8 : 5);
    }

    if (isHit) {
      // Blinding hit flash core starburst + twin crossed manga slash blades at strike contact point
      const flashSphere = new THREE.Mesh(
        _hitCoreGeo,
        new THREE.MeshBasicMaterial({
          color: ev.kind === 'block' ? '#93c5fd' : '#ffffff',
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        }),
      );
      flashSphere.position.set(ev.x, ev.y, 0.36);
      this.scene.add(flashSphere);
      this.shockRings.push({
        mesh: flashSphere,
        life: 0,
        maxLife: ev.kind === 'rage' ? 0.34 : 0.2,
        grow: ev.kind === 'rage' ? 3.8 : 2.35,
      });

      const angles = [0.68, -0.82];
      angles.forEach((ang, idx) => {
        const blade = new THREE.Mesh(
          _hitBladeGeo,
          new THREE.MeshBasicMaterial({
            color: idx === 0 ? '#ffffff' : ev.color,
            transparent: true,
            opacity: 0.94,
            depthWrite: false,
          }),
        );
        blade.position.set(ev.x, ev.y, 0.42);
        blade.rotation.z = ang + (Math.random() - 0.5) * 0.28;
        this.scene.add(blade);
        this.ghostStreaks.push({
          mesh: blade,
          life: 0,
          maxLife: ev.kind === 'rage' ? 0.3 : 0.19,
          stretch: ev.kind === 'heavy' || ev.kind === 'launcher' || ev.kind === 'rage' ? 1.55 : 1.15,
        });
      });

      // Secondary golden/amber inner shock ring rotated slightly for volumetric depth
      const innerRing = new THREE.Mesh(
        _ringGeo,
        new THREE.MeshBasicMaterial({
          color: ev.kind === 'block' ? '#60a5fa' : '#fde047',
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        }),
      );
      innerRing.position.set(ev.x, ev.y, 0.3);
      innerRing.rotation.set(0.35, (Math.random() - 0.5) * 0.5, 0);
      innerRing.scale.setScalar(0.22);
      this.scene.add(innerRing);
      this.shockRings.push({
        mesh: innerRing,
        life: 0,
        maxLife: ev.kind === 'rage' || ev.kind === 'stand_rush' ? 0.45 : 0.28,
        grow: ev.kind === 'rage' ? 5.8 : 3.2,
      });
    }

    const ring = new THREE.Mesh(
      _ringGeo,
      new THREE.MeshBasicMaterial({ color: ev.color, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    ring.position.set(ev.x, ev.y, 0.25);
    ring.scale.setScalar(0.3);
    this.scene.add(ring);
    this.shockRings.push({
      mesh: ring,
      life: 0,
      maxLife: ev.kind === 'rage' || ev.kind === 'stand_rush' ? 0.58 : ev.kind === 'dash' ? 0.22 : 0.36,
      grow: ev.kind === 'rage' ? 7.6 : ev.kind === 'stand_rush' ? 5.8 : ev.kind === 'dash' ? 2.2 : 4.4,
    });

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

    // Spawn smooth ghost trail during high-mobility dashes, slides & spirit bursts
    vis.afterimageTimer -= dt;
    const highSpeedMove =
      f.action === 'dash_fwd' ||
      f.action === 'dash_back' ||
      f.action === 'crouch_slide' ||
      f.action === 'wall_jump' ||
      f.action === 'special1' ||
      f.action === 'special2' ||
      f.action === 'rage_art' ||
      f.action === 'team_combo';
    if (highSpeedMove && vis.afterimageTimer <= 0) {
      vis.afterimageTimer = 0.05;
      this.spawnAfterimage(f.x, f.y, skin.auraHex);
    }

    const tgt = createNeutralPose();
    tgt.bodyY = f.y;
    const velRatio = Math.min(1.0, Math.abs(f.vx) * 0.08);
    tgt.capePitch = 0.18 + velRatio * 1.1 + Math.sin(t * 6.4 + (f.id === 'p1' ? 0 : 2)) * 0.12;
    tgt.capeLowerPitch = 0.22 + velRatio * 0.9 + Math.cos(t * 8.2 + (f.id === 'p1' ? 0 : 1.5)) * 0.16;

    let dampLambda = 21;
    let weaponScale = 1;
    const sideOffset = f.id === 'p1' ? 0 : 1.9;

    switch (f.action) {
      case 'idle': {
        // Living, bouncy martial footwork & dynamic hip weight-shifting
        const speed = f.spiritId === 'bayang' ? 10.2 : f.spiritId === 'benteng' ? 6.4 : 8.6;
        const bob = Math.sin(t * speed + sideOffset);
        const sway = Math.cos(t * (speed * 0.5) + sideOffset);
        const microBounce = Math.sin(t * speed * 1.5 + sideOffset) * 0.035;
        const isCrouchStance = f.spiritId === 'bayang';
        const isFloatStance = f.spiritId === 'bara';
        tgt.bodyY =
          f.y +
          (isFloatStance
            ? 0.12 + Math.sin(t * 4.8) * 0.08
            : isCrouchStance
              ? -0.12 + Math.abs(bob) * 0.06
              : Math.abs(bob) * 0.075);
        tgt.bodyPitch = isCrouchStance ? 0.18 : 0.08;
        tgt.bodyRoll = sway * 0.045;
        tgt.torsoPitch = isCrouchStance ? 0.22 : f.spiritId === 'benteng' ? 0.05 : 0.1 + bob * 0.045;
        tgt.torsoYaw = f.spiritId === 'panah' ? -0.48 + sway * 0.12 : -0.28 + sway * 0.16;
        tgt.torsoRoll = sway * 0.055;
        tgt.headPitch = -0.07 + microBounce;
        tgt.armLPitch = f.spiritId === 'benteng' ? -1.35 : f.spiritId === 'panah' ? -1.18 : -0.86 + bob * 0.12;
        tgt.armLRoll = f.spiritId === 'benteng' ? -0.24 : 0.3 + sway * 0.05;
        tgt.forearmLBend = f.spiritId === 'panah' ? -0.58 : -1.38 + sway * 0.14;
        tgt.armRPitch = isFloatStance ? -0.96 + sway * 0.14 : -1.08 - bob * 0.12;
        tgt.armRRoll = -0.3 - sway * 0.05;
        tgt.forearmRBend = -1.48 - sway * 0.14;
        tgt.legLPitch = isCrouchStance ? -0.6 + bob * 0.06 : -0.38 + bob * 0.08;
        tgt.shinLBend = isCrouchStance ? 0.84 : 0.5 + bob * 0.06;
        tgt.legRPitch = isCrouchStance ? 0.52 - bob * 0.06 : 0.38 - bob * 0.08;
        tgt.shinRBend = isCrouchStance ? 0.7 : 0.44 - bob * 0.06;
        dampLambda = 17;
        break;
      }
      case 'walk_fwd':
      case 'walk_back': {
        const dir = f.action === 'walk_fwd' ? 1 : -1;
        const cycle = t * 16.5 * dir + sideOffset;
        const s = Math.sin(cycle);
        const c = Math.cos(cycle);
        tgt.bodyY = f.y + Math.abs(c) * 0.115;
        tgt.bodyPitch = dir > 0 ? 0.16 : -0.08;
        tgt.bodyRoll = s * 0.06;
        tgt.torsoPitch = dir > 0 ? 0.22 : -0.06;
        tgt.torsoYaw = s * 0.3;
        tgt.torsoRoll = -s * 0.065;
        tgt.legLPitch = s * 0.72 - 0.14;
        tgt.shinLBend = Math.max(0.14, 0.5 - c * 0.48);
        tgt.legRPitch = -s * 0.72 - 0.14;
        tgt.shinRBend = Math.max(0.14, 0.5 + c * 0.48);
        tgt.armLPitch = -0.95 - s * 0.46;
        tgt.forearmLBend = -1.2;
        tgt.armRPitch = -1.05 + s * 0.46;
        tgt.forearmRBend = -1.2;
        dampLambda = 24;
        break;
      }
      case 'crouch': {
        const sway = Math.sin(t * 7.5 + sideOffset);
        tgt.bodyY = Math.max(0, f.y) - 0.46 + Math.abs(sway) * 0.025;
        tgt.torsoPitch = 0.34;
        tgt.torsoYaw = sway * 0.1;
        tgt.headPitch = -0.26;
        tgt.legLPitch = -1.18;
        tgt.shinLBend = 1.68;
        tgt.legRPitch = -0.84;
        tgt.shinRBend = 1.38;
        tgt.armLPitch = -1.08;
        tgt.forearmLBend = -1.45;
        tgt.armRPitch = -1.18;
        tgt.forearmRBend = -1.45;
        tgt.squashY = 0.87;
        dampLambda = 26;
        break;
      }
      case 'crouch_slide': {
        const lean = f.vx * f.facing >= 0 ? -0.52 : 0.42;
        tgt.bodyY = Math.max(0, f.y) - 0.52;
        tgt.bodyPitch = lean;
        tgt.torsoPitch = lean * 0.6;
        tgt.torsoYaw = -0.45;
        tgt.legLPitch = -1.48;
        tgt.shinLBend = 0.14;
        tgt.legRPitch = -0.78;
        tgt.shinRBend = 1.48;
        tgt.armLPitch = 0.45;
        tgt.armRPitch = -1.35;
        tgt.capePitch = 1.25;
        tgt.capeLowerPitch = 1.1;
        tgt.squashY = 0.84;
        dampLambda = 34;
        break;
      }
      case 'jump': {
        const isDoubleFlip = f.airJumpsLeft === 0;
        const rising = f.vy > 0;
        if (isDoubleFlip) {
          // Acrobatic tucked forward/back somersault on double jump!
          tgt.bodyPitch = t * 14.5 * (f.vx * f.facing >= -0.2 ? 1 : -1);
          tgt.torsoPitch = 0.45;
          tgt.legLPitch = -1.25;
          tgt.shinLBend = 1.75;
          tgt.legRPitch = -1.15;
          tgt.shinRBend = 1.75;
          tgt.armLPitch = -1.45;
          tgt.armRPitch = -1.45;
          tgt.squashY = 0.94;
        } else {
          tgt.bodyPitch = THREE.MathUtils.clamp((f.vx * f.facing) * 0.03, -0.22, 0.25);
          tgt.torsoPitch = rising ? -0.14 : 0.26;
          tgt.legLPitch = rising ? -0.95 : -0.54;
          tgt.shinLBend = rising ? 1.42 : 0.88;
          tgt.legRPitch = rising ? -0.35 : 0.28;
          tgt.shinRBend = rising ? 0.98 : 0.42;
          tgt.armLPitch = -1.55;
          tgt.armLRoll = 0.62;
          tgt.armRPitch = -1.12;
          tgt.armRRoll = -0.62;
          tgt.squashY = rising ? 1.11 : 0.94;
        }
        dampLambda = 20;
        break;
      }
      case 'wall_jump': {
        tgt.bodyPitch = prog * Math.PI * 2;
        tgt.torsoPitch = 0.35;
        tgt.legLPitch = -1.1;
        tgt.shinLBend = 1.55;
        tgt.legRPitch = -0.65;
        tgt.shinRBend = 1.15;
        tgt.armLPitch = -1.8;
        tgt.armRPitch = -1.2;
        tgt.squashY = 1.06;
        dampLambda = 30;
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
        tgt.bodyY = Math.max(0, f.y) - 0.46;
        tgt.torsoPitch = 0.24;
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
        dampLambda = 32;
        break;
      }
      case 'punch1': {
        const snap = whipSnap(prog);
        tgt.torsoPitch = 0.18 * snap;
        tgt.torsoYaw = 0.68 * snap;
        tgt.torsoRoll = 0.08 * snap;
        tgt.armLPitch = -1.78 * snap - 0.35;
        tgt.forearmLBend = -0.12;
        tgt.armRPitch = -0.95;
        tgt.forearmRBend = -1.65;
        tgt.legLPitch = -0.52;
        tgt.shinLBend = 0.58;
        tgt.legRPitch = 0.5;
        tgt.slashOpacity = Math.max(0, snap) * 0.72;
        tgt.slashRotX = 0.3;
        tgt.slashRotZ = prog * 2.5;
        tgt.slashScale = 0.9;
        dampLambda = 42;
        break;
      }
      case 'punch2': {
        const snap = whipSnap(prog);
        tgt.torsoPitch = 0.32 * snap;
        tgt.torsoYaw = -0.82 * snap;
        tgt.torsoRoll = -0.1 * snap;
        tgt.armRPitch = -1.98 * snap - 0.28;
        tgt.forearmRBend = -0.1;
        tgt.armLPitch = -0.45;
        tgt.forearmLBend = -1.55;
        tgt.legLPitch = 0.5;
        tgt.legRPitch = -0.6;
        tgt.shinRBend = 0.7;
        weaponScale = 1 + Math.max(0, snap) * 1.25;
        tgt.slashOpacity = Math.max(0, snap) * 0.9;
        tgt.slashRotX = -0.4;
        tgt.slashRotZ = -prog * 3.4;
        tgt.slashScale = 1.12;
        dampLambda = 42;
        break;
      }
      case 'punch3': {
        const snap = whipSnap(prog);
        tgt.bodyY = f.y + Math.max(0, snap) * 0.28;
        tgt.bodyYaw = prog * Math.PI * 2;
        tgt.torsoPitch = 0.36 * snap;
        tgt.armRPitch = -2.05 * snap;
        tgt.forearmRBend = -0.08;
        tgt.armLPitch = -1.3;
        tgt.legLPitch = -0.6;
        tgt.legRPitch = 0.6;
        weaponScale = 1.25 + Math.max(0, snap) * 1.75;
        tgt.slashOpacity = Math.max(0, snap) * 0.98;
        tgt.slashRotX = 0.12;
        tgt.slashRotZ = prog * 5.6;
        tgt.slashScale = 1.44;
        dampLambda = 42;
        break;
      }
      case 'uppercut': {
        const snap = whipSnap(prog);
        tgt.bodyY = f.y + Math.max(0, snap) * 0.62;
        tgt.torsoPitch = -0.38 * snap;
        tgt.torsoYaw = -0.55 * snap;
        tgt.headPitch = -0.32;
        tgt.armRPitch = -2.95 * snap;
        tgt.forearmRBend = -0.28;
        tgt.armLPitch = 0.45;
        tgt.legLPitch = -0.82 * Math.max(0, snap);
        tgt.shinLBend = 0.98;
        weaponScale = 1.35 + Math.max(0, snap) * 1.4;
        tgt.squashY = 1 + Math.max(0, snap) * 0.16;
        tgt.slashOpacity = Math.max(0, snap) * 0.95;
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = -prog * 3.8;
        tgt.slashScale = 1.34;
        dampLambda = 42;
        break;
      }
      case 'kick_high':
      case 'kick_air': {
        const snap = whipSnap(prog);
        tgt.torsoPitch = -0.46 * snap;
        tgt.torsoYaw = 0.74 * snap;
        tgt.torsoRoll = -0.18 * snap;
        tgt.legRPitch = -1.95 * snap;
        tgt.shinRBend = prog < 0.25 ? 1.5 : 0.1;
        tgt.legLPitch = 0.28;
        tgt.shinLBend = 0.28;
        tgt.armLPitch = -0.82;
        tgt.armLRoll = 0.72;
        tgt.armRPitch = -0.82;
        tgt.armRRoll = -0.72;
        tgt.slashOpacity = Math.max(0, snap) * 0.92;
        tgt.slashRotX = 0.55;
        tgt.slashRotZ = prog * 4.5;
        tgt.slashScale = 1.28;
        dampLambda = 40;
        break;
      }
      case 'kick_low': {
        const snap = whipSnap(prog);
        tgt.bodyY = Math.max(0, f.y) - 0.54 * Math.max(0, snap);
        tgt.torsoPitch = -0.42 * snap;
        tgt.bodyYaw = -prog * Math.PI * 1.85;
        tgt.legRPitch = -1.65 * snap;
        tgt.shinRBend = 0.12;
        tgt.legLPitch = -0.98;
        tgt.shinLBend = 1.5;
        tgt.slashOpacity = Math.max(0, snap) * 0.86;
        tgt.slashRotX = Math.PI / 2.2;
        tgt.slashRotZ = -prog * 4.8;
        tgt.slashScale = 1.2;
        dampLambda = 38;
        break;
      }
      case 'air_slam': {
        const snap = whipSnap(prog);
        tgt.bodyPitch = 0.68 * snap;
        tgt.torsoPitch = 0.52 * snap;
        tgt.armLPitch = -2.35 * snap;
        tgt.armRPitch = -2.35 * snap;
        tgt.forearmLBend = -0.22;
        tgt.forearmRBend = -0.22;
        tgt.legLPitch = 0.58;
        tgt.shinLBend = 0.95;
        weaponScale = 1.4 + Math.max(0, snap) * 1.45;
        tgt.slashOpacity = Math.max(0, snap) * 0.92;
        tgt.slashRotX = Math.PI / 2.4;
        tgt.slashRotZ = prog * 4.1;
        tgt.slashScale = 1.35;
        dampLambda = 40;
        break;
      }
      case 'special_ready': {
        const pulse = Math.sin(t * 28) * 0.09;
        tgt.bodyY = Math.max(0, f.y) - 0.16 + Math.abs(pulse) * 0.38;
        tgt.torsoPitch = -0.26;
        tgt.torsoYaw = -0.88;
        tgt.torsoRoll = 0.12;
        tgt.headPitch = 0.18;
        tgt.armRPitch = -1.42 + pulse;
        tgt.armRRoll = -0.82;
        tgt.forearmRBend = -1.55;
        tgt.armLPitch = -1.92;
        tgt.armLRoll = 0.68;
        tgt.forearmLBend = -0.35;
        tgt.legLPitch = -0.72;
        tgt.shinLBend = 1.0;
        tgt.legRPitch = 0.64;
        tgt.shinRBend = 0.58;
        tgt.capePitch = 0.78 + Math.sin(t * 22) * 0.18;
        tgt.capeLowerPitch = 0.72;
        tgt.squashY = 0.89 + prog * 0.14;
        weaponScale = 2.1 + Math.sin(t * 32) * 0.45;
        tgt.slashOpacity = 0.54 * Math.sin(prog * Math.PI);
        tgt.slashRotX = Math.PI / 2;
        tgt.slashRotZ = prog * 6.8;
        tgt.slashScale = 1.5 - prog * 0.35;
        dampLambda = 34;
        break;
      }
      case 'special_brace': {
        const shake = Math.sin(t * 24) * 0.035;
        tgt.bodyY = Math.max(0, f.y) - 0.24;
        tgt.torsoPitch = 0.24;
        tgt.torsoYaw = -0.46 + shake;
        tgt.headPitch = -0.2;
        tgt.armLPitch = -1.58;
        tgt.armLRoll = -0.5;
        tgt.forearmLBend = -1.8;
        tgt.armRPitch = -1.68;
        tgt.armRRoll = 0.5;
        tgt.forearmRBend = -1.8;
        tgt.legLPitch = -0.85;
        tgt.shinLBend = 1.18;
        tgt.legRPitch = 0.66;
        tgt.shinRBend = 0.58;
        tgt.capePitch = -0.38 - Math.sin(t * 18) * 0.14;
        tgt.squashY = 0.91;
        dampLambda = 30;
        break;
      }
      case 'special1':
      case 'special2': {
        const snap = whipSnap(prog);
        tgt.torsoPitch = f.action === 'special2' ? -0.32 * snap : 0.4 * snap;
        tgt.torsoYaw = -0.52 * snap;
        tgt.armLPitch = -1.82 * snap;
        tgt.armRPitch = -2.25 * snap;
        tgt.forearmLBend = -0.32;
        tgt.forearmRBend = -0.18;
        tgt.legLPitch = -0.62;
        tgt.shinLBend = 0.76;
        weaponScale = 1.5 + Math.max(0, snap) * 1.6;
        tgt.slashOpacity = Math.max(0, snap);
        tgt.slashRotX = f.action === 'special2' ? Math.PI / 2 : 0.25;
        tgt.slashRotZ = prog * 6.4;
        tgt.slashScale = 1.62;
        dampLambda = 38;
        break;
      }
      case 'rage_art': {
        const snap = Math.sin(Math.min(1, prog * 1.25) * Math.PI);
        tgt.torsoPitch = 0.2 + 0.42 * snap;
        tgt.torsoYaw = prog < 0.35 ? -0.55 : 0.48;
        tgt.armLPitch = prog < 0.42 ? -2.65 : -1.92;
        tgt.armRPitch = prog < 0.42 ? -2.65 : -2.12;
        tgt.forearmLBend = -0.22;
        tgt.forearmRBend = -0.18;
        weaponScale = 1.9 + snap * 2.1;
        tgt.slashOpacity = snap;
        tgt.slashRotX = 0.35;
        tgt.slashRotZ = prog * 8.4;
        tgt.slashScale = 1.96;
        dampLambda = 34;
        break;
      }
      case 'team_combo': {
        // Iconic JoJo Stand-Command Finger Point Pose!
        const pulse = Math.sin(t * 24) * 0.08;
        tgt.bodyY = f.y + 0.14 + Math.abs(pulse) * 0.25;
        tgt.torsoPitch = -0.34;
        tgt.torsoYaw = -0.56;
        tgt.torsoRoll = 0.14;
        tgt.headPitch = 0.16;
        tgt.armRPitch = -1.62 + pulse; // Sharp command point forward toward rival!
        tgt.armRRoll = -0.18;
        tgt.forearmRBend = -0.08;
        tgt.armLPitch = 0.35;
        tgt.armLRoll = 0.65;
        tgt.forearmLBend = -1.4;
        tgt.legLPitch = -0.68;
        tgt.shinLBend = 0.85;
        tgt.legRPitch = 0.58;
        tgt.shinRBend = 0.45;
        tgt.capePitch = 1.05 + Math.sin(t * 26) * 0.22;
        tgt.capeLowerPitch = 0.95;
        weaponScale = 2.4;
        tgt.slashOpacity = 0.88;
        tgt.slashRotX = 0.25;
        tgt.slashRotZ = t * 9.0;
        tgt.slashScale = 1.85;
        dampLambda = 32;
        break;
      }
      case 'hitstun':
      case 'hitstun_crouch': {
        tgt.torsoPitch = -0.48;
        tgt.headPitch = -0.44;
        tgt.armLPitch = -0.58;
        tgt.armLRoll = 0.7;
        tgt.armRPitch = -0.48;
        tgt.armRRoll = -0.7;
        tgt.legLPitch = -0.38;
        tgt.shinLBend = 0.68;
        dampLambda = 36;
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
        dampLambda = 26;
        break;
      }
      case 'wall_splat': {
        tgt.bodyPitch = -0.42;
        tgt.bodyY = Math.max(0.85, f.y);
        tgt.armLRoll = 1.18;
        tgt.armRRoll = -1.18;
        dampLambda = 32;
        break;
      }
      case 'knockdown':
      case 'ko': {
        tgt.bodyY = 0.28;
        tgt.bodyPitch = -Math.PI / 2;
        tgt.armLRoll = 0.68;
        tgt.armRRoll = -0.68;
        dampLambda = 24;
        break;
      }
      case 'wakeup': {
        tgt.bodyY = prog * 0.1;
        tgt.bodyPitch = -(1 - prog) * (Math.PI / 2);
        tgt.shinLBend = 0.95 * (1 - prog);
        dampLambda = 22;
        break;
      }
      case 'victory': {
        tgt.bodyY = f.y + Math.sin(t * 5) * 0.05;
        tgt.torsoYaw = -0.42;
        tgt.armRPitch = -2.6;
        tgt.forearmRBend = -0.28;
        tgt.armLPitch = -0.52;
        tgt.forearmLBend = -1.1;
        tgt.capePitch = 0.48 + Math.sin(t * 5.8) * 0.16;
        dampLambda = 14;
        break;
      }
    }

    // Apply natural knee-bend landing compression & rebound right after touching down!
    if (f.justLanded > 0 && f.y <= 0.02 && !highSpeedMove) {
      const landFactor = Math.sin((f.justLanded / 0.22) * Math.PI);
      tgt.bodyY -= 0.18 * landFactor;
      tgt.torsoPitch += 0.18 * landFactor;
      tgt.shinLBend += 0.45 * landFactor;
      tgt.shinRBend += 0.45 * landFactor;
      tgt.squashY = Math.min(tgt.squashY, 1 - 0.16 * landFactor);
    }

    const p = vis.pose;
    p.bodyY = THREE.MathUtils.damp(p.bodyY, tgt.bodyY, 28, dt);
    p.bodyPitch =
      f.action === 'wall_jump' || (f.action === 'jump' && f.airJumpsLeft === 0)
        ? tgt.bodyPitch
        : THREE.MathUtils.damp(p.bodyPitch, tgt.bodyPitch, dampLambda, dt);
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
    p.capePitch = THREE.MathUtils.damp(p.capePitch, tgt.capePitch, 16, dt);
    p.capeLowerPitch = THREE.MathUtils.damp(p.capeLowerPitch, tgt.capeLowerPitch, 14, dt);
    p.squashY = THREE.MathUtils.damp(p.squashY, tgt.squashY, 22, dt);
    p.slashOpacity = THREE.MathUtils.damp(p.slashOpacity, tgt.slashOpacity, 28, dt);
    p.slashScale = THREE.MathUtils.damp(p.slashScale, tgt.slashScale, 28, dt);

    const hitRecoilJitter = f.hitFlash > 0.12 ? Math.sin(t * 95) * 0.095 * f.hitFlash : 0;
    bp.position.set(hitRecoilJitter, p.bodyY, 0);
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

      if (this.stageHandles?.lavaMesh) {
        const lmat = this.stageHandles.lavaMesh.material as THREE.MeshBasicMaterial;
        lmat.opacity = 0.58 + Math.sin(elapsed * 2.2) * 0.16;
      }

      this.ambientEmberTimer -= dt;
      if (this.ambientEmberTimer <= 0 && this.particles.length < 70) {
        const sh = this.stageHandles;
        const isRain = Boolean(sh && sh.emberVyMin < 0);
        this.ambientEmberTimer = isRain ? 0.075 : 0.11;
        const c1 = sh ? sh.emberColors[0] : '#ef4444';
        const c2 = sh ? sh.emberColors[1] : '#f59e0b';
        const m = new THREE.Mesh(
          _emberGeo,
          new THREE.MeshBasicMaterial({ color: Math.random() > 0.38 ? c1 : c2 }),
        );
        m.position.set(
          (Math.random() - 0.5) * 18,
          isRain ? 9.5 : 0.1,
          -3.5 + (Math.random() - 0.5) * 5,
        );
        if (isRain) m.scale.set(0.28, 3.2, 0.28);
        else m.scale.setScalar(0.55 + Math.random() * 0.6);
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          vx: isRain ? -0.45 : (Math.random() - 0.5) * 0.8,
          vy: sh ? sh.emberVyMin + Math.random() * sh.emberVySpan : 1.4 + Math.random() * 2.1,
          vz: (Math.random() - 0.5) * 0.4,
          life: 0,
          maxLife: isRain ? 1.8 + Math.random() * 0.6 : 2.2 + Math.random() * 1.4,
          gravity: sh ? sh.emberGravity : 0,
        });
      }

      if (snap) {
        this.p1Vis = this.ensureFighterVisual(snap.p1, this.p1Vis);
        this.p2Vis = this.ensureFighterVisual(snap.p2, this.p2Vis);
        this.animateFighterPose(this.p1Vis, snap.p1, elapsed, dt);
        this.animateFighterPose(this.p2Vis, snap.p2, elapsed, dt);
        this.syncTeamFormationStands(snap, elapsed, dt);
        this.syncProjectiles(snap, elapsed);

        // Continuous Stand Rush ghost fists & speed lines during special moves or 5v5 Team Combo
        this.standRushTimer -= dt;
        const teamActive = snap.alliedStands.length > 0;
        const p1Rushing =
          snap.p1.action === 'special1' ||
          snap.p1.action === 'special2' ||
          snap.p1.action === 'rage_art' ||
          snap.p1.action === 'team_combo';
        const p2Rushing =
          snap.p2.action === 'special1' ||
          snap.p2.action === 'special2' ||
          snap.p2.action === 'rage_art' ||
          snap.p2.action === 'team_combo';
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

        // Dynamic arena rim light reactivity during Special / Rage / 5v5 Team Combo
        const p1Special =
          snap.p1.action === 'special_ready' ||
          snap.p1.action === 'rage_art' ||
          snap.p1.action === 'team_combo';
        const p2Special =
          snap.p2.action === 'special_ready' ||
          snap.p2.action === 'rage_art' ||
          snap.p2.action === 'team_combo';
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
        } else if (teamActive) {
          focusX = THREE.MathUtils.lerp(midX, snap.p2.x, 0.48);
          desiredZ = Math.min(11.6, desiredZ + 1.4);
          desiredY = 3.15;
          orbitOffsetX = Math.sin(elapsed * 4.2) * 2.25;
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
        if (g.vx) g.mesh.position.x += g.vx * dt;
        if (g.vy) g.mesh.position.y += g.vy * dt;
        if (g.vz) g.mesh.position.z += g.vz * dt;
        const tNorm = g.life / g.maxLife;
        const alpha = (1 - tNorm) * (g.vx ? 0.85 : 0.42);
        (g.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        if (g.stretch) {
          g.mesh.scale.set(1 - tNorm * 0.35, 1 - tNorm * 0.35, g.stretch * (1 + tNorm * 0.9));
        }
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
    this.teamStandRigs.clear();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
