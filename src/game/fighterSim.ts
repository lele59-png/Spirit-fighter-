import { BOT_DIFFICULTY_MAP } from '../data/arenaConfig.ts';
import { getSpiritGradeInfo, SPIRIT_FINISHER_SCRIPTS, SPIRITS, SPIRIT_LIST } from '../data/spirits.ts';
import {
  FightCalloutKind,
  FighterAction,
  FighterInput,
  FighterSimEntity,
  FightImpactEvent,
  FightSnapshot,
  FinisherDialogueLine,
  HitHeight,
} from '../types/fighter.ts';
import { ArenaStageId, BotDifficulty, GameMode, SpiritId } from '../types/game.ts';

export const STAGE_HALF_X = 7.4;
export const STAGE_MAX_Y = 7.6;
export const GRAVITY = -28;
export const FIGHTER_MIN_SEP = 1.44;
export const ROUND_SECONDS = 99;
const ARENA_CYCLE: ArenaStageId[] = ['bandar_malam', 'kuil_purba', 'gunung_berapi'];

export interface FighterAudioHook {
  onHit?: (
    kind: 'light' | 'heavy' | 'launcher' | 'counter' | 'wall',
    spiritId: SpiritId,
    comboStep?: number,
    isAirborne?: boolean,
    airStep?: number,
  ) => void;
  onBlock?: () => void;
  onParry?: () => void;
  onSummonCry?: (spiritId: SpiritId, isEnemy: boolean, intensity: number) => void;
  onAirComboCry?: (spiritId: SpiritId, airStep: number, isEnemy: boolean) => void;
  onWallCrash?: (spiritId: SpiritId, isStageBreak: boolean, isEnemy: boolean) => void;
  onSpecialReady?: (spiritId: SpiritId, isEnemy: boolean) => void;
  onSpecialUnleash?: (slot: 1 | 2 | 3, spiritId: SpiritId, isPlayer: boolean) => void;
  onRageStart?: (spiritId: SpiritId, isEnemy: boolean) => void;
  onRageImpact?: (spiritId: SpiritId, hitCount: number) => void;
  onTeamComboStart?: (leadSpiritId: SpiritId, isEnemy: boolean) => void;
  onFinisherStart?: (spiritId: SpiritId, isEnemy: boolean) => void;
  onFinisherImpact?: (spiritId: SpiritId, isEnemy: boolean) => void;
  onKo?: () => void;
  onCallout?: (kind: FightCalloutKind) => void;
}

interface MoveSpec {
  duration: number;
  hitStart: number; // normalized 0..1
  hitEnd: number;
  range: number;
  damage: number;
  height: HitHeight;
  hitStun: number;
  blockStun: number;
  pushback: number;
  knockY: number;
  knockX: number;
  hitStop: number;
  heatGain: number;
  guardDamage: number;
  lungeVx: number;
  isLauncher?: boolean;
  isAirChase?: boolean;
  isSweep?: boolean;
  isSpirit?: boolean;
  isRage?: boolean;
  isAirSlam?: boolean;
}

const MOVE_SPECS: Partial<Record<FighterAction, MoveSpec>> = {
  punch1: {
    duration: 0.23,
    hitStart: 0.24,
    hitEnd: 0.62,
    range: 2.2,
    damage: 58,
    height: 'high',
    hitStun: 0.35,
    blockStun: 0.16,
    pushback: 0.85,
    knockY: 0,
    knockX: 0.8,
    hitStop: 0.028,
    heatGain: 8,
    guardDamage: 8,
    lungeVx: 3.3,
  },
  punch2: {
    duration: 0.27,
    hitStart: 0.25,
    hitEnd: 0.64,
    range: 2.4,
    damage: 78,
    height: 'mid',
    hitStun: 0.44,
    blockStun: 0.2,
    pushback: 1.35,
    knockY: 0,
    knockX: 1.3,
    hitStop: 0.036,
    heatGain: 10,
    guardDamage: 12,
    lungeVx: 4.6,
  },
  punch3: {
    duration: 0.42,
    hitStart: 0.26,
    hitEnd: 0.64,
    range: 2.65,
    damage: 132,
    height: 'mid',
    hitStun: 0.62,
    blockStun: 0.28,
    pushback: 3.0,
    knockY: 8.8,
    knockX: 5.8,
    hitStop: 0.072,
    heatGain: 14,
    guardDamage: 18,
    lungeVx: 6.0,
    isLauncher: true,
  },
  uppercut: {
    duration: 0.4,
    hitStart: 0.22,
    hitEnd: 0.58,
    range: 2.4,
    damage: 124,
    height: 'mid',
    hitStun: 0.68,
    blockStun: 0.26,
    pushback: 1.6,
    knockY: 14.2,
    knockX: 2.6,
    hitStop: 0.072,
    heatGain: 15,
    guardDamage: 20,
    lungeVx: 3.5,
    isLauncher: true,
  },
  kick_high: {
    duration: 0.34,
    hitStart: 0.26,
    hitEnd: 0.64,
    range: 2.8,
    damage: 108,
    height: 'mid',
    hitStun: 0.48,
    blockStun: 0.24,
    pushback: 2.3,
    knockY: 3.4,
    knockX: 4.5,
    hitStop: 0.048,
    heatGain: 12,
    guardDamage: 16,
    lungeVx: 5.2,
  },
  kick_low: {
    duration: 0.35,
    hitStart: 0.28,
    hitEnd: 0.66,
    range: 2.7,
    damage: 94,
    height: 'low',
    hitStun: 0.58,
    blockStun: 0.22,
    pushback: 1.6,
    knockY: 5.6,
    knockX: 2.0,
    hitStop: 0.048,
    heatGain: 11,
    guardDamage: 15,
    lungeVx: 3.8,
    isSweep: true,
  },
  kick_air: {
    duration: 0.32,
    hitStart: 0.14,
    hitEnd: 0.85,
    range: 2.75,
    damage: 104,
    height: 'high',
    hitStun: 0.48,
    blockStun: 0.22,
    pushback: 2.0,
    knockY: 3.2,
    knockX: 3.6,
    hitStop: 0.044,
    heatGain: 12,
    guardDamage: 15,
    lungeVx: 5.4,
  },
  air_launcher: {
    duration: 0.42,
    hitStart: 0.16,
    hitEnd: 0.68,
    range: 3.1,
    damage: 112,
    height: 'mid',
    hitStun: 0.72,
    blockStun: 0.24,
    pushback: 1.35,
    knockY: 16.4,
    knockX: 1.85,
    hitStop: 0.068,
    heatGain: 16,
    guardDamage: 22,
    lungeVx: 6.4,
    isLauncher: true,
    isAirChase: true,
  },
  air_combo_1: {
    duration: 0.24,
    hitStart: 0.16,
    hitEnd: 0.76,
    range: 2.95,
    damage: 68,
    height: 'mid',
    hitStun: 0.5,
    blockStun: 0.18,
    pushback: 0.9,
    knockY: 9.8,
    knockX: 1.4,
    hitStop: 0.036,
    heatGain: 10,
    guardDamage: 12,
    lungeVx: 5.2,
  },
  air_combo_2: {
    duration: 0.27,
    hitStart: 0.16,
    hitEnd: 0.78,
    range: 3.1,
    damage: 86,
    height: 'mid',
    hitStun: 0.56,
    blockStun: 0.2,
    pushback: 1.1,
    knockY: 10.6,
    knockX: 1.75,
    hitStop: 0.044,
    heatGain: 12,
    guardDamage: 14,
    lungeVx: 5.8,
  },
  air_combo_3: {
    duration: 0.34,
    hitStart: 0.18,
    hitEnd: 0.82,
    range: 3.2,
    damage: 114,
    height: 'mid',
    hitStun: 0.62,
    blockStun: 0.24,
    pushback: 1.45,
    knockY: 11.4,
    knockX: 2.1,
    hitStop: 0.06,
    heatGain: 14,
    guardDamage: 18,
    lungeVx: 6.2,
    isLauncher: true,
    isSpirit: true,
  },
  air_slam: {
    duration: 0.36,
    hitStart: 0.18,
    hitEnd: 0.88,
    range: 2.85,
    damage: 128,
    height: 'mid',
    hitStun: 0.6,
    blockStun: 0.24,
    pushback: 2.2,
    knockY: 7.4,
    knockX: 2.4,
    hitStop: 0.085,
    heatGain: 16,
    guardDamage: 22,
    lungeVx: 4.2,
    isAirSlam: true,
  },
  special1: {
    duration: 0.52,
    hitStart: 0.24,
    hitEnd: 0.74,
    range: 4.45,
    damage: 156,
    height: 'mid',
    hitStun: 0.58,
    blockStun: 0.28,
    pushback: 3.6,
    knockY: 5.2,
    knockX: 5.4,
    hitStop: 0.095,
    heatGain: 18,
    guardDamage: 24,
    lungeVx: 7.8,
    isSpirit: true,
  },
  special2: {
    duration: 0.58,
    hitStart: 0.26,
    hitEnd: 0.7,
    range: 3.7,
    damage: 172,
    height: 'mid',
    hitStun: 0.72,
    blockStun: 0.32,
    pushback: 2.6,
    knockY: 15.2,
    knockX: 4.2,
    hitStop: 0.11,
    heatGain: 20,
    guardDamage: 34,
    lungeVx: 8.8,
    isLauncher: true,
    isSpirit: true,
  },
  rage_art: {
    duration: 1.46,
    hitStart: 0.48,
    hitEnd: 0.8,
    range: 5.5,
    damage: 345,
    height: 'mid',
    hitStun: 0.92,
    blockStun: 0.42,
    pushback: 5.8,
    knockY: 11.4,
    knockX: 11.2,
    hitStop: 0.18,
    heatGain: 0,
    guardDamage: 52,
    lungeVx: 10.8,
    isLauncher: true,
    isSpirit: true,
    isRage: true,
  },
};

export class FighterSimEngine {
  public state: FightSnapshot;
  private idCounter = 1;
  private aiThinkTimer = 0;
  private aiAction: FighterInput = { moveX: 0, moveY: 0 };
  private aiSmoothMoveX = 0;
  private phaseTimer = 0;
  private hooks: FighterAudioHook;
  private p1BaseLevel: number;
  private botDifficulty: BotDifficulty;
  private isMultiplayer: boolean;
  private teamComboHitsTriggered = 0;
  private finisherBarrageHits = 0;
  private rageSlowMoTimer = 0;
  private rareSlowMoTarget = 0.28;
  private soloFocusTimer = 0;
  private inputQueues: Record<
    'p1' | 'p2',
    Array<{
      kind: 'punch' | 'kick' | 'air_combo' | 'special1' | 'special2' | 'dash' | 'team_combo' | 'rage_art' | 'finisher';
      ttl: number;
      moveX: number;
      moveY: number;
    }>
  > = { p1: [], p2: [] };
  private rushChainBoost: Record<'p1' | 'p2', number> = { p1: 0, p2: 0 };
  private initialArenaId: ArenaStageId = 'gunung_berapi';
  private stageSwappedThisTransition = false;

  constructor(
    mode: GameMode,
    p1Config: {
      name: string;
      spiritId: SpiritId;
      skinId: string;
      spiritLevel: number;
      useLatestSkill: boolean;
    },
    p2SpiritOverride?: SpiritId,
    hooks: FighterAudioHook = {},
    botDifficulty: BotDifficulty = 'normal',
    isMultiplayer = false,
    initialArenaId: ArenaStageId = 'gunung_berapi',
  ) {
    this.hooks = hooks;
    this.p1BaseLevel = p1Config.spiritLevel;
    this.botDifficulty = botDifficulty;
    this.isMultiplayer = isMultiplayer;
    this.initialArenaId = initialArenaId;
    const isBossTraining = mode === 'boss_training';
    const isPractice = mode === 'training' || isBossTraining;
    const diffSpec = BOT_DIFFICULTY_MAP[botDifficulty];

    const rivals = SPIRIT_LIST.map((sp) => sp.id).filter((id) => id !== p1Config.spiritId);
    const p2SpiritId =
      p2SpiritOverride ||
      (mode === 'arcade' ? rivals[0] : rivals[Math.floor(Math.random() * rivals.length)]) ||
      'bayang';
    const p2Def = SPIRITS[p2SpiritId];
    const p2Skin =
      p2Def.skins[
        isBossTraining
          ? p2Def.skins.length - 1
          : mode === 'ranked'
            ? Math.min(1, p2Def.skins.length - 1)
            : 0
      ] || p2Def.skins[0];
    const p2Level = isBossTraining
      ? 10
      : mode === 'ranked'
        ? Math.min(10, Math.max(2, p1Config.spiritLevel + 1))
        : mode === 'arcade'
          ? Math.max(1, Math.min(10, p1Config.spiritLevel))
          : mode === 'classic'
            ? Math.max(1, p1Config.spiritLevel)
            : 1;

    const p1 = this.createFighter(
      'p1',
      p1Config.name,
      p1Config.spiritId,
      p1Config.skinId,
      p1Config.spiritLevel,
      p1Config.useLatestSkill,
      true,
      -3.2,
      1,
      1.0,
    );
    if (isBossTraining) {
      p1.heat = 100;
      p1.teamGauge = 100;
    }

    const bossPowerScale = isBossTraining ? 2.15 : diffSpec.powerScale;
    const p2 = this.createFighter(
      'p2',
      isBossTraining
        ? `BOSS MEGA · ${p2Def.fighterName}`
        : mode === 'arcade'
          ? `${p2Def.fighterName} (#1)`
          : p2Def.fighterName,
      p2SpiritId,
      p2Skin.id,
      p2Level,
      isBossTraining || mode === 'ranked' || botDifficulty === 'sukar',
      false,
      3.2,
      -1,
      bossPowerScale,
    );
    if (isBossTraining) {
      // Extra-massive HP pool so players can test full multi-spirit & Rage Art combos on Boss Mega
      p2.maxHp = Math.round(p2.maxHp * 2.4);
      p2.hp = p2.maxHp;
      p2.whiteHp = p2.maxHp;
    }

    const maxRoundsToWin = isPractice ? 2 : 3;
    this.state = {
      mode,
      phase: 'intro',
      round: 1,
      maxRoundsToWin,
      stageNumber: 1,
      opponentsDefeated: 0,
      defeatedSpiritIds: [],
      enemyPowerScale: bossPowerScale,
      nextChallengerBanner: null,
      arenaId: initialArenaId,
      wallHealthL: 100,
      wallHealthR: 100,
      stageTransition: null,
      finisherCutscene: null,
      roundTimer: ROUND_SECONDS,
      elapsedSec: 0,
      hitStopTimer: 0,
      cameraZoom: 0,
      cameraFocusSide: null,
      soloFocusSide: null,
      cinematicTimer: 0,
      cinematicBanner: null,
      mangaFx: null,
      alliedStands: [],
      slowMoScale: 1,
      winner: null,
      p1,
      p2,
      callouts: [],
      impacts: [],
      projectiles: [],
      trainingAutoDummy: mode !== 'training',
      p1Stats: {
        hitsLanded: 0,
        maxCombo: 0,
        rageUsed: 0,
        parries: 0,
        kos: 0,
        damageDealt: 0,
      },
    };
    this.phaseTimer = 1.65;
    this.pushCallout(
      'round',
      isBossTraining ? 'LATIHAN BOSS MEGA' : 'RONDE 1',
      isBossTraining
        ? `UJI KOMBO · ${p2Def.name.toUpperCase()} LV.10`
        : mode === 'arcade'
          ? 'ONE BY ONE · LAWAN #1'
          : 'BERSEDIA',
      undefined,
      1.35,
    );
  }

