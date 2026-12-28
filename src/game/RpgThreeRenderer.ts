import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPIRITS } from '../data/spirits.ts';
import { ArenaStageId, SpiritId } from '../types/game.ts';
import {
  RPG_HALF_X,
  RPG_MAX_Z,
  RPG_MIN_Z,
  RpgEnemyEntity,
  RpgHeroEntity,
  RpgSnapshot,
} from './rpgSim.ts';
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

function disposeObjectSubtree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material.dispose();
      }
    }
  });
}

interface HeroVisual {
  rig: FighterRig;
  stand: StandRig;
  shadow: THREE.Mesh;
  auraRing: THREE.Mesh;
  walkPhase: number;
}

interface EnemyVisual {
  id: number;
  rig: FighterRig;
  stand: StandRig | null;
  bossRing: THREE.Mesh | null;
  shadow: THREE.Mesh;
  hpBg: THREE.Mesh;
  hpFill: THREE.Mesh;
  walkPhase: number;
}

interface WallVisual {
  id: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  runeMeshes: THREE.Mesh[];
  blocks: THREE.Mesh[];
  hpBarFill: THREE.Mesh;
  lastBroken: boolean;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  life: number;
  maxLife: number;
  gravity: number;
  expandRate: number;
}

const ZONE_PALETTES: Record<
  ArenaStageId,
  { sky: THREE.Color; fog: THREE.Color; dirColor: THREE.Color; accent: string }
> = {
  bandar_malam: {
    sky: new THREE.Color('#070b1a'),
    fog: new THREE.Color('#090d20'),
    dirColor: new THREE.Color('#93c5fd'),
    accent: '#38bdf8',
  },
  kuil_purba: {
    sky: new THREE.Color('#1c0d14'),
    fog: new THREE.Color('#241016'),
    dirColor: new THREE.Color('#fcd34d'),
    accent: '#f59e0b',
  },
  gunung_berapi: {
    sky: new THREE.Color('#1c0705'),
    fog: new THREE.Color('#260a07'),
    dirColor: new THREE.Color('#fb923c'),
    accent: '#ef4444',
  },
};

const _shadowGeo = new THREE.CircleGeometry(0.68, 14);
const _auraGeo = new THREE.RingGeometry(0.85, 1.08, 28);
const _hpBgGeo = new THREE.PlaneGeometry(1.5, 0.16);
const _hpFillGeo = new THREE.PlaneGeometry(1.44, 0.1);
const _sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
const _ringGeo = new THREE.TorusGeometry(0.85, 0.09, 8, 24);
const _debrisGeo = new THREE.DodecahedronGeometry(0.45, 0);
const _projGeo = new THREE.OctahedronGeometry(0.42, 0);
const _orbGeo = new THREE.OctahedronGeometry(0.32, 0);
const _fireZoneGeo = new THREE.CircleGeometry(1, 28);
const _fireTargetGeo = new THREE.RingGeometry(0.74, 1.0, 28);
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

