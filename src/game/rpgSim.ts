import { BOT_DIFFICULTY_MAP } from '../data/arenaConfig.ts';
import { getSpiritGradeInfo, SPIRITS } from '../data/spirits.ts';
import {
  ArenaStageId,
  BotDifficulty,
  SkillKind,
  SpiritId,
} from '../types/game.ts';

function getSpiritPowerScale(level: number): number {
  return 1 + (getSpiritGradeInfo(level).statMultiplier - 1) * 0.42;
}

export const RPG_HALF_X = 19.5;
export const RPG_MIN_Z = -170;
export const RPG_MAX_Z = 16;

export interface RpgZoneDef {
  index: number;
  arenaId: ArenaStageId;
  title: string;
  subtitle: string;
  minZ: number;
  maxZ: number;
  wallZ: number | null; // Destructible barrier at northern edge (leading to next zone)
  waveStart: number;
  waveEnd: number;
}

export const RPG_ZONES: RpgZoneDef[] = [
  {
    index: 0,
    arenaId: 'bandar_malam',
    title: 'ZON 1 · BANDAR MALAM NEON',
    subtitle: 'Tewaskan pengawal bayang & pecahkan Dinding Penjaga pertama',
    minZ: -38,
    maxZ: 16,
    wallZ: -38,
    waveStart: 1,
    waveEnd: 2,
  },
  {
    index: 1,
    arenaId: 'kuil_purba',
    title: 'ZON 2 · KUIL PURBA TERLARANG',
    subtitle: 'Gerombolan musuh berganda! Tembus Dinding Kuil ke kawah berapi',
    minZ: -102,
    maxZ: -39.5,
    wallZ: -102,
    waveStart: 3,
    waveEnd: 4,
  },
  {
    index: 2,
    arenaId: 'gunung_berapi',
    title: 'ZON 3 · KAWAH GUNUNG BERAPI',
    subtitle: 'Pertempuran puncak menentang gerombolan raksasa & Raja Roh',
    minZ: -170,
    maxZ: -103.5,
    wallZ: null,
    waveStart: 5,
    waveEnd: 6,
  },
];

export type RpgActionState =
  | 'idle'
  | 'walk'
  | 'dash'
  | 'punch'
  | 'kick'
  | 'air_combo'
  | 'special_ready'
  | 'special_unleash'
  | 'rage_art'
  | 'team_combo'
  | 'block'
  | 'hitstun'
  | 'ko';

export type RpgEnemyKind = 'grunt' | 'archer' | 'tank' | 'miniboss' | 'boss';

export interface RpgInput {
  moveX: number;
  moveZ: number;
  block: boolean;
  punch?: boolean;
  kick?: boolean;
  airCombo?: boolean;
  special1?: boolean;
  special2?: boolean;
  rageArt?: boolean;
  teamCombo?: boolean;
  dash?: boolean;
}

export interface RpgHeroEntity {
  name: string;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  useLatestSkill: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number; // radians, 0 = facing -Z (north toward enemies & walls)
  hp: number;
  maxHp: number;
  heat: number;
  specialCharges: number;
  maxSpecialCharges: number;
  specialChargeTimer: number;
  teamGauge: number;
  level: number;
  xp: number;
  nextXp: number;
  grounded: boolean;
  action: RpgActionState;
  actionTime: number;
  actionDuration: number;
  comboHits: number;
  comboTimer: number;
  comboDamage: number;
  punchComboStep: number;
  airComboStep: number;
  pendingSkillSlot: 1 | 2 | 3 | null;
  pendingSkillKind: SkillKind | null;
  activeStandSkillKind: SkillKind | null;
  standActive: boolean;
  standTimer: number;
  standScale: number;
  standOffsetX: number;
  standOffsetZ: number;
  cooldowns: [number, number, number];
  invulnTimer: number;
  blocking: boolean;
  dashTimer: number;
  kills: number;
  miniBossesDefeated: number;
  bonusDiamonds: number;
  maxCombo: number;
  damageDealt: number;
}

export interface RpgEnemyEntity {
  id: number;
  kind: RpgEnemyKind;
  miniBossArchetype?: 'neon_warden' | 'inferno_valkyrie' | 'temple_sentinel' | 'lava_titan' | 'final_king';
  name: string;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  radius: number;
  scale: number;
  grounded: boolean;
  isEntering?: boolean;
  action: RpgActionState;
  actionTime: number;
  actionDuration: number;
  attackCooldown: number;
  specialCooldown: number;
  pendingSpecialKind: 'barrage' | 'slam' | 'fire_aoe' | null;
  targetFirePos?: { x: number; z: number } | null;
  hitFlash: number;
  standActive: boolean;
  standTimer: number;
  standOffsetX: number;
  standOffsetZ: number;
  activeStandSkillKind: SkillKind | null;
  didHit: boolean;
  xpReward: number;
  diamondReward: number;
  dead: boolean;
  deathTimer: number;
}

export interface RpgWallBarrier {
  id: number;
  zoneIndex: number;
  z: number;
  hp: number;
  maxHp: number;
  broken: boolean;
  hitFlash: number;
  vulnerable: boolean; // True once current zone's waves are thinned / ready to smash through
  nextArenaId: ArenaStageId;
}

export interface RpgProjectile {
  id: number;
  ownerIsHero: boolean;
  spiritId: SpiritId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
}

export interface RpgOrbDrop {
  id: number;
  kind: 'heal' | 'heat' | 'xp';
  x: number;
  y: number;
  z: number;
  amount: number;
  life: number;
}

export interface RpgImpactEvent {
  id: number;
  kind:
    | 'hit'
    | 'heavy'
    | 'air_launch'
    | 'special'
    | 'rage'
    | 'wall_crack'
    | 'wall_break'
    | 'level_up'
    | 'pickup';
  x: number;
  y: number;
  z: number;
  color: string;
  power: number;
  spiritId: SpiritId;
}

export interface RpgAlliedStand {
  id: number;
  spiritId: SpiritId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  life: number;
  maxLife: number;
  actionKind: SkillKind;
}