  private createFighter(
    id: 'p1' | 'p2',
    name: string,
    spiritId: SpiritId,
    skinId: string,
    spiritLevel: number,
    useLatestSkill: boolean,
    isPlayer: boolean,
    x: number,
    facing: 1 | -1,
    powerScale = 1.0,
  ): FighterSimEntity {
    const def = SPIRITS[spiritId];
    const gradeMul = getSpiritGradeInfo(spiritLevel).statMultiplier;
    const lvlScale = 1 + (gradeMul - 1) * 0.42;
    const maxHp = Math.round((950 + def.baseStats.hp * 0.14) * lvlScale * powerScale);
    return {
      id,
      name,
      spiritId,
      skinId,
      spiritLevel,
      useLatestSkill,
      isPlayer,
      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      hp: maxHp,
      maxHp,
      whiteHp: maxHp,
      heat: 35,
      teamGauge: isPlayer ? 55 : 25,
      roundsWon: 0,
      atkScale: powerScale,
      speedScale: isPlayer ? 1.08 : Math.min(1.28, 0.98 + (powerScale - 1) * 0.25),
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      hitDone: false,
      hitStunTimer: 0,
      blockStunTimer: 0,
      invulnTimer: 0,
      parryWindow: 0,
      airJumpsLeft: 2,
      airDashUsed: false,
      justLanded: 0,
      comboBuffer: null,
      comboBufferTimer: 0,
      comboHits: 0,
      comboDamage: 0,
      comboResetTimer: 0,
      juggleCount: 0,
      attackVariant: 0,
      airComboStep: 0,
      aimY: 0,
      hitFlash: 0,
      guardHealth: 100,
      standTimer: 0,
      standSlot: 0,
      standShout: '',
      standOffsetX: 0,
      cooldowns: [0, 0, 0],
      maxCooldowns: [2.3, 3.8, 5.5],
      specialCharges: 3,
      maxSpecialCharges: 3,
      pendingSpecial: null,
      finisherUsed: false,
    };
  }

  private resetPositionsForRound(): void {
    const resetOne = (f: FighterSimEntity, x: number, facing: 1 | -1) => {
      f.x = x;
      f.y = 0;
      f.vx = 0;
      f.vy = 0;
      f.facing = facing;
      f.hp = f.maxHp;
      f.whiteHp = f.maxHp;
      f.heat = Math.max(35, f.heat * 0.5);
      f.teamGauge = f.isPlayer ? Math.max(55, f.teamGauge) : 25;
      f.action = 'idle';
      f.actionTimer = 0;
      f.actionDuration = 0;
      f.hitDone = false;
      f.hitStunTimer = 0;
      f.blockStunTimer = 0;
      f.invulnTimer = 0;
      f.parryWindow = 0;
      f.airJumpsLeft = 2;
      f.airDashUsed = false;
      f.justLanded = 0;
      f.comboBuffer = null;
      f.comboBufferTimer = 0;
      f.comboHits = 0;
      f.comboDamage = 0;
      f.comboResetTimer = 0;
      f.juggleCount = 0;
      f.attackVariant = 0;
      f.airComboStep = 0;
      f.aimY = 0;
      f.hitFlash = 0;
      this.inputQueues[f.id] = [];
      this.rushChainBoost[f.id] = 0;
      f.guardHealth = 100;
      f.standTimer = 0;
      f.standSlot = 0;
      f.cooldowns = [0, 0, 0];
      f.specialCharges = f.maxSpecialCharges;
      f.pendingSpecial = null;
      f.finisherUsed = false;
    };
    resetOne(this.state.p1, -3.2, 1);
    resetOne(this.state.p2, 3.2, -1);
    this.state.roundTimer = ROUND_SECONDS;
    this.state.projectiles = [];
    this.state.impacts = [];
    this.state.cinematicBanner = null;
    this.state.mangaFx = null;
    this.state.alliedStands = [];
    this.state.cinematicTimer = 0;
    this.state.cameraZoom = 0;
    this.state.cameraFocusSide = null;
    this.state.soloFocusSide = null;
    this.soloFocusTimer = 0;
    this.rageSlowMoTimer = 0;
    this.state.slowMoScale = 1;
    this.state.wallHealthL = 100;
    this.state.wallHealthR = 100;
    this.state.stageTransition = null;
    this.state.finisherCutscene = null;
    this.finisherBarrageHits = 0;
    this.stageSwappedThisTransition = false;
  }

  private advanceToNextChallenger(): void {
    const s = this.state;
    s.defeatedSpiritIds.push(s.p2.spiritId);
    s.opponentsDefeated += 1;
    s.stageNumber += 1;
    const baseDiffScale = BOT_DIFFICULTY_MAP[this.botDifficulty].powerScale;
    s.enemyPowerScale = Number((baseDiffScale * (1 + (s.stageNumber - 1) * 0.22)).toFixed(2));

    const candidates = SPIRIT_LIST.map((sp) => sp.id).filter((id) => id !== s.p2.spiritId);
    const nextSpiritId =
      candidates[(s.stageNumber - 1) % candidates.length] || SPIRIT_LIST[0].id;
    const def = SPIRITS[nextSpiritId];
    const nextLevel = Math.min(10, Math.max(1, this.p1BaseLevel + Math.floor((s.stageNumber - 1) * 1.4)));
    const skinIdx = Math.min(def.skins.length - 1, Math.floor((s.stageNumber - 1) / 2));
    const skin = def.skins[skinIdx] || def.skins[0];
    const challengerTitle =
      s.stageNumber >= 6
        ? `${def.fighterName} Bayangan (#${s.stageNumber})`
        : `${def.fighterName} (#${s.stageNumber})`;

    s.p1.roundsWon = 0;
    s.p2 = this.createFighter(
      'p2',
      challengerTitle,
      nextSpiritId,
      skin.id,
      nextLevel,
      s.stageNumber >= 2,
      false,
      3.2,
      -1,
      s.enemyPowerScale,
    );
    s.round = 1;
    this.resetPositionsForRound();
    s.nextChallengerBanner = {
      stageNumber: s.stageNumber,
      spiritId: nextSpiritId,
      challengerName: challengerTitle,
      spiritLevel: nextLevel,
      powerScale: s.enemyPowerScale,
    };
    s.phase = 'next_challenger';
    this.phaseTimer = 2.55;
    this.pushCallout(
      'next_challenger',
      `LAWAN BARU #${s.stageNumber}`,
      `${def.name} · KUASA ×${s.enemyPowerScale.toFixed(2)}`,
      'p2',
      2.3,
    );
    this.hooks.onSummonCry?.(nextSpiritId, true, 1.0);
  }

  public isPracticeMode(mode: GameMode = this.state.mode): boolean {
    return mode === 'training' || mode === 'boss_training';
  }

  public setTrainingAutoDummy(active: boolean): void {
    this.state.trainingAutoDummy = active;
  }

  public cycleTrainingBoss(): void {
    if (this.state.mode !== 'boss_training') return;
    const s = this.state;
    const order = SPIRIT_LIST.map((sp) => sp.id);
    const curIdx = order.indexOf(s.p2.spiritId);
    const nextSpiritId = order[(curIdx + 1) % order.length] || 'bara';
    const def = SPIRITS[nextSpiritId];
    const skin = def.skins[def.skins.length - 1] || def.skins[0];
    const boss = this.createFighter(
      'p2',
      `BOSS MEGA · ${def.fighterName}`,
      nextSpiritId,
      skin.id,
      10,
      true,
      false,
      Math.max(1.2, s.p2.x),
      s.p2.x >= s.p1.x ? -1 : 1,
      2.15,
    );
    boss.maxHp = Math.round(boss.maxHp * 2.4);
    boss.hp = boss.maxHp;
    boss.whiteHp = boss.maxHp;
    s.p2 = boss;
    s.enemyPowerScale = 2.15;
    this.fillBothHeat();
    this.pushImpact(boss.x, 1.35, skin.auraHex, 'rage', boss.facing, nextSpiritId, 0.55);
    this.pushCallout(
      'next_challenger',
      'BOSS MEGA DITUKAR',
      `${def.name} · LV.10 KUASA ×2.15`,
      'p2',
      1.6,
    );
    this.hooks.onSummonCry?.(nextSpiritId, true, 1.0);
  }

  public fillBothHeat(): void {
    this.state.p1.heat = 100;
    this.state.p2.heat = 100;
    this.state.p1.teamGauge = 100;
    this.state.p2.teamGauge = 100;
    this.state.p1.cooldowns = [0, 0, 0];
    this.state.p2.cooldowns = [0, 0, 0];
    this.state.p1.specialCharges = this.state.p1.maxSpecialCharges;
    this.state.p2.specialCharges = this.state.p2.maxSpecialCharges;
  }

  public healBoth(): void {
    this.state.p1.hp = this.state.p1.maxHp;
    this.state.p1.whiteHp = this.state.p1.maxHp;
    this.state.p2.hp = this.state.p2.maxHp;
    this.state.p2.whiteHp = this.state.p2.maxHp;
  }

  private pushCallout(
    kind: FightCalloutKind,
    title: string,
    subtitle?: string,
    side?: 'p1' | 'p2',
    duration = 1.25,
  ): void {
    this.state.callouts.push({
      id: this.idCounter++,
      kind,
      title,
      subtitle,
      side,
      age: 0,
      duration,
    });
    if (this.state.callouts.length > 4) this.state.callouts.shift();
    this.hooks.onCallout?.(kind);
  }

  private pushImpact(
    x: number,
    y: number,
    color: string,
    kind: FightImpactEvent['kind'],
    dir: 1 | -1,
    spiritId: SpiritId,
    duration = 0.42,
  ): void {
    this.state.impacts.push({
      id: this.idCounter++,
      x,
      y,
      color,
      kind,
      dir,
      spiritId,
      age: 0,
      duration,
    });
    if (this.state.impacts.length > 22) this.state.impacts.shift();
  }

  public canRageArt(f: FighterSimEntity): boolean {
    return (f.heat >= 100 || f.hp / f.maxHp <= 0.34) && f.cooldowns[2] <= 0;
  }

  public canTeamCombo(f: FighterSimEntity): boolean {
    return this.isPracticeMode() ? true : f.teamGauge >= 100;
  }

  /**
   * Kombo Penghabisan (Finisher) ONLY unlocks when either the attacker's HP OR the opponent's HP
   * drops to <= 30%, usable once per round (and never mid-KO or during another finisher cutscene).
   */
  public canFinisher(f: FighterSimEntity, opp: FighterSimEntity): boolean {
    if (f.finisherUsed || f.action === 'ko' || opp.action === 'ko') return false;
    if (this.state.finisherCutscene || this.state.stageTransition) return false;
    if (this.state.phase !== 'fight') return false;
    const selfLow = f.hp / Math.max(1, f.maxHp) <= 0.3;
    const oppLow = opp.hp / Math.max(1, opp.maxHp) <= 0.3;
    return selfLow || oppLow;
  }

  private pushMangaFx(
    kind: 'special' | 'rage' | 'team_combo',
    f: FighterSimEntity,
    subText: string,
    sfxText: string,
    duration: number,
    allies?: SpiritId[],
  ): void {
    this.state.mangaFx = {
      id: this.idCounter++,
      kind,
      sfxText,
      subText,
      fighterName: f.name,
      spiritId: f.spiritId,
      side: f.id,
      allies,
      age: 0,
      duration,
    };
  }

  private triggerSlowMo(duration: number, targetScale = 0.28): void {
    const clampedScale = Math.max(0.2, Math.min(0.65, targetScale));
    if (this.rageSlowMoTimer > 0) {
      this.rareSlowMoTarget = Math.min(this.rareSlowMoTarget, clampedScale);
      this.rageSlowMoTimer = Math.max(this.rageSlowMoTimer, duration);
    } else {
      this.rareSlowMoTarget = clampedScale;
      this.rageSlowMoTimer = duration;
    }
    this.state.slowMoScale = Math.min(this.state.slowMoScale, clampedScale + 0.04);
  }

  public step(rawDt: number, p1Input: FighterInput, p2InputOverride?: FighterInput): void {
    const dt = Math.min(0.033, Math.max(0.001, rawDt));
    const s = this.state;

    for (let i = s.callouts.length - 1; i >= 0; i--) {
      s.callouts[i].age += dt;
      if (s.callouts[i].age >= s.callouts[i].duration) s.callouts.splice(i, 1);
    }
    for (let i = s.impacts.length - 1; i >= 0; i--) {
      s.impacts[i].age += dt;
      if (s.impacts[i].age >= s.impacts[i].duration) s.impacts.splice(i, 1);
    }
    if (s.mangaFx) {
      s.mangaFx.age += dt;
      if (s.mangaFx.age >= s.mangaFx.duration) {
        s.mangaFx = null;
        s.cinematicBanner = null;
      }
    }

    if (s.hitStopTimer > 0) {
      s.hitStopTimer = Math.max(0, s.hitStopTimer - dt);
      s.p1.hitFlash = Math.max(0, s.p1.hitFlash - dt * 3.5);
      s.p2.hitFlash = Math.max(0, s.p2.hitFlash - dt * 3.5);
      return;
    }

    if (s.stageTransition) {
      const tr = s.stageTransition;
      tr.timer += dt;
      if (!this.stageSwappedThisTransition && tr.timer >= tr.duration * 0.36) {
        this.stageSwappedThisTransition = true;
        s.arenaId = tr.toArenaId;
        s.wallHealthL = 100;
        s.wallHealthR = 100;
        const victim = tr.victimId === 'p1' ? s.p1 : s.p2;
        const attacker = tr.victimId === 'p1' ? s.p2 : s.p1;
        victim.x = tr.dir * 2.8;
        victim.y = 3.2;
        victim.vx = tr.dir * 4.5;
        victim.vy = 2.5;
        victim.action = 'launched';
        attacker.x = -tr.dir * 2.4;
        attacker.y = 2.2;
        attacker.vx = tr.dir * 4.0;
        attacker.vy = 2.0;
        attacker.action = 'jump';
        this.pushImpact(victim.x, victim.y + 0.8, '#fbbf24', 'wall', tr.dir, attacker.spiritId, 0.72);
      }
      if (tr.timer < tr.duration * 0.36) {
        s.p1.x += s.p1.vx * dt * 0.45;
        s.p2.x += s.p2.vx * dt * 0.45;
        s.p1.y = Math.max(0, s.p1.y + s.p1.vy * dt * 0.45);
        s.p2.y = Math.max(0, s.p2.y + s.p2.vy * dt * 0.45);
      } else {
        this.updatePhysics(s.p1, dt * 0.85);
        this.updatePhysics(s.p2, dt * 0.85);
        this.resolveSeparation(s.p1, s.p2);
      }
      if (tr.timer >= tr.duration) {
        s.stageTransition = null;
        this.stageSwappedThisTransition = false;
        s.cameraZoom = 0;
        s.cameraFocusSide = null;
      }
      return;
    }

    if (s.finisherCutscene) {
      this.stepFinisherCutscene(dt);
      return;
    }

    if (s.cinematicTimer > 0) {
      s.cinematicTimer = Math.max(0, s.cinematicTimer - dt);
      if (s.cinematicTimer <= 0) {
        s.cinematicBanner = null;
      }
      if (s.cameraFocusSide === 'p1') s.p1.standTimer = Math.max(s.p1.standTimer, 1.6);
      if (s.cameraFocusSide === 'p2') s.p2.standTimer = Math.max(s.p2.standTimer, 1.6);
      return;
    }

    if (s.phase === 'fight') {
      if (this.rageSlowMoTimer > 0) {
        this.rageSlowMoTimer = Math.max(0, this.rageSlowMoTimer - dt);
        const fadeOut = 0.24;
        const targetSlow =
          this.rageSlowMoTimer > fadeOut
            ? this.rareSlowMoTarget
            : 1 - (this.rageSlowMoTimer / fadeOut) * (1 - this.rareSlowMoTarget);
        s.slowMoScale += (targetSlow - s.slowMoScale) * Math.min(1, dt * 16);
        if (this.rageSlowMoTimer <= 0) {
          s.slowMoScale = 1;
          this.rareSlowMoTarget = 0.28;
        }
      } else if (s.slowMoScale !== 1) {
        s.slowMoScale += (1 - s.slowMoScale) * Math.min(1, dt * 14);
        if (Math.abs(1 - s.slowMoScale) < 0.01) s.slowMoScale = 1;
      }
    }

    const effDt = dt * s.slowMoScale;
    s.elapsedSec += dt;
    s.cameraZoom = Math.max(0, s.cameraZoom - dt * 2.4);
    if (s.cameraZoom <= 0.02) s.cameraFocusSide = null;
    if (this.soloFocusTimer > 0) {
      this.soloFocusTimer = Math.max(0, this.soloFocusTimer - dt);
      if (this.soloFocusTimer <= 0) {
        s.soloFocusSide = null;
      }
    }

    if (s.phase === 'next_challenger') {
      this.phaseTimer -= dt;
      this.decayWhiteBars(dt * 2);
      if (this.phaseTimer <= 0) {
        s.nextChallengerBanner = null;
        s.phase = 'intro';
        this.phaseTimer = 1.55;
        this.pushCallout(
          'round',
          'RONDE 1',
          `LAWAN #${s.stageNumber} · KUASA ×${s.enemyPowerScale.toFixed(2)}`,
          undefined,
          1.3,
        );
      }
      return;
    }

    if (s.phase === 'intro') {
      this.phaseTimer -= dt;
      this.decayWhiteBars(dt);
      if (this.phaseTimer <= 0.55 && !s.callouts.some((c) => c.kind === 'fight')) {
        this.pushCallout('fight', 'LAWAN!', `RONDE ${s.round}`, undefined, 0.9);
      }
      if (this.phaseTimer <= 0) {
        s.phase = 'fight';
      }
      return;
    }

    if (s.phase === 'ko_slowmo') {
      this.phaseTimer -= dt;
      s.slowMoScale = 0.28;
      this.updatePhysics(s.p1, effDt);
      this.updatePhysics(s.p2, effDt);
      this.decayWhiteBars(dt * 1.4);
      if (this.phaseTimer <= 0) {
        s.slowMoScale = 1;
        this.finishRound();
      }
      return;
    }

    if (s.phase === 'round_over') {
      this.phaseTimer -= dt;
      this.updatePhysics(s.p1, dt);
      this.updatePhysics(s.p2, dt);
      this.decayWhiteBars(dt * 2.2);
      if (this.phaseTimer <= 0) {
        if (s.mode === 'arcade' && s.p1.roundsWon >= s.maxRoundsToWin) {
          this.advanceToNextChallenger();
        } else if (s.p1.roundsWon >= s.maxRoundsToWin || s.p2.roundsWon >= s.maxRoundsToWin) {
          s.phase = 'match_over';
          s.winner = s.p1.roundsWon >= s.maxRoundsToWin ? 'p1' : 'p2';
          if (s.winner === 'p1' && !this.isPracticeMode(s.mode)) {
            s.defeatedSpiritIds.push(s.p2.spiritId);
          }
        } else {
          s.round += 1;
          this.resetPositionsForRound();
          s.phase = 'intro';
          this.phaseTimer = 1.65;
          const isFinal = s.round >= s.maxRoundsToWin * 2 - 1;
          const label = isFinal ? 'RONDE PENENTU' : `RONDE ${s.round}`;
          this.pushCallout('round', label, 'BERSEDIA', undefined, 1.35);
        }
      }
      return;
    }

    if (s.phase === 'match_over') {
      this.updatePhysics(s.p1, dt);
      this.updatePhysics(s.p2, dt);
      this.decayWhiteBars(dt * 2);
      return;
    }

    if (!this.isPracticeMode(s.mode)) {
      s.roundTimer = Math.max(0, s.roundTimer - effDt);
      if (s.roundTimer <= 0) {
        this.pushCallout('time_over', 'MASA TAMAT!', undefined, undefined, 1.6);
        this.finishRoundByTimeout();
        return;
      }
    } else if (s.p2.action === 'idle' && s.p2.hp < s.p2.maxHp && !s.trainingAutoDummy) {
      s.p2.hp = Math.min(s.p2.maxHp, s.p2.hp + (s.mode === 'boss_training' ? 420 : 180) * dt);
      s.p2.whiteHp = s.p2.hp;
    }

    this.updateFacing(s.p1, s.p2);
    this.updateFacing(s.p2, s.p1);

    const p2Input =
      this.isMultiplayer && p2InputOverride ? p2InputOverride : this.computeAiInput(effDt);

    this.stepFighter(s.p1, s.p2, p1Input, effDt);
    this.stepFighter(s.p2, s.p1, p2Input, effDt);

    this.resolveSeparation(s.p1, s.p2);

    this.resolveAttackHit(s.p1, s.p2);
    this.resolveAttackHit(s.p2, s.p1);

    this.updateProjectiles(effDt);
    this.decayWhiteBars(dt);

    if (s.p1.hp <= 0 || s.p2.hp <= 0) {
      if (this.isPracticeMode(s.mode)) {
        if (s.p2.hp <= 0) {
          s.p2.hp = s.p2.maxHp;
          s.p2.whiteHp = s.p2.maxHp;
          if (s.mode === 'boss_training') {
            s.p1Stats.kos += 1;
            this.triggerSlowMo(0.55, 0.34);
            this.pushImpact(s.p2.x, Math.max(1.2, s.p2.y + 1.2), '#fde047', 'rage', s.p1.facing, s.p1.spiritId, 0.65);
            this.pushCallout('ko', 'BOSS TUMBANG!', 'HP BOSS DIPULIHKAN · TERUSKAN KOMBO', 'p1', 1.35);
            this.hooks.onRageImpact?.(s.p1.spiritId, Math.max(3, s.p1.comboHits));
          }
        }
        if (s.p1.hp <= 0) {
          s.p1.hp = s.p1.maxHp;
          s.p1.whiteHp = s.p1.maxHp;
        }
      } else {
        this.triggerKo();
      }
    }
  }