export class RpgThreeRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private heroLight: THREE.PointLight;

  private heroVis: HeroVisual | null = null;
  private enemyVisuals = new Map<number, EnemyVisual>();
  private wallVisuals = new Map<number, WallVisual>();
  private projMeshes = new Map<number, THREE.Mesh>();
  private orbMeshes = new Map<number, THREE.Mesh>();
  private fireZoneMeshes = new Map<number, THREE.Mesh>();
  private fireTargetMeshes = new Map<number, THREE.Mesh>();
  private alliedStandRigs = new Map<number, StandRig>();

  private particlePool: PooledParticle[] = [];
  private ringPool: PooledParticle[] = [];
  private debrisPool: PooledParticle[] = [];
  private sharedMats = new Map<string, THREE.MeshBasicMaterial>();

  private snapshot: RpgSnapshot | null = null;
  private lastImpactId = 0;
  private isSoftwareGl = false;
  private disposed = false;
  private frameId = 0;
  private camZoomMode: 'high' | 'close' = 'high';
  private curSky = new THREE.Color('#070b1a');
  private curFog = new THREE.Color('#090d20');

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.curSky;
    this.scene.fog = new THREE.FogExp2(this.curFog.getHex(), 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, Math.max(0.5, w / Math.max(1, h)), 0.5, 220);
    this.camera.position.set(0, 21, 19);

    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f172a', 1.15);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#e0f2fe', 1.65);
    this.dirLight.position.set(16, 36, 18);
    this.scene.add(this.dirLight);

    this.heroLight = new THREE.PointLight('#fbbf24', 1.8, 18, 1.4);
    this.heroLight.position.set(0, 5, 8);
    this.scene.add(this.heroLight);

    this.buildRpgWorld();
    this.initPools();

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.startLoop();
  }

  public setZoomMode(mode: 'high' | 'close'): void {
    this.camZoomMode = mode;
  }

  private getSharedMat(colorHex: string, opacity = 0.92): THREE.MeshBasicMaterial {
    const key = `${colorHex}_${opacity.toFixed(2)}`;
    let mat = this.sharedMats.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      this.sharedMats.set(key, mat);
    }
    return mat;
  }

  private initPools(): void {
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(
        _sparkGeo,
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        life: 0,
        maxLife: 0.4,
        gravity: 9,
        expandRate: 0,
      });
    }

    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        _ringGeo,
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.rotation.x = -Math.PI * 0.5;
      m.visible = false;
      this.scene.add(m);
      this.ringPool.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        life: 0,
        maxLife: 0.45,
        gravity: 0,
        expandRate: 9.5,
      });
    }

    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(
        _debrisGeo,
        new THREE.MeshStandardMaterial({
          color: '#475569',
          roughness: 0.72,
          metalness: 0.2,
          emissive: '#ea580c',
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 1,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.debrisPool.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        life: 0,
        maxLife: 1.2,
        gravity: 22,
        expandRate: 0,
      });
    }
  }

  private buildRpgWorld(): void {
    const zoneSpecs: {
      minZ: number;
      maxZ: number;
      floorHex: string;
      gridHex: string;
      railHex: string;
      pillarHex: string;
    }[] = [
      {
        minZ: -38,
        maxZ: RPG_MAX_Z + 4,
        floorHex: '#0f172a',
        gridHex: '#1e3a8a',
        railHex: '#38bdf8',
        pillarHex: '#1e293b',
      },
      {
        minZ: -102,
        maxZ: -38,
        floorHex: '#251318',
        gridHex: '#78350f',
        railHex: '#f59e0b',
        pillarHex: '#451a1a',
      },
      {
        minZ: RPG_MIN_Z - 6,
        maxZ: -102,
        floorHex: '#1f0b09',
        gridHex: '#9a3412',
        railHex: '#ef4444',
        pillarHex: '#3b0d0c',
      },
    ];

    const width = RPG_HALF_X * 2 + 4;
    const laneStripeGeo = new THREE.BoxGeometry(0.18, 0.03, 4.2);
    const pillarGeo = new THREE.BoxGeometry(1.7, 5.2, 1.7);
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);

    zoneSpecs.forEach((zSpec, idx) => {
      const length = zSpec.maxZ - zSpec.minZ;
      const centerZ = (zSpec.minZ + zSpec.maxZ) * 0.5;

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length),
        new THREE.MeshStandardMaterial({
          color: zSpec.floorHex,
          roughness: 0.78,
          metalness: 0.18,
        }),
      );
      floor.rotation.x = -Math.PI * 0.5;
      floor.position.set(0, 0, centerZ);
      this.scene.add(floor);

      // Subtle glowing center combat path markings
      const railMat = new THREE.MeshBasicMaterial({ color: zSpec.railHex, transparent: true, opacity: 0.45 });
      const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, length), railMat);
      leftRail.position.set(-RPG_HALF_X - 0.15, 0.11, centerZ);
      this.scene.add(leftRail);

      const rightRail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, length), railMat);
      rightRail.position.set(RPG_HALF_X + 0.15, 0.11, centerZ);
      this.scene.add(rightRail);

      const stripeMat = new THREE.MeshBasicMaterial({ color: zSpec.gridHex, transparent: true, opacity: 0.55 });
      for (let sz = zSpec.maxZ - 4; sz > zSpec.minZ + 3; sz -= 7.5) {
        const stripe = new THREE.Mesh(laneStripeGeo, stripeMat);
        stripe.position.set(0, 0.02, sz);
        this.scene.add(stripe);
      }

      // Flanking pillars / lanterns outside playable corridor
      const pMat = new THREE.MeshStandardMaterial({ color: zSpec.pillarHex, roughness: 0.65, metalness: 0.3 });
      const cMat = new THREE.MeshBasicMaterial({ color: zSpec.railHex });
      for (let pz = zSpec.maxZ - 6; pz > zSpec.minZ + 4; pz -= 14) {
        [-1, 1].forEach((side) => {
          const px = side * (RPG_HALF_X + 1.8);
          const pillar = new THREE.Mesh(pillarGeo, pMat);
          pillar.position.set(px, 2.6, pz);
          this.scene.add(pillar);

          const orb = new THREE.Mesh(crystalGeo, cMat);
          orb.position.set(px, 5.9, pz);
          this.scene.add(orb);
        });
      }

      // End altar rune in Zone 3
      if (idx === 2) {
        const sigil = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 5.2, 32),
          new THREE.MeshBasicMaterial({ color: '#f97316', side: THREE.DoubleSide, transparent: true, opacity: 0.6 }),
        );
        sigil.rotation.x = -Math.PI * 0.5;
        sigil.position.set(0, 0.04, RPG_MIN_Z + 10);
        this.scene.add(sigil);
      }
    });
  }

  private ensureHeroVisual(hero: RpgHeroEntity): HeroVisual {
    if (this.heroVis) return this.heroVis;
    const sp = SPIRITS[hero.spiritId];
    const skin = sp.skins.find((s) => s.id === hero.skinId) || sp.skins[0];
    const rig = buildArticulatedFighterRig(skin.fighterPrimary, skin.fighterTrim, 'blue', hero.spiritId, {
      spiritId: hero.spiritId,
      powerScale: 1 + (hero.spiritLevel - 1) * 0.04,
    });
    const stand = buildArticulatedStandRig(hero.spiritId, skin.standPrimary, skin.standEmissive, hero.spiritLevel);
    const shadow = new THREE.Mesh(_shadowGeo, this.getSharedMat('#000000', 0.45));
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.03;

    const auraRing = new THREE.Mesh(_auraGeo, this.getSharedMat(skin.auraHex, 0.65));
    auraRing.rotation.x = -Math.PI * 0.5;
    auraRing.position.y = 0.04;

    this.scene.add(rig.group);
    this.scene.add(stand.group);
    this.scene.add(shadow);
    this.scene.add(auraRing);

    this.heroVis = { rig, stand, shadow, auraRing, walkPhase: 0 };
    return this.heroVis;
  }

  private ensureEnemyVisual(e: RpgEnemyEntity): EnemyVisual {
    let ev = this.enemyVisuals.get(e.id);
    if (ev) return ev;

    const isBossLike = e.kind === 'boss' || e.kind === 'miniboss';
    const sp = SPIRITS[e.spiritId];
    const skin = sp.skins.find((s) => s.id === e.skinId) || sp.skins[0];
    const rig = buildArticulatedFighterRig(skin.fighterPrimary, skin.fighterTrim, 'red', e.spiritId, {
      spiritId: e.spiritId,
      isChallenger: isBossLike,
      powerScale: e.scale,
    });
    rig.group.scale.setScalar(e.scale);

    const stand = isBossLike
      ? buildArticulatedStandRig(e.spiritId, skin.standPrimary, skin.standEmissive, e.spiritLevel)
      : null;
    if (stand) {
      stand.group.scale.setScalar(e.kind === 'boss' ? 1.28 : 1.12);
      this.scene.add(stand.group);
    }

    const bossRing = isBossLike
      ? new THREE.Mesh(
          _auraGeo,
          new THREE.MeshBasicMaterial({
            color: e.kind === 'boss' ? '#f97316' : '#c084fc',
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        )
      : null;
    if (bossRing) {
      bossRing.rotation.x = -Math.PI * 0.5;
      bossRing.scale.setScalar(e.kind === 'boss' ? 1.9 : 1.55);
      this.scene.add(bossRing);
    }

    const shadow = new THREE.Mesh(_shadowGeo, this.getSharedMat('#000000', 0.4));
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.scale.setScalar(e.scale);
    shadow.position.y = 0.03;

    const hpBg = new THREE.Mesh(_hpBgGeo, new THREE.MeshBasicMaterial({ color: '#09090b', side: THREE.DoubleSide }));
    const hpFill = new THREE.Mesh(
      _hpFillGeo,
      new THREE.MeshBasicMaterial({
        color: e.kind === 'boss' ? '#f59e0b' : e.kind === 'miniboss' ? '#c084fc' : '#ef4444',
        side: THREE.DoubleSide,
      }),
    );
    hpBg.position.set(0, 2.55 * e.scale, 0);
    hpFill.position.set(0, 2.55 * e.scale, 0.02);

    this.scene.add(rig.group);
    this.scene.add(shadow);
    this.scene.add(hpBg);
    this.scene.add(hpFill);

    ev = { id: e.id, rig, stand, bossRing, shadow, hpBg, hpFill, walkPhase: Math.random() * 6.28 };
    this.enemyVisuals.set(e.id, ev);
    return ev;
  }

  private ensureWallVisual(wallId: number, z: number, nextArenaId: ArenaStageId): WallVisual {
    let wv = this.wallVisuals.get(wallId);
    if (wv) return wv;

    const group = new THREE.Group();
    group.position.set(0, 0, z);

    const blocks: THREE.Mesh[] = [];
    const runeMeshes: THREE.Mesh[] = [];
    const accentColor = nextArenaId === 'kuil_purba' ? '#f59e0b' : '#ef4444';

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.62,
      metalness: 0.35,
      emissive: accentColor,
      emissiveIntensity: 0.14,
    });
    const runeMat = new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.88 });

    const segCount = 8;
    const totalW = RPG_HALF_X * 2 + 1;
    const segW = totalW / segCount;
    const blockGeo = new THREE.BoxGeometry(segW - 0.18, 4.4, 1.85);
    const runeGeo = new THREE.BoxGeometry(segW * 0.55, 1.6, 2.02);

    for (let i = 0; i < segCount; i++) {
      const bx = -totalW * 0.5 + segW * (i + 0.5);
      const block = new THREE.Mesh(blockGeo, stoneMat.clone());
      block.position.set(bx, 2.2, 0);
      group.add(block);
      blocks.push(block);

      const rune = new THREE.Mesh(runeGeo, runeMat.clone());
      rune.position.set(bx, 2.25, 0);
      group.add(rune);
      runeMeshes.push(rune);
    }

    const coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.92 }),
    );
    coreMesh.position.set(0, 5.2, 0);
    group.add(coreMesh);

    const hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 0.52),
      new THREE.MeshBasicMaterial({ color: '#09090b', side: THREE.DoubleSide }),
    );
    hpBarBg.position.set(0, 6.65, 0.4);
    hpBarBg.rotation.x = -Math.PI * 0.25;
    group.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(11.0, 0.34),
      new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide }),
    );
    hpBarFill.position.set(0, 6.65, 0.45);
    hpBarFill.rotation.x = -Math.PI * 0.25;
    group.add(hpBarFill);

    this.scene.add(group);
    wv = { id: wallId, group, coreMesh, runeMeshes, blocks, hpBarFill, lastBroken: false };
    this.wallVisuals.set(wallId, wv);
    return wv;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: string, count: number, speed: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.mesh.visible) continue;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.8);
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.8);
      p.vx = Math.cos(ang) * spd;
      p.vy = 2.5 + Math.random() * speed * 0.85;
      p.vz = Math.sin(ang) * spd;
      p.rotX = (Math.random() - 0.5) * 10;
      p.rotY = (Math.random() - 0.5) * 10;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.24;
      p.gravity = 12;
      spawned++;
    }
  }

  private spawnRing(x: number, y: number, z: number, colorHex: string, expandRate = 10): void {
    for (let i = 0; i < this.ringPool.length; i++) {
      const r = this.ringPool[i];
      if (r.mesh.visible) continue;
      r.mesh.visible = true;
      r.mesh.position.set(x, y, z);
      r.mesh.scale.setScalar(0.5);
      (r.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
      r.life = 0;
      r.maxLife = 0.42;
      r.expandRate = expandRate;
      return;
    }
  }

  private spawnWallDebris(z: number, count = 32): void {
    let spawned = 0;
    for (let i = 0; i < this.debrisPool.length && spawned < count; i++) {
      const d = this.debrisPool[i];
      if (d.mesh.visible) continue;
      d.mesh.visible = true;
      d.mesh.position.set((Math.random() - 0.5) * 18, 0.8 + Math.random() * 3.2, z);
      d.mesh.scale.setScalar(0.75 + Math.random() * 1.15);
      d.vx = (Math.random() - 0.5) * 16;
      d.vy = 6 + Math.random() * 12;
      d.vz = -8 - Math.random() * 14;
      d.rotX = (Math.random() - 0.5) * 12;
      d.rotY = (Math.random() - 0.5) * 12;
      d.life = 0;
      d.maxLife = 0.9 + Math.random() * 0.4;
      d.gravity = 22;
      spawned++;
    }
  }

  public updateSnapshot(snap: RpgSnapshot): void {
    this.snapshot = snap;
    for (let i = 0; i < snap.impacts.length; i++) {
      const imp = snap.impacts[i];
      if (imp.id <= this.lastImpactId) continue;
      this.lastImpactId = imp.id;
      if (imp.kind === 'wall_break') {
        this.spawnWallDebris(imp.z, 40);
        this.spawnRing(imp.x, 0.45, imp.z, '#fb923c', 22);
        this.spawnRing(imp.x, 1.35, imp.z, '#fef08a', 15);
        this.spawnBurst(imp.x, imp.y, imp.z, '#fde047', 24, 15);
      } else if (imp.kind === 'rage') {
        this.spawnRing(imp.x, 0.4, imp.z, imp.color, 20);
        this.spawnBurst(imp.x, imp.y, imp.z, imp.color, 18, 14);
      } else if (imp.kind === 'special' || imp.kind === 'air_launch') {
        this.spawnRing(imp.x, 0.3, imp.z, imp.color, 10);
        this.spawnBurst(imp.x, imp.y, imp.z, imp.color, 8, 7.5);
      } else {
        this.spawnBurst(imp.x, imp.y, imp.z, imp.color, 5, 5.5);
      }
    }
  }

  private animateFighterRig(
    rig: FighterRig,
    action: string,
    actionTime: number,
    actionDuration: number,
    vx: number,
    vz: number,
    dt: number,
    walkPhase: number,
  ): number {
    const moving = Math.hypot(vx, vz) > 0.65;
    const nextPhase = moving ? walkPhase + dt * 11.5 : walkPhase + dt * 2.5;
    const p = actionDuration > 0 ? Math.min(1, actionTime / actionDuration) : 0;

    let lArmX = -0.55;
    let rArmX = -0.65;
    let lLegX = 0;
    let rLegX = 0;
    let torsoPitch = 0.08;
    let torsoYaw = 0;

    if (action === 'walk' || action === 'dash') {
      const amp = action === 'dash' ? 0.95 : 0.65;
      lLegX = Math.sin(nextPhase) * amp;
      rLegX = -Math.sin(nextPhase) * amp;
      lArmX = -0.45 - Math.sin(nextPhase) * amp * 0.7;
      rArmX = -0.45 + Math.sin(nextPhase) * amp * 0.7;
      torsoPitch = action === 'dash' ? 0.42 : 0.14;
    } else if (action === 'punch') {
      const snap = Math.sin(p * Math.PI);
      rArmX = -1.65 * snap - 0.35;
      lArmX = -0.95;
      torsoYaw = 0.52 * snap;
      torsoPitch = 0.22 * snap;
    } else if (action === 'kick') {
      const snap = Math.sin(p * Math.PI);
      rLegX = -1.55 * snap;
      lLegX = 0.28 * snap;
      torsoPitch = -0.22 * snap;
      torsoYaw = -0.48 * snap;
    } else if (action === 'air_combo') {
      const spin = Math.sin(p * Math.PI);
      rArmX = -1.85 * spin;
      lArmX = -1.55 * spin;
      lLegX = -0.65;
      rLegX = 0.55;
      torsoPitch = 0.28;
    } else if (action === 'special_unleash' || action === 'rage_art' || action === 'team_combo') {
      lArmX = -1.75;
      rArmX = -1.75;
      torsoPitch = -0.18;
    } else if (action === 'hitstun') {
      torsoPitch = -0.42;
      lArmX = 0.35;
      rArmX = 0.35;
    } else if (action === 'ko') {
      torsoPitch = -1.35;
    } else {
      const idleBob = Math.sin(nextPhase);
      lArmX = -0.62 + idleBob * 0.08;
      rArmX = -0.72 - idleBob * 0.08;
    }

    if (rig.torsoPivot) rig.torsoPivot.rotation.set(torsoPitch, torsoYaw, 0);
    rig.armPivotL.rotation.set(lArmX, 0, 0.18);
    rig.armPivotR.rotation.set(rArmX, 0, -0.18);
    rig.legPivotL.rotation.set(lLegX, 0, 0.06);
    rig.legPivotR.rotation.set(rLegX, 0, -0.06);

    return nextPhase;
  }

  private afterDraw(fn: () => void): void {
    this.frameId = window.setTimeout(fn, 24);
  }

  private startLoop(): void {
    let lastTs = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const snap = this.snapshot;
      if (snap) {
        // 1. Zone sky/fog smooth transition
        const pal = ZONE_PALETTES[snap.arenaId] || ZONE_PALETTES.bandar_malam;
        this.curSky.lerp(pal.sky, Math.min(1, dt * 2.5));
        this.curFog.lerp(pal.fog, Math.min(1, dt * 2.5));
        (this.scene.fog as THREE.FogExp2).color.copy(this.curFog);
        this.dirLight.color.lerp(pal.dirColor, Math.min(1, dt * 2.5));

        // 2. Hero + Guardian Spirit (anchored cleanly behind hero & rising in air together!)
        const h = snap.hero;
        const hv = this.ensureHeroVisual(h);
        hv.rig.group.position.set(h.x, h.y, h.z);
        hv.rig.group.rotation.y = Math.PI - h.yaw;
        hv.walkPhase = this.animateFighterRig(
          hv.rig,
          h.action,
          h.actionTime,
          h.actionDuration,
          h.vx,
          h.vz,
          dt,
          hv.walkPhase,
        );
        hv.shadow.position.set(h.x, 0.03, h.z);
        hv.shadow.scale.setScalar(Math.max(0.45, 1 - h.y * 0.14));
        hv.auraRing.position.set(h.x, 0.04, h.z);
        hv.auraRing.rotation.z += dt * 1.8;
        hv.auraRing.visible = h.heat >= 85 || h.standActive;

        // Guardian Spirit synced behind hero + same altitude
        hv.stand.group.visible = h.standScale > 0.05;
        if (hv.stand.group.visible) {
          hv.stand.group.position.set(h.x + h.standOffsetX, h.y + 0.08, h.z + h.standOffsetZ);
          hv.stand.group.rotation.y = Math.PI - h.yaw;
          const sc = h.standScale * (h.action === 'rage_art' ? 1.24 : 0.96);
          hv.stand.group.scale.setScalar(sc);
          const prog = h.actionDuration > 0 ? Math.min(1, h.actionTime / h.actionDuration) : 0;
          animateStandRig(hv.stand, {
            elapsed: snap.time,
            dt,
            skillSlot: h.action === 'rage_art' ? 3 : h.pendingSkillSlot || 1,
            skillKind: h.activeStandSkillKind || 'rush',
            actionHint:
              h.action === 'rage_art'
                ? 'rage'
                : h.action === 'team_combo'
                  ? 'team_combo'
                  : h.action === 'special_ready'
                    ? 'ready'
                    : h.action === 'special_unleash' || h.action === 'air_combo'
                      ? 'attack'
                      : 'idle',
            spiritId: h.spiritId,
            actionProgress: prog,
            attackVariant: h.punchComboStep,
            isAirborne: !h.grounded,
          });
        }

        this.heroLight.position.set(h.x, h.y + 5.2, h.z + 1.5);

        // 3. Enemies
        const activeEnemyIds = new Set<number>();
        for (let i = 0; i < snap.enemies.length; i++) {
          const e = snap.enemies[i];
          activeEnemyIds.add(e.id);
          const ev = this.ensureEnemyVisual(e);
          ev.rig.group.position.set(e.x, e.y, e.z);
          ev.rig.group.rotation.y = Math.PI - e.yaw;
          ev.walkPhase = this.animateFighterRig(
            ev.rig,
            e.action,
            e.actionTime,
            e.actionDuration,
            e.vx,
            e.vz,
            dt,
            ev.walkPhase,
          );
          ev.shadow.position.set(e.x, 0.03, e.z);
          ev.shadow.scale.setScalar(e.scale * Math.max(0.4, 1 - e.y * 0.14));

          const hpRatio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
          ev.hpBg.position.set(e.x, e.y + 2.55 * e.scale, e.z);
          ev.hpBg.quaternion.copy(this.camera.quaternion);
          ev.hpFill.position.set(e.x - (1 - hpRatio) * 0.72 * e.scale, e.y + 2.55 * e.scale, e.z + 0.03);
          ev.hpFill.quaternion.copy(this.camera.quaternion);
          ev.hpFill.scale.set(Math.max(0.01, hpRatio) * e.scale, e.scale, 1);
          ev.hpBg.visible = !e.dead;
          ev.hpFill.visible = !e.dead;

          if (ev.bossRing) {
            ev.bossRing.visible = !e.dead;
            if (ev.bossRing.visible) {
              ev.bossRing.position.set(e.x, 0.06, e.z);
              ev.bossRing.rotation.z -= dt * (e.action === 'special_ready' || e.isEntering ? 6.8 : 2.2);
              const isFieryBoss =
                e.miniBossArchetype === 'inferno_valkyrie' ||
                e.miniBossArchetype === 'lava_titan' ||
                e.miniBossArchetype === 'final_king';
              const pulse =
                e.action === 'special_ready' || e.isEntering
                  ? 2.45 + Math.sin(snap.time * 24) * 0.42
                  : e.kind === 'boss'
                    ? 1.95
                    : 1.6;
              ev.bossRing.scale.setScalar(pulse);
              (ev.bossRing.material as THREE.MeshBasicMaterial).color.set(
                e.action === 'special_ready' || e.pendingSpecialKind === 'fire_aoe'
                  ? '#ef4444'
                  : isFieryBoss || e.kind === 'boss'
                    ? '#f97316'
                    : '#c084fc',
              );
            }
          }

          // Fiery AoE Telegraph Ring on ground before boss meteor fire detonation
          if (!e.dead && e.pendingSpecialKind === 'fire_aoe' && e.action === 'special_ready' && e.targetFirePos) {
            let tMesh = this.fireTargetMeshes.get(e.id);
            if (!tMesh) {
              const mat = new THREE.MeshBasicMaterial({
                color: '#ff4500',
                transparent: true,
                opacity: 0.78,
                side: THREE.DoubleSide,
                depthWrite: false,
              });
              tMesh = new THREE.Mesh(_fireTargetGeo, mat);
              tMesh.rotation.x = -Math.PI / 2;
              this.scene.add(tMesh);
              this.fireTargetMeshes.set(e.id, tMesh);
            }
            const tRadius = e.kind === 'boss' ? 4.8 : 3.9;
            const pulse = 0.88 + Math.sin(snap.time * 26) * 0.14;
            tMesh.visible = true;
            tMesh.position.set(e.targetFirePos.x, 0.08, e.targetFirePos.z);
            tMesh.scale.setScalar(tRadius * pulse);
            tMesh.rotation.z += dt * 4.2;
            (tMesh.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.abs(Math.sin(snap.time * 22)) * 0.35;
          } else {
            const oldT = this.fireTargetMeshes.get(e.id);
            if (oldT) oldT.visible = false;
          }

          if (ev.stand) {
            ev.stand.group.visible = !e.dead && e.standActive;
            if (ev.stand.group.visible) {
              ev.stand.group.position.set(e.x + e.standOffsetX, e.y + 0.1, e.z + e.standOffsetZ);
              ev.stand.group.rotation.y = Math.PI - e.yaw;
              animateStandRig(ev.stand, {
                elapsed: snap.time + e.id,
                dt,
                skillSlot: e.action === 'special_unleash' ? 3 : 2,
                skillKind: e.activeStandSkillKind || 'aoe_burst',
                actionHint:
                  e.action === 'special_ready'
                    ? 'ready'
                    : e.action === 'special_unleash' || e.action === 'kick'
                      ? 'attack'
                      : 'idle',
                spiritId: e.spiritId,
                isAirborne: !e.grounded,
              });
            }
          }
        }
        this.enemyVisuals.forEach((ev, id) => {
          if (!activeEnemyIds.has(id)) {
            this.scene.remove(ev.rig.group);
            disposeObjectSubtree(ev.rig.group);
            if (ev.stand) {
              this.scene.remove(ev.stand.group);
              disposeObjectSubtree(ev.stand.group);
            }
            if (ev.bossRing) {
              this.scene.remove(ev.bossRing);
              (ev.bossRing.material as THREE.Material).dispose();
            }
            this.scene.remove(ev.shadow);
            this.scene.remove(ev.hpBg);
            this.scene.remove(ev.hpFill);
            (ev.hpBg.material as THREE.Material).dispose();
            (ev.hpFill.material as THREE.Material).dispose();
            const oldT = this.fireTargetMeshes.get(id);
            if (oldT) {
              this.scene.remove(oldT);
              (oldT.material as THREE.Material).dispose();
              this.fireTargetMeshes.delete(id);
            }
            this.enemyVisuals.delete(id);
          }
        });

        // 4. Allied 5-Spirit Stands
        const activeAllyIds = new Set<number>();
        for (let i = 0; i < snap.alliedStands.length; i++) {
          const al = snap.alliedStands[i];
          activeAllyIds.add(al.id);
          let sr = this.alliedStandRigs.get(al.id);
          if (!sr) {
            const sp = SPIRITS[al.spiritId];
            sr = buildArticulatedStandRig(al.spiritId, sp.skins[0].standPrimary, sp.skins[0].standEmissive, 8);
            this.scene.add(sr.group);
            this.alliedStandRigs.set(al.id, sr);
          }
          sr.group.position.set(al.x, al.y, al.z);
          sr.group.rotation.y = Math.PI - al.yaw;
          sr.group.scale.setScalar(1.05);
          animateStandRig(sr, {
            elapsed: snap.time * 1.4,
            dt,
            skillSlot: 3,
            skillKind: al.actionKind,
            actionHint: 'team_combo',
            spiritId: al.spiritId,
            actionProgress: Math.min(1, al.life / Math.max(0.1, al.maxLife)),
          });
        }
        this.alliedStandRigs.forEach((sr, id) => {
          if (!activeAllyIds.has(id)) {
            this.scene.remove(sr.group);
            disposeObjectSubtree(sr.group);
            this.alliedStandRigs.delete(id);
          }
        });

        // 5. Destructible Barrier Walls
        for (let i = 0; i < snap.walls.length; i++) {
          const w = snap.walls[i];
          const wv = this.ensureWallVisual(w.id, w.z, w.nextArenaId);
          wv.group.visible = !w.broken;
          if (!w.broken) {
            const hpPct = Math.max(0.01, w.hp / Math.max(1, w.maxHp));
            wv.hpBarFill.scale.set(hpPct, 1, 1);
            wv.hpBarFill.position.x = -(1 - hpPct) * 5.5;
            wv.coreMesh.rotation.y += dt * (w.vulnerable ? 3.8 : 1.4);
            wv.coreMesh.scale.setScalar(w.vulnerable ? 1.15 + Math.sin(snap.time * 8) * 0.14 : 0.9);
            const runeCol = w.hitFlash > 0 ? '#ffffff' : w.vulnerable ? '#34d399' : w.nextArenaId === 'kuil_purba' ? '#f59e0b' : '#ef4444';
            for (let r = 0; r < wv.runeMeshes.length; r++) {
              (wv.runeMeshes[r].material as THREE.MeshBasicMaterial).color.set(runeCol);
            }
          }
          wv.lastBroken = w.broken;
        }

        // 6. Projectiles & Orbs
        const activeProjIds = new Set<number>();
        for (let i = 0; i < snap.projectiles.length; i++) {
          const p = snap.projectiles[i];
          activeProjIds.add(p.id);
          let mesh = this.projMeshes.get(p.id);
          if (!mesh) {
            mesh = new THREE.Mesh(_projGeo, this.getSharedMat(p.color, 0.95));
            this.scene.add(mesh);
            this.projMeshes.set(p.id, mesh);
          }
          mesh.position.set(p.x, p.y, p.z);
          mesh.rotation.y += dt * 10;
          mesh.scale.setScalar(p.radius * 1.1);
        }
        this.projMeshes.forEach((m, id) => {
          if (!activeProjIds.has(id)) {
            this.scene.remove(m);
            this.projMeshes.delete(id);
          }
        });

        const activeOrbIds = new Set<number>();
        for (let i = 0; i < snap.orbs.length; i++) {
          const o = snap.orbs[i];
          activeOrbIds.add(o.id);
          let mesh = this.orbMeshes.get(o.id);
          if (!mesh) {
            const col = o.kind === 'heal' ? '#34d399' : o.kind === 'heat' ? '#fbbf24' : '#38bdf8';
            mesh = new THREE.Mesh(_orbGeo, this.getSharedMat(col, 0.92));
            this.scene.add(mesh);
            this.orbMeshes.set(o.id, mesh);
          }
          mesh.position.set(o.x, o.y + Math.sin(snap.time * 5 + o.id) * 0.14, o.z);
          mesh.rotation.y += dt * 3.5;
        }
        this.orbMeshes.forEach((m, id) => {
          if (!activeOrbIds.has(id)) {
            this.scene.remove(m);
            this.orbMeshes.delete(id);
          }
        });

        // 6b. Persistent Fiery AoE Hazard Zones
        const activeFireIds = new Set<number>();
        const fireZones = snap.fireZones || [];
        for (let i = 0; i < fireZones.length; i++) {
          const fz = fireZones[i];
          activeFireIds.add(fz.id);
          let fMesh = this.fireZoneMeshes.get(fz.id);
          if (!fMesh) {
            const mat = new THREE.MeshBasicMaterial({
              color: '#ff5500',
              transparent: true,
              opacity: 0.48,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            fMesh = new THREE.Mesh(_fireZoneGeo, mat);
            fMesh.rotation.x = -Math.PI / 2;
            this.scene.add(fMesh);
            this.fireZoneMeshes.set(fz.id, fMesh);
          }
          const lifeRatio = Math.max(0, Math.min(1, fz.timer / Math.max(0.1, fz.maxTimer)));
          const flicker = 0.96 + Math.sin(snap.time * 18 + fz.id) * 0.05;
          fMesh.position.set(fz.x, 0.06, fz.z);
          fMesh.scale.setScalar(fz.radius * flicker);
          const fMat = fMesh.material as THREE.MeshBasicMaterial;
          fMat.opacity = Math.min(0.56, lifeRatio * 0.72) * (0.85 + Math.sin(snap.time * 24 + fz.id) * 0.15);
          fMat.color.set(Math.sin(snap.time * 16 + fz.id) > 0 ? '#fb923c' : '#ef4444');
          if (Math.random() < 0.35) {
            const ang = Math.random() * Math.PI * 2;
            const r = Math.random() * fz.radius * 0.85;
            this.spawnBurst(
              fz.x + Math.cos(ang) * r,
              0.2,
              fz.z + Math.sin(ang) * r,
              Math.random() > 0.4 ? '#fb923c' : '#fde047',
              1,
              2.6,
            );
          }
        }
        this.fireZoneMeshes.forEach((m, id) => {
          if (!activeFireIds.has(id)) {
            this.scene.remove(m);
            (m.material as THREE.Material).dispose();
            this.fireZoneMeshes.delete(id);
          }
        });

        // 7. Top-Down Overhead Camera Tracking (kamera menghadap dari atas + dramatic dip during wall break, Rage Slow-Mo & Boss Entrance!)
        const wallTransProg = snap.wallTransition
          ? Math.sin(Math.min(1, snap.wallTransition.timer / Math.max(0.1, snap.wallTransition.duration)) * Math.PI)
          : 0;
        const slowMoBoost = snap.slowMoScale < 0.72 ? Math.min(1, (0.85 - snap.slowMoScale) * 1.45) : 0;
        const entFx = snap.bossEntranceFx;
        const entBoss = entFx ? snap.enemies.find((en) => en.id === entFx.enemyId && !en.dead) : null;
        const entWeight = entFx && entBoss ? Math.sin(Math.min(1, entFx.timer / Math.max(0.1, entFx.duration)) * Math.PI) : 0;

        const baseY = this.camZoomMode === 'close' ? 15.2 : 21.8;
        const baseZOff = this.camZoomMode === 'close' ? 9.4 : 12.6;
        const camY = Math.max(8.2, baseY - wallTransProg * 6.5 - slowMoBoost * 8.6 - entWeight * 8.2);
        const camZOff = Math.max(5.8, baseZOff - wallTransProg * 2.2 - slowMoBoost * 4.4 - entWeight * 3.8);
        const slowMoOrbitX = slowMoBoost > 0 ? Math.sin(snap.time * 4.5) * 3.2 * slowMoBoost : 0;
        const shakeX = snap.shakeTimer > 0 ? (Math.random() - 0.5) * snap.shakeIntensity * 1.15 : 0;
        const shakeZ = snap.shakeTimer > 0 ? (Math.random() - 0.5) * snap.shakeIntensity * 1.15 : 0;

        const focusX = entBoss ? h.x * (1 - entWeight * 0.72) + entBoss.x * (entWeight * 0.72) : h.x;
        const focusY = entBoss ? h.y * (1 - entWeight * 0.72) + entBoss.y * (entWeight * 0.72) : h.y;
        const focusZ = entBoss ? h.z * (1 - entWeight * 0.72) + entBoss.z * (entWeight * 0.72) : h.z;

        _camPos.set(focusX * 0.74 + slowMoOrbitX + shakeX, camY + focusY * 0.35, focusZ + camZOff + shakeZ);
        _camTarget.set(
          focusX * (slowMoBoost > 0 || entWeight > 0.1 ? 0.94 : 0.8),
          0.75 + focusY * 0.55 + slowMoBoost * 0.45,
          focusZ - 2.6 + slowMoBoost * 1.6 - wallTransProg * 3.5 + entWeight * 1.8,
        );
        this.camera.position.lerp(
          _camPos,
          Math.min(1, dt * (wallTransProg > 0 || slowMoBoost > 0 || entWeight > 0 ? 12.5 : 8.5)),
        );
        this.camera.lookAt(_camTarget);
      }

      // 8. Animate VFX Pools
      for (let i = 0; i < this.particlePool.length; i++) {
        const p = this.particlePool[i];
        if (!p.mesh.visible) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
          continue;
        }
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rotX * dt;
        p.mesh.rotation.y += p.rotY * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p.life / p.maxLife) * 0.92;
      }

      for (let i = 0; i < this.ringPool.length; i++) {
        const r = this.ringPool[i];
        if (!r.mesh.visible) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.mesh.visible = false;
          continue;
        }
        const tNorm = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.6 + r.life * r.expandRate);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - tNorm) * 0.88;
      }

      for (let i = 0; i < this.debrisPool.length; i++) {
        const d = this.debrisPool[i];
        if (!d.mesh.visible) continue;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.mesh.visible = false;
          continue;
        }
        d.vy -= d.gravity * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y = Math.max(0.2, d.mesh.position.y + d.vy * dt);
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.rotX * dt;
        d.mesh.rotation.y += d.rotY * dt;
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = 1 - d.life / d.maxLife;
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
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedMats.clear();
    this.enemyVisuals.clear();
    this.wallVisuals.clear();
    this.projMeshes.clear();
    this.orbMeshes.clear();
    this.fireZoneMeshes.clear();
    this.fireTargetMeshes.clear();
    this.alliedStandRigs.clear();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