export interface RpgBanner {
  id: number;
  title: string;
  subtitle: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface RpgWallTransition {
  fromArenaId: ArenaStageId;
  toArenaId: ArenaStageId;
  zoneIndex: number;
  timer: number;
  duration: number;
  wallZ: number;
}

export interface RpgFireZone {
  id: number;
  x: number;
  z: number;
  radius: number;
  timer: number;
  maxTimer: number;
  damage: number;
  tickTimer: number;
  spiritId: SpiritId;
}

export interface RpgBossEntranceFx {
  id: number;
  enemyId: number;
  name: string;
  subtitle: string;
  spiritId: SpiritId;
  color: string;
  isFiery: boolean;
  timer: number;
  duration: number;
}

export interface RpgSnapshot {
  phase: 'playing' | 'victory' | 'defeat';
  time: number;
  zoneIndex: number;
  arenaId: ArenaStageId;
  wave: number;
  maxWaves: number;
  enemiesRemaining: number;
  hero: RpgHeroEntity;
  enemies: RpgEnemyEntity[];
  walls: RpgWallBarrier[];
  projectiles: RpgProjectile[];
  fireZones: RpgFireZone[];
  orbs: RpgOrbDrop[];
  alliedStands: RpgAlliedStand[];
  impacts: RpgImpactEvent[];
  banner: RpgBanner | null;
  bossEntranceFx: RpgBossEntranceFx | null;
  wallTransition: RpgWallTransition | null;
  rageScreenFx: {
    id: number;
    spiritId: SpiritId;
    color: string;
    phase: 'startup' | 'impact';
    timer: number;
  } | null;
  hitStop: number;
  slowMoScale: number;
  slowMoTimer: number;
  shakeTimer: number;
  shakeIntensity: number;
  cameraMinZ: number;
  cameraMaxZ: number;
}

export interface RpgCallbacks {
  onHit?: (
    kind: 'light' | 'heavy' | 'special' | 'rage',
    spiritId: SpiritId,
    comboStep?: number,
    isAirborne?: boolean,
    airStep?: number,
  ) => void;
  onBlock?: () => void;
  onSummonCry?: (spiritId: SpiritId, intensity: 'normal' | 'rage' | 'team') => void;
  onAirComboCry?: (spiritId: SpiritId, airStep: number) => void;
  onBossSpecialWarning?: (spiritId: SpiritId) => void;
  onSpecialUnleash?: (slot: 1 | 2 | 3, spiritId: SpiritId) => void;
  onRageStart?: (spiritId: SpiritId) => void;
  onRageImpact?: (spiritId: SpiritId) => void;
  onTeamComboStart?: (spiritId: SpiritId) => void;
  onWallBreak?: (spiritId: SpiritId, isZoneBreak: boolean) => void;
  onWaveClear?: (wave: number) => void;
  onVictory?: () => void;
  onDefeat?: () => void;
}

const SPIRIT_POOL: SpiritId[] = ['guruh', 'bayang', 'bara', 'benteng', 'panah'];
const ENEMY_NAMES = [
  'Pengawal Bayang',
  'Pendekar Kabus',
  'Pahlawan Besi',
  'Pemanah Astral',
  'Raksasa Bara',
  'Ketua Roh Kegelapan',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class RpgSimEngine {
  public state: RpgSnapshot;
  private callbacks: RpgCallbacks;
  private difficultyScale: number;
  private nextId = 1;
  private heroHitApplied = false;
  private heroRushHits = 0;
  private waveSpawnDelay = 0;
  private currentZoneWaveCleared = false;

  constructor(
    heroConfig: {
      name: string;
      spiritId: SpiritId;
      skinId: string;
      spiritLevel: number;
      useLatestSkill: boolean;
    },
    difficulty: BotDifficulty,
    callbacks: RpgCallbacks = {},
  ) {
    this.callbacks = callbacks;
    this.difficultyScale = BOT_DIFFICULTY_MAP[difficulty]?.powerScale ?? 1.0;

    const sp = SPIRITS[heroConfig.spiritId];
    const scale = getSpiritPowerScale(heroConfig.spiritLevel);
    const maxHp = Math.round((2400 + (sp.baseStats.hp - 2200) * 0.45) * scale);

    const hero: RpgHeroEntity = {
      name: heroConfig.name,
      spiritId: heroConfig.spiritId,
      skinId: heroConfig.skinId,
      spiritLevel: heroConfig.spiritLevel,
      useLatestSkill: heroConfig.useLatestSkill,
      x: 0,
      y: 0,
      z: 8,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0, // Facing -Z (north)
      hp: maxHp,
      maxHp,
      heat: 45,
      specialCharges: 3,
      maxSpecialCharges: 3,
      specialChargeTimer: 0,
      teamGauge: 60,
      level: 1,
      xp: 0,
      nextXp: 120,
      grounded: true,
      action: 'idle',
      actionTime: 0,
      actionDuration: 0,
      comboHits: 0,
      comboTimer: 0,
      comboDamage: 0,
      punchComboStep: 0,
      airComboStep: 0,
      pendingSkillSlot: null,
      pendingSkillKind: null,
      activeStandSkillKind: null,
      standActive: false,
      standTimer: 0,
      standScale: 0,
      standOffsetX: 0,
      standOffsetZ: 1.55,
      cooldowns: [0, 0, 0],
      invulnTimer: 0,
      blocking: false,
      dashTimer: 0,
      kills: 0,
      miniBossesDefeated: 0,
      bonusDiamonds: 0,
      maxCombo: 0,
      damageDealt: 0,
    };

    const walls: RpgWallBarrier[] = [
      {
        id: 1,
        zoneIndex: 0,
        z: -38,
        hp: 900,
        maxHp: 900,
        broken: false,
        hitFlash: 0,
        vulnerable: false,
        nextArenaId: 'kuil_purba',
      },
      {
        id: 2,
        zoneIndex: 1,
        z: -102,
        hp: 1350,
        maxHp: 1350,
        broken: false,
        hitFlash: 0,
        vulnerable: false,
        nextArenaId: 'gunung_berapi',
      },
    ];

    this.state = {
      phase: 'playing',
      time: 0,
      zoneIndex: 0,
      arenaId: 'bandar_malam',
      wave: 1,
      maxWaves: 6,
      enemiesRemaining: 0,
      hero,
      enemies: [],
      walls,
      projectiles: [],
      fireZones: [],
      orbs: [],
      alliedStands: [],
      impacts: [],
      banner: {
        id: this.nextId++,
        title: 'MOD RPG DUNIA · ZON 1',
        subtitle: 'Tewaskan gelombang musuh & pecahkan dinding untuk mara!',
        color: '#38bdf8',
        timer: 2.8,
        maxTimer: 2.8,
      },
      bossEntranceFx: null,
      wallTransition: null,
      rageScreenFx: null,
      hitStop: 0,
      slowMoScale: 1,
      slowMoTimer: 0,
      shakeTimer: 0,
      shakeIntensity: 0,
      cameraMinZ: -38,
      cameraMaxZ: 16,
    };

    this.spawnWave(1);
  }

  private pushImpact(
    kind: RpgImpactEvent['kind'],
    x: number,
    y: number,
    z: number,
    color: string,
    power: number,
    spiritId: SpiritId,
  ): void {
    this.state.impacts.push({
      id: this.nextId++,
      kind,
      x,
      y,
      z,
      color,
      power,
      spiritId,
    });
    if (this.state.impacts.length > 24) {
      this.state.impacts.shift();
    }
  }

  private showBanner(title: string, subtitle: string, color: string, duration = 2.4): void {
    this.state.banner = {
      id: this.nextId++,
      title,
      subtitle,
      color,
      timer: duration,
      maxTimer: duration,
    };
  }

  private spawnWave(waveNum: number): void {
    this.state.wave = waveNum;
    this.currentZoneWaveCleared = false;
    const zone = RPG_ZONES[this.state.zoneIndex];
    const countsByWave = [4, 7, 10, 13, 16, 20];
    const totalCount = countsByWave[clamp(waveNum - 1, 0, countsByWave.length - 1)] ?? 20;

    const minSpawnZ = zone.minZ + 4.5;
    const maxSpawnZ = Math.min(zone.maxZ - 4.0, this.state.hero.z - 6.5);
    const zLow = Math.min(minSpawnZ, maxSpawnZ - 4);
    const zHigh = Math.max(zLow + 2, maxSpawnZ);

    const hasMiniBossWave = waveNum === 2 || waveNum === 3 || waveNum === 4 || waveNum === 5;
    const hasFinalBossWave = waveNum === 6;
    let spawnedBossEntity: RpgEnemyEntity | null = null;

    for (let i = 0; i < totalCount; i++) {
      const isFinalBoss = hasFinalBossWave && i === totalCount - 1;
      const isMiniBoss = hasMiniBossWave && i === totalCount - 1;
      const isBossLike = isFinalBoss || isMiniBoss;
      const isTank = !isBossLike && i % 4 === 2 && waveNum >= 2;
      const isArcher = !isBossLike && !isTank && i % 3 === 1;
      const kind: RpgEnemyKind = isFinalBoss
        ? 'boss'
        : isMiniBoss
          ? 'miniboss'
          : isTank
            ? 'tank'
            : isArcher
              ? 'archer'
              : 'grunt';

      const miniBossArchetype: RpgEnemyEntity['miniBossArchetype'] = isFinalBoss
        ? 'final_king'
        : waveNum === 2
          ? 'neon_warden'
          : waveNum === 3
            ? 'inferno_valkyrie'
            : waveNum === 4
              ? 'temple_sentinel'
              : waveNum === 5
                ? 'lava_titan'
                : undefined;

      const isFieryVariant =
        miniBossArchetype === 'inferno_valkyrie' ||
        miniBossArchetype === 'lava_titan' ||
        miniBossArchetype === 'final_king';

      const spiritId: SpiritId = isFieryVariant
        ? 'bara'
        : SPIRIT_POOL[(waveNum + i) % SPIRIT_POOL.length];
      const sp = SPIRITS[spiritId];
      const lvl = clamp(1 + waveNum + (isFinalBoss ? 4 : isMiniBoss ? 2 : 0), 1, 10);
      const waveMult = (1 + (waveNum - 1) * 0.24) * this.difficultyScale;
      const baseHp =
        kind === 'boss'
          ? 1850
          : kind === 'miniboss'
            ? miniBossArchetype === 'lava_titan'
              ? 1220
              : 980
            : kind === 'tank'
              ? 430
              : kind === 'archer'
                ? 210
                : 275;
      const maxHp = Math.round(baseHp * waveMult);

      const spreadAngle = ((i / Math.max(1, totalCount)) * Math.PI * 1.6) - Math.PI * 0.8;
      const ringDist = isBossLike ? 9.5 : 7.5 + (i % 4) * 3.8;
      const sx = clamp(
        isBossLike
          ? this.state.hero.x * 0.4
          : this.state.hero.x + Math.sin(spreadAngle) * ringDist + (Math.random() - 0.5) * 2.5,
        -RPG_HALF_X + 2.2,
        RPG_HALF_X - 2.2,
      );
      const sz = clamp(
        isBossLike
          ? Math.max(zone.minZ + 5.5, this.state.hero.z - 9.5)
          : zLow + ((i * 0.618) % 1) * (zHigh - zLow),
        zone.minZ + 3.0,
        zone.maxZ - 2.5,
      );

      const bossName = isFinalBoss
        ? 'RAJA ROH KAWAH API'
        : miniBossArchetype === 'neon_warden'
          ? 'MINI-BOSS · PENGAWAL ELIT NEON'
          : miniBossArchetype === 'inferno_valkyrie'
            ? 'MINI-BOSS · VALKYRIE API NERAKA'
            : miniBossArchetype === 'temple_sentinel'
              ? 'MINI-BOSS · PENJAGA KUIL MEGA'
              : 'MINI-BOSS · TITAN LAVA INFERNO';

      const diamondReward =
        kind === 'boss'
          ? 15
          : miniBossArchetype === 'lava_titan'
            ? 12
            : miniBossArchetype === 'temple_sentinel'
              ? 10
              : miniBossArchetype === 'inferno_valkyrie'
                ? 9
                : kind === 'miniboss'
                  ? 8
                  : 0;

      const enemyObj: RpgEnemyEntity = {
        id: this.nextId++,
        kind,
        miniBossArchetype,
        name: isBossLike ? bossName : ENEMY_NAMES[(waveNum + i) % ENEMY_NAMES.length],
        spiritId,
        skinId: isFieryVariant ? sp.skins[sp.skins.length - 1].id : sp.skins[i % sp.skins.length].id,
        spiritLevel: lvl,
        x: sx,
        y: isBossLike ? 14.5 : 0,
        z: sz,
        vx: 0,
        vy: isBossLike ? -24 : 0,
        vz: 0,
        yaw: Math.PI,
        hp: maxHp,
        maxHp,
        atk: Math.round(
          (kind === 'boss' ? 96 : kind === 'miniboss' ? 76 : kind === 'tank' ? 54 : 38) *
            (1 + (waveNum - 1) * 0.14) *
            this.difficultyScale,
        ),
        speed: kind === 'boss' ? 5.8 : miniBossArchetype === 'inferno_valkyrie' ? 6.2 : kind === 'miniboss' ? 5.4 : kind === 'tank' ? 4.4 : kind === 'archer' ? 5.1 : 6.1,
        radius: kind === 'boss' ? 1.2 : miniBossArchetype === 'lava_titan' ? 1.15 : kind === 'miniboss' ? 1.05 : kind === 'tank' ? 0.9 : 0.72,
        scale: kind === 'boss' ? 1.52 : miniBossArchetype === 'lava_titan' ? 1.42 : kind === 'miniboss' ? 1.32 : kind === 'tank' ? 1.18 : 1.0,
        grounded: !isBossLike,
        isEntering: isBossLike,
        action: isBossLike ? 'special_ready' : 'idle',
        actionTime: 0,
        actionDuration: isBossLike ? 1.1 : 0,
        attackCooldown: 0.7 + (i % 5) * 0.25,
        specialCooldown: isBossLike ? 3.2 : 5.2,
        pendingSpecialKind: null,
        targetFirePos: null,
        hitFlash: 0,
        standActive: isBossLike,
        standTimer: isBossLike ? 99 : 0,
        standOffsetX: 0,
        standOffsetZ: isBossLike ? -1.95 : -1.5,
        activeStandSkillKind: isBossLike ? 'aoe_burst' : null,
        didHit: false,
        xpReward: kind === 'boss' ? 280 : kind === 'miniboss' ? 175 : kind === 'tank' ? 68 : 40,
        diamondReward,
        dead: false,
        deathTimer: 0,
      };
      this.state.enemies.push(enemyObj);
      if (isBossLike) spawnedBossEntity = enemyObj;
    }

    this.state.enemiesRemaining = this.livingEnemyCount();
    if (spawnedBossEntity) {
      const isFiery =
        spawnedBossEntity.miniBossArchetype === 'inferno_valkyrie' ||
        spawnedBossEntity.miniBossArchetype === 'lava_titan' ||
        spawnedBossEntity.miniBossArchetype === 'final_king';
      this.state.bossEntranceFx = {
        id: this.nextId++,
        enemyId: spawnedBossEntity.id,
        name: spawnedBossEntity.name,
        subtitle: isFiery
          ? `SERANGAN AOE BERAPI · +${spawnedBossEntity.diamondReward} BERLIAN BONUS`
          : `PENYERU ROH ELIT · +${spawnedBossEntity.diamondReward} BERLIAN BONUS`,
        spiritId: spawnedBossEntity.spiritId,
        color: isFiery ? '#f97316' : '#c084fc',
        isFiery,
        timer: 1.48,
        duration: 1.48,
      };
      this.triggerSlowMo(0.75, 0.48);
      this.callbacks.onBossSpecialWarning?.(spawnedBossEntity.spiritId);
    }

    this.showBanner(
      hasFinalBossWave
        ? `GELOMBANG AKHIR · RAJA ROH & ${totalCount - 1} PENGAWAL!`
        : hasMiniBossWave
          ? `GELOMBANG MINI-BOSS ${waveNum}/${this.state.maxWaves} · BONUS BERLIAN!`
          : `GELOMBANG ${waveNum}/${this.state.maxWaves} · ${totalCount} MUSUH!`,
      hasMiniBossWave ? `${zone.title} · Tumpaskan Mini-Boss untuk Berlian Ekstra!` : zone.title,
      hasFinalBossWave ? '#ef4444' : hasMiniBossWave ? '#f97316' : '#f59e0b',
      2.6,
    );
  }

  private livingEnemyCount(): number {
    let c = 0;
    for (let i = 0; i < this.state.enemies.length; i++) {
      if (!this.state.enemies[i].dead) c++;
    }
    return c;
  }

  private triggerSlowMo(duration: number, scale: number): void {
    this.state.slowMoTimer = Math.max(this.state.slowMoTimer, duration);
    this.state.slowMoScale = Math.min(this.state.slowMoScale, scale);
  }

  public step(rawDt: number, input: RpgInput): void {
    const baseDt = Math.min(0.033, Math.max(0.001, rawDt));
    if (this.state.phase !== 'playing') return;

    if (this.state.slowMoTimer > 0) {
      this.state.slowMoTimer = Math.max(0, this.state.slowMoTimer - baseDt);
      if (this.state.slowMoTimer <= 0) {
        this.state.slowMoScale = 1;
      }
    } else if (this.state.slowMoScale < 1) {
      this.state.slowMoScale = Math.min(1, this.state.slowMoScale + baseDt * 4.5);
    }
    const dt = baseDt * this.state.slowMoScale;

    this.state.time += dt;
    this.state.impacts = [];

    if (this.state.banner) {
      this.state.banner.timer -= baseDt;
      if (this.state.banner.timer <= 0) this.state.banner = null;
    }

    if (this.state.bossEntranceFx) {
      this.state.bossEntranceFx.timer -= baseDt;
      if (this.state.bossEntranceFx.timer <= 0) this.state.bossEntranceFx = null;
    }

    if (this.state.rageScreenFx) {
      this.state.rageScreenFx.timer -= baseDt;
      if (this.state.rageScreenFx.timer <= 0) this.state.rageScreenFx = null;
    }

    if (this.state.shakeTimer > 0) {
      this.state.shakeTimer = Math.max(0, this.state.shakeTimer - baseDt);
    }

    if (this.state.hitStop > 0) {
      this.state.hitStop = Math.max(0, this.state.hitStop - baseDt);
      return;
    }

    // Wall break transition fly-through into next zone
    if (this.state.wallTransition) {
      const wt = this.state.wallTransition;
      wt.timer += dt;
      const p = clamp(wt.timer / wt.duration, 0, 1);
      const hero = this.state.hero;
      hero.invulnTimer = 0.5;
      hero.action = 'dash';
      hero.yaw = 0;
      hero.standActive = true;
      hero.standScale = 1.15;
      hero.z = wt.wallZ + 2.2 - p * 11.5;
      hero.y = Math.sin(p * Math.PI) * 2.2;
      hero.standOffsetX = -Math.sin(hero.yaw) * 1.65;
      hero.standOffsetZ = -Math.cos(hero.yaw) * 1.65;

      if (wt.timer >= wt.duration) {
        const nextZone = RPG_ZONES[wt.zoneIndex];
        this.state.zoneIndex = wt.zoneIndex;
        this.state.arenaId = nextZone.arenaId;
        this.state.cameraMinZ = nextZone.minZ;
        this.state.cameraMaxZ = nextZone.maxZ;
        this.state.wallTransition = null;
        hero.y = 0;
        hero.vy = 0;
        hero.grounded = true;
        hero.action = 'idle';
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.25));
        hero.heat = Math.min(100, hero.heat + 35);
        this.spawnWave(nextZone.waveStart);
      }
      return;
    }

    this.stepHero(dt, input);
    this.stepEnemies(dt);
    this.stepProjectiles(dt);
    this.stepFireZones(dt);
    this.stepOrbs(dt);
    this.stepAlliedStands(dt);
    this.resolveAllOverlaps();
    this.stepWaveAndZoneProgression(dt);
  }