  private decayWhiteBars(dt: number): void {
    [this.state.p1, this.state.p2].forEach((f) => {
      if (f.whiteHp > f.hp) {
        const drop = Math.max(120, (f.whiteHp - f.hp) * 4.4) * dt;
        f.whiteHp = Math.max(f.hp, f.whiteHp - drop);
      } else {
        f.whiteHp = f.hp;
      }
    });
  }

  private updateFacing(f: FighterSimEntity, opp: FighterSimEntity): void {
    const canTurn =
      f.action === 'idle' ||
      f.action === 'walk_fwd' ||
      f.action === 'walk_back' ||
      f.action === 'crouch' ||
      f.action === 'crouch_slide' ||
      f.action === 'block' ||
      f.action === 'crouch_block' ||
      f.action === 'special_brace' ||
      f.action === 'jump' ||
      f.action === 'wall_jump';
    if (canTurn && Math.abs(opp.x - f.x) > 0.14) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }
  }

  public canUseSpecial(f: FighterSimEntity, slot: 1 | 2): boolean {
    return f.cooldowns[slot - 1] <= 0 && (this.isPracticeMode() || f.specialCharges > 0);
  }

  private computeAiInput(dt: number): FighterInput {
    const s = this.state;
    if (this.isPracticeMode(s.mode) && !s.trainingAutoDummy) {
      return { moveX: 0, moveY: 0 };
    }
    this.aiThinkTimer -= dt;
    if (this.aiThinkTimer > 0) {
      this.aiSmoothMoveX += (this.aiAction.moveX - this.aiSmoothMoveX) * Math.min(1, dt * 11);
      return { ...this.aiAction, moveX: this.aiSmoothMoveX };
    }

    const diffSpec = BOT_DIFFICULTY_MAP[this.botDifficulty];
    const p2 = s.p2;
    const p1 = s.p1;
    const dist = Math.abs(p1.x - p2.x);
    const stageBoost = s.mode === 'arcade' ? (s.stageNumber - 1) * 0.095 : 0;
    const isRush = p2.spiritId === 'bayang' || p2.spiritId === 'guruh';
    const isZoner = p2.spiritId === 'bara' || p2.spiritId === 'panah';
    const isTank = p2.spiritId === 'benteng';

    const aggr = Math.max(
      0.18,
      Math.min(
        0.96,
        (s.mode === 'ranked' ? 0.72 : s.mode === 'arcade' ? 0.56 + stageBoost : s.mode === 'classic' ? 0.54 : 0.42) +
          diffSpec.aggrOffset +
          (isRush ? 0.08 : 0),
      ),
    );
    const blockProb = Math.max(
      0.08,
      Math.min(
        0.84,
        (s.mode === 'ranked' ? 0.48 : s.mode === 'arcade' ? 0.34 + stageBoost * 0.7 : 0.34) +
          diffSpec.blockOffset +
          (isTank ? 0.14 : 0),
      ),
    );
    const dirToPlayer = p1.x >= p2.x ? 1 : -1;

    const minThink = Math.max(0.065, diffSpec.minThinkMs / 1000 - stageBoost * 0.18);
    const spreadThink = Math.max(0.05, diffSpec.thinkSpreadMs / 1000 - stageBoost * 0.1);
    this.aiThinkTimer = minThink + Math.random() * spreadThink;
    const cmd: FighterInput = { moveX: 0, moveY: 0 };

    // Air tech flip out of juggles at higher tiers / difficulties
    const airTechChance = Math.max(0, 0.32 + diffSpec.airTechBonus + stageBoost);
    if (p2.action === 'launched' && p2.y > 0.4 && p2.vy < 1 && p2.juggleCount >= 1 && Math.random() < airTechChance) {
      cmd.dash = 'back';
      cmd.moveY = 1;
      this.aiAction = cmd;
      return cmd;
    }

    const p1Attacking = Boolean(MOVE_SPECS[p1.action]);
    if (p1Attacking && dist < 4.5 && Math.random() < blockProb) {
      if (Math.random() < (p2.spiritId === 'bayang' ? 0.45 : 0.26) && dist < 3.0) {
        cmd.dash = p2.spiritId === 'bayang' && Math.random() < 0.55 ? 'fwd' : 'back';
      } else {
        cmd.block = true;
        cmd.moveX = -dirToPlayer * 0.4;
      }
      this.aiAction = cmd;
      return cmd;
    }

    const canAiUseFinisher =
      this.botDifficulty === 'sukar' ||
      s.mode === 'boss_training' ||
      (s.mode === 'arcade' && s.stageNumber >= 3);
    if (
      canAiUseFinisher &&
      this.canFinisher(p2, p1) &&
      dist < 6.8 &&
      Math.random() < (this.botDifficulty === 'sukar' ? 0.62 : 0.42)
    ) {
      cmd.finisher = true;
      this.aiAction = cmd;
      return cmd;
    }

    const rageChance = Math.min(0.68, diffSpec.rageProb + (s.stageNumber >= 3 ? 0.1 : 0));
    if (this.canRageArt(p2) && dist < 4.8 && Math.random() < rageChance) {
      cmd.rageArt = true;
      this.aiAction = cmd;
      return cmd;
    }

    // Active Fighter-vs-Fighter Aerial Duel AI!
    const inAirDuel = p2.y > 0.35 || p1.y > 0.7;
    if (inAirDuel) {
      if (p2.y > 0.35) {
        // Already airborne: chase horizontally toward P1 and exchange real mid-air combos/strikes!
        cmd.moveX = dirToPlayer;
        if (dist < 3.4 && Math.abs(p1.y - p2.y) < 2.9) {
          const r = Math.random();
          if (r < Math.min(0.68, aggr * 0.85)) {
            cmd.airCombo = true;
          } else if (r < 0.82) {
            cmd.kick = true;
          } else if (r < 0.92 && this.canUseSpecial(p2, 1)) {
            cmd.special1 = true;
          } else {
            cmd.block = true;
          }
        } else {
          if (p1.y > p2.y + 0.55) cmd.moveY = 1;
          if (dist > 1.9 && Math.random() < 0.5 + diffSpec.dashBonus) {
            cmd.dash = 'fwd';
            if (p1.y > p2.y + 0.25) cmd.moveY = 1;
          }
        }
        this.aiAction = cmd;
        return cmd;
      } else if (p1.y > 0.7 && dist < 5.8) {
        // P1 went aerial: sky-dash or air-launcher up so BOTH fighters duel in the air!
        cmd.moveX = dirToPlayer;
        cmd.moveY = 1;
        const r = Math.random();
        if (r < 0.44 + diffSpec.specialAggroBonus) {
          cmd.airCombo = true; // Rising dragon chase into sky duel!
        } else if (r < 0.76) {
          cmd.dash = 'fwd'; // Upward sky-dash straight up beside P1!
        } else if (this.canUseSpecial(p2, 2)) {
          cmd.special2 = true;
        }
        this.aiAction = cmd;
        return cmd;
      }
    }

    if (dist < 2.65) {
      const r = Math.random();
      if (r < 0.22 + diffSpec.specialAggroBonus * 0.5) {
        cmd.airCombo = true; // Launch player into exciting fighter-vs-fighter sky clash!
      } else if (r < aggr * 0.48) {
        cmd.punch = true;
        if (isTank && Math.random() < 0.4) cmd.moveY = -1; // Uppercut launcher
      } else if (r < aggr * 0.76) {
        cmd.kick = true;
        if (Math.random() < (p2.spiritId === 'bayang' ? 0.58 : 0.35)) cmd.moveY = -1;
      } else if (r < Math.min(0.96, aggr * 0.9 + diffSpec.specialAggroBonus) && this.canUseSpecial(p2, 1)) {
        cmd.special1 = true;
      } else if (r < Math.min(0.99, aggr * 0.98 + diffSpec.specialAggroBonus) && this.canUseSpecial(p2, 2)) {
        cmd.special2 = true;
      } else {
        cmd.block = true;
      }
    } else if (dist < 5.2) {
      const r = Math.random();
      if (r < Math.max(0.08, (isZoner ? 0.36 : 0.2) + diffSpec.specialAggroBonus) && this.canUseSpecial(p2, 1)) {
        cmd.special1 = true;
      } else if (r < Math.max(0.14, 0.38 + diffSpec.specialAggroBonus) && this.canUseSpecial(p2, 2)) {
        cmd.special2 = true;
      } else if (r < 0.54 && p2.y <= 0.05) {
        cmd.moveX = dirToPlayer;
        cmd.moveY = 1;
      } else {
        cmd.moveX = isZoner && Math.random() < 0.25 ? -dirToPlayer : dirToPlayer;
        if (Math.random() < Math.max(0.06, (isRush ? 0.44 : 0.24) + diffSpec.dashBonus)) cmd.dash = 'fwd';
      }
    } else {
      cmd.moveX = dirToPlayer;
      if (Math.random() < Math.max(0.08, (isRush ? 0.48 : 0.3) + diffSpec.dashBonus)) cmd.dash = 'fwd';
    }

    this.aiAction = cmd;
    return cmd;
  }

  private isBusyAttack(action: FighterAction): boolean {
    return Boolean(MOVE_SPECS[action]) || action === 'team_combo';
  }

  private canCancelIntoCombo(f: FighterSimEntity): boolean {
    if (!MOVE_SPECS[f.action]) return false;
    const progress = f.actionTimer / Math.max(0.01, f.actionDuration);
    const hasChordRush = this.rushChainBoost[f.id] > 0 || this.inputQueues[f.id].length > 0;
    return progress >= (hasChordRush ? 0.18 : 0.26);
  }

  private applyJoystickStrikeAim(f: FighterSimEntity, input: FighterInput, allowFacing = true): void {
    const mx = Number.isFinite(input.moveX) ? input.moveX : 0;
    const my = Number.isFinite(input.moveY) ? input.moveY : 0;
    if (allowFacing && Math.abs(mx) > 0.25) {
      f.facing = mx >= 0 ? 1 : -1;
    }
    f.aimY = Math.max(-1, Math.min(1, my));
  }

  private resolveDirectionalPunch(
    f: FighterSimEntity,
    moveY: number,
    comboNext?: 'punch1' | 'punch2' | 'punch3',
  ): FighterAction {
    if (f.y > 0.15) {
      return moveY < -0.35 ? 'air_slam' : 'air_combo_1';
    }
    if (moveY > 0.35) return 'uppercut';
    if (moveY < -0.35) return comboNext === 'punch3' ? 'uppercut' : 'punch1';
    return comboNext || 'punch1';
  }

  private resolveDirectionalKick(f: FighterSimEntity, moveY: number): FighterAction {
    if (f.y > 0.15) {
      return moveY < -0.35 ? 'air_slam' : 'kick_air';
    }
    if (moveY < -0.35) return 'kick_low';
    return 'kick_high';
  }

  private enqueueMultiButtonInputs(f: FighterSimEntity, input: FighterInput, dt: number): {
    pressedCount: number;
    pressedKinds: Set<string>;
  } {
    const q = this.inputQueues[f.id];
    for (let i = q.length - 1; i >= 0; i--) {
      q[i].ttl -= dt;
      if (q[i].ttl <= 0) q.splice(i, 1);
    }

    const pressedKinds = new Set<string>();
    const mx = Number.isFinite(input.moveX) ? input.moveX : 0;
    const my = Number.isFinite(input.moveY) ? input.moveY : 0;

    const push = (
      kind: 'punch' | 'kick' | 'air_combo' | 'special1' | 'special2' | 'dash' | 'team_combo' | 'rage_art' | 'finisher',
      ttl = 0.42,
    ) => {
      pressedKinds.add(kind);
      // Avoid duplicate same-kind spam clogging the head, keep up to 8 queued combo actions!
      if (!q.some((item) => item.kind === kind && item.ttl > ttl - 0.12)) {
        q.push({ kind, ttl, moveX: mx, moveY: my });
        if (q.length > 8) q.shift();
      }
    };

    if (input.finisher) push('finisher', 0.55);
    if (input.teamCombo) push('team_combo', 0.5);
    if (input.rageArt) push('rage_art', 0.5);
    if (input.special2) push('special2', 0.46);
    if (input.special1) push('special1', 0.46);
    if (input.airCombo) push('air_combo', 0.44);
    if (input.punch) push('punch', 0.42);
    if (input.kick) push('kick', 0.42);
    if (input.dash) push('dash', 0.36);

    if (pressedKinds.size >= 2) {
      // Multi-button chord detected! Speed up cancel chaining for fluid simultaneous button combos
      this.rushChainBoost[f.id] = Math.max(this.rushChainBoost[f.id], 0.95);
    }
    return { pressedCount: pressedKinds.size, pressedKinds };
  }

  private dequeueNextComboAction(f: FighterSimEntity) {
    const q = this.inputQueues[f.id];
    if (q.length === 0) return null;
    const opp = f.id === 'p1' ? this.state.p2 : this.state.p1;
    // Prioritize finishers/specials when ready, otherwise preserve FIFO combo rhythm
    const priorityOrder: Array<
      'finisher' | 'team_combo' | 'rage_art' | 'special2' | 'special1' | 'air_combo' | 'dash' | 'punch' | 'kick'
    > = ['finisher', 'team_combo', 'rage_art', 'special2', 'special1', 'air_combo', 'dash', 'punch', 'kick'];
    for (const kind of priorityOrder) {
      if (kind === 'finisher' && !this.canFinisher(f, opp)) continue;
      if (kind === 'team_combo' && !this.canTeamCombo(f)) continue;
      if (kind === 'rage_art' && !this.canRageArt(f)) continue;
      if (kind === 'special2' && !this.canUseSpecial(f, 2)) continue;
      if (kind === 'special1' && !this.canUseSpecial(f, 1)) continue;
      if (
        kind === 'finisher' ||
        kind === 'team_combo' ||
        kind === 'rage_art' ||
        kind === 'special2' ||
        kind === 'special1'
      ) {
        const idx = q.findIndex((item) => item.kind === kind);
        if (idx >= 0) {
          return q.splice(idx, 1)[0];
        }
      }
    }
    return q.shift() || null;
  }

  private executeQueuedComboAction(
    f: FighterSimEntity,
    opp: FighterSimEntity,
    item: {
      kind: 'punch' | 'kick' | 'air_combo' | 'special1' | 'special2' | 'dash' | 'team_combo' | 'rage_art' | 'finisher';
      moveX: number;
      moveY: number;
    },
    input: FighterInput,
    isChordBoost = false,
  ): boolean {
    const effInput: FighterInput = {
      ...input,
      moveX: Math.abs(item.moveX) > 0.15 ? item.moveX : input.moveX,
      moveY: Math.abs(item.moveY) > 0.2 ? item.moveY : input.moveY,
    };

    if (item.kind === 'finisher' && this.canFinisher(f, opp)) {
      this.startFinisherCutscene(f, opp);
      return true;
    }
    if (item.kind === 'team_combo' && this.canTeamCombo(f)) {
      this.triggerTeamCombo(f, opp);
      return true;
    }
    if (item.kind === 'rage_art' && this.canRageArt(f)) {
      this.applyJoystickStrikeAim(f, effInput, true);
      this.startAction(f, 'rage_art', 3);
      return true;
    }
    if (item.kind === 'special2' && this.canUseSpecial(f, 2)) {
      this.applyJoystickStrikeAim(f, effInput, true);
      this.startSpecialReady(f, opp, 'special2');
      return true;
    }
    if (item.kind === 'special1' && this.canUseSpecial(f, 1)) {
      this.applyJoystickStrikeAim(f, effInput, true);
      this.startSpecialReady(f, opp, 'special1');
      return true;
    }
    if (item.kind === 'dash') {
      const dir = this.resolveDashDir(f, { ...effInput, dash: effInput.dash || 'auto' }) || 'fwd';
      this.triggerDash(f, dir, effInput.moveY < -0.45, effInput.moveY);
      return true;
    }
    if (item.kind === 'air_combo') {
      this.applyJoystickStrikeAim(f, effInput, Math.abs(effInput.moveX) > 0.45);
      this.triggerAirCombo(f, opp);
      return true;
    }
    if (item.kind === 'punch') {
      this.applyJoystickStrikeAim(f, effInput, true);
      if (f.action === 'air_launcher' || f.action === 'air_combo_1' || f.action === 'air_combo_2' || f.action === 'air_combo_3') {
        this.triggerAirCombo(f, opp);
      } else if (f.action === 'punch1') {
        this.startAction(f, this.resolveDirectionalPunch(f, effInput.moveY, 'punch2'));
      } else if (f.action === 'punch2') {
        this.startAction(f, this.resolveDirectionalPunch(f, effInput.moveY, 'punch3'));
      } else if (f.action === 'kick_high' || f.action === 'kick_low' || f.action === 'uppercut') {
        this.startAction(f, effInput.moveY > 0.35 || isChordBoost ? 'uppercut' : 'punch3');
      } else {
        this.startAction(f, this.resolveDirectionalPunch(f, effInput.moveY, 'punch1'));
      }
      if (effInput.moveY > 0.35 && f.y < STAGE_MAX_Y - 1.5) {
        f.vy = Math.max(f.vy, 7.6);
      }
      return true;
    }
    if (item.kind === 'kick') {
      this.applyJoystickStrikeAim(f, effInput, true);
      if (f.action === 'air_launcher' || f.action === 'air_combo_1' || f.action === 'air_combo_2' || f.action === 'air_combo_3') {
        this.triggerAirCombo(f, opp);
      } else if (f.action === 'kick_high') {
        this.startAction(f, effInput.moveY > 0.35 ? 'kick_high' : 'kick_low');
      } else if (f.action === 'kick_low') {
        this.startAction(f, 'kick_high');
      } else {
        this.startAction(f, this.resolveDirectionalKick(f, effInput.moveY));
      }
      if (effInput.moveY > 0.35 && f.y < STAGE_MAX_Y - 1.5) {
        f.vy = Math.max(f.vy, 7.2);
      }
      return true;
    }
    return false;
  }

  private resolveDashDir(f: FighterSimEntity, input: FighterInput): 'fwd' | 'back' | null {
    if (!input.dash) return null;
    if (input.dash === 'auto') {
      if (Math.abs(input.moveX) > 0.18) {
        return input.moveX * f.facing > 0 ? 'fwd' : 'back';
      }
      return 'back';
    }
    return input.dash;
  }

  private triggerDash(
    f: FighterSimEntity,
    dir: 'fwd' | 'back',
    isLowSlide = false,
    moveY = 0,
  ): void {
    const sp = SPIRITS[f.spiritId];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];
    const isUpDash = moveY > 0.25 && !isLowSlide;

    if (isLowSlide && f.y <= 0.06) {
      f.action = 'crouch_slide';
      f.actionTimer = 0;
      f.actionDuration = 0.24;
      f.vx = f.facing * (dir === 'fwd' ? 14.8 : -11.4) * f.speedScale;
      f.invulnTimer = 0.18;
      this.pushImpact(f.x, 0.22, skin.auraHex, 'dash', f.facing, f.spiritId, 0.26);
      return;
    }

    f.action = dir === 'fwd' ? 'dash_fwd' : 'dash_back';
    f.actionTimer = 0;
    f.actionDuration = isUpDash ? 0.24 : 0.19;
    if (isUpDash) {
      // Sky Dash! Blasts character diagonally/vertically up into the air from ground OR mid-air!
      f.vx = f.facing * (dir === 'fwd' ? 13.8 : -11.2) * f.speedScale;
      f.vy = f.y < STAGE_MAX_Y - 1.2 ? Math.max(f.vy, 14.8) : Math.max(f.vy, 5.5);
      f.airDashUsed = false;
      this.pushImpact(f.x, Math.max(0.45, f.y + 0.55), skin.auraHex, 'dash', f.facing, f.spiritId, 0.3);
    } else {
      f.vx = f.facing * (dir === 'fwd' ? 17.6 : -15.6) * f.speedScale;
      if (f.y > 0.1) {
        // Horizontal air-dash keeps strong upward buoyancy so fighters stay soaring in the sky!
        f.vy = Math.max(f.vy, 6.4);
      }
      this.pushImpact(f.x, Math.max(0.35, f.y + 0.5), skin.auraHex, 'dash', f.facing, f.spiritId, 0.24);
    }
    f.invulnTimer = dir === 'back' ? 0.18 : 0.12;
  }

  private triggerAirCombo(f: FighterSimEntity, opp: FighterSimEntity): void {
    const sp = SPIRITS[f.spiritId];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];
    // Always face opponent cleanly before launching or chasing so fighters never fly backwards!
    if (Math.abs(opp.x - f.x) > 0.12) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }
    const dx = opp.x - f.x;
    const absDx = Math.abs(dx);

    // On the ground (or very close to landing), perform explosive Rising Air Launcher + auto chase leap!
    if (f.y <= 0.25) {
      f.airComboStep = 1;
      this.startAction(f, 'air_launcher');
      f.vy = 14.6;
      if (absDx < 5.8) {
        f.vx = f.facing * Math.min(11.0, Math.max(4.6, (absDx - 0.9) * 3.0));
      } else {
        f.vx = f.facing * 7.2;
      }
      f.standTimer = Math.max(f.standTimer, 0.78);
      f.standSlot = 2;
      f.standOffsetX = -f.facing * 1.55;
      this.hooks.onAirComboCry?.(f.spiritId, 1, !f.isPlayer);
      this.pushImpact(f.x, Math.max(0.45, f.y + 0.65), skin.auraHex, 'dash', f.facing, f.spiritId, 0.3);
      return;
    }

    // Already airborne: cycle fluid continuous mid-air combo + Guardian Spirit follow-up barrage -> meteor slam finisher!
    const step = f.airComboStep;
    const oppClose = absDx < 5.4;
    const altPull = oppClose && opp.y > 0.2 ? Math.max(-2.5, Math.min(6.0, (opp.y - f.y) * 2.8)) : 0;
    const chaseVx = oppClose ? f.facing * Math.min(9.5, Math.max(2.6, (absDx - 1.0) * 2.9)) : f.facing * 4.5;

    if (step <= 0) {
      f.airComboStep = 1;
      f.vy = Math.max(f.vy, 6.8 + altPull * 0.45);
      f.vx = chaseVx;
      this.startAction(f, 'air_combo_1');
      this.hooks.onAirComboCry?.(f.spiritId, 1, !f.isPlayer);
    } else if (step === 1) {
      f.airComboStep = 2;
      f.vy = Math.max(f.vy, 6.8 + altPull * 0.45);
      f.vx = chaseVx;
      this.startAction(f, 'air_combo_2');
      f.standTimer = Math.max(f.standTimer, 0.85);
      f.standSlot = 1;
      f.standOffsetX = -f.facing * 1.52;
      this.hooks.onAirComboCry?.(f.spiritId, 2, !f.isPlayer);
    } else if (step === 2) {
      f.airComboStep = 3;
      f.vy = Math.max(f.vy, 7.2 + altPull * 0.5);
      f.vx = chaseVx;
      this.startAction(f, 'air_combo_3');
      f.standTimer = Math.max(f.standTimer, 1.05);
      f.standSlot = 3;
      f.standOffsetX = -f.facing * 1.68;
      this.hooks.onAirComboCry?.(f.spiritId, 3, !f.isPlayer);
    } else {
      f.airComboStep = 0;
      f.vy = Math.min(f.vy, -8.8);
      if (oppClose) f.vx = f.facing * Math.min(7.5, Math.max(2.4, (absDx - 0.8) * 2.2));
      this.startAction(f, 'air_slam');
      f.standTimer = Math.max(f.standTimer, 0.72);
      f.standSlot = 2;
      f.standOffsetX = -f.facing * 1.52;
      this.hooks.onAirComboCry?.(f.spiritId, 4, !f.isPlayer);
    }
  }

  private triggerTeamCombo(f: FighterSimEntity, opp: FighterSimEntity): void {
    if (!this.canTeamCombo(f)) return;
    if (!this.isPracticeMode()) {
      f.teamGauge = 0;
    }

    const squadOrder: SpiritId[] = [
      f.spiritId,
      ...SPIRIT_LIST.map((sp) => sp.id).filter((id) => id !== f.spiritId),
    ];

    f.action = 'team_combo';
    f.actionTimer = 0;
    f.actionDuration = 1.62;
    f.invulnTimer = 1.65;
    f.vx = f.facing * 2.4;
    f.standTimer = 1.9;
    f.standSlot = 3;
    f.standShout = 'SERUAN 5 ROH PENJAGA!';
    f.standOffsetX = -f.facing * 1.45;
    this.teamComboHitsTriggered = 0;

    // Position all 5 Guardian Spirits simultaneously in a coordinated pincer circle around the opponent!
    const anchorX = Math.max(-STAGE_HALF_X + 1.1, Math.min(STAGE_HALF_X - 1.1, opp.x));
    const dir = f.x <= anchorX ? 1 : -1;
    const offsets: Array<{ dx: number; dy: number; dz: number; slot: 1 | 2 | 3 }> = [
      { dx: -dir * 2.1, dy: 0.45, dz: -0.75, slot: 3 },
      { dx: -dir * 1.35, dy: 1.55, dz: 0.95, slot: 1 },
      { dx: dir * 1.65, dy: 0.35, dz: -0.95, slot: 2 },
      { dx: dir * 1.45, dy: 1.75, dz: 0.95, slot: 2 },
      { dx: 0, dy: 2.65, dz: -1.15, slot: 3 },
    ];

    this.state.alliedStands = squadOrder.map((spiritId, idx) => {
      const o = offsets[idx] || offsets[0];
      const sx = Math.max(-STAGE_HALF_X + 0.3, Math.min(STAGE_HALF_X - 0.3, anchorX + o.dx));
      return {
        spiritId,
        x: sx,
        y: o.dy,
        z: o.dz,
        facing: sx <= anchorX ? 1 : -1,
        phaseOffset: idx * 1.25,
        slot: o.slot,
        striking: idx === 0,
      };
    });

    this.state.cinematicTimer = 0;
    this.state.cameraZoom = 0.28;
    this.state.cameraFocusSide = f.id;
    this.triggerSlowMo(0.68, 0.34);
    this.state.cinematicBanner = {
      side: f.id,
      fighterName: f.name,
      spiritId: f.spiritId,
      moveName: 'KOMBO PASUKAN 5v5 · SERBUAN 5 ROH',
      shout: 'ORA ORA ORA!! vs MUDA MUDA MUDA!!',
    };
    this.pushMangaFx(
      'team_combo',
      f,
      '5v5 KOMBO KOORDINASI ROH PENJAGA',
      'オラオラオラ!! · 無駄無駄無駄!!',
      1.25,
      squadOrder,
    );
    this.pushCallout('team_combo', 'ORA ORA vs MUDA MUDA!', '5 ROH PENJAGA SERENTAK', f.id, 1.5);
    this.hooks.onTeamComboStart?.(f.spiritId, !f.isPlayer);
    this.pushImpact(anchorX, 1.4, '#c084fc', 'stand_rush', f.facing, f.spiritId, 0.55);
  }

  private stepTeamCombo(f: FighterSimEntity, opp: FighterSimEntity, dt: number): void {
    f.actionTimer += dt;
    const progress = f.actionTimer / Math.max(0.01, f.actionDuration);
    const milestones = [0.16, 0.32, 0.48, 0.64, 0.82];
    const anchorX = Math.max(-STAGE_HALF_X + 1.0, Math.min(STAGE_HALF_X - 1.0, opp.x));
    const faceDir: 1 | -1 = opp.x >= f.x ? 1 : -1;
    f.facing = faceDir;

    // Fighter AND Opponent both soar up into mid-air together inside the 5-Spirit pincer formation!
    const targetOppY = Math.min(STAGE_MAX_Y - 1.4, Math.max(2.6, opp.y) + Math.sin(progress * Math.PI * 2) * 0.45);
    if (opp.action !== 'ko') {
      opp.vy = (targetOppY - opp.y) * 5.8;
      opp.y = Math.max(0, Math.min(STAGE_MAX_Y - 0.8, opp.y + opp.vy * dt));
    }
    const desiredX = Math.max(-STAGE_HALF_X + 0.6, Math.min(STAGE_HALF_X - 0.6, opp.x - faceDir * 1.55));
    const desiredY = Math.max(0.2, targetOppY + Math.sin(progress * Math.PI * 3) * 0.4);
    f.vx = (desiredX - f.x) * 7.8;
    f.vy = (desiredY - f.y) * 6.8;
    f.x = Math.max(-STAGE_HALF_X, Math.min(STAGE_HALF_X, f.x + f.vx * dt));
    f.y = Math.max(0, Math.min(STAGE_MAX_Y - 0.6, f.y + f.vy * dt));

    // Keep all 5 Spirits actively converging and striking right around BOTH airborne fighters
    this.state.alliedStands.forEach((unit, idx) => {
      const orbitAngle = progress * Math.PI * 1.4 + unit.phaseOffset;
      const radius = progress > 0.78 ? 1.05 : 1.75 - progress * 0.45;
      unit.x = Math.max(-STAGE_HALF_X + 0.3, Math.min(STAGE_HALF_X - 0.3, anchorX + Math.cos(orbitAngle) * radius));
      unit.y = Math.max(0.35, Math.min(STAGE_MAX_Y, opp.y + 0.25 + Math.sin(orbitAngle * 1.3) * 1.15));
      unit.facing = unit.x <= opp.x ? 1 : -1;
      unit.striking = idx <= this.teamComboHitsTriggered;
    });

    while (
      this.teamComboHitsTriggered < milestones.length &&
      progress >= milestones[this.teamComboHitsTriggered]
    ) {
      const hitIdx = this.teamComboHitsTriggered;
      this.teamComboHitsTriggered += 1;
      const spirit = this.state.alliedStands[hitIdx]?.spiritId || f.spiritId;
      const spDef = SPIRITS[spirit];
      const isFinal = hitIdx === milestones.length - 1;
      const dir: 1 | -1 = opp.x >= f.x ? 1 : -1;

      if (opp.action !== 'ko') {
        const gradeAtkMul = 1 + (getSpiritGradeInfo(f.spiritLevel).statMultiplier - 1) * 0.34;
        const dmg = Math.round((isFinal ? 138 : 54) * f.atkScale * gradeAtkMul);
        opp.hp = Math.max(0, opp.hp - dmg);
        opp.hitFlash = 1.0;
        f.comboHits += 1;
        f.comboDamage += dmg;
        f.comboResetTimer = 1.8;
        if (f.isPlayer) {
          this.state.p1Stats.hitsLanded += 1;
          this.state.p1Stats.damageDealt += dmg;
          this.state.p1Stats.maxCombo = Math.max(this.state.p1Stats.maxCombo, f.comboHits);
        }

        if (isFinal) {
          opp.action = 'launched';
          opp.vx = dir * 10.6;
          opp.vy = 13.6;
          opp.juggleCount += 1;
          this.state.hitStopTimer = 0.14;
          this.state.cameraZoom = 0.92;
          this.state.cameraFocusSide = opp.id;
          this.pushImpact(opp.x, Math.max(1.2, opp.y + 1.2), '#fde047', 'rage', dir, spirit, 0.75);
          this.hooks.onRageImpact?.(spirit, 5);
        } else {
          opp.action = 'launched';
          opp.hitStunTimer = 0.36;
          opp.vx = dir * 0.9;
          opp.vy = 6.2;
          this.state.hitStopTimer = 0.045;
          this.state.cameraZoom = 0.52;
          this.state.cameraFocusSide = opp.id;
          this.pushImpact(
            opp.x + (Math.random() - 0.5) * 0.6,
            Math.max(1.0, opp.y + 1.15 + (Math.random() - 0.5) * 0.5),
            spDef.skins[0].auraHex,
            'stand_rush',
            dir,
            spirit,
            0.38,
          );
          this.hooks.onHit?.('heavy', spirit);
        }
      }
    }

    if (f.actionTimer >= f.actionDuration) {
      f.action = f.y > 0.05 ? 'jump' : 'idle';
      this.state.alliedStands = [];
    }
  }

  private startFinisherCutscene(att: FighterSimEntity, vic: FighterSimEntity): void {
    if (!this.canFinisher(att, vic)) return;
    att.finisherUsed = true;
    const s = this.state;
    const attScript = SPIRIT_FINISHER_SCRIPTS[att.spiritId];
    const dirToVic: 1 | -1 = vic.x >= att.x ? 1 : -1;
    const centerX = Math.max(-STAGE_HALF_X + 2.4, Math.min(STAGE_HALF_X - 2.4, (att.x + vic.x) * 0.5));

    att.x = centerX - dirToVic * 1.45;
    vic.x = centerX + dirToVic * 1.45;
    att.y = 0;
    vic.y = 0;
    att.vx = 0;
    att.vy = 0;
    vic.vx = 0;
    vic.vy = 0;
    att.facing = dirToVic;
    vic.facing = (dirToVic === 1 ? -1 : 1);

    att.action = 'special_ready';
    att.actionTimer = 0;
    att.actionDuration = 2.55;
    att.standTimer = 5.6;
    att.standSlot = 3;
    att.standOffsetX = -att.facing * 1.65;
    att.standShout = attScript.spiritBarrageCry;

    vic.action = 'special_brace';
    vic.actionTimer = 0;
    vic.actionDuration = 2.55;
    vic.standTimer = 2.4;
    vic.standSlot = 1;
    vic.standOffsetX = -vic.facing * 1.5;

    const dialogues: FinisherDialogueLine[] = [
      {
        speaker: 'attacker',
        speakerName: `${att.name} · ${SPIRITS[att.spiritId].name}`,
        spiritId: att.spiritId,
        spiritLevel: att.spiritLevel,
        text: attScript.attackerLine1,
      },
      {
        speaker: 'victim',
        speakerName: `${vic.name} · ${SPIRITS[vic.spiritId].name}`,
        spiritId: vic.spiritId,
        spiritLevel: vic.spiritLevel,
        text: attScript.victimRetort,
      },
      {
        speaker: 'attacker',
        speakerName: `${SPIRITS[att.spiritId].name} (ROH PENJAGA)`,
        spiritId: att.spiritId,
        spiritLevel: att.spiritLevel,
        text: attScript.spiritBarrageCry,
      },
      {
        speaker: 'attacker',
        speakerName: att.name,
        spiritId: att.spiritId,
        spiritLevel: att.spiritLevel,
        text: attScript.closingLine,
      },
    ];

    this.finisherBarrageHits = 0;
    s.alliedStands = [];
    s.mangaFx = null;
    s.cinematicBanner = null;
    s.slowMoScale = 0.28;
    s.cameraZoom = 0.85;
    s.cameraFocusSide = att.id;
    s.finisherCutscene = {
      id: this.idCounter++,
      attackerId: att.id,
      victimId: vic.id,
      attackerSpiritId: att.spiritId,
      victimSpiritId: vic.spiritId,
      moveName: attScript.moveName,
      timer: 0,
      duration: 5.45,
      stage: 'clash_talk',
      dialogues,
      activeDialogueIdx: 0,
      impactApplied: false,
    };

    const sp = SPIRITS[att.spiritId];
    this.pushImpact(att.x, 1.3, sp.skins[0].auraHex, 'stand_rush', att.facing, att.spiritId, 0.72);
    this.pushCallout('finisher', 'KOMBO PENGHABISAN!', attScript.moveName, att.id, 1.65);
    this.hooks.onFinisherStart?.(att.spiritId, !att.isPlayer);
  }

  private stepFinisherCutscene(dt: number): void {
    const s = this.state;
    const fc = s.finisherCutscene;
    if (!fc) return;
    fc.timer += dt;

    const att = fc.attackerId === 'p1' ? s.p1 : s.p2;
    const vic = fc.victimId === 'p1' ? s.p1 : s.p2;
    const dir: 1 | -1 = vic.x >= att.x ? 1 : -1;
    const sp = SPIRITS[att.spiritId];
    const auraColor = sp.skins[0]?.auraHex || '#facc15';

    // Advance dialogue beats cleanly across the 5.45s sequence
    if (fc.timer < 1.25) {
      fc.stage = 'clash_talk';
      fc.activeDialogueIdx = 0;
      s.cameraFocusSide = att.id;
      s.cameraZoom = 0.82;
    } else if (fc.timer < 2.55) {
      fc.stage = 'clash_talk';
      fc.activeDialogueIdx = 1;
      s.cameraFocusSide = vic.id;
      s.cameraZoom = 0.78;
    } else if (fc.timer < 4.15) {
      if (fc.stage !== 'barrage') {
        fc.stage = 'barrage';
        att.action = 'finisher_exec';
        att.actionTimer = 0;
        att.actionDuration = 1.65;
        vic.action = 'finisher_victim';
        vic.actionTimer = 0;
        vic.actionDuration = 1.65;
        vic.standTimer = 0;
        this.hooks.onAirComboCry?.(att.spiritId, 3, !att.isPlayer);
      }
      fc.activeDialogueIdx = 2;
      s.cameraFocusSide = vic.id;
      s.cameraZoom = 0.94;
      s.slowMoScale = 0.24;

      const barrageProg = (fc.timer - 2.55) / 1.6;
      att.actionTimer = fc.timer - 2.55;
      vic.actionTimer = fc.timer - 2.55;
      const targetVicY = Math.sin(Math.min(1, barrageProg * 1.1) * Math.PI * 0.85) * 2.85 + 0.55;
      vic.y += (targetVicY - vic.y) * Math.min(1, dt * 8);
      att.y += (Math.max(0.25, targetVicY - 0.35) - att.y) * Math.min(1, dt * 9);
      att.standTimer = 3.2;
      att.standOffsetX = -att.facing * 1.5;

      const hitTimes = [2.72, 2.98, 3.24, 3.52, 3.82];
      while (this.finisherBarrageHits < hitTimes.length && fc.timer >= hitTimes[this.finisherBarrageHits]) {
        this.finisherBarrageHits += 1;
        vic.hitFlash = 1.0;
        att.comboHits += 1;
        const chipDmg = Math.round(48 * att.atkScale);
        if (vic.hp > 1) vic.hp = Math.max(1, vic.hp - chipDmg);
        att.comboDamage += chipDmg;
        att.comboResetTimer = 2.4;
        this.pushImpact(
          vic.x + (Math.random() - 0.5) * 0.6,
          vic.y + 1.15 + (Math.random() - 0.5) * 0.5,
          auraColor,
          'stand_rush',
          dir,
          att.spiritId,
          0.42,
        );
        this.hooks.onHit?.('heavy', att.spiritId, this.finisherBarrageHits, true, 3);
      }
    } else {
      fc.stage = 'climax_impact';
      fc.activeDialogueIdx = 3;
      att.actionTimer = Math.min(att.actionDuration, fc.timer - 2.55);
      if (!fc.impactApplied) {
        fc.impactApplied = true;
        s.slowMoScale = 0.2;
        s.cameraZoom = 1.0;
        s.cameraFocusSide = vic.id;
        vic.hitFlash = 1.0;

        const vicPct = vic.hp / Math.max(1, vic.maxHp);
        const gradeMul = 1 + (getSpiritGradeInfo(att.spiritLevel).statMultiplier - 1) * 0.35;
        const burstDmg = Math.round(Math.max(vic.maxHp * 0.44, 520) * att.atkScale * gradeMul);
        const appliedDmg = !this.isPracticeMode() && vicPct <= 0.44 ? vic.hp : Math.min(vic.hp, burstDmg);
        vic.hp = Math.max(0, vic.hp - appliedDmg);
        att.comboHits += 1;
        att.comboDamage += appliedDmg;
        att.comboResetTimer = 2.4;

        if (att.isPlayer) {
          s.p1Stats.hitsLanded += 6;
          s.p1Stats.damageDealt += appliedDmg + 240;
          s.p1Stats.maxCombo = Math.max(s.p1Stats.maxCombo, att.comboHits);
          s.p1Stats.rageUsed += 1;
        }

        vic.action = vic.hp <= 0 && !this.isPracticeMode() ? 'ko' : 'launched';
        vic.vx = dir * 11.4;
        vic.vy = 11.8;
        att.vy = 4.2;
        this.pushImpact(vic.x, Math.max(1.2, vic.y + 1.2), '#fde047', 'rage', dir, att.spiritId, 0.95);
        this.hooks.onFinisherImpact?.(att.spiritId, !att.isPlayer);
      }
      this.updatePhysics(vic, dt * 0.55);
      this.updatePhysics(att, dt * 0.55);
    }

    if (fc.timer >= fc.duration) {
      s.finisherCutscene = null;
      s.slowMoScale = 1;
      s.cameraZoom = 0;
      s.cameraFocusSide = null;
      att.action = att.y > 0.05 ? 'jump' : 'idle';
      if (this.isPracticeMode()) {
        if (s.p2.hp <= 0) {
          s.p2.hp = s.p2.maxHp;
          s.p2.whiteHp = s.p2.maxHp;
          this.pushCallout('finisher', 'PENGHABISAN SEMPURNA!', 'HP LATIHAN DIPULIHKAN', att.id, 1.45);
        }
        if (s.p1.hp <= 0) {
          s.p1.hp = s.p1.maxHp;
          s.p1.whiteHp = s.p1.maxHp;
        }
      } else if (s.p1.hp <= 0 || s.p2.hp <= 0) {
        this.triggerKo();
      }
    }
  }

  private startSpecialReady(
    f: FighterSimEntity,
    opp: FighterSimEntity,
    specialAction: 'special1' | 'special2',
  ): void {
    const slot: 1 | 2 = specialAction === 'special1' ? 1 : 2;
    if (!this.canUseSpecial(f, slot)) return;
    if (!this.isPracticeMode()) {
      f.specialCharges = Math.max(0, f.specialCharges - 1);
    }

    const sp = SPIRITS[f.spiritId];
    const skill = sp.skills[slot - 1] || sp.skills[0];
    const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];

    f.action = 'special_ready';
    f.actionTimer = 0;
    f.actionDuration = 0.42;
    f.hitDone = false;
    f.pendingSpecial = specialAction;
    f.vx *= 0.25;
    f.standTimer = 1.75;
    f.standSlot = slot;
    f.standShout = skill.standShout;
    f.standOffsetX = -f.facing * 1.35;
    // Physically rise into the air WITH the Guardian Spirit instead of staying grounded!
    if (slot === 2 || opp.y > 0.35) {
      f.vy = Math.max(f.vy, slot === 2 ? 11.4 : 10.2);
    } else {
      f.vy = Math.max(f.vy, 7.2);
    }

    this.state.cameraZoom = 0.2;
    this.state.cameraFocusSide = f.id;
    this.pushImpact(f.x, Math.max(1.0, f.y + 1.15), skin.auraHex, 'stand_rush', f.facing, f.spiritId, 0.44);
    this.pushMangaFx(
      'special',
      f,
      this.isPracticeMode() ? skill.name : `${skill.name} · Baki ${f.specialCharges}/3`,
      slot === 2 ? 'ドドドド! · MENACING' : 'ゴゴゴゴ · STAND READY!',
      0.92,
    );
    this.hooks.onSpecialReady?.(f.spiritId, !f.isPlayer);
    this.pushCallout(
      'special_ready',
      f.isPlayer ? 'SERUAN SPECIAL!' : 'AWAS! LAWAN SEDIA!',
      this.isPracticeMode() ? skill.name : `${skill.name} · Baki ${f.specialCharges}/3`,
      f.id,
      0.85,
    );

    // Opponent reacts only when close and NOT already blocking — if far or blocking, keep Guardian Spirit & camera on the attacker only!
    const distToOpp = Math.abs(opp.x - f.x);
    const oppBlocking = opp.action === 'block' || opp.action === 'crouch_block';
    const oppCanBrace =
      !oppBlocking &&
      distToOpp <= 5.2 &&
      opp.hitStunTimer <= 0 &&
      opp.blockStunTimer <= 0 &&
      !this.isBusyAttack(opp.action) &&
      opp.action !== 'knockdown' &&
      opp.action !== 'ko' &&
      opp.action !== 'launched' &&
      opp.action !== 'wall_splat';
    if (oppCanBrace) {
      opp.action = 'special_brace';
      opp.actionTimer = 0;
      opp.actionDuration = 0.42;
      opp.vx *= 0.2;
      if (slot === 2 || f.y > 0.35) {
        opp.vy = Math.max(opp.vy, 10.6);
      }
      opp.facing = f.x >= opp.x ? 1 : -1;
      this.state.soloFocusSide = null;
      this.soloFocusTimer = 0;
    } else if (f.y > 0.25 || slot === 2) {
      this.state.soloFocusSide = f.id;
      this.soloFocusTimer = 0.95;
      opp.standTimer = 0;
    }
  }

  private startAction(f: FighterSimEntity, action: FighterAction, spiritSlot?: 1 | 2 | 3): void {
    const spec = MOVE_SPECS[action];
    f.action = action;
    f.actionTimer = 0;
    f.actionDuration = (spec?.duration ?? 0.35) / Math.max(0.92, Math.min(1.2, f.speedScale));
    f.hitDone = false;
    f.attackVariant = (f.attackVariant + 1) % 3;

    if (spec?.lungeVx) {
      f.vx = f.facing * spec.lungeVx * f.speedScale;
    }
    if (spec?.isAirSlam && f.y > 0.1) {
      f.vy = Math.min(f.vy, -9.2);
    }
    // Apply slight vertical lift when aiming punch/kick upward with the joystick!
    if (
      (f.aimY ?? 0) > 0.35 &&
      (action === 'punch1' || action === 'punch2' || action === 'punch3' || action === 'uppercut' || action === 'kick_high' || action === 'kick_air')
    ) {
      f.vy = Math.max(f.vy, action === 'uppercut' || action === 'punch3' ? 9.4 : 6.8);
    }

    if (spiritSlot) {
      const sp = SPIRITS[f.spiritId];
      const skill =
        spiritSlot === 3 && f.useLatestSkill ? sp.latestSkill : sp.skills[spiritSlot - 1] || sp.skills[0];
      f.standTimer = spiritSlot === 3 ? 1.95 : 1.25;
      f.standSlot = spiritSlot;
      f.standShout = skill.standShout;
      // Anchor Guardian Spirit cleanly behind owner so Spirit NEVER clips into opponent's body!
      f.standOffsetX = -f.facing * (spiritSlot === 3 ? 1.85 : 1.55);

      if (spiritSlot === 1) {
        f.cooldowns[0] = f.maxCooldowns[0];
        f.vy = Math.max(f.vy, 9.2); // Fighter leaps into the air alongside Spirit S1!
        this.hooks.onSpecialUnleash?.(1, f.spiritId, f.isPlayer);
        this.pushImpact(f.x + f.facing * 0.85, Math.max(1.1, f.y + 1.2), skill.auraHex, 'stand_rush', f.facing, f.spiritId, 0.38);
        if (f.spiritId === 'bara' || f.spiritId === 'panah') {
          this.state.projectiles.push({
            id: this.idCounter++,
            owner: f.id,
            x: f.x + f.facing * 0.95,
            y: Math.max(1.2, f.y + 1.25),
            vx: f.facing * (f.spiritId === 'panah' ? 19.2 : 14.8),
            damage: Math.round(135 * f.atkScale),
            color: skill.auraHex,
            spiritId: f.spiritId,
            life: 1.15,
            hit: false,
          });
        }
      } else if (spiritSlot === 2) {
        f.cooldowns[1] = f.maxCooldowns[1];
        f.vy = Math.max(f.vy, 12.6); // Fighter soars up alongside Spirit S2!
        this.hooks.onSpecialUnleash?.(2, f.spiritId, f.isPlayer);
        this.pushImpact(f.x + f.facing * 0.9, Math.max(1.1, f.y + 1.25), skill.auraHex, 'stand_rush', f.facing, f.spiritId, 0.44);
      } else if (spiritSlot === 3) {
        f.cooldowns[2] = f.maxCooldowns[2];
        f.vy = Math.max(f.vy, 13.4); // Fighter rockets skyward during Ultimate Rage Art!
        f.heat = Math.max(0, f.heat - 100);
        if (f.isPlayer) this.state.p1Stats.rageUsed += 1;
        this.state.cinematicTimer = 0;
        this.state.cameraZoom = 0.34;
        this.state.cameraFocusSide = f.id;
        this.triggerSlowMo(0.92, 0.28);
        this.state.cinematicBanner = {
          side: f.id,
          fighterName: f.name,
          spiritId: f.spiritId,
          moveName: skill.name,
          shout: skill.standShout,
        };
        this.pushMangaFx(
          'rage',
          f,
          skill.name,
          f.isPlayer ? 'オラオラオラ!! · ULTIMATE!' : '無駄無駄無駄!! · RIVAL ULTIMATE!',
          1.1,
        );
        this.hooks.onSpecialUnleash?.(3, f.spiritId, f.isPlayer);
        this.hooks.onRageStart?.(f.spiritId, !f.isPlayer);
        this.pushCallout('rage_art', 'ULTIMATE ROH!', skill.standShout, f.id, 1.4);
      }
    }
  }

  private stepFighter(f: FighterSimEntity, opp: FighterSimEntity, input: FighterInput, dt: number): void {
    f.hitFlash = Math.max(0, f.hitFlash - dt * 4.5);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.parryWindow = Math.max(0, f.parryWindow - dt);
    f.standTimer = Math.max(0, f.standTimer - dt);
    f.justLanded = Math.max(0, f.justLanded - dt);
    f.guardHealth = Math.min(100, f.guardHealth + (f.action === 'block' || f.action === 'crouch_block' ? 0 : 12 * dt));
    for (let i = 0; i < 3; i++) {
      f.cooldowns[i] = Math.max(0, f.cooldowns[i] - dt);
    }

    if (f.comboResetTimer > 0) {
      f.comboResetTimer -= dt;
      if (f.comboResetTimer <= 0) {
        f.comboHits = 0;
        f.comboDamage = 0;
      }
    }
    if (f.comboBufferTimer > 0) {
      f.comboBufferTimer -= dt;
      if (f.comboBufferTimer <= 0) f.comboBuffer = null;
    }

    if (this.rushChainBoost[f.id] > 0) {
      this.rushChainBoost[f.id] = Math.max(0, this.rushChainBoost[f.id] - dt);
    }

    // Queue ALL simultaneous button presses (zero dropped inputs when mashing / chording multiple buttons!)
    const { pressedCount, pressedKinds } = this.enqueueMultiButtonInputs(f, input, dt);

    // Keep legacy comboBuffer synced for any UI/logic checks
    if (input.finisher) {
      f.comboBuffer = 'finisher';
      f.comboBufferTimer = 0.36;
    } else if (input.teamCombo) {
      f.comboBuffer = 'team_combo';
      f.comboBufferTimer = 0.34;
    } else if (input.airCombo) {
      f.comboBuffer = 'air_combo';
      f.comboBufferTimer = 0.34;
    } else if (input.punch) {
      f.comboBuffer = 'punch';
      f.comboBufferTimer = 0.32;
    } else if (input.kick) {
      f.comboBuffer = 'kick';
      f.comboBufferTimer = 0.32;
    } else if (input.special1) {
      f.comboBuffer = 'special1';
      f.comboBufferTimer = 0.32;
    } else if (input.special2) {
      f.comboBuffer = 'special2';
      f.comboBufferTimer = 0.32;
    } else if (input.dash) {
      f.comboBuffer = 'dash';
      f.comboBufferTimer = 0.28;
    }

    const isMultiChord = pressedCount >= 2;
    const isMegaChord = pressedCount >= 3;
    if (isMultiChord && f.y >= 0 && f.action !== 'ko' && f.action !== 'hitstun' && f.action !== 'launched') {
      const sp = SPIRITS[f.spiritId];
      const skin = sp.skins.find((k) => k.id === f.skinId) || sp.skins[0];
      this.pushImpact(f.x, Math.max(0.85, f.y + 1.05), skin.auraHex, 'stand_rush', f.facing, f.spiritId, 0.26);
    }

    if (f.hp / f.maxHp < 0.45) {
      f.heat = Math.min(100, f.heat + 6.5 * dt);
    }
    // Gradual squad energy charge in combat (faster in training / boss_training)
    f.teamGauge = Math.min(100, f.teamGauge + (this.isPracticeMode() ? 24 : 2.8) * dt);

    if (f.action === 'ko') {
      this.updatePhysics(f, dt);
      return;
    }

    if (f.action === 'launched') {
      this.updatePhysics(f, dt);
      // Flexible Air-Recovery / Tech Flip out of juggles!
      if (f.y > 0.35 && f.vy < 1.5 && f.juggleCount >= 1 && (input.moveY > 0.65 || input.dash)) {
        f.action = 'jump';
        f.vy = 9.8;
        f.vx = (Math.abs(input.moveX) > 0.2 ? Math.sign(input.moveX) : -f.facing) * 6.8;
        f.invulnTimer = 0.28;
        f.juggleCount = 0;
        this.pushImpact(f.x, f.y + 0.9, '#38bdf8', 'dash', f.facing, f.spiritId, 0.28);
        return;
      }
      if (Math.abs(f.x) >= STAGE_HALF_X - 0.1 && Math.abs(f.vx) > 2.2) {
        const wallDir: 1 | -1 = f.x > 0 ? 1 : -1;
        const wallDmg =
          opp.action === 'rage_art' || opp.action === 'special2' || opp.action === 'team_combo' || Math.abs(f.vx) >= 7.5
            ? 100
            : 58;
        if (wallDir < 0) {
          this.state.wallHealthL = Math.max(0, (this.state.wallHealthL ?? 100) - wallDmg);
        } else {
          this.state.wallHealthR = Math.max(0, (this.state.wallHealthR ?? 100) - wallDmg);
        }
        const remainingWallHp = wallDir < 0 ? (this.state.wallHealthL ?? 100) : (this.state.wallHealthR ?? 100);

        if (remainingWallHp <= 0 && !this.state.stageTransition) {
          const curArena = this.state.arenaId || this.initialArenaId;
          const idx = ARENA_CYCLE.indexOf(curArena);
          const nextArena = ARENA_CYCLE[(idx + 1) % ARENA_CYCLE.length] || 'bandar_malam';
          if (f.hp > 1) {
            const breakDmg = Math.min(f.hp - 1, Math.round(92 * opp.atkScale));
            f.hp = Math.max(1, f.hp - breakDmg);
            f.hitFlash = 1.0;
          }
          f.action = 'launched';
          f.vx = wallDir * 11.5;
          f.vy = 8.4;
          opp.action = 'dash_fwd';
          opp.actionTimer = 0;
          opp.actionDuration = 0.45;
          opp.facing = wallDir;
          opp.vx = wallDir * 10.2;
          opp.vy = 7.4;
          this.stageSwappedThisTransition = false;
          this.state.stageTransition = {
            id: this.idCounter++,
            dir: wallDir,
            fromArenaId: curArena,
            toArenaId: nextArena,
            victimId: f.id,
            timer: 0,
            duration: 1.45,
          };
          this.state.hitStopTimer = 0.14;
          this.state.cameraZoom = 0.65;
          this.state.cameraFocusSide = f.id;
          this.triggerSlowMo(0.75, 0.25);
          this.pushImpact(f.x, Math.max(1.2, f.y + 1.2), '#f97316', 'wall', wallDir, opp.spiritId, 0.72);
          this.pushCallout('stage_transition', 'TEMBUS DINDING!', 'PINDAH KE ARENA BARU', opp.id, 1.45);
          this.hooks.onWallCrash?.(opp.spiritId, true, !opp.isPlayer);
          this.hooks.onHit?.('wall', opp.spiritId);
          return;
        }

        f.action = 'wall_splat';
        f.actionTimer = 0;
        f.actionDuration = 0.46;
        f.vx = -Math.sign(f.x) * 2.2;
        f.vy = 4.2;
        this.state.hitStopTimer = 0.095;
        this.state.cameraZoom = 0.52;
        this.state.cameraFocusSide = f.id;
        this.triggerSlowMo(0.48, 0.3);
        this.pushImpact(f.x, Math.max(1.2, f.y + 1.0), '#ef4444', 'wall', f.facing, opp.spiritId, 0.5);
        this.pushCallout('wall_splat', 'HANCUR DINDING!', 'WALL SPLAT', opp.id, 0.95);
        this.hooks.onWallCrash?.(opp.spiritId, false, !opp.isPlayer);
        this.hooks.onHit?.('wall', opp.spiritId);
      } else if (f.y <= 0.01 && f.vy <= 0) {
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.25;
        f.action = 'knockdown';
        f.actionTimer = 0;
        f.actionDuration = 0.54;
        f.juggleCount = 0;
      }
      return;
    }

    if (f.action === 'wall_splat') {
      f.actionTimer += dt;
      this.updatePhysics(f, dt);
      if (f.actionTimer >= f.actionDuration || (f.y <= 0.01 && f.vy <= 0)) {
        f.action = 'knockdown';
        f.actionTimer = 0;
        f.actionDuration = 0.52;
      }
      return;
    }

    if (f.action === 'knockdown') {
      f.actionTimer += dt;
      f.vx *= 0.85;
      if (f.actionTimer >= f.actionDuration) {
        f.action = 'wakeup';
        f.actionTimer = 0;
        f.actionDuration = 0.22;
        f.invulnTimer = 0.3;
      }
      this.updatePhysics(f, dt);
      return;
    }

    if (f.action === 'wakeup') {
      f.actionTimer += dt;
      if (f.actionTimer >= f.actionDuration) {
        f.action = 'idle';
      }
      this.updatePhysics(f, dt);
      return;
    }

    if (f.hitStunTimer > 0) {
      f.hitStunTimer -= dt;
      f.vx *= Math.pow(0.06, dt);
      this.updatePhysics(f, dt);
      if (f.hitStunTimer <= 0) f.action = 'idle';
      return;
    }

    if (f.blockStunTimer > 0) {
      f.blockStunTimer -= dt;
      f.vx *= Math.pow(0.06, dt);
      this.updatePhysics(f, dt);
      if (f.blockStunTimer <= 0) {
        f.action = input.block ? (input.moveY < -0.45 ? 'crouch_block' : 'block') : 'idle';
      }
      return;
    }

    if (f.action === 'parry_flash') {
      f.actionTimer += dt;
      if (f.actionTimer >= f.actionDuration) f.action = 'idle';
      this.updatePhysics(f, dt);
      return;
    }

    // Stylish Special Move wind-up stance -> automatically unleashes Special 1 or Special 2!
    if (f.action === 'special_ready') {
      f.actionTimer += dt;
      f.vx *= Math.pow(0.06, dt);
      this.updatePhysics(f, dt);
      if (f.actionTimer >= f.actionDuration) {
        const nextAct = f.pendingSpecial || 'special1';
        f.pendingSpecial = null;
        this.startAction(f, nextAct, nextAct === 'special2' ? 2 : 1);
      }
      return;
    }

    // Synchronized 5v5 Team Combo coordinated assault state
    if (f.action === 'team_combo') {
      this.stepTeamCombo(f, opp, dt);
      return;
    }

    // Flexible Free-Flow Combo, Dash Cancel, Guard Cancel, Jump Cancel, Team Combo Cancel & Responsive Recovery Walk
    if (this.isBusyAttack(f.action)) {
      f.actionTimer += dt;
      f.vx *= Math.pow(0.18, dt);
      // Slight responsive directional micro-drift during ground/air strikes so combat never feels frozen
      if (Math.abs(input.moveX) > 0.2 && f.action !== 'rage_art') {
        f.vx += input.moveX * 14 * dt;
      }

      const progress = f.actionTimer / Math.max(0.01, f.actionDuration);

      // Keep attacker physically closing into opponent during aerial specials & rage arts, and match altitude!
      if (
        (f.action === 'special1' || f.action === 'special2' || f.action === 'rage_art') &&
        (f.y > 0.2 || opp.y > 0.25) &&
        progress < 0.78
      ) {
        const dxOpp = opp.x - f.x;
        const dyOpp = opp.y - f.y;
        f.facing = dxOpp >= 0 ? 1 : -1;
        if (Math.abs(dxOpp) > 1.65) f.vx += Math.sign(dxOpp) * 18 * dt;
        if (Math.abs(dyOpp) > 0.3) f.vy += Math.max(-8, Math.min(18, dyOpp * 10)) * dt;
        if (f.y > 0.25 && f.vy < 1.6) f.vy = 1.6;
        if (opp.action === 'launched' && opp.y > 0.2 && opp.vy < 1.8) opp.vy = 1.8;
      }

      // Instant Finisher Combo cancel!
      if ((input.finisher || f.comboBuffer === 'finisher') && this.canFinisher(f, opp) && progress >= 0.2) {
        f.comboBuffer = null;
        this.startFinisherCutscene(f, opp);
        return;
      }

      // Instant 5v5 Team Combo cancel!
      if ((input.teamCombo || f.comboBuffer === 'team_combo') && this.canTeamCombo(f) && progress >= 0.25) {
        f.comboBuffer = null;
        this.triggerTeamCombo(f, opp);
        return;
      }

      // Instant Rage Art cancel anytime during hit confirm
      if (input.rageArt && this.canRageArt(f) && progress >= 0.28 && f.action !== 'rage_art') {
        this.startAction(f, 'rage_art', 3);
        this.updatePhysics(f, dt);
        return;
      }

      // Guard cancel out of recovery frames
      if (input.block && progress >= 0.38 && f.action !== 'rage_art') {
        f.parryWindow = 0.22;
        f.action = input.moveY < -0.45 ? 'crouch_block' : 'block';
        f.vx = 0;
        this.updatePhysics(f, dt);
        return;
      }

      // Dash / Sky-Dash / Low-Slide cancel to chase juggle or evade cleanly!
      if ((input.dash || f.comboBuffer === 'dash') && progress >= 0.3 && f.action !== 'rage_art') {
        f.comboBuffer = null;
        const dir = this.resolveDashDir(f, { ...input, dash: input.dash || 'auto' }) || 'fwd';
        this.triggerDash(f, dir, input.moveY < -0.45, input.moveY);
        this.updatePhysics(f, dt);
        return;
      }

      // Jump cancel out of Launchers (Uppercut / Special2)!
      if ((f.action === 'uppercut' || f.action === 'special2') && input.moveY > 0.54 && progress >= 0.44) {
        f.vy = 15.2;
        f.vx = input.moveX * 7.2;
        f.action = 'jump';
        this.updatePhysics(f, dt);
        return;
      }

      // Responsive Late-Recovery Movement Cancel (eliminates stiffness at end of swings)
      if (
        progress >= 0.66 &&
        f.y <= 0.05 &&
        f.action !== 'rage_art' &&
        (Math.abs(input.moveX) > 0.32 || input.moveY > 0.54)
      ) {
        if (input.moveY > 0.54) {
          f.vy = 15.0;
          f.vx = input.moveX * 7.0 * f.speedScale;
          f.action = 'jump';
        } else {
          f.action = input.moveX * f.facing > 0 ? 'walk_fwd' : 'walk_back';
          f.vx = input.moveX * 7.2 * f.speedScale;
        }
        this.updatePhysics(f, dt);
        return;
      }

      // Free-flow Gatling Combo Routes + Multi-Button Simultaneous Queue Auto-Chain!
      if (this.canCancelIntoCombo(f) && f.action !== 'rage_art') {
        const queued = this.dequeueNextComboAction(f);
        if (queued) {
          f.comboBuffer = null;
          this.executeQueuedComboAction(f, opp, queued, input, isMultiChord || this.rushChainBoost[f.id] > 0);
        }
      }

      if (f.actionTimer >= f.actionDuration) {
        f.action = f.y > 0.05 ? 'jump' : 'idle';
      }
      this.updatePhysics(f, dt);
      return;
    }

    // Flexible Dash / Crouch Slide with instant attack, jump & team combo cancels!
    if (f.action === 'dash_fwd' || f.action === 'dash_back' || f.action === 'crouch_slide') {
      f.actionTimer += dt;
      if ((input.teamCombo || f.comboBuffer === 'team_combo') && this.canTeamCombo(f)) {
        f.comboBuffer = null;
        this.triggerTeamCombo(f, opp);
        return;
      }
      if (input.airCombo || f.comboBuffer === 'air_combo') {
        f.comboBuffer = null;
        this.triggerAirCombo(f, opp);
        this.updatePhysics(f, dt);
        return;
      }
      if (input.punch) {
        this.applyJoystickStrikeAim(f, input, true);
        const pAct = f.action === 'crouch_slide' || f.action === 'dash_back' || input.moveY > 0.35 ? 'uppercut' : 'punch2';
        this.startAction(f, pAct);
        this.updatePhysics(f, dt);
        return;
      }
      if (input.kick) {
        this.applyJoystickStrikeAim(f, input, true);
        this.startAction(f, f.action === 'crouch_slide' || input.moveY < -0.35 ? 'kick_low' : 'kick_high');
        this.updatePhysics(f, dt);
        return;
      }
      if (input.moveY > 0.58 && f.y <= 0.05) {
        f.vy = 15.2;
        f.vx *= 0.92;
        f.action = 'jump';
        this.updatePhysics(f, dt);
        return;
      }
      if (f.actionTimer >= f.actionDuration) {
        f.action = f.y > 0.05 ? 'jump' : 'idle';
        f.vx *= 0.52;
      }
      this.updatePhysics(f, dt);
      return;
    }

    // Full Fluid Airborne Combat (Triple Sky Jump, Air Chase, Air Combos, Air Specials, Air Rage & Air Guard)
    if (f.y > 0.05) {
      if (f.action === 'wall_jump') {
        f.actionTimer += dt;
        if (f.actionTimer >= f.actionDuration) f.action = 'jump';
      }
      if (Math.abs(input.moveX) > 0.12) {
        const targetVx = input.moveX * 8.2 * f.speedScale;
        f.vx += (targetVx - f.vx) * Math.min(1, dt * 14.5);
      }
      // Fast-fall fluid dive
      if (input.moveY < -0.58 && f.vy < 2.5) {
        f.vy += GRAVITY * 1.15 * dt;
      }

      if ((input.finisher || f.comboBuffer === 'finisher') && this.canFinisher(f, opp)) {
        f.comboBuffer = null;
        this.startFinisherCutscene(f, opp);
        return;
      }
      if ((input.teamCombo || f.comboBuffer === 'team_combo') && this.canTeamCombo(f)) {
        f.comboBuffer = null;
        this.triggerTeamCombo(f, opp);
        return;
      }
      if (input.rageArt && this.canRageArt(f)) {
        f.vy = Math.max(f.vy, 3.6);
        this.startAction(f, 'rage_art', 3);
        this.updatePhysics(f, dt);
        return;
      }
      // Wall Jump Rebound off stage edges!
      const nearWall = Math.abs(f.x) >= STAGE_HALF_X - 0.85;
      if (nearWall && input.moveY > 0.65 && f.vy < 7.5 && f.action !== 'wall_jump') {
        const pushDir = f.x > 0 ? -1 : 1;
        f.action = 'wall_jump';
        f.actionTimer = 0;
        f.actionDuration = 0.26;
        f.vx = pushDir * 10.8;
        f.vy = 15.2;
        f.airDashUsed = false;
        this.pushImpact(f.x, f.y + 0.8, '#38bdf8', 'dash', pushDir as 1 | -1, f.spiritId, 0.28);
      } else if (input.dash) {
        const dir = this.resolveDashDir(f, input) || 'fwd';
        this.triggerDash(f, dir, false, input.moveY);
      } else if (input.moveY > 0.72 && f.vy < 6.0 && f.airJumpsLeft > 0) {
        f.vy = 14.5;
        f.vx = input.moveX * 7.2 * f.speedScale;
        f.airJumpsLeft -= 1;
        f.action = 'jump';
      } else if (input.block) {
        if (f.action !== 'block') f.parryWindow = 0.22;
        f.action = 'block';
        f.vy = Math.max(f.vy, -3.2);
      } else if (input.special2 && this.canUseSpecial(f, 2)) {
        f.vy = Math.max(f.vy, 4.4);
        this.startSpecialReady(f, opp, 'special2');
      } else if (input.special1 && this.canUseSpecial(f, 1)) {
        f.vy = Math.max(f.vy, 4.4);
        this.startSpecialReady(f, opp, 'special1');
      } else if (input.airCombo || f.comboBuffer === 'air_combo') {
        f.comboBuffer = null;
        this.applyJoystickStrikeAim(f, input, Math.abs(input.moveX) > 0.45);
        this.triggerAirCombo(f, opp);
      } else if (input.punch) {
        this.applyJoystickStrikeAim(f, input, true);
        if (input.moveY < -0.35) {
          this.startAction(f, 'air_slam');
        } else {
          this.triggerAirCombo(f, opp);
        }
      } else if (input.kick) {
        this.applyJoystickStrikeAim(f, input, true);
        f.vy = Math.max(f.vy, input.moveY > 0.35 ? 7.6 : 5.2);
        this.startAction(f, input.moveY < -0.35 ? 'air_slam' : 'kick_air');
      } else if (this.inputQueues[f.id].length > 0) {
        const queued = this.dequeueNextComboAction(f);
        if (queued) {
          f.comboBuffer = null;
          this.executeQueuedComboAction(f, opp, queued, input, true);
        }
      }
      this.updatePhysics(f, dt);
      if (f.y <= 0.01 && !this.isBusyAttack(f.action)) {
        f.action = 'idle';
      }
      return;
    }

    // Instant Kombo Penghabisan (Finisher) from neutral!
    if ((input.finisher || f.comboBuffer === 'finisher') && this.canFinisher(f, opp)) {
      f.comboBuffer = null;
      this.startFinisherCutscene(f, opp);
      return;
    }

    // Instant 5v5 Team Combo from neutral!
    if ((input.teamCombo || f.comboBuffer === 'team_combo') && this.canTeamCombo(f)) {
      f.comboBuffer = null;
      this.triggerTeamCombo(f, opp);
      return;
    }

    // Instant Rage Art from neutral
    if (input.rageArt && this.canRageArt(f)) {
      this.startAction(f, 'rage_art', 3);
      this.updatePhysics(f, dt);
      return;
    }

    // Dedicated Block / Crouch Block / Just-Frame Parry + Instant Dash Evade Cancel
    const holdingBack = input.moveX * f.facing < -0.58 && this.isBusyAttack(opp.action);
    if (input.block || holdingBack) {
      if (input.dash) {
        const dir = this.resolveDashDir(f, input) || 'back';
        this.triggerDash(f, dir, input.moveY < -0.45, input.moveY);
        this.updatePhysics(f, dt);
        return;
      }
      if (f.action !== 'block' && f.action !== 'crouch_block' && input.block) {
        f.parryWindow = 0.24;
      }
      f.action = input.moveY < -0.45 ? 'crouch_block' : 'block';
      f.vx *= Math.pow(0.05, dt);
      this.updatePhysics(f, dt);
      return;
    }

    // Consume simultaneous Mega Chord (3+ buttons together) OR Punch+Kick Chord from neutral!
    if (isMegaChord) {
      this.applyJoystickStrikeAim(f, input, true);
      if (this.canTeamCombo(f)) {
        this.inputQueues[f.id] = [];
        this.triggerTeamCombo(f, opp);
        return;
      }
      if (this.canRageArt(f)) {
        this.startAction(f, 'rage_art', 3);
        return;
      }
      if (this.canUseSpecial(f, 2)) {
        this.startSpecialReady(f, opp, 'special2');
        return;
      }
      if (this.canUseSpecial(f, 1)) {
        this.startSpecialReady(f, opp, 'special1');
        return;
      }
      this.triggerAirCombo(f, opp);
      return;
    }

    if (pressedKinds.has('punch') && pressedKinds.has('kick')) {
      this.applyJoystickStrikeAim(f, input, true);
      f.comboBuffer = null;
      if (input.moveY > 0.35) {
        this.startAction(f, 'uppercut');
      } else if (input.moveY < -0.35) {
        this.startAction(f, 'kick_low');
      } else {
        this.startAction(f, 'punch3');
      }
      return;
    }

    // Consume neutral attack / special buttons with full joystick directional aiming
    if (input.special2 && this.canUseSpecial(f, 2)) {
      this.applyJoystickStrikeAim(f, input, true);
      this.startSpecialReady(f, opp, 'special2');
      return;
    }
    if (input.special1 && this.canUseSpecial(f, 1)) {
      this.applyJoystickStrikeAim(f, input, true);
      this.startSpecialReady(f, opp, 'special1');
      return;
    }
    if (input.airCombo || f.comboBuffer === 'air_combo') {
      f.comboBuffer = null;
      this.applyJoystickStrikeAim(f, input, Math.abs(input.moveX) > 0.45);
      this.triggerAirCombo(f, opp);
      return;
    }
    if (input.punch || f.comboBuffer === 'punch') {
      f.comboBuffer = null;
      this.applyJoystickStrikeAim(f, input, true);
      this.startAction(f, this.resolveDirectionalPunch(f, input.moveY, 'punch1'));
      return;
    }
    if (input.kick || f.comboBuffer === 'kick') {
      f.comboBuffer = null;
      this.applyJoystickStrikeAim(f, input, true);
      this.startAction(f, this.resolveDirectionalKick(f, input.moveY));
      return;
    }
    if (this.inputQueues[f.id].length > 0) {
      const queued = this.dequeueNextComboAction(f);
      if (queued && this.executeQueuedComboAction(f, opp, queued, input, true)) {
        f.comboBuffer = null;
        return;
      }
    }

    // Grounded Dash / Sky Dash (push UP + DASH!) / Crouch Slide Evade
    const dashDir = this.resolveDashDir(f, input);
    if (dashDir) {
      this.triggerDash(f, dashDir, input.moveY < -0.45, input.moveY);
      this.updatePhysics(f, dt);
      return;
    }

    // Responsive Jump / Crouch / Smooth Analog Walk / Special Brace hold
    if (input.moveY > 0.52 && f.y <= 0.02) {
      f.vy = 16.0;
      f.vx = input.moveX * 7.4 * f.speedScale;
      f.action = 'jump';
    } else if (input.moveY < -0.48) {
      f.action = 'crouch';
      // Fluid crouch creep
      f.vx = Math.abs(input.moveX) > 0.22 ? input.moveX * 3.1 : f.vx * Math.pow(0.08, dt);
    } else if (Math.abs(input.moveX) > 0.1) {
      const moveSpeed = (input.moveX * f.facing > 0 ? 7.8 : 6.8) * f.speedScale;
      const targetVx = input.moveX * moveSpeed;
      const turning = f.vx !== 0 && Math.sign(targetVx) !== Math.sign(f.vx);
      f.vx += (targetVx - f.vx) * Math.min(1, dt * (turning ? 28 : 22));
      f.action = input.moveX * f.facing > 0 ? 'walk_fwd' : 'walk_back';
    } else if (f.action === 'special_brace') {
      f.actionTimer += dt;
      f.vx *= Math.pow(0.04, dt);
      if (f.actionTimer >= f.actionDuration) {
        f.action = 'idle';
      }
    } else {
      f.action = 'idle';
      f.vx *= Math.pow(0.04, dt);
    }

    this.updatePhysics(f, dt);
  }

  private updatePhysics(f: FighterSimEntity, dt: number): void {
    if (!Number.isFinite(f.x)) f.x = f.isPlayer ? -3.2 : 3.2;
    if (!Number.isFinite(f.y)) f.y = 0;
    if (!Number.isFinite(f.vx)) f.vx = 0;
    if (!Number.isFinite(f.vy)) f.vy = 0;

    f.vx = Math.max(-28, Math.min(28, f.vx));
    f.vy = Math.max(-28, Math.min(24, f.vy));

    const wasAirborne = f.y > 0.04;
    f.x += f.vx * dt;
    if (f.y > 0 || f.vy > 0) {
      const other = f.id === 'p1' ? this.state.p2 : this.state.p1;
      const inAirClash = f.y > 0.35 && other.y > 0.35;
      const airHangFactor =
        f.action === 'special_ready' || f.action === 'special_brace'
          ? 0.22
          : f.action === 'air_combo_1' ||
              f.action === 'air_combo_2' ||
              f.action === 'air_combo_3'
            ? 0.26
            : f.action === 'special1' ||
                f.action === 'special2' ||
                f.action === 'rage_art'
              ? 0.3
              : f.action === 'dash_fwd' || f.action === 'dash_back'
                ? 0.34
                : f.action === 'air_launcher' || f.action === 'kick_air'
                  ? 0.44
                  : f.action === 'launched' && inAirClash
                    ? 0.56
                    : 1.0;
      f.vy += GRAVITY * airHangFactor * dt;
      f.y += f.vy * dt;
      if (f.y > STAGE_MAX_Y) {
        f.y = STAGE_MAX_Y;
        if (f.vy > 0) f.vy = 0;
      }
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        f.airJumpsLeft = 2;
        f.airDashUsed = false;
        f.airComboStep = 0;
        if (wasAirborne) {
          f.justLanded = 0.22;
        }
      }
    } else {
      f.airJumpsLeft = 2;
      f.airDashUsed = false;
      f.airComboStep = 0;
    }
    if (f.x < -STAGE_HALF_X) {
      f.x = -STAGE_HALF_X;
      if (f.action !== 'launched') f.vx = 0;
    } else if (f.x > STAGE_HALF_X) {
      f.x = STAGE_HALF_X;
      if (f.action !== 'launched') f.vx = 0;
    }
  }

  private resolveSeparation(a: FighterSimEntity, b: FighterSimEntity): void {
    // Allow forward dash side-switches only while mid-dash, otherwise always keep crisp separation so rigs never clip!
    const aPassing = a.action === 'dash_fwd' && a.actionTimer < a.actionDuration * 0.82;
    const bPassing = b.action === 'dash_fwd' && b.actionTimer < b.actionDuration * 0.82;
    if (aPassing || bPassing) {
      return;
    }
    if (Math.abs(a.y - b.y) > 1.95) return;
    const dx = b.x - a.x;
    const absDx = Math.abs(dx);
    if (absDx < FIGHTER_MIN_SEP) {
      const totalOverlap = FIGHTER_MIN_SEP - absDx;
      const half = totalOverlap * 0.5;
      const sign = absDx > 0.04 ? (dx >= 0 ? 1 : -1) : (a.facing || 1);
      const rawA = a.x - sign * half;
      const rawB = b.x + sign * half;
      const clampedA = Math.max(-STAGE_HALF_X, Math.min(STAGE_HALF_X, rawA));
      const clampedB = Math.max(-STAGE_HALF_X, Math.min(STAGE_HALF_X, rawB));
      const overflowA = clampedA - rawA;
      const overflowB = clampedB - rawB;
      a.x = Math.max(-STAGE_HALF_X, Math.min(STAGE_HALF_X, clampedA + overflowB));
      b.x = Math.max(-STAGE_HALF_X, Math.min(STAGE_HALF_X, clampedB + overflowA));
    }
  }

  private resolveAttackHit(att: FighterSimEntity, def: FighterSimEntity): void {
    const spec = MOVE_SPECS[att.action];
    if (!spec) return;
    const progress = att.actionTimer / Math.max(0.01, att.actionDuration);
    const isAerialMove =
      att.y > 0.25 ||
      att.action === 'air_launcher' ||
      att.action === 'air_combo_1' ||
      att.action === 'air_combo_2' ||
      att.action === 'air_combo_3' ||
      att.action === 'air_slam' ||
      att.action === 'kick_air';

    // If an aerial attack passes its active hit window without connecting (MISS / "tidak dapat"),
    // keep the Guardian Spirit and camera locked ONLY on the attacking character!
    if (!att.hitDone && progress > spec.hitEnd && isAerialMove) {
      if (def.action !== 'ko' && this.soloFocusTimer <= 0.1) {
        this.state.soloFocusSide = att.id;
        this.soloFocusTimer = 0.85;
        this.state.cameraFocusSide = att.id;
        def.standTimer = 0;
      }
      return;
    }

    if (att.hitDone) return;
    if (progress < spec.hitStart || progress > spec.hitEnd) return;

    if (def.invulnTimer > 0 || def.action === 'knockdown' || def.action === 'ko') return;

    const dx = (def.x - att.x) * att.facing;
    const dy = Math.abs(def.y - att.y);
    const maxDy = spec.isRage ? 4.2 : att.y > 0.3 && def.y > 0.3 ? 3.05 : 2.55;
    if (dx < -0.35 || dx > spec.range || dy > maxDy) return;

    att.hitDone = true;
    const impactX = (att.x + def.x) * 0.5;
    const impactY = Math.max(0.85, (att.y + def.y) * 0.5 + 1.2);
    const sp = SPIRITS[att.spiritId];
    const skin = sp.skins.find((k) => k.id === att.skinId) || sp.skins[0];

    if (spec.height === 'high' && def.action === 'crouch') {
      if (isAerialMove) {
        this.state.soloFocusSide = att.id;
        this.soloFocusTimer = 0.85;
        this.state.cameraFocusSide = att.id;
        def.standTimer = 0;
      }
      return;
    }

    // Just-Frame Parry!
    if ((def.action === 'block' || def.action === 'crouch_block') && def.parryWindow > 0 && !spec.isRage) {
      def.action = 'parry_flash';
      def.actionTimer = 0;
      def.actionDuration = 0.26;
      def.heat = Math.min(100, def.heat + 24);
      att.hitStunTimer = 0.52;
      att.action = 'hitstun';
      att.vx = -att.facing * 3.8;
      this.state.hitStopTimer = 0.11;
      this.triggerSlowMo(0.48, 0.28);
      if (def.isPlayer) this.state.p1Stats.parries += 1;
      this.pushImpact(impactX, impactY, '#facc15', 'parry', att.facing, def.spiritId, 0.45);
      this.pushCallout('parry', 'PARRY!', 'TANGKIS SEMPURNA', def.id, 0.9);
      this.hooks.onParry?.();
      return;
    }

    // Active Block / Crouch Block check
    const canBlock =
      (def.action === 'block' && spec.height !== 'low') ||
      (def.action === 'crouch_block' && spec.height !== 'mid');
    if (canBlock && !spec.isRage) {
      def.guardHealth -= spec.guardDamage;
      const chip = Math.round(spec.damage * 0.13 * att.atkScale);
      def.hp = Math.max(1, def.hp - chip);
      def.vx = att.facing * spec.pushback * 2.2;
      def.heat = Math.min(100, def.heat + 6);
      att.heat = Math.min(100, att.heat + spec.heatGain * 0.45);

      if (def.guardHealth <= 0) {
        def.guardHealth = 100;
        def.action = 'hitstun';
        def.hitStunTimer = 0.85;
        this.state.hitStopTimer = 0.12;
        this.triggerSlowMo(0.56, 0.28);
        this.pushCallout('guard_break', 'PERTAHANAN PECAH!', 'GUARD BREAK', att.id, 1.05);
        this.pushImpact(impactX, impactY, '#f97316', 'heavy', att.facing, att.spiritId, 0.5);
        this.hooks.onHit?.('heavy', att.spiritId);
      } else {
        def.blockStunTimer = spec.blockStun;
        this.state.hitStopTimer = spec.hitStop * 0.7;
        // If an aerial attack is BLOCKED, focus Guardian Spirit & camera ONLY on the attacking character!
        if (isAerialMove) {
          this.state.soloFocusSide = att.id;
          this.soloFocusTimer = 0.9;
          this.state.cameraFocusSide = att.id;
          def.standTimer = 0;
        }
        this.pushImpact(impactX, impactY, '#60a5fa', 'block', att.facing, att.spiritId, 0.28);
        this.hooks.onBlock?.();
      }
      return;
    }

    // CLEAN HIT! Clear solo miss/block focus so both airborne fighters share the spotlight
    this.state.soloFocusSide = null;
    this.soloFocusTimer = 0;
    const isCounter = this.isBusyAttack(def.action);
    const dmgScale = Math.max(0.45, 1 - att.comboHits * 0.08);
    const levelMul = 1 + (getSpiritGradeInfo(att.spiritLevel).statMultiplier - 1) * 0.34;
    const rawDamage = spec.damage * levelMul * att.atkScale * dmgScale * (isCounter ? 1.24 : 1.0);
    const finalDmg = Math.max(12, Math.round(rawDamage));

    def.hp = Math.max(0, def.hp - finalDmg);
    def.hitFlash = 1.0;
    def.standTimer = Math.max(0, def.standTimer - 0.5);

    att.comboHits += 1;
    att.comboDamage += finalDmg;
    att.comboResetTimer = 1.65;
    att.heat = Math.min(100, att.heat + spec.heatGain);
    def.heat = Math.min(100, def.heat + Math.round(spec.heatGain * 0.65));
    att.teamGauge = Math.min(100, att.teamGauge + Math.round(spec.heatGain * 0.85));
    def.teamGauge = Math.min(100, def.teamGauge + Math.round(spec.heatGain * 0.45));

    if (att.isPlayer) {
      this.state.p1Stats.hitsLanded += 1;
      this.state.p1Stats.damageDealt += finalDmg;
      this.state.p1Stats.maxCombo = Math.max(this.state.p1Stats.maxCombo, att.comboHits);
    }

    this.state.hitStopTimer = spec.hitStop * (isCounter ? 1.25 : 1.0);
    if (spec.isRage) {
      this.state.cameraZoom = 0.94;
      this.state.cameraFocusSide = def.id;
      this.triggerSlowMo(0.95, 0.18);
    } else if (spec.isSpirit) {
      this.state.cameraZoom = Math.max(this.state.cameraZoom, 0.62);
      this.state.cameraFocusSide = def.id;
      this.triggerSlowMo(0.48, 0.32);
    } else if (isCounter) {
      this.state.cameraZoom = 0.34;
      this.state.cameraFocusSide = def.id;
      this.triggerSlowMo(0.38, 0.34);
    } else if (att.y > 1.1 && def.y > 1.1 && (spec.isLauncher || spec.damage >= 100)) {
      this.state.cameraZoom = 0.38;
      this.state.cameraFocusSide = def.id;
      this.triggerSlowMo(0.42, 0.32);
    } else if (spec.isLauncher) {
      this.state.cameraZoom = 0.32;
      this.state.cameraFocusSide = def.id;
    }

    const aimLift = (att.aimY ?? 0) > 0.35 ? 3.2 : (att.aimY ?? 0) < -0.35 ? -1.4 : 0;
    const attAirborne = att.y > 0.3;
    if (spec.isLauncher || spec.isSweep || spec.isAirSlam || def.y > 0.25 || attAirborne || (att.aimY ?? 0) > 0.55) {
      def.action = 'launched';
      def.vx = att.facing * spec.knockX;
      const syncAirLift = attAirborne ? Math.max(7.8, 7.2 + (att.y - def.y) * 3.4) : 0;
      def.vy = Math.max(5.2, Math.max(spec.knockY + aimLift, syncAirLift, def.y > 0.25 ? 8.6 : spec.knockY + aimLift));
      def.juggleCount += 1;
      if (spec.isAirChase) {
        // Keep attacker right alongside the sky-launched enemy for effortless continuous air combo!
        att.vy = Math.max(att.vy, 14.2);
        att.vx = att.facing * Math.max(3.6, spec.knockX * 1.15);
        this.triggerSlowMo(0.32, 0.42);
      } else if (attAirborne && !spec.isAirSlam) {
        att.vy = Math.max(att.vy, 6.2);
      }
    } else {
      def.action = 'hitstun';
      def.hitStunTimer = spec.hitStun * (isCounter ? 1.2 : 1.0);
      def.vx = att.facing * spec.pushback * 2.5;
    }

    const impactKind: FightImpactEvent['kind'] = spec.isRage
      ? 'rage'
      : spec.isSpirit
        ? 'spirit'
        : spec.isLauncher || spec.isAirSlam
          ? 'launcher'
          : spec.damage >= 100
            ? 'heavy'
            : 'light';
    this.pushImpact(
      impactX,
      impactY,
      spec.isRage ? '#fde047' : skin.auraHex,
      impactKind,
      att.facing,
      att.spiritId,
      spec.isRage ? 0.82 : 0.42,
    );

    if (isCounter && !spec.isRage) {
      this.pushCallout('counter', 'BALAS SERANG!', 'COUNTER +24%', att.id, 0.85);
    }

    const isAirHit = att.y > 0.25 || def.y > 0.25;
    if (spec.isRage) {
      this.hooks.onRageImpact?.(att.spiritId, Math.max(1, att.comboHits));
    } else if (isCounter) {
      this.hooks.onHit?.('counter', att.spiritId, att.comboHits, isAirHit, att.airComboStep);
    } else if (spec.isLauncher || spec.isAirSlam) {
      this.hooks.onHit?.('launcher', att.spiritId, att.comboHits, isAirHit, att.airComboStep);
    } else if (spec.damage >= 100) {
      this.hooks.onHit?.('heavy', att.spiritId, att.comboHits, isAirHit, att.airComboStep);
    } else {
      this.hooks.onHit?.('light', att.spiritId, att.comboHits, isAirHit, att.airComboStep);
    }
  }

  private updateProjectiles(dt: number): void {
    const s = this.state;
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const p = s.projectiles[i];
      p.x += p.vx * dt;
      p.life -= dt;

      const target = p.owner === 'p1' ? s.p2 : s.p1;
      const attacker = p.owner === 'p1' ? s.p1 : s.p2;
      if (
        !p.hit &&
        target.invulnTimer <= 0 &&
        target.action !== 'ko' &&
        target.action !== 'knockdown' &&
        Math.abs(p.x - target.x) < 0.85 &&
        Math.abs(p.y - (target.y + 1.15)) < 1.35
      ) {
        p.hit = true;
        const dir: 1 | -1 = p.vx >= 0 ? 1 : -1;
        if (target.action === 'block' || target.action === 'crouch_block') {
          if (target.parryWindow > 0) {
            target.action = 'parry_flash';
            target.actionTimer = 0;
            target.actionDuration = 0.24;
            target.heat = Math.min(100, target.heat + 20);
            if (target.isPlayer) s.p1Stats.parries += 1;
            this.pushImpact(p.x, p.y, '#facc15', 'parry', dir, target.spiritId, 0.42);
            this.hooks.onParry?.();
          } else {
            const chip = Math.round(p.damage * 0.16);
            target.hp = Math.max(1, target.hp - chip);
            target.blockStunTimer = 0.2;
            target.vx = dir * 2.5;
            this.pushImpact(p.x, p.y, '#60a5fa', 'block', dir, p.spiritId, 0.28);
            this.hooks.onBlock?.();
          }
        } else {
          const dmg = Math.max(18, Math.round(p.damage * Math.max(0.5, 1 - attacker.comboHits * 0.08)));
          target.hp = Math.max(0, target.hp - dmg);
          target.hitFlash = 1.0;
          target.action = 'hitstun';
          target.hitStunTimer = 0.44;
          target.vx = dir * 5.2;
          attacker.comboHits += 1;
          attacker.comboDamage += dmg;
          attacker.comboResetTimer = 1.5;
          if (attacker.isPlayer) {
            s.p1Stats.hitsLanded += 1;
            s.p1Stats.damageDealt += dmg;
            s.p1Stats.maxCombo = Math.max(s.p1Stats.maxCombo, attacker.comboHits);
          }
          this.pushImpact(p.x, p.y, p.color, 'spirit', dir, p.spiritId, 0.45);
          this.hooks.onHit?.('heavy', p.spiritId);
        }
        s.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0 || Math.abs(p.x) > STAGE_HALF_X + 2) {
        s.projectiles.splice(i, 1);
      }
    }
  }

  private triggerKo(): void {
    const s = this.state;
    s.phase = 'ko_slowmo';
    this.phaseTimer = 1.35;
    const loser = s.p1.hp <= 0 ? s.p1 : s.p2;
    const winner = s.p1.hp <= 0 ? s.p2 : s.p1;
    loser.action = 'ko';
    loser.vx = -loser.facing * 9.0;
    loser.vy = 10.5;
    winner.standTimer = 2.6;
    winner.standSlot = 3;
    s.cameraZoom = 0.72;
    s.cameraFocusSide = loser.id;

    const isPerfect = winner.hp >= winner.maxHp * 0.99;
    this.pushCallout(
      isPerfect ? 'perfect' : 'ko',
      isPerfect ? 'SEMPURNA!' : 'K.O.!',
      winner.name,
      winner.id,
      1.6,
    );
    this.hooks.onKo?.();
    if (winner.isPlayer) s.p1Stats.kos += 1;
  }

  private finishRoundByTimeout(): void {
    const s = this.state;
    this.rageSlowMoTimer = 0;
    s.slowMoScale = 1;
    const p1Pct = s.p1.hp / s.p1.maxHp;
    const p2Pct = s.p2.hp / s.p2.maxHp;
    if (p1Pct >= p2Pct) s.p1.roundsWon += 1;
    else s.p2.roundsWon += 1;
    s.phase = 'round_over';
    this.phaseTimer = 2.1;
  }

  private finishRound(): void {
    const s = this.state;
    this.rageSlowMoTimer = 0;
    s.slowMoScale = 1;
    const winner = s.p1.hp > s.p2.hp ? s.p1 : s.p2;
    winner.roundsWon += 1;
    winner.action = 'victory';
    s.phase = 'round_over';
    this.phaseTimer = 2.0;
  }

  public getSnapshot(): FightSnapshot {
    return this.state;
  }
}
