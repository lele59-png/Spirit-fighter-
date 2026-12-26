import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPIRITS } from '../data/spirits.ts';
import {
  HeroSimState,
  JungleCampState,
  MinionSimState,
  SkillEffectEvent,
  TowerSimState,
  WorldMatchSnapshot,
} from '../types/game.ts';
import { BLUE_BASE, MAP_HALF, RED_BASE } from './mobaSim.ts';
import {
  animateFighterRig,
  animateStandRig,
  buildArticulatedFighterRig,
  buildArticulatedStandRig,
  FighterRig,
  StandRig,
} from './spiritModelBuilder.ts';

interface HeroVisual {
  root: THREE.Group;
  fighterRig: FighterRig;
  standRig: StandRig;
  teamRing: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  shieldRing: THREE.Mesh;
  recallRing: THREE.Mesh;
  prevX: number;
  prevZ: number;
  prevHp: number;
  walkPhase: number;
  prevAttackCd: number;
  attackAnimTimer: number;
  dustTimer: number;
  standEmberTimer: number;
  wasStandVisible: boolean;
  spiritLevel: number;
}

interface TowerVisual {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

interface MinionVisual {
  group: THREE.Group;
  body: THREE.Mesh;
  hpFill: THREE.Mesh;
  phaseOffset: number;
}

interface CampVisual {
  group: THREE.Group;
  hpFill: THREE.Mesh;
}

interface EffectVisual {
  group: THREE.Group;
  kind: SkillEffectEvent['kind'];
}

interface DustParticle {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  spin: number;
  grow: number;
}

const _sparkGeo = new THREE.OctahedronGeometry(0.24, 0);
const _shardGeo = new THREE.ConeGeometry(0.18, 0.72, 4);
const _emberGeo = new THREE.SphereGeometry(0.18, 6, 5);

const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHit = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createMobaTerrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f0a0c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(69, 10, 10, 0.38)' : i % 2 === 0 ? 'rgba(24, 16, 19, 0.5)' : 'rgba(9, 6, 8, 0.5)';
    ctx.beginPath();
    ctx.arc(px, py, 14 + (i % 24), 0, Math.PI * 2);
    ctx.fill();
  }

  const w2c = (v: number) => ((v + 80) / 160) * size;

  // Molten crimson-black blood river cutting through the arena
  ctx.save();
  ctx.strokeStyle = '#3b070c';
  ctx.lineWidth = 74;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w2c(-78), w2c(-78));
  ctx.lineTo(w2c(78), w2c(78));
  ctx.stroke();

  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 42;
  ctx.beginPath();
  ctx.moveTo(w2c(-78), w2c(-78));
  ctx.lineTo(w2c(78), w2c(78));
  ctx.stroke();

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(w2c(-78), w2c(-78));
  ctx.lineTo(w2c(78), w2c(78));
  ctx.stroke();
  ctx.restore();

  const drawLanePath = (pts: [number, number][]) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1c1215';
    ctx.lineWidth = 66;
    ctx.beginPath();
    pts.forEach(([x, z], idx) => (idx === 0 ? ctx.moveTo(w2c(x), w2c(z)) : ctx.lineTo(w2c(x), w2c(z))));
    ctx.stroke();

    ctx.strokeStyle = '#291a1e';
    ctx.lineWidth = 48;
    ctx.beginPath();
    pts.forEach(([x, z], idx) => (idx === 0 ? ctx.moveTo(w2c(x), w2c(z)) : ctx.lineTo(w2c(x), w2c(z))));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220, 38, 38, 0.42)';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    pts.forEach(([x, z], idx) => (idx === 0 ? ctx.moveTo(w2c(x), w2c(z)) : ctx.lineTo(w2c(x), w2c(z))));
    ctx.stroke();
    ctx.restore();
  };

  drawLanePath([
    [-64, 64],
    [-64, -64],
    [64, -64],
  ]);
  drawLanePath([
    [-64, 64],
    [64, -64],
  ]);
  drawLanePath([
    [-64, 64],
    [64, 64],
    [64, -64],
  ]);

  const drawBasePlaza = (x: number, z: number, color: string, ring: string) => {
    const cx = w2c(x);
    const cz = w2c(z);
    ctx.fillStyle = '#202938';
    ctx.beginPath();
    ctx.arc(cx, cz, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ring;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cz, 56, 0, Math.PI * 2);
    ctx.fill();
  };

  drawBasePlaza(BLUE_BASE.x, BLUE_BASE.z, 'rgba(37, 99, 235, 0.35)', '#38bdf8');
  drawBasePlaza(RED_BASE.x, RED_BASE.z, 'rgba(220, 38, 38, 0.35)', '#ef4444');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class MobaThreeRenderer {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  private heroVisuals = new Map<string, HeroVisual>();
  private towerVisuals = new Map<string, TowerVisual>();
  private minionVisuals = new Map<string, MinionVisual>();
  private campVisuals = new Map<string, CampVisual>();
  private effectVisuals = new Map<string, EffectVisual>();
  private dustParticles: DustParticle[] = [];

  private latestSnapshot: WorldMatchSnapshot | null = null;
  private cameraTargetPos = new THREE.Vector3(BLUE_BASE.x, 0, BLUE_BASE.z);
  private cameraPanOffset = new THREE.Vector3(0, 0, 0);
  private shakeIntensity = 0;

  private raycaster = new THREE.Raycaster();
  private moveMarker: THREE.Mesh;
  private moveMarkerTimer = 0;

  public onGroundMoveClick?: (x: number, z: number) => void;
  public onStandTriggered?: (hero: HeroSimState) => void;
  public onNearbyStandCry?: (hero: HeroSimState, intensity: number, isEnemy: boolean) => void;
  public onCriticalHit?: (hero: HeroSimState) => void;
  public onSkillExplosion?: (fx: SkillEffectEvent, intensity: number) => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a0406');
    this.scene.fog = new THREE.FogExp2('#0a0406', 0.0068);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 280);
    this.camera.position.set(BLUE_BASE.x, 33, BLUE_BASE.z + 27);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.setupLighting();
    this.setupArenaEnvironment();

    this.moveMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.8, 24),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.moveMarker.rotation.x = -Math.PI / 2;
    this.moveMarker.position.y = 0.09;
    this.moveMarker.visible = false;
    this.scene.add(this.moveMarker);

    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#f87171', '#090406', 0.65);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffe4e6', 1.65);
    sun.position.set(45, 72, 42);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -88;
      sun.shadow.camera.right = 88;
      sun.shadow.camera.top = 88;
      sun.shadow.camera.bottom = -88;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 175;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#dc2626', 1.15);
    rim.position.set(-55, 35, -55);
    this.scene.add(rim);
  }

  private setupArenaEnvironment(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const groundTex = createMobaTerrainTexture(maxAniso);

    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      new THREE.MeshStandardMaterial({ color: '#070304', roughness: 0.95, metalness: 0.0 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.08;
    this.scene.add(outerGround);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.85,
        metalness: 0.08,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const treePositions: [number, number, number][] = [
      [-45, -45, 1.2], [-34, -36, 1.0], [-48, -22, 1.15], [-20, -48, 0.95],
      [45, 45, 1.2], [34, 36, 1.05], [48, 22, 1.1], [20, 48, 0.95],
      [-45, 18, 1.1], [-18, 45, 1.0], [45, -18, 1.1], [18, -45, 1.0],
      [-26, 2, 0.9], [26, -2, 0.9], [-2, -24, 0.95], [2, 24, 0.95],
    ];
    for (let i = -84; i <= 84; i += 14) {
      treePositions.push([i, -85, 1.3], [i, 85, 1.3], [-85, i, 1.3], [85, i, 1.3]);
    }

    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.7, 2.4, 6);
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b281d', roughness: 0.9 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

    const canopyGeo = new THREE.ConeGeometry(2.3, 4.4, 7);
    canopyGeo.translate(0, 3.8, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#144933', roughness: 0.75 });
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    treePositions.forEach(([x, z, scale], idx) => {
      dummy.position.set(x, 0, z);
      dummy.scale.setScalar(scale);
      dummy.rotation.y = idx * 0.7;
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      canopyInst.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.4 + (idx % 5) * 0.015, 0.55, 0.22 + (idx % 3) * 0.04);
      canopyInst.setColorAt(idx, tint);
    });
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    this.scene.add(trunkInst, canopyInst);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('resize', this.handleResize);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const rotated = document.documentElement.dataset.forceLandscape === 'true';

    if (rotated) {
      _pointerNdc.x = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      _pointerNdc.y = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    } else {
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }

    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(_rayPlane, _rayHit)) {
      const gx = Math.max(-MAP_HALF, Math.min(MAP_HALF, _rayHit.x));
      const gz = Math.max(-MAP_HALF, Math.min(MAP_HALF, _rayHit.z));
      this.moveMarker.position.set(gx, 0.09, gz);
      this.moveMarker.visible = true;
      this.moveMarkerTimer = 0.45;
      this.cameraPanOffset.set(0, 0, 0);
      this.onGroundMoveClick?.(gx, gz);
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public panCameraFromMinimap(worldX: number, worldZ: number): void {
    if (!this.latestSnapshot) return;
    const localHero = this.latestSnapshot.heroes.find((h) => h.isLocalPlayer) || this.latestSnapshot.heroes[0];
    if (!localHero) return;
    this.cameraPanOffset.set(worldX - localHero.x, 0, worldZ - localHero.z);
  }

  public resetCameraPan(): void {
    this.cameraPanOffset.set(0, 0, 0);
  }

  public updateSnapshot(snapshot: WorldMatchSnapshot): void {
    this.latestSnapshot = snapshot;
  }

  private spawnParticle(opts: {
    geo: THREE.BufferGeometry;
    x: number;
    y: number;
    z: number;
    colorHex: string;
    vx: number;
    vy: number;
    vz: number;
    maxAge: number;
    gravity?: number;
    spin?: number;
    grow?: number;
    scale?: number;
    opacity?: number;
  }): void {
    if (this.dustParticles.length >= 240) {
      const oldest = this.dustParticles.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const mesh = new THREE.Mesh(
      opts.geo,
      new THREE.MeshBasicMaterial({
        color: opts.colorHex,
        transparent: true,
        opacity: opts.opacity ?? 0.9,
      }),
    );
    mesh.position.set(opts.x, opts.y, opts.z);
    if (opts.scale) mesh.scale.setScalar(opts.scale);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.scene.add(mesh);
    this.dustParticles.push({
      mesh,
      age: 0,
      maxAge: opts.maxAge,
      vx: opts.vx,
      vy: opts.vy,
      vz: opts.vz,
      gravity: opts.gravity ?? 0,
      spin: opts.spin ?? 0,
      grow: opts.grow ?? 0.5,
    });
  }

  private spawnDustParticle(x: number, z: number, colorHex: string): void {
    this.spawnParticle({
      geo: _emberGeo,
      x: x + (Math.random() - 0.5) * 0.5,
      y: 0.18,
      z: z + (Math.random() - 0.5) * 0.5,
      colorHex,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.1 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 1.4,
      maxAge: 0.36,
      grow: 1.0,
      scale: 0.85,
      opacity: 0.58,
    });
  }

  private spawnSummonVortex(x: number, z: number, colorHex: string, isUlt: boolean): void {
    const count = isUlt ? 26 : 14;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = (isUlt ? 6.5 : 4.2) + Math.random() * 3.5;
      this.spawnParticle({
        geo: i % 2 === 0 ? _shardGeo : _sparkGeo,
        x: x + Math.cos(ang) * 0.85,
        y: 0.4 + Math.random() * 1.4,
        z: z + Math.sin(ang) * 0.85,
        colorHex: i % 4 === 0 ? '#ffffff' : colorHex,
        vx: Math.cos(ang) * spd,
        vy: (isUlt ? 7.5 : 4.8) + Math.random() * 3.5,
        vz: Math.sin(ang) * spd,
        maxAge: (isUlt ? 0.85 : 0.58) + Math.random() * 0.2,
        gravity: 9.5,
        spin: 8 + Math.random() * 6,
        grow: 0.8,
        scale: isUlt ? 1.35 : 0.95,
        opacity: 0.95,
      });
    }
  }

  private spawnSkillExplosionBurst(fx: SkillEffectEvent): void {
    const isBig = fx.kind === 'aoe_burst' || fx.kind === 'dash_slam';
    const count = fx.kind === 'aoe_burst' ? 28 : isBig ? 18 : fx.kind === 'rush' ? 16 : 10;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (isBig ? 7.5 : 5.0) + Math.random() * (isBig ? 6.5 : 3.5);
      this.spawnParticle({
        geo: i % 3 === 0 ? _sparkGeo : i % 3 === 1 ? _shardGeo : _emberGeo,
        x: fx.targetX + (Math.random() - 0.5) * 1.2,
        y: 0.5 + Math.random() * 1.6,
        z: fx.targetZ + (Math.random() - 0.5) * 1.2,
        colorHex: i % 5 === 0 ? '#fef08a' : i % 5 === 1 ? '#ffffff' : fx.color,
        vx: Math.cos(ang) * spd,
        vy: (isBig ? 9.5 : 5.5) + Math.random() * 5.0,
        vz: Math.sin(ang) * spd,
        maxAge: (isBig ? 0.78 : 0.5) + Math.random() * 0.22,
        gravity: 13.5,
        spin: 10 + Math.random() * 8,
        grow: 0.6,
        scale: isBig ? 1.3 : 0.95,
        opacity: 0.95,
      });
    }
  }

  private spawnCriticalSparkBurst(x: number, z: number): void {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 4.8 + Math.random() * 4.2;
      this.spawnParticle({
        geo: _sparkGeo,
        x,
        y: 1.55,
        z,
        colorHex: i % 2 === 0 ? '#fde047' : '#fb7185',
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 4.0,
        vz: Math.sin(ang) * spd,
        maxAge: 0.44,
        gravity: 12.0,
        spin: 14,
        grow: 0.35,
        scale: 1.05,
        opacity: 1,
      });
    }
  }

  private updateDustParticles(dt: number): void {
    for (let i = this.dustParticles.length - 1; i >= 0; i--) {
      const p = this.dustParticles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.dustParticles.splice(i, 1);
        continue;
      }
      const prog = p.age / p.maxAge;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      if (p.spin > 0) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * 0.7 * dt;
      }
      p.mesh.scale.multiplyScalar(1 + p.grow * dt * 0.8);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog) * 0.92);
    }
  }

  private syncHeroVisuals(heroes: HeroSimState[], dt: number, elapsed: number): void {
    for (const h of heroes) {
      let vis = this.heroVisuals.get(h.id);
      if (!vis) {
        const spirit = SPIRITS[h.spiritId];
        const skin = spirit.skins.find((s) => s.id === h.skinId) || spirit.skins[0];
        const root = new THREE.Group();
        const fighterRig = buildArticulatedFighterRig(skin.fighterPrimary, skin.fighterTrim, h.team);
        const standRig = buildArticulatedStandRig(
          h.spiritId,
          skin.standPrimary,
          skin.standEmissive,
          h.spiritLevel,
        );
        standRig.group.visible = false;

        const teamRing = new THREE.Mesh(
          new THREE.RingGeometry(0.72, 0.95, 24),
          new THREE.MeshBasicMaterial({
            color: h.isLocalPlayer ? '#fde047' : h.team === 'blue' ? '#38bdf8' : '#ef4444',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
          }),
        );
        teamRing.rotation.x = -Math.PI / 2;
        teamRing.position.y = 0.05;

        const shieldRing = new THREE.Mesh(
          new THREE.SphereGeometry(1.18, 16, 12),
          new THREE.MeshBasicMaterial({
            color: '#2dd4bf',
            transparent: true,
            opacity: 0.28,
            wireframe: true,
          }),
        );
        shieldRing.position.y = 1.3;
        shieldRing.visible = false;

        const recallRing = new THREE.Mesh(
          new THREE.CylinderGeometry(1.05, 1.05, 2.8, 20, 1, true),
          new THREE.MeshBasicMaterial({
            color: '#38bdf8',
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
          }),
        );
        recallRing.position.y = 1.4;
        recallRing.visible = false;

        const hpBarGroup = new THREE.Group();
        hpBarGroup.position.y = 3.15;
        const hpBg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.8, 0.22),
          new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide }),
        );
        const hpBarFill = new THREE.Mesh(
          new THREE.PlaneGeometry(1.74, 0.15),
          new THREE.MeshBasicMaterial({
            color: h.isLocalPlayer ? '#facc15' : h.team === 'blue' ? '#38bdf8' : '#ef4444',
            side: THREE.DoubleSide,
          }),
        );
        hpBarFill.position.z = 0.01;
        hpBarGroup.add(hpBg, hpBarFill);

        root.add(teamRing, fighterRig.group, standRig.group, shieldRing, recallRing, hpBarGroup);
        root.position.set(h.x, 0, h.z);
        this.scene.add(root);

        vis = {
          root,
          fighterRig,
          standRig,
          teamRing,
          hpBarFill,
          hpBarGroup,
          shieldRing,
          recallRing,
          prevX: h.x,
          prevZ: h.z,
          prevHp: h.hp,
          walkPhase: 0,
          prevAttackCd: h.attackCd,
          attackAnimTimer: 0,
          dustTimer: 0,
          standEmberTimer: 0,
          wasStandVisible: false,
          spiritLevel: h.spiritLevel,
        };
        this.heroVisuals.set(h.id, vis);
      } else if (vis.spiritLevel !== h.spiritLevel) {
        const spirit = SPIRITS[h.spiritId];
        const skin = spirit.skins.find((s) => s.id === h.skinId) || spirit.skins[0];
        const wasVisible = vis.standRig.group.visible;
        vis.root.remove(vis.standRig.group);
        vis.standRig = buildArticulatedStandRig(
          h.spiritId,
          skin.standPrimary,
          skin.standEmissive,
          h.spiritLevel,
        );
        vis.standRig.group.visible = wasVisible;
        vis.root.add(vis.standRig.group);
        vis.spiritLevel = h.spiritLevel;
      }

      if (h.respawnTimer > 0) {
        vis.root.visible = false;
        vis.root.position.set(h.x, 0, h.z);
        vis.prevX = h.x;
        vis.prevZ = h.z;
        vis.prevHp = h.maxHp;
        vis.wasStandVisible = false;
        continue;
      }
      vis.root.visible = true;

      // Detect critical / heavy damage hit for spark burst & audio
      const hpDrop = vis.prevHp - h.hp;
      if (hpDrop >= Math.max(175, h.maxHp * 0.08)) {
        this.spawnCriticalSparkBurst(vis.root.position.x, vis.root.position.z);
        if (h.isLocalPlayer) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
        }
        this.onCriticalHit?.(h);
      }
      vis.prevHp = h.hp;

      const lerpAlpha = 1 - Math.exp(-16 * dt);
      vis.root.position.x = THREE.MathUtils.lerp(vis.root.position.x, h.x, lerpAlpha);
      vis.root.position.z = THREE.MathUtils.lerp(vis.root.position.z, h.z, lerpAlpha);

      // Compute movement speed & stride phase
      const movedDist = Math.hypot(h.x - vis.prevX, h.z - vis.prevZ);
      vis.prevX = h.x;
      vis.prevZ = h.z;
      const isMoving = movedDist > 0.008;
      if (isMoving) {
        vis.walkPhase += dt * 13.5;
        vis.dustTimer -= dt;
        if (vis.dustTimer <= 0) {
          vis.dustTimer = 0.14;
          const spirit = SPIRITS[h.spiritId];
          const skin = spirit.skins.find((s) => s.id === h.skinId) || spirit.skins[0];
          this.spawnDustParticle(vis.root.position.x, vis.root.position.z, skin.auraHex);
        }
      }

      // Detect basic attack start when attackCd jumps up
      if (h.attackCd > vis.prevAttackCd + 0.08) {
        vis.attackAnimTimer = 0.34;
      }
      vis.prevAttackCd = h.attackCd;
      vis.attackAnimTimer = Math.max(0, vis.attackAnimTimer - dt);
      const attackProgress = vis.attackAnimTimer > 0 ? 1 - vis.attackAnimTimer / 0.34 : 0;

      vis.fighterRig.group.rotation.y = h.facing;
      vis.shieldRing.visible = h.shield > 0;
      vis.shieldRing.rotation.y += dt * 1.8;
      vis.recallRing.visible = h.recallTimer > 0;
      if (h.recallTimer > 0) {
        vis.recallRing.rotation.y += dt * 4.5;
        vis.recallRing.scale.setScalar(0.88 + Math.sin(elapsed * 8) * 0.12);
      }

      // Animate Pemanggil Fighter limbs (walk, basic attack, recall, skill summon)
      animateFighterRig(vis.fighterRig, {
        elapsed,
        isMoving,
        walkPhase: vis.walkPhase,
        attackProgress,
        skillSlot: h.standActiveTimer > 0 ? h.standSkillSlot : 0,
        isRecalling: h.recallTimer > 0,
      });

      // Billboard HP bar toward camera
      vis.hpBarGroup.quaternion.copy(this.camera.quaternion);
      const hpPct = Math.max(0.01, h.hp / h.maxHp);
      vis.hpBarFill.scale.x = hpPct;
      vis.hpBarFill.position.x = -(1 - hpPct) * 0.87;

      // Guardian Spirit Stand manifests whenever ANY skill is called!
      const spiritDef = SPIRITS[h.spiritId];
      const skinDef = spiritDef.skins.find((s) => s.id === h.skinId) || spiritDef.skins[0];
      if (h.standActiveTimer > 0 && h.standSkillSlot > 0) {
        const justManifested = !vis.wasStandVisible;
        if (justManifested) {
          this.spawnSummonVortex(
            vis.root.position.x,
            vis.root.position.z,
            skinDef.auraHex,
            h.standSkillSlot === 3,
          );
          if (h.isLocalPlayer) {
            this.shakeIntensity = Math.max(this.shakeIntensity, h.standSkillSlot === 3 ? 0.65 : 0.3);
            this.onStandTriggered?.(h);
          } else {
            const localRef = heroes.find((lh) => lh.isLocalPlayer) || heroes[0];
            if (localRef) {
              const d = Math.hypot(h.x - localRef.x, h.z - localRef.z);
              if (d <= 28) {
                const intensity = Math.max(0.22, 1 - d / 28) * (h.standSkillSlot === 3 ? 0.85 : 0.48);
                this.onNearbyStandCry?.(h, intensity, h.team !== localRef.team);
              }
            }
          }
        }
        vis.wasStandVisible = true;
        vis.standRig.group.visible = true;

        // Ambient swirling embers while Stand is active
        vis.standEmberTimer -= dt;
        if (vis.standEmberTimer <= 0) {
          vis.standEmberTimer = h.standSkillSlot === 3 ? 0.05 : 0.09;
          const ang = Math.random() * Math.PI * 2;
          this.spawnParticle({
            geo: _emberGeo,
            x: vis.root.position.x + Math.cos(ang) * 1.45,
            y: 0.4 + Math.random() * 1.8,
            z: vis.root.position.z + Math.sin(ang) * 1.45,
            colorHex: skinDef.auraHex,
            vx: -Math.sin(ang) * 1.5,
            vy: 2.2 + Math.random() * 1.5,
            vz: Math.cos(ang) * 1.5,
            maxAge: 0.45,
            grow: 0.3,
            scale: 0.72,
            opacity: 0.85,
          });
        }

        const offsetAngle = h.facing + 0.55;
        vis.standRig.group.position.set(
          Math.sin(offsetAngle) * -1.45,
          Math.sin(elapsed * 8) * 0.12,
          Math.cos(offsetAngle) * -1.45,
        );
        vis.standRig.group.rotation.y = h.facing;
        const scalePop = h.standSkillSlot === 3 ? 1.32 : 1.06;
        vis.standRig.group.scale.setScalar(scalePop);

        const activeSkill =
          h.standSkillSlot === 3 && h.useLatestSkill
            ? spiritDef.latestSkill
            : spiritDef.skills[h.standSkillSlot - 1] || spiritDef.skills[0];

        animateStandRig(vis.standRig, {
          elapsed,
          dt,
          skillSlot: h.standSkillSlot as 1 | 2 | 3,
          skillKind: activeSkill.kind,
        });
      } else {
        vis.wasStandVisible = false;
        vis.standRig.group.visible = false;
      }
    }
  }

  private syncTowers(towers: TowerSimState[], elapsed: number): void {
    for (const t of towers) {
      let vis = this.towerVisuals.get(t.id);
      if (!vis) {
        const group = new THREE.Group();
        group.position.set(t.x, 0, t.z);
        const isBase = t.tier === 4;
        const color = t.team === 'blue' ? '#38bdf8' : '#ef4444';
        const baseMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(isBase ? 2.6 : 1.35, isBase ? 3.2 : 1.75, isBase ? 2.4 : 3.2, 8),
          new THREE.MeshStandardMaterial({ color: '#2b3446', roughness: 0.45, metalness: 0.5 }),
        );
        baseMesh.position.y = isBase ? 1.2 : 1.6;
        baseMesh.castShadow = true;

        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(isBase ? 1.85 : 0.95, 0),
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 1.1,
            roughness: 0.15,
            metalness: 0.6,
          }),
        );
        crystal.position.y = isBase ? 4.4 : 4.5;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(isBase ? 14.8 : 13.0, isBase ? 15.2 : 13.4, 40),
          new THREE.MeshBasicMaterial({
            color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.16,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;

        const hpBarGroup = new THREE.Group();
        hpBarGroup.position.y = isBase ? 7.2 : 6.4;
        const bg = new THREE.Mesh(
          new THREE.PlaneGeometry(isBase ? 3.8 : 2.4, 0.3),
          new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide }),
        );
        const hpBarFill = new THREE.Mesh(
          new THREE.PlaneGeometry(isBase ? 3.7 : 2.3, 0.22),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
        );
        hpBarFill.position.z = 0.01;
        hpBarGroup.add(bg, hpBarFill);

        group.add(baseMesh, crystal, ring, hpBarGroup);
        this.scene.add(group);
        vis = { group, crystal, ring, hpBarFill, hpBarGroup };
        this.towerVisuals.set(t.id, vis);
      }

      vis.crystal.visible = t.alive;
      vis.ring.visible = t.alive;
      vis.hpBarGroup.visible = t.alive;
      if (t.alive) {
        vis.crystal.rotation.y = elapsed * 1.4;
        vis.crystal.position.y = (t.tier === 4 ? 4.4 : 4.5) + Math.sin(elapsed * 2.5) * 0.25;
        vis.hpBarGroup.quaternion.copy(this.camera.quaternion);
        const pct = Math.max(0.01, t.hp / t.maxHp);
        const width = t.tier === 4 ? 3.7 : 2.3;
        vis.hpBarFill.scale.x = pct;
        vis.hpBarFill.position.x = -(1 - pct) * (width / 2);
      }
    }
  }

  private syncMinions(minions: MinionSimState[], elapsed: number): void {
    const activeIds = new Set<string>();
    for (const m of minions) {
      activeIds.add(m.id);
      let vis = this.minionVisuals.get(m.id);
      if (!vis) {
        const group = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.ConeGeometry(0.46, 1.18, 6),
          new THREE.MeshStandardMaterial({
            color: m.team === 'blue' ? '#2563eb' : '#dc2626',
            roughness: 0.4,
            metalness: 0.3,
          }),
        );
        body.position.y = 0.58;
        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(0.95, 0.12),
          new THREE.MeshBasicMaterial({
            color: m.team === 'blue' ? '#38bdf8' : '#f87171',
            side: THREE.DoubleSide,
          }),
        );
        hpFill.position.y = 1.6;
        group.add(body, hpFill);
        this.scene.add(group);
        vis = { group, body, hpFill, phaseOffset: (m.id.length * 1.37) % Math.PI };
        this.minionVisuals.set(m.id, vis);
      }
      vis.group.position.set(m.x, 0, m.z);
      // Bouncy march gait
      vis.body.position.y = 0.58 + Math.abs(Math.sin(elapsed * 9 + vis.phaseOffset)) * 0.16;
      vis.body.rotation.z = Math.sin(elapsed * 9 + vis.phaseOffset) * 0.08;
      vis.hpFill.quaternion.copy(this.camera.quaternion);
      vis.hpFill.scale.x = Math.max(0.02, m.hp / m.maxHp);
    }

    for (const [id, vis] of this.minionVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.body.geometry.dispose();
        (vis.body.material as THREE.Material).dispose();
        vis.hpFill.geometry.dispose();
        (vis.hpFill.material as THREE.Material).dispose();
        this.minionVisuals.delete(id);
      }
    }
  }

  private syncCamps(camps: JungleCampState[], elapsed: number): void {
    for (const c of camps) {
      let vis = this.campVisuals.get(c.id);
      if (!vis) {
        const group = new THREE.Group();
        group.position.set(c.x, 0, c.z);
        const col = c.buffType === 'mana_cdr' ? '#3b82f6' : '#f97316';
        const body = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.4,
            roughness: 0.35,
          }),
        );
        body.position.y = 1.25;
        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(1.8, 0.18),
          new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }),
        );
        hpFill.position.y = 2.9;
        group.add(body, hpFill);
        this.scene.add(group);
        vis = { group, hpFill };
        this.campVisuals.set(c.id, vis);
      }
      vis.group.visible = c.alive;
      if (c.alive) {
        vis.group.children[0].rotation.y = elapsed;
        vis.group.children[0].position.y = 1.25 + Math.sin(elapsed * 2.8) * 0.18;
        vis.hpFill.quaternion.copy(this.camera.quaternion);
        vis.hpFill.scale.x = Math.max(0.02, c.hp / c.maxHp);
      }
    }
  }

  private syncEffects(effects: SkillEffectEvent[]): void {
    const activeIds = new Set<string>();
    for (const fx of effects) {
      activeIds.add(fx.id);
      let vis = this.effectVisuals.get(fx.id);
      if (!vis) {
        const group = new THREE.Group();
        const makeMat = (color: string, opacity = 0.88) =>
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity,
            side: THREE.DoubleSide,
          });

        if (fx.kind === 'snipe_beam' || fx.kind === 'projectile' || fx.kind === 'tower_shot') {
          const dx = fx.targetX - fx.x;
          const dz = fx.targetZ - fx.z;
          const dist = Math.max(1, Math.hypot(dx, dz));
          const radius = fx.kind === 'snipe_beam' ? 0.58 : fx.kind === 'projectile' ? 0.34 : 0.22;
          const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius * 0.7, dist, 10),
            makeMat(fx.color, 0.85),
          );
          beam.rotation.x = Math.PI / 2;
          const core = new THREE.Mesh(
            new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, dist, 8),
            makeMat('#ffffff', 0.94),
          );
          core.rotation.x = Math.PI / 2;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(radius * 2.1, 10, 8),
            makeMat(fx.color, 0.92),
          );
          orb.position.z = dist * 0.45;
          group.position.set((fx.x + fx.targetX) / 2, 1.45, (fx.z + fx.targetZ) / 2);
          group.rotation.y = Math.atan2(dx, dz);
          group.add(beam, core, orb);
        } else if (fx.kind === 'shield_aura') {
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(Math.max(2.2, fx.radius * 0.48), 14, 10),
            new THREE.MeshBasicMaterial({
              color: fx.color,
              transparent: true,
              opacity: 0.45,
              wireframe: true,
            }),
          );
          dome.position.y = 1.4;
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, fx.radius, 28), makeMat(fx.color, 0.85));
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.2;
          group.position.set(fx.targetX, 0, fx.targetZ);
          group.add(ring, dome);
        } else {
          // Multi-layered skill explosion: ground rune + core flash sphere + rising pillar + tilted shock torus
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, fx.radius, 32), makeMat(fx.color, 0.92));
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.22;

          const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(
              fx.radius * 0.62,
              fx.radius * 0.24,
              fx.kind === 'aoe_burst' ? 7.8 : 4.2,
              16,
              1,
              true,
            ),
            makeMat(fx.color, 0.55),
          );
          pillar.position.y = fx.kind === 'aoe_burst' ? 3.8 : 2.1;

          const coreFlash = new THREE.Mesh(
            new THREE.SphereGeometry(Math.max(1.2, fx.radius * 0.38), 14, 10),
            makeMat('#ffffff', 0.85),
          );
          coreFlash.position.y = 1.2;

          const shockRing = new THREE.Mesh(
            new THREE.TorusGeometry(fx.radius * 0.68, 0.16, 8, 28),
            makeMat(fx.color, 0.88),
          );
          shockRing.rotation.x = Math.PI / 2;
          shockRing.position.y = 0.65;

          const haloRing = new THREE.Mesh(
            new THREE.TorusGeometry(fx.radius * 0.52, 0.12, 8, 24),
            makeMat('#fde047', 0.72),
          );
          haloRing.rotation.x = Math.PI / 3;
          haloRing.position.y = 1.65;

          group.position.set(fx.targetX, 0, fx.targetZ);
          group.add(ring, pillar, coreFlash, shockRing, haloRing);
        }

        // Trigger radial burst particles & explosion sound once on creation
        this.spawnSkillExplosionBurst(fx);
        if (fx.kind !== 'tower_shot') {
          const localRef =
            this.latestSnapshot?.heroes.find((lh) => lh.isLocalPlayer) ||
            this.latestSnapshot?.heroes[0];
          let intensity = 1;
          if (!fx.isLocal && localRef) {
            const d = Math.hypot(fx.targetX - localRef.x, fx.targetZ - localRef.z);
            intensity = d <= 34 ? Math.max(0.25, 1 - d / 34) : 0;
          }
          if (fx.isUltimate && intensity > 0.3) {
            this.shakeIntensity = Math.max(this.shakeIntensity, fx.isLocal ? 0.78 : 0.42 * intensity);
          }
          if (intensity > 0) {
            this.onSkillExplosion?.(fx, intensity);
          }
        }

        this.scene.add(group);
        vis = { group, kind: fx.kind };
        this.effectVisuals.set(fx.id, vis);
      }

      const progress = Math.min(1, fx.age / fx.duration);
      vis.group.children.forEach((child, idx) => {
        const mesh = child as THREE.Mesh;
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - progress) * (idx === 0 ? 0.92 : idx === 2 ? 0.78 : 0.6));
      });
      if (fx.kind === 'aoe_burst' || fx.kind === 'dash_slam' || fx.kind === 'rush') {
        vis.group.scale.setScalar(0.55 + progress * 0.75);
        vis.group.rotation.y = progress * 2.8;
      } else if (fx.kind === 'shield_aura') {
        vis.group.rotation.y += 0.08;
      }
    }

    for (const [id, vis] of this.effectVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.group.children.forEach((c) => {
          const m = c as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        });
        this.effectVisuals.delete(id);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    let lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = now / 1000;

      if (this.moveMarkerTimer > 0) {
        this.moveMarkerTimer -= dt;
        this.moveMarker.scale.setScalar(1 + (0.45 - this.moveMarkerTimer) * 1.4);
        if (this.moveMarkerTimer <= 0) this.moveMarker.visible = false;
      }

      this.updateDustParticles(dt);

      if (this.latestSnapshot) {
        this.syncHeroVisuals(this.latestSnapshot.heroes, dt, elapsed);
        this.syncTowers(this.latestSnapshot.towers, elapsed);
        this.syncMinions(this.latestSnapshot.minions, elapsed);
        this.syncCamps(this.latestSnapshot.camps, elapsed);
        this.syncEffects(this.latestSnapshot.effects);

        const localHero =
          this.latestSnapshot.heroes.find((h) => h.isLocalPlayer) ||
          this.latestSnapshot.heroes[0];
        if (localHero) {
          const desiredX = localHero.x + this.cameraPanOffset.x;
          const desiredZ = localHero.z + this.cameraPanOffset.z;
          const damp = 1 - Math.exp(-8 * dt);
          this.cameraTargetPos.x = THREE.MathUtils.lerp(this.cameraTargetPos.x, desiredX, damp);
          this.cameraTargetPos.z = THREE.MathUtils.lerp(this.cameraTargetPos.z, desiredZ, damp);

          this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);
          const sx = (Math.random() - 0.5) * this.shakeIntensity;
          const sz = (Math.random() - 0.5) * this.shakeIntensity;

          this.camera.position.set(
            this.cameraTargetPos.x + sx,
            32.5,
            this.cameraTargetPos.z + 27.5 + sz,
          );
          this.camera.lookAt(this.cameraTargetPos.x, 0.6, this.cameraTargetPos.z - 2.2);
        }
      }

      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    for (const p of this.dustParticles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.dustParticles = [];

    for (const vis of this.effectVisuals.values()) {
      this.scene.remove(vis.group);
      vis.group.children.forEach((c) => {
        const m = c as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      });
    }
    this.effectVisuals.clear();

    for (const vis of this.minionVisuals.values()) {
      this.scene.remove(vis.group);
      vis.body.geometry.dispose();
      (vis.body.material as THREE.Material).dispose();
      vis.hpFill.geometry.dispose();
      (vis.hpFill.material as THREE.Material).dispose();
    }
    this.minionVisuals.clear();

    const dom = this.renderer.domElement;
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
