import { ArenaStageId, GameMode, SpiritId } from './game.ts';

export type FighterAction =
  | 'idle'
  | 'walk_fwd'
  | 'walk_back'
  | 'crouch'
  | 'crouch_slide'
  | 'jump'
  | 'wall_jump'
  | 'dash_fwd'
  | 'dash_back'
  | 'block'
  | 'crouch_block'
  | 'parry_flash'
  | 'punch1'
  | 'punch2'
  | 'punch3'
  | 'kick_high'
  | 'kick_low'
  | 'kick_air'
  | 'air_launcher'
  | 'air_combo_1'
  | 'air_combo_2'
  | 'air_combo_3'
  | 'air_slam'
  | 'uppercut'
  | 'special_ready'
  | 'special_brace'
  | 'special1'
  | 'special2'
  | 'rage_art'
  | 'team_combo'
  | 'finisher_exec'
  | 'finisher_victim'
  | 'hitstun'
  | 'hitstun_crouch'
  | 'launched'
  | 'wall_splat'
  | 'knockdown'
  | 'wakeup'
  | 'ko'
  | 'victory';

export type HitHeight = 'high' | 'mid' | 'low';

export interface FighterInput {
  moveX: number; // -1..1 (world X axis)
  moveY: number; // -1 = crouch, +1 = jump
  punch?: boolean;
  kick?: boolean;
  block?: boolean;
  special1?: boolean;
  special2?: boolean;
  rageArt?: boolean;
  teamCombo?: boolean;
  finisher?: boolean;
  airCombo?: boolean;
  dash?: 'fwd' | 'back' | 'auto' | null;
}

export interface FighterSimEntity {
  id: 'p1' | 'p2';
  name: string;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  useLatestSkill: boolean;
  isPlayer: boolean;

  // World position on the Tekken 8 2.5D fighting stage
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1; // +1 faces right, -1 faces left

  // Core combat vitals & escalation multipliers
  hp: number;
  maxHp: number;
  whiteHp: number; // Lagging white/red drain bar (Tekken 8 style)
  heat: number; // 0..100 Rage / Heat gauge
  teamGauge: number; // 0..100 5v5 Team Combo Squad Gauge
  roundsWon: number;
  atkScale: number;
  speedScale: number;

  // State machine
  action: FighterAction;
  actionTimer: number;
  actionDuration: number;
  hitDone: boolean;
  hitStunTimer: number;
  blockStunTimer: number;
  invulnTimer: number;
  parryWindow: number;
  airJumpsLeft: number;
  airDashUsed: boolean;
  justLanded: number; // Seconds remaining of landing compression rebound
  comboBuffer: 'punch' | 'kick' | 'air_combo' | 'special1' | 'special2' | 'dash' | 'team_combo' | 'finisher' | null;
  comboBufferTimer: number;
  comboHits: number;
  comboDamage: number;
  comboResetTimer: number;
  juggleCount: number;
  attackVariant: number;
  airComboStep: number;
  aimY?: number;
  hitFlash: number;
  guardHealth: number; // 0..100 guard meter

  // Guardian Spirit manifestation & 3-use Special Move cap
  standTimer: number;
  standSlot: 0 | 1 | 2 | 3;
  standShout: string;
  standOffsetX: number;
  cooldowns: [number, number, number]; // S1, S2, Rage
  maxCooldowns: [number, number, number];
  specialCharges: number;
  maxSpecialCharges: number;
  pendingSpecial: 'special1' | 'special2' | null;
  finisherUsed: boolean;
}

export interface AlliedSpiritFormationUnit {
  spiritId: SpiritId;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  phaseOffset: number;
  slot: 1 | 2 | 3;
  striking: boolean;
}

export interface MangaCinematicFx {
  id: number;
  kind: 'special' | 'rage' | 'team_combo';
  sfxText: string; // e.g. ゴゴゴゴ · オラオラ!
  subText: string;
  fighterName: string;
  spiritId: SpiritId;
  side: 'p1' | 'p2';
  allies?: SpiritId[];
  age: number;
  duration: number;
}