  private getActiveWall(): RpgWallBarrier | null {
    for (let i = 0; i < this.state.walls.length; i++) {
      const w = this.state.walls[i];
      if (!w.broken && w.zoneIndex === this.state.zoneIndex) return w;
    }
    return null;
  }

  private stepHero(dt: number, input: RpgInput): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];

    // Tick timers & gauges
    for (let i = 0; i < 3; i++) {
      if (h.cooldowns[i] > 0) h.cooldowns[i] = Math.max(0, h.cooldowns[i] - dt);
    }
    if (h.specialCharges < h.maxSpecialCharges) {
      h.specialChargeTimer += dt;
      if (h.specialChargeTimer >= 3.4) {
        h.specialChargeTimer = 0;
        h.specialCharges++;
      }
    }
    if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
    if (h.dashTimer > 0) h.dashTimer = Math.max(0, h.dashTimer - dt);
    if (h.comboTimer > 0) {
      h.comboTimer -= dt;
      if (h.comboTimer <= 0) {
        h.comboHits = 0;
        h.comboDamage = 0;
      }
    }
    if (h.standTimer > 0) {
      h.standTimer -= dt;
      if (h.standTimer <= 0 && h.action !== 'special_unleash' && h.action !== 'rage_art') {
        h.standActive = false;
      }
    }
    h.standScale += ((h.standActive ? 1.0 : 0) - h.standScale) * Math.min(1, dt * 14);
    h.heat = Math.min(100, h.heat + dt * 2.2);
    h.teamGauge = Math.min(100, h.teamGauge + dt * 2.8);

    // Direction vector from joystick/keys
    const mag = Math.hypot(input.moveX, input.moveZ);
    const dirX = mag > 0.14 ? input.moveX / mag : 0;
    const dirZ = mag > 0.14 ? input.moveZ / mag : 0;
    if (mag > 0.18 && h.action !== 'hitstun' && h.action !== 'ko') {
      // Three.js +Z is south (screen down), -Z is north (screen up)
      // yaw = atan2(dirX, -dirZ) -> yaw=0 points toward -Z (north)
      h.yaw = Math.atan2(dirX, -dirZ);
    }

    // Always anchor Guardian Spirit cleanly behind hero (zero overlap!)
    const standDist = h.action === 'special_unleash' || h.action === 'rage_art' ? 1.85 : 1.52;
    h.standOffsetX = -Math.sin(h.yaw) * standDist;
    h.standOffsetZ = Math.cos(h.yaw) * standDist;

    // Input action triggers
    const canAct =
      h.action === 'idle' ||
      h.action === 'walk' ||
      h.action === 'block' ||
      (h.action === 'punch' && h.actionTime > h.actionDuration * 0.42) ||
      (h.action === 'kick' && h.actionTime > h.actionDuration * 0.45) ||
      (h.action === 'air_combo' && h.actionTime > h.actionDuration * 0.48);

    if (canAct) {
      if (input.rageArt && (h.heat >= 100 || h.hp / h.maxHp <= 0.35) && h.cooldowns[2] <= 0) {
        this.startHeroRageArt();
      } else if (input.teamCombo && h.teamGauge >= 100) {
        this.startHeroTeamCombo();
      } else if (input.special1 && h.cooldowns[0] <= 0 && h.specialCharges > 0) {
        this.startHeroSpecial(1);
      } else if (input.special2 && h.cooldowns[1] <= 0 && h.specialCharges > 0) {
        this.startHeroSpecial(2);
      } else if (input.dash && h.dashTimer <= 0) {
        this.startHeroDash(dirX, dirZ);
      } else if (input.airCombo) {
        this.startHeroAirCombo(dirX, dirZ);
      } else if (!h.grounded && (input.punch || input.kick)) {
        // Seamless airborne follow-up when pressing attack buttons in mid-air!
        this.startHeroAirCombo(dirX, dirZ);
      } else if (input.kick) {
        this.startHeroMelee('kick', dirX, dirZ);
      } else if (input.punch) {
        this.startHeroMelee('punch', dirX, dirZ);
      }
    }

    h.blocking =
      input.block &&
      h.grounded &&
      (h.action === 'idle' || h.action === 'walk' || h.action === 'block');

    // Movement when idle/walk/air
    if (h.action === 'idle' || h.action === 'walk' || h.action === 'block') {
      const moveSpeed = (h.blocking ? 4.2 : 9.6 + (sp.baseStats.speed - 11.5) * 0.45) * (mag > 0.14 ? 1 : 0);
      h.vx = dirX * moveSpeed;
      h.vz = dirZ * moveSpeed;
      h.action = h.blocking ? 'block' : moveSpeed > 0.5 ? 'walk' : 'idle';
    }

    // Active attack windows
    if (h.action !== 'idle' && h.action !== 'walk' && h.action !== 'block') {
      h.actionTime += dt;

      if (h.action === 'punch' || h.action === 'kick') {
        const hitTime = h.action === 'punch' ? 0.11 : 0.14;
        if (!this.heroHitApplied && h.actionTime >= hitTime) {
          this.heroHitApplied = true;
          this.executeHeroStrike(h.action === 'punch' ? 'light' : 'heavy');
        }
        h.vx *= Math.pow(0.08, dt);
        h.vz *= Math.pow(0.08, dt);
      } else if (h.action === 'air_combo') {
        if (!this.heroHitApplied && h.actionTime >= 0.12) {
          this.heroHitApplied = true;
          this.executeHeroAirStrike();
        }
        h.vx *= Math.pow(0.18, dt);
        h.vz *= Math.pow(0.18, dt);
      } else if (h.action === 'special_ready') {
        h.vx *= Math.pow(0.05, dt);
        h.vz *= Math.pow(0.05, dt);
        if (h.actionTime >= h.actionDuration) {
          this.unleashHeroSpecial();
        }
      } else if (h.action === 'special_unleash') {
        const rushTicks = Math.floor(h.actionTime / 0.11);
        if (rushTicks > this.heroRushHits && this.heroRushHits < 4) {
          this.heroRushHits++;
          this.executeHeroSpecialTick();
        }
        h.vx *= Math.pow(0.1, dt);
        h.vz *= Math.pow(0.1, dt);
      } else if (h.action === 'rage_art') {
        if (!this.heroHitApplied && h.actionTime >= 0.36) {
          this.heroHitApplied = true;
          this.executeHeroRageDetonation();
        }
        h.vx = 0;
        h.vz = 0;
      } else if (h.action === 'dash') {
        // Keep dash momentum high
      }

      if (h.actionTime >= h.actionDuration && h.action !== 'special_ready') {
        h.action = 'idle';
        h.actionTime = 0;
        h.actionDuration = 0;
      }
    }

    // Physics integration + synchronized air hang-time
    const airHover =
      !h.grounded &&
      (h.action === 'air_combo' || h.action === 'special_unleash' || h.action === 'dash');
    const gravity = airHover ? 8.5 : 26.0;
    h.vy -= gravity * dt;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.z += h.vz * dt;

    if (h.y <= 0) {
      if (!h.grounded && h.action === 'air_combo') {
        // Landing slam shockwave
        this.pushImpact('heavy', h.x, 0.2, h.z, sp.skins[0].auraHex, 1.3, h.spiritId);
      }
      h.y = 0;
      h.vy = 0;
      h.grounded = true;
      h.airComboStep = 0;
    }

    // Clamp to unlocked RPG world bounds
    const zone = RPG_ZONES[this.state.zoneIndex];
    const activeWall = this.getActiveWall();
    const minAllowedZ = activeWall ? activeWall.z + 1.15 : RPG_MIN_Z;
    const maxAllowedZ = zone.index === 0 ? RPG_MAX_Z : RPG_ZONES[zone.index].maxZ + 10;
    h.x = clamp(h.x, -RPG_HALF_X + 0.9, RPG_HALF_X - 0.9);
    h.z = clamp(h.z, minAllowedZ, Math.min(RPG_MAX_Z, maxAllowedZ));
  }

  private autoAimTowardNearestTarget(dirX: number, dirZ: number): void {
    const h = this.state.hero;
    if (Math.hypot(dirX, dirZ) > 0.25) {
      h.yaw = Math.atan2(dirX, -dirZ);
      return;
    }
    let bestDist = 7.5;
    let bestYaw = h.yaw;
    for (let i = 0; i < this.state.enemies.length; i++) {
      const e = this.state.enemies[i];
      if (e.dead) continue;
      const d = Math.hypot(e.x - h.x, e.z - h.z);
      if (d < bestDist) {
        bestDist = d;
        bestYaw = Math.atan2(e.x - h.x, -(e.z - h.z));
      }
    }
    const wall = this.getActiveWall();
    if (wall && Math.abs(wall.z - h.z) < 5.5 && bestDist > 5.2) {
      bestYaw = 0; // Face north toward barrier
    }
    h.yaw = bestYaw;
  }

  private startHeroMelee(kind: 'punch' | 'kick', dirX: number, dirZ: number): void {
    const h = this.state.hero;
    this.autoAimTowardNearestTarget(dirX, dirZ);
    this.heroHitApplied = false;
    h.action = kind;
    h.actionTime = 0;
    h.actionDuration = kind === 'punch' ? 0.27 : 0.34;
    h.punchComboStep = (h.punchComboStep + 1) % 3;
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    h.vx = fx * (kind === 'punch' ? 6.2 : 7.8);
    h.vz = fz * (kind === 'punch' ? 6.2 : 7.8);
    if (!h.grounded) {
      h.vy = Math.max(h.vy, 2.2);
    }
  }

  private startHeroAirCombo(dirX: number, dirZ: number): void {
    const h = this.state.hero;
    this.autoAimTowardNearestTarget(dirX, dirZ);
    this.heroHitApplied = false;
    h.action = 'air_combo';
    h.actionTime = 0;

    if (h.grounded || h.y < 0.35) {
      // Stage 1: Sky Uppercut Launch -> lifts Hero, Stand & Enemies together!
      h.airComboStep = 1;
      h.actionDuration = 0.36;
      h.activeStandSkillKind = 'dash_slam';
      h.standActive = true;
      h.standTimer = 1.45;
      h.grounded = false;
      h.vy = 11.4;
      this.callbacks.onAirComboCry?.(h.spiritId, 1);
    } else if (h.airComboStep === 1) {
      // Stage 2: Mid-air Follow-Up Slash + Roh Penjaga Manifestation
      h.airComboStep = 2;
      h.actionDuration = 0.34;
      h.activeStandSkillKind = 'rush';
      h.standActive = true;
      h.standTimer = 1.45;
      h.vy = Math.max(h.vy, 5.2);
      this.callbacks.onAirComboCry?.(h.spiritId, 2);
    } else if (h.airComboStep === 2) {
      // Stage 3: Aerial Roh Penjaga Rush Barrage (Stand multi-hit follow-up!)
      h.airComboStep = 3;
      h.actionDuration = 0.42;
      h.activeStandSkillKind = 'rush';
      h.standActive = true;
      h.standTimer = 1.55;
      h.vy = Math.max(h.vy, 5.6);
      this.callbacks.onAirComboCry?.(h.spiritId, 3);
    } else {
      // Stage 4: Meteor Roh Slam Finisher downward into the ground!
      h.airComboStep = 0;
      h.actionDuration = 0.38;
      h.activeStandSkillKind = 'aoe_burst';
      h.standActive = true;
      h.standTimer = 1.1;
      h.vy = Math.min(h.vy, -13.5);
      this.callbacks.onAirComboCry?.(h.spiritId, 4);
    }

    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    h.vx = fx * 6.4;
    h.vz = fz * 6.4;
  }

  private startHeroDash(dirX: number, dirZ: number): void {
    const h = this.state.hero;
    if (Math.hypot(dirX, dirZ) > 0.15) {
      h.yaw = Math.atan2(dirX, -dirZ);
    }
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    h.action = 'dash';
    h.actionTime = 0;
    h.actionDuration = 0.24;
    h.dashTimer = 0.52;
    h.invulnTimer = 0.24;
    h.vx = fx * 22.5;
    h.vz = fz * 22.5;
    if (!h.grounded) h.vy = Math.max(h.vy, 1.4);
    const sp = SPIRITS[h.spiritId];
    this.pushImpact('hit', h.x, h.y + 0.8, h.z, sp.skins[0].auraHex, 0.85, h.spiritId);
  }

  private startHeroSpecial(slot: 1 | 2): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    const skill = sp.skills[slot - 1];
    this.autoAimTowardNearestTarget(0, 0);
    h.specialCharges = Math.max(0, h.specialCharges - 1);
    h.cooldowns[slot - 1] = skill.cooldown * 0.65;
    h.action = 'special_ready';
    h.actionTime = 0;
    h.actionDuration = 0.22;
    h.pendingSkillSlot = slot;
    h.pendingSkillKind = skill.kind;
    h.activeStandSkillKind = skill.kind;
    h.standActive = true;
    h.standTimer = 2.0;
    h.invulnTimer = 0.45;
    this.callbacks.onSummonCry?.(h.spiritId, 'normal');
  }

  private unleashHeroSpecial(): void {
    const h = this.state.hero;
    const slot = h.pendingSkillSlot ?? 1;
    const sp = SPIRITS[h.spiritId];
    const skill = sp.skills[slot - 1];
    h.action = 'special_unleash';
    h.actionTime = 0;
    h.actionDuration = 0.52;
    this.heroRushHits = 0;
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    if (skill.kind === 'dash_slam') {
      h.vx = fx * 15;
      h.vz = fz * 15;
    }
    if (skill.kind === 'projectile') {
      this.state.projectiles.push({
        id: this.nextId++,
        ownerIsHero: true,
        spiritId: h.spiritId,
        x: h.x + fx * 1.1,
        y: h.y + 1.0,
        z: h.z + fz * 1.1,
        vx: fx * 22,
        vz: fz * 22,
        radius: 1.45,
        damage: Math.round(135 * getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.12)),
        color: skill.auraHex,
        life: 1.6,
      });
    }
    this.callbacks.onSpecialUnleash?.(slot, h.spiritId);
  }

  private startHeroRageArt(): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    h.heat = 0;
    h.cooldowns[2] = 9;
    h.action = 'rage_art';
    h.actionTime = 0;
    h.actionDuration = 0.95;
    h.activeStandSkillKind = 'aoe_burst';
    h.standActive = true;
    h.standTimer = 2.6;
    h.invulnTimer = 1.25;
    this.heroHitApplied = false;
    this.state.rageScreenFx = {
      id: this.nextId++,
      spiritId: h.spiritId,
      color: sp.skins[0].auraHex,
      phase: 'startup',
      timer: 1.05,
    };
    this.callbacks.onRageStart?.(h.spiritId);
  }

  private startHeroTeamCombo(): void {
    const h = this.state.hero;
    h.teamGauge = 0;
    h.action = 'team_combo';
    h.actionTime = 0;
    h.actionDuration = 0.8;
    h.invulnTimer = 1.0;
    h.standActive = true;
    h.standTimer = 2.2;

    // Summon all 5 Guardian Spirits in a ring around Hero
    SPIRIT_POOL.forEach((spId, idx) => {
      const ang = h.yaw + ((idx - 2) * Math.PI * 0.36);
      this.state.alliedStands.push({
        id: this.nextId++,
        spiritId: spId,
        x: h.x + Math.sin(ang) * 3.1,
        y: 0.3,
        z: h.z - Math.cos(ang) * 3.1,
        yaw: ang,
        life: 0,
        maxLife: 1.35,
        actionKind: idx % 2 === 0 ? 'rush' : 'aoe_burst',
      });
    });

    // Heavy wide AoE cleave around Hero + damage active wall
    const lvlScale = getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.14);
    this.damageEnemiesInRadius(h.x, h.z, 9.2, Math.round(280 * lvlScale), 7.5, 6.2, 'special');
    this.damageWallInRange(9.2, Math.round(320 * lvlScale));
    this.state.shakeTimer = 0.42;
    this.state.shakeIntensity = 0.52;
    this.callbacks.onTeamComboStart?.(h.spiritId);
    this.showBanner('SERANGAN 5 ROH BERSATU!', 'Semua Roh Penjaga menyerang serentak!', '#38bdf8', 1.8);
  }

  private executeHeroStrike(kind: 'light' | 'heavy'): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    const reachX = h.x + fx * 1.95;
    const reachZ = h.z + fz * 1.95;
    const scale = getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.12);
    const dmg = Math.round((kind === 'light' ? 58 : 96) * scale * (1 + h.punchComboStep * 0.12));
    const hitCount = this.damageEnemiesInRadius(
      reachX,
      reachZ,
      kind === 'light' ? 2.55 : 2.95,
      dmg,
      kind === 'light' ? 3.2 : 5.4,
      !h.grounded ? 3.6 : kind === 'heavy' ? 2.4 : 0,
      kind === 'light' ? 'hit' : 'heavy',
    );
    const wallHit = this.damageWallInRange(3.4, dmg);
    if (hitCount > 0 || wallHit) {
      h.heat = Math.min(100, h.heat + (kind === 'light' ? 6 : 11));
      h.teamGauge = Math.min(100, h.teamGauge + 7);
      this.callbacks.onHit?.(kind, h.spiritId, h.punchComboStep, !h.grounded, h.airComboStep);
      if (kind === 'heavy') {
        this.state.hitStop = 0.032;
        this.state.shakeTimer = 0.16;
        this.state.shakeIntensity = 0.22;
      }
    }
    this.pushImpact(
      kind === 'light' ? 'hit' : 'heavy',
      reachX,
      h.y + 1.0,
      reachZ,
      sp.skins[0].auraHex,
      kind === 'light' ? 0.9 : 1.35,
      h.spiritId,
    );
  }

  private executeHeroAirStrike(): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    const cx = h.x + fx * 1.9;
    const cz = h.z + fz * 1.9;
    const scale = getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.12);

    const isSpiritBarrage = h.airComboStep === 3;
    const isSlamFinisher = h.airComboStep === 0;
    const dmg = Math.round((isSlamFinisher ? 145 : isSpiritBarrage ? 118 : 88) * scale);
    const radius = isSlamFinisher ? 4.8 : isSpiritBarrage ? 4.2 : 3.6;
    const liftVy = isSlamFinisher ? 6.5 : isSpiritBarrage ? 7.8 : 9.6;

    // Launch or keep caught enemies airborne WITH the Hero + Roh Penjaga!
    const hits = this.damageEnemiesInRadius(cx, cz, radius, dmg, isSlamFinisher ? 5.2 : 2.0, liftVy, 'air_launch');
    this.damageWallInRange(radius + 0.4, Math.round(dmg * 1.25));
    if (hits > 0) {
      if (!isSlamFinisher) {
        h.vy = Math.max(h.vy, 5.2); // Suspend hero + enemies together in mid-air!
      }
      if (isSpiritBarrage || isSlamFinisher) {
        this.triggerSlowMo(isSlamFinisher ? 0.45 : 0.32, isSlamFinisher ? 0.34 : 0.42);
        this.state.shakeTimer = 0.24;
        this.state.shakeIntensity = isSlamFinisher ? 0.44 : 0.28;
        this.callbacks.onHit?.('heavy', h.spiritId, h.comboHits, true, isSlamFinisher ? 4 : 3);
      } else {
        this.callbacks.onHit?.('heavy', h.spiritId, h.comboHits, true, h.airComboStep);
      }
      this.state.hitStop = isSlamFinisher ? 0.045 : 0.026;
    }
    this.pushImpact(
      isSpiritBarrage || isSlamFinisher ? 'special' : 'air_launch',
      cx,
      h.y + 1.4,
      cz,
      sp.skins[0].auraHex,
      isSlamFinisher ? 1.9 : 1.5,
      h.spiritId,
    );
  }

  private executeHeroSpecialTick(): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    const fx = Math.sin(h.yaw);
    const fz = -Math.cos(h.yaw);
    const cx = h.x + fx * 2.6;
    const cz = h.z + fz * 2.6;
    const scale = getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.12);
    const dmg = Math.round(62 * scale);
    const hits = this.damageEnemiesInRadius(cx, cz, 4.2, dmg, 4.2, 2.4, 'special');
    this.damageWallInRange(4.8, Math.round(dmg * 1.3));
    if (hits > 0) {
      this.callbacks.onHit?.('special', h.spiritId);
      this.state.shakeTimer = 0.14;
      this.state.shakeIntensity = 0.24;
      if (this.heroRushHits >= 3) {
        this.triggerSlowMo(0.38, 0.36);
      }
    }
    this.pushImpact('special', cx, h.y + 1.1, cz, sp.skins[0].auraHex, 1.5, h.spiritId);
  }

  private executeHeroRageDetonation(): void {
    const h = this.state.hero;
    const sp = SPIRITS[h.spiritId];
    const scale = getSpiritPowerScale(h.spiritLevel) * (1 + (h.level - 1) * 0.15);
    const dmg = Math.round(420 * scale);
    const hits = this.damageEnemiesInRadius(h.x, h.z, 11.5, dmg, 10.5, 7.2, 'rage');
    this.damageWallInRange(11.5, Math.round(dmg * 1.35));
    this.state.rageScreenFx = {
      id: this.nextId++,
      spiritId: h.spiritId,
      color: sp.skins[0].auraHex,
      phase: 'impact',
      timer: 0.72,
    };
    this.state.shakeTimer = 0.55;
    this.state.shakeIntensity = 0.68;
    this.state.hitStop = 0.06;
    // Cinematic Slow-Motion + Hero Camera Zoom whenever Rage Art impacts!
    this.triggerSlowMo(hits > 0 ? 0.92 : 0.45, hits > 0 ? 0.22 : 0.4);
    this.pushImpact('rage', h.x, h.y + 1.2, h.z, sp.skins[0].auraHex, 2.6, h.spiritId);
    this.callbacks.onRageImpact?.(h.spiritId);
    this.callbacks.onHit?.('rage', h.spiritId);
  }

  private damageEnemiesInRadius(
    cx: number,
    cz: number,
    radius: number,
    dmg: number,
    knockback: number,
    liftVy: number,
    impactKind: RpgImpactEvent['kind'],
  ): number {
    const h = this.state.hero;
    let count = 0;
    for (let i = 0; i < this.state.enemies.length; i++) {
      const e = this.state.enemies[i];
      if (e.dead) continue;
      const dx = e.x - cx;
      const dz = e.z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius + e.radius) {
        count++;
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.22;
        e.action = 'hitstun';
        e.actionTime = 0;
        e.actionDuration = 0.34;
        const nx = dist > 0.05 ? dx / dist : Math.sin(h.yaw);
        const nz = dist > 0.05 ? dz / dist : -Math.cos(h.yaw);
        e.vx = nx * knockback;
        e.vz = nz * knockback;
        if (liftVy > 0) {
          e.grounded = false;
          e.vy = Math.max(e.vy, liftVy);
        }
        h.comboHits++;
        h.comboTimer = 2.6;
        h.comboDamage += dmg;
        h.damageDealt += dmg;
        if (h.comboHits > h.maxCombo) h.maxCombo = h.comboHits;

        this.pushImpact(
          impactKind,
          e.x,
          e.y + 1.1,
          e.z,
          SPIRITS[h.spiritId].skins[0].auraHex,
          impactKind === 'rage' ? 1.8 : 1.0,
          h.spiritId,
        );

        if (e.hp <= 0) {
          this.killEnemy(e);
        }
      }
    }
    return count;
  }

  private damageWallInRange(radius: number, dmg: number): boolean {
    const wall = this.getActiveWall();
    if (!wall) return false;
    const h = this.state.hero;
    if (Math.abs(h.z - wall.z) > radius + 1.6) return false;

    const mult = wall.vulnerable ? 2.6 : 0.75;
    const finalDmg = Math.max(12, Math.round(dmg * mult));
    wall.hp = Math.max(0, wall.hp - finalDmg);
    wall.hitFlash = 0.22;
    this.pushImpact('wall_crack', h.x, 1.8, wall.z + 0.5, '#f59e0b', 1.35, h.spiritId);
    if (wall.hp > 0) {
      this.callbacks.onWallBreak?.(h.spiritId, false);
    } else if (!wall.broken) {
      this.breakWall(wall);
    }
    return true;
  }

  private breakWall(wall: RpgWallBarrier): void {
    wall.broken = true;
    const fromZone = RPG_ZONES[wall.zoneIndex];
    const nextZoneIdx = Math.min(RPG_ZONES.length - 1, wall.zoneIndex + 1);
    const toZone = RPG_ZONES[nextZoneIdx];

    // Auto-clear any straggler enemies in old zone so wave stays clean
    for (let i = 0; i < this.state.enemies.length; i++) {
      const e = this.state.enemies[i];
      if (!e.dead) {
        e.hp = 0;
        this.killEnemy(e);
      }
    }

    this.state.wallTransition = {
      fromArenaId: fromZone.arenaId,
      toArenaId: toZone.arenaId,
      zoneIndex: nextZoneIdx,
      timer: 0,
      duration: 1.55,
      wallZ: wall.z,
    };
    this.state.shakeTimer = 0.65;
    this.state.shakeIntensity = 0.72;
    this.pushImpact('wall_break', this.state.hero.x, 2.2, wall.z, '#fb923c', 2.6, this.state.hero.spiritId);
    this.showBanner(
      'TEMBUS DINDING! · PINDAH KE ZON BARU',
      toZone.title,
      '#fb923c',
      2.2,
    );
    this.callbacks.onWallBreak?.(this.state.hero.spiritId, true);
  }

  private killEnemy(e: RpgEnemyEntity): void {
    e.dead = true;
    e.deathTimer = 0.55;
    e.action = 'ko';
    this.state.hero.kills++;
    this.grantHeroXp(e.xpReward);

    if (e.diamondReward > 0) {
      this.state.hero.miniBossesDefeated++;
      this.state.hero.bonusDiamonds += e.diamondReward;
      this.pushImpact('level_up', e.x, 1.8, e.z, '#22d3ee', 2.2, e.spiritId);
      this.showBanner(
        `${e.kind === 'boss' ? 'RAJA ROH TEWAS!' : 'MINI-BOSS TEWAS!'} +${e.diamondReward} BERLIAN BONUS!`,
        `Ganjaran berlian tambahan disimpan (+${this.state.hero.bonusDiamonds} jumlah bonus)`,
        '#22d3ee',
        2.6,
      );
      // Drop double cache (Heal + Heat)
      this.state.orbs.push(
        {
          id: this.nextId++,
          kind: 'heal',
          x: e.x - 1.0,
          y: 0.45,
          z: e.z,
          amount: 340,
          life: 16,
        },
        {
          id: this.nextId++,
          kind: 'heat',
          x: e.x + 1.0,
          y: 0.45,
          z: e.z,
          amount: 45,
          life: 16,
        },
      );
      return;
    }

    // Drop useful orbs
    const roll = Math.random();
    if (roll < 0.42) {
      this.state.orbs.push({
        id: this.nextId++,
        kind: roll < 0.22 ? 'heal' : 'heat',
        x: e.x,
        y: 0.45,
        z: e.z,
        amount: roll < 0.22 ? 210 : 24,
        life: 14,
      });
    }
  }

  private grantHeroXp(amount: number): void {
    const h = this.state.hero;
    h.xp += amount;
    while (h.xp >= h.nextXp) {
      h.xp -= h.nextXp;
      h.level++;
      h.nextXp = Math.round(h.nextXp * 1.35);
      h.maxHp += 260;
      h.hp = Math.min(h.maxHp, h.hp + 450);
      this.pushImpact('level_up', h.x, 1.5, h.z, '#fde047', 1.8, h.spiritId);
      this.showBanner(`NAIK TAHAP LV.${h.level}!`, 'Kuasa & HP Pemanggil bertambah!', '#fde047', 1.8);
    }
  }

  private stepEnemies(dt: number): void {
    const h = this.state.hero;
    const zone = RPG_ZONES[this.state.zoneIndex];
    const activeWall = this.getActiveWall();
    const minZ = activeWall ? activeWall.z + 1.4 : zone.minZ;

    for (let i = this.state.enemies.length - 1; i >= 0; i--) {
      const e = this.state.enemies[i];
      if (e.dead) {
        e.deathTimer -= dt;
        e.y = Math.max(0, e.y);
        if (e.deathTimer <= 0) {
          this.state.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.specialCooldown > 0) e.specialCooldown = Math.max(0, e.specialCooldown - dt);

      const isBossLike = e.kind === 'boss' || e.kind === 'miniboss';
      // Anchor enemy Guardian Spirit behind miniboss & boss
      e.standOffsetX = -Math.sin(e.yaw) * (isBossLike ? 2.1 : 1.5);
      e.standOffsetZ = Math.cos(e.yaw) * (isBossLike ? 2.1 : 1.5);

      if (e.isEntering) {
        e.actionTime += dt;
        e.vy -= 36 * dt;
        e.y += e.vy * dt;
        if (e.y <= 0) {
          e.y = 0;
          e.vy = 0;
          e.grounded = true;
          e.isEntering = false;
          e.action = 'idle';
          e.activeStandSkillKind = null;
          this.state.shakeTimer = 0.42;
          this.state.shakeIntensity = 0.52;
          this.pushImpact(
            'rage',
            e.x,
            0.35,
            e.z,
            e.miniBossArchetype === 'inferno_valkyrie' || e.miniBossArchetype === 'lava_titan' || e.kind === 'boss'
              ? '#f97316'
              : '#c084fc',
            2.4,
            e.spiritId,
          );
          this.callbacks.onHit?.('rage', e.spiritId);
        }
        continue;
      }

      const dx = h.x - e.x;
      const dz = h.z - e.z;
      const dist = Math.hypot(dx, dz);

      if (e.action === 'hitstun') {
        e.actionTime += dt;
        e.vx *= Math.pow(0.08, dt);
        e.vz *= Math.pow(0.08, dt);
        if (e.actionTime >= e.actionDuration && e.grounded) {
          e.action = 'idle';
        }
      } else if (e.action === 'special_ready') {
        e.actionTime += dt;
        e.vx *= Math.pow(0.05, dt);
        e.vz *= Math.pow(0.05, dt);
        if (dist > 0.05) e.yaw = Math.atan2(dx, -dz);
        if (e.actionTime >= e.actionDuration) {
          e.action = 'special_unleash';
          e.actionTime = 0;
          e.actionDuration = 0.56;
          e.didHit = false;
          const nx = dist > 0.05 ? dx / dist : 0;
          const nz = dist > 0.05 ? dz / dist : 1;
          if (e.pendingSpecialKind === 'slam') {
            e.vx = nx * 13.5;
            e.vz = nz * 13.5;
          }
        }
      } else if (e.action === 'special_unleash') {
        e.actionTime += dt;
        e.vx *= Math.pow(0.12, dt);
        e.vz *= Math.pow(0.12, dt);
        if (!e.didHit && e.actionTime >= 0.16) {
          e.didHit = true;
          const spCol = SPIRITS[e.spiritId].skins[0].auraHex;
          if (e.pendingSpecialKind === 'fire_aoe') {
            // Fiery Area-of-Effect Inferno Eruption + lingering Magma Burn Pool!
            const fPos = e.targetFirePos || { x: h.x, z: h.z };
            const aoeRadius = e.kind === 'boss' || e.miniBossArchetype === 'lava_titan' ? 5.2 : 4.4;
            this.state.fireZones.push({
              id: this.nextId++,
              x: fPos.x,
              z: fPos.z,
              radius: aoeRadius,
              timer: 4.0,
              maxTimer: 4.0,
              damage: Math.round(e.atk * 0.36),
              tickTimer: 0.45,
              spiritId: e.spiritId,
            });
            this.pushImpact('rage', fPos.x, 0.45, fPos.z, '#f97316', 2.35, e.spiritId);
            this.pushImpact('special', e.x, e.y + 1.1, e.z, '#ef4444', 1.75, e.spiritId);
            this.state.shakeTimer = 0.36;
            this.state.shakeIntensity = 0.46;
            this.callbacks.onHit?.('rage', e.spiritId);
            if (Math.hypot(h.x - fPos.x, h.z - fPos.z) <= aoeRadius && h.y < 1.55) {
              this.damageHero(Math.round(e.atk * 1.38), h.x - fPos.x, h.z - fPos.z, e.spiritId);
            }
          } else if (e.pendingSpecialKind === 'barrage') {
            // 3-Way Roh Penjaga Projectile Fan!
            const baseAngle = Math.atan2(dx, dz);
            [-0.28, 0, 0.28].forEach((offsetAng) => {
              const ang = baseAngle + offsetAng;
              this.state.projectiles.push({
                id: this.nextId++,
                ownerIsHero: false,
                spiritId: e.spiritId,
                x: e.x + Math.sin(ang) * 1.1,
                y: 1.05,
                z: e.z + Math.cos(ang) * 1.1,
                vx: Math.sin(ang) * 15.2,
                vz: Math.cos(ang) * 15.2,
                radius: 0.95,
                damage: Math.round(e.atk * 1.15),
                color: spCol,
                life: 2.3,
              });
            });
            this.pushImpact('special', e.x, e.y + 1.2, e.z, spCol, 1.5, e.spiritId);
          } else {
            // Mini-Boss / Boss Tectonic Shockwave Slam!
            this.pushImpact('special', e.x, 0.45, e.z, spCol, 2.1, e.spiritId);
            this.state.shakeTimer = 0.28;
            this.state.shakeIntensity = 0.38;
            this.callbacks.onHit?.('rage', e.spiritId);
            if (dist < 4.5 && Math.abs(h.y - e.y) < 2.2) {
              this.damageHero(Math.round(e.atk * 1.45), dx, dz, e.spiritId);
            }
          }
        }
        if (e.actionTime >= e.actionDuration) {
          e.action = 'idle';
          e.activeStandSkillKind = null;
          e.pendingSpecialKind = null;
          e.targetFirePos = null;
        }
      } else if (e.action === 'punch' || e.action === 'kick') {
        e.actionTime += dt;
        e.vx *= Math.pow(0.08, dt);
        e.vz *= Math.pow(0.08, dt);
        if (!e.didHit && e.actionTime >= 0.22) {
          e.didHit = true;
          if (e.kind === 'archer') {
            const nx = dist > 0.05 ? dx / dist : 0;
            const nz = dist > 0.05 ? dz / dist : 1;
            this.state.projectiles.push({
              id: this.nextId++,
              ownerIsHero: false,
              spiritId: e.spiritId,
              x: e.x + nx * 0.9,
              y: 1.0,
              z: e.z + nz * 0.9,
              vx: nx * 13.5,
              vz: nz * 13.5,
              radius: 0.75,
              damage: e.atk,
              color: SPIRITS[e.spiritId].skins[0].auraHex,
              life: 2.0,
            });
          } else if (dist < e.radius + 1.95 && Math.abs(h.y - e.y) < 1.8) {
            this.damageHero(e.atk, dx, dz, e.spiritId);
          }
        }
        if (e.actionTime >= e.actionDuration) {
          e.action = 'idle';
        }
      } else {
        // Chase or range-keep AI
        if (dist > 0.05) {
          e.yaw = Math.atan2(dx, -dz);
        }

        // Mini-Boss & Boss Special Attack trigger (including Fiery AoE Eruptions!)
        if (isBossLike && e.specialCooldown <= 0 && e.grounded && dist < 13.5) {
          const prefersFire =
            e.miniBossArchetype === 'inferno_valkyrie' ||
            e.miniBossArchetype === 'lava_titan' ||
            e.kind === 'boss' ||
            Math.random() < 0.45;
          e.action = 'special_ready';
          e.actionTime = 0;
          e.actionDuration = prefersFire ? 0.76 : 0.62;
          e.specialCooldown = e.kind === 'boss' ? 4.4 : 5.2;
          e.pendingSpecialKind = prefersFire ? 'fire_aoe' : dist > 4.4 ? 'barrage' : 'slam';
          e.targetFirePos = prefersFire ? { x: h.x, z: h.z } : null;
          e.activeStandSkillKind =
            e.pendingSpecialKind === 'barrage'
              ? 'projectile'
              : e.pendingSpecialKind === 'fire_aoe'
                ? 'aoe_burst'
                : 'dash_slam';
          e.vx = 0;
          e.vz = 0;
          this.pushImpact(
            'special',
            prefersFire ? h.x : e.x,
            prefersFire ? 0.35 : e.y + 1.2,
            prefersFire ? h.z : e.z,
            prefersFire ? '#f97316' : '#ef4444',
            1.35,
            e.spiritId,
          );
          this.callbacks.onBossSpecialWarning?.(e.spiritId);
        } else {
          const preferredDist = e.kind === 'archer' ? 7.8 : e.radius + 1.35;
          if (dist > preferredDist) {
            const nx = dx / Math.max(0.05, dist);
            const nz = dz / Math.max(0.05, dist);
            e.vx = nx * e.speed;
            e.vz = nz * e.speed;
            e.action = 'walk';
          } else {
            e.vx = 0;
            e.vz = 0;
            if (e.attackCooldown <= 0 && e.grounded) {
              e.action = isBossLike ? 'kick' : 'punch';
              e.actionTime = 0;
              e.actionDuration = 0.56;
              e.didHit = false;
              e.attackCooldown = e.kind === 'boss' ? 1.1 : e.kind === 'miniboss' ? 1.25 : 1.55;
            } else {
              e.action = 'idle';
            }
          }
        }
      }

      // Gravity (synchronized slower fall when juggled!)
      const enemyAirGravity = !e.grounded && e.action === 'hitstun' ? 9.2 : 25.0;
      e.vy -= enemyAirGravity * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      if (e.y <= 0) {
        e.y = 0;
        e.vy = 0;
        e.grounded = true;
      }
      e.x = clamp(e.x, -RPG_HALF_X + 1.0, RPG_HALF_X - 1.0);
      e.z = clamp(e.z, minZ, RPG_MAX_Z - 1.0);
    }

    this.state.enemiesRemaining = this.livingEnemyCount();
  }

  private damageHero(dmg: number, dirX: number, dirZ: number, attackerSpirit: SpiritId): void {
    const h = this.state.hero;
    if (h.invulnTimer > 0) return;

    const finalDmg = h.blocking ? Math.round(dmg * 0.25) : dmg;
    h.hp = Math.max(0, h.hp - finalDmg);
    if (h.blocking) {
      this.callbacks.onBlock?.();
    } else {
      this.callbacks.onHit?.('light', attackerSpirit);
      this.state.shakeTimer = 0.12;
      this.state.shakeIntensity = 0.16;
    }

    const d = Math.hypot(dirX, dirZ) || 1;
    h.vx += (dirX / d) * (h.blocking ? 2.0 : 4.2);
    h.vz += (dirZ / d) * (h.blocking ? 2.0 : 4.2);
    this.pushImpact('hit', h.x, h.y + 1.0, h.z, '#ef4444', 0.9, attackerSpirit);

    if (h.hp <= 0) {
      this.state.phase = 'defeat';
      this.callbacks.onDefeat?.();
    }
  }

  private stepProjectiles(dt: number): void {
    const h = this.state.hero;
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const p = this.state.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.life <= 0 || Math.abs(p.x) > RPG_HALF_X + 2 || p.z < RPG_MIN_Z - 2 || p.z > RPG_MAX_Z + 2) {
        this.state.projectiles.splice(i, 1);
        continue;
      }

      if (p.ownerIsHero) {
        let hitSomething = false;
        for (let j = 0; j < this.state.enemies.length; j++) {
          const e = this.state.enemies[j];
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.z - p.z) <= p.radius + e.radius) {
            this.damageEnemiesInRadius(p.x, p.z, p.radius * 1.4, p.damage, 4.5, 2.0, 'special');
            hitSomething = true;
            break;
          }
        }
        const wall = this.getActiveWall();
        if (!hitSomething && wall && Math.abs(p.z - wall.z) < 1.3) {
          this.damageWallInRange(4.0, p.damage);
          hitSomething = true;
        }
        if (hitSomething) {
          this.state.projectiles.splice(i, 1);
        }
      } else {
        if (Math.hypot(h.x - p.x, h.z - p.z) <= p.radius + 0.65 && h.y < 1.6) {
          this.damageHero(p.damage, p.vx, p.vz, p.spiritId);
          this.state.projectiles.splice(i, 1);
        }
      }
    }
  }

  private stepFireZones(dt: number): void {
    const h = this.state.hero;
    for (let i = this.state.fireZones.length - 1; i >= 0; i--) {
      const fz = this.state.fireZones[i];
      fz.timer -= dt;
      fz.tickTimer -= dt;
      if (fz.timer <= 0) {
        this.state.fireZones.splice(i, 1);
        continue;
      }
      if (fz.tickTimer <= 0) {
        fz.tickTimer = 0.48;
        this.pushImpact(
          'heavy',
          fz.x + (Math.random() - 0.5) * fz.radius * 0.8,
          0.35,
          fz.z + (Math.random() - 0.5) * fz.radius * 0.8,
          '#fb923c',
          0.95,
          fz.spiritId,
        );
        if (Math.hypot(h.x - fz.x, h.z - fz.z) <= fz.radius && h.y < 1.35) {
          this.damageHero(fz.damage, h.x - fz.x, h.z - fz.z, fz.spiritId);
        }
      }
    }
  }

  private stepOrbs(dt: number): void {
    const h = this.state.hero;
    for (let i = this.state.orbs.length - 1; i >= 0; i--) {
      const o = this.state.orbs[i];
      o.life -= dt;
      if (o.life <= 0) {
        this.state.orbs.splice(i, 1);
        continue;
      }
      const dx = h.x - o.x;
      const dz = h.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.5 && d > 0.05) {
        o.x += (dx / d) * 11 * dt;
        o.z += (dz / d) * 11 * dt;
      }
      if (d < 1.15) {
        if (o.kind === 'heal') {
          h.hp = Math.min(h.maxHp, h.hp + o.amount);
        } else if (o.kind === 'heat') {
          h.heat = Math.min(100, h.heat + o.amount);
          h.teamGauge = Math.min(100, h.teamGauge + 12);
        } else {
          this.grantHeroXp(o.amount);
        }
        this.pushImpact('pickup', h.x, 1.0, h.z, o.kind === 'heal' ? '#34d399' : '#fbbf24', 0.8, h.spiritId);
        this.state.orbs.splice(i, 1);
      }
    }
  }

  private stepAlliedStands(dt: number): void {
    for (let i = this.state.alliedStands.length - 1; i >= 0; i--) {
      const a = this.state.alliedStands[i];
      a.life += dt;
      if (a.life >= a.maxLife) {
        this.state.alliedStands.splice(i, 1);
      }
    }
  }

  /** Strict anti-overlap circle solver across Hero + all Enemies */
  private resolveAllOverlaps(): void {
    const h = this.state.hero;
    const enemies = this.state.enemies;

    // 1. Hero vs each living Enemy
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      // Allow jumping cleanly above if well separated vertically
      if (Math.abs(h.y - e.y) > 1.75) continue;

      const minDist = 0.72 + e.radius;
      const dx = e.x - h.x;
      const dz = e.z - h.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        const nx = dist > 0.01 ? dx / dist : ((e.id % 2 === 0 ? 1 : -1) * 0.707);
        const nz = dist > 0.01 ? dz / dist : 0.707;
        const push = minDist - dist;
        h.x -= nx * push * 0.35;
        h.z -= nz * push * 0.35;
        e.x += nx * push * 0.65;
        e.z += nz * push * 0.65;
      }
    }

    // 2. Enemy vs Enemy separation (prevents enemy hordes clumping into one mesh!)
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j];
        if (b.dead) continue;
        if (Math.abs(a.y - b.y) > 1.75) continue;
        const minDist = a.radius + b.radius + 0.12;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist) {
          const nx = dist > 0.01 ? dx / dist : ((i + j) % 2 === 0 ? 1 : -1);
          const nz = dist > 0.01 ? dz / dist : 0.25;
          const half = (minDist - dist) * 0.5;
          a.x -= nx * half;
          a.z -= nz * half;
          b.x += nx * half;
          b.z += nz * half;
        }
      }
    }
  }

  private stepWaveAndZoneProgression(dt: number): void {
    const zone = RPG_ZONES[this.state.zoneIndex];
    const activeWall = this.getActiveWall();

    // Update wall flash timers
    for (let i = 0; i < this.state.walls.length; i++) {
      if (this.state.walls[i].hitFlash > 0) {
        this.state.walls[i].hitFlash = Math.max(0, this.state.walls[i].hitFlash - dt);
      }
    }

    if (this.livingEnemyCount() > 0) return;

    // All enemies in current wave defeated!
    if (this.state.wave < zone.waveEnd) {
      this.waveSpawnDelay += dt;
      if (this.waveSpawnDelay >= 1.1) {
        this.waveSpawnDelay = 0;
        this.callbacks.onWaveClear?.(this.state.wave);
        this.spawnWave(this.state.wave + 1);
      }
      return;
    }

    // Zone cleared!
    if (activeWall) {
      if (!activeWall.vulnerable) {
        activeWall.vulnerable = true;
        this.currentZoneWaveCleared = true;
        this.callbacks.onWaveClear?.(this.state.wave);
        this.showBanner(
          'ZON BERSIH! HANCURKAN DINDING!',
          'Pergi ke Dinding Utara & serang untuk masuk ke Zon Seterusnya!',
          '#34d399',
          3.4,
        );
      }
      return;
    }

    // Final Wave 6 in Zone 3 cleared -> Victory!
    if (!this.currentZoneWaveCleared) {
      this.currentZoneWaveCleared = true;
      this.state.phase = 'victory';
      this.callbacks.onVictory?.();
    }
  }
}