export type FightPhase =
  | 'intro'
  | 'fight'
  | 'ko_slowmo'
  | 'round_over'
  | 'next_challenger'
  | 'match_over';

export type FightCalloutKind =
  | 'round'
  | 'fight'
  | 'counter'
  | 'parry'
  | 'wall_splat'
  | 'guard_break'
  | 'ko'
  | 'perfect'
  | 'rage_art'
  | 'special_ready'
  | 'team_combo'
  | 'finisher'
  | 'next_challenger'
  | 'stage_transition'
  | 'time_over';

export interface FightCallout {
  id: number;
  kind: FightCalloutKind;
  title: string;
  subtitle?: string;
  side?: 'p1' | 'p2';
  age: number;
  duration: number;
}

export interface FightImpactEvent {
  id: number;
  x: number;
  y: number;
  color: string;
  kind: 'light' | 'heavy' | 'block' | 'parry' | 'launcher' | 'wall' | 'rage' | 'spirit' | 'dash' | 'stand_rush';
  dir: 1 | -1;
  spiritId: SpiritId;
  age: number;
  duration: number;
}

export interface FightProjectile {
  id: number;
  owner: 'p1' | 'p2';
  x: number;
  z?: number;
  y: number;
  vx: number;
  damage: number;
  color: string;
  spiritId: SpiritId;
  life: number;
  hit: boolean;
}

export interface FinisherDialogueLine {
  speaker: 'attacker' | 'victim';
  speakerName: string;
  spiritId: SpiritId;
  spiritLevel: number;
  text: string;
}

export interface FinisherCutsceneState {
  id: number;
  attackerId: 'p1' | 'p2';
  victimId: 'p1' | 'p2';
  attackerSpiritId: SpiritId;
  victimSpiritId: SpiritId;
  moveName: string;
  timer: number;
  duration: number;
  stage: 'clash_talk' | 'barrage' | 'climax_impact';
  dialogues: FinisherDialogueLine[];
  activeDialogueIdx: number;
  impactApplied: boolean;
}

export interface FightSnapshot {
  mode: GameMode;
  phase: FightPhase;
  round: number;
  maxRoundsToWin: number;
  stageNumber: number;
  opponentsDefeated: number;
  defeatedSpiritIds: SpiritId[];
  enemyPowerScale: number;
  nextChallengerBanner: {
    stageNumber: number;
    spiritId: SpiritId;
    challengerName: string;
    spiritLevel: number;
    powerScale: number;
  } | null;
  arenaId?: ArenaStageId;
  wallHealthL?: number;
  wallHealthR?: number;
  stageTransition?: {
    id: number;
    dir: 1 | -1;
    fromArenaId: ArenaStageId;
    toArenaId: ArenaStageId;
    victimId: 'p1' | 'p2';
    timer: number;
    duration: number;
  } | null;
  finisherCutscene?: FinisherCutsceneState | null;
  roundTimer: number; // 99 -> 0
  elapsedSec: number;
  hitStopTimer: number;
  cameraZoom: number;
  cameraFocusSide: 'p1' | 'p2' | null;
  soloFocusSide?: 'p1' | 'p2' | null;
  cinematicTimer: number;
  cinematicBanner: {
    side: 'p1' | 'p2';
    fighterName: string;
    spiritId: SpiritId;
    moveName: string;
    shout: string;
  } | null;
  mangaFx: MangaCinematicFx | null;
  alliedStands: AlliedSpiritFormationUnit[];
  slowMoScale: number;
  winner: 'p1' | 'p2' | null;
  p1: FighterSimEntity;
  p2: FighterSimEntity;
  callouts: FightCallout[];
  impacts: FightImpactEvent[];
  projectiles: FightProjectile[];
  trainingAutoDummy: boolean;
  p1Stats: {
    hitsLanded: number;
    maxCombo: number;
    rageUsed: number;
    parries: number;
    kos: number;
    damageDealt: number;
  };
}
