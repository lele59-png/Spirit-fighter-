export type SpiritId = 'guruh' | 'bayang' | 'bara' | 'benteng' | 'panah';
export type GameMode = 'arcade' | 'ranked' | 'classic' | 'training' | 'boss_training' | 'rpg';
export type ConnectionMode = 'offline' | 'multiplayer' | 'online';
export type TeamSide = 'blue' | 'red';
export type LaneId = 'top' | 'mid' | 'bot';
export type RankTier =
  | 'Pahlawan'
  | 'Elit'
  | 'Master'
  | 'Grandmaster'
  | 'Epik'
  | 'Lagenda'
  | 'Mitos';

export type SpiritRankGrade = 'C' | 'B' | 'A' | 'S' | 'SSS';
export type BotDifficulty = 'senang' | 'normal' | 'ganas' | 'sukar';
export type ArenaStageId = 'bandar_malam' | 'kuil_purba' | 'gunung_berapi';

export interface DuelRoomPlayer {
  playerId: string;
  role: 'p1' | 'p2';
  name: string;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  useLatestSkill: boolean;
  ready: boolean;
  connected: boolean;
}

export interface DuelRoomState {
  roomId: string;
  worldName: string;
  arenaId: ArenaStageId;
  isPublic: boolean;
  hostId: string;
  status: 'waiting' | 'in_match' | 'finished';
  p1: DuelRoomPlayer;
  p2: DuelRoomPlayer | null;
  createdAtMs: number;
}

export interface DuelRoomSummary {
  roomId: string;
  worldName: string;
  hostName: string;
  hostSpiritId: SpiritId;
  arenaId: ArenaStageId;
  playerCount: number;
  maxPlayers: number;
  status: 'waiting' | 'in_match';
}

export interface DuelAudioEvent {
  kind:
    | 'hit'
    | 'block'
    | 'parry'
    | 'summonCry'
    | 'airComboCry'
    | 'wallCrash'
    | 'specialReady'
    | 'specialUnleash'
    | 'rageStart'
    | 'rageImpact'
    | 'teamComboStart'
    | 'finisherStart'
    | 'finisherImpact'
    | 'ko'
    | 'callout';
  subKind?: string;
  spiritId?: SpiritId;
  isEnemy?: boolean;
  intensity?: number;
  slot?: 1 | 2 | 3;
  isPlayer?: boolean;
  hitCount?: number;
  comboStep?: number;
  isAirborne?: boolean;
  airStep?: number;
  isStageBreak?: boolean;
}

export type SkillKind = 'rush' | 'dash_slam' | 'aoe_burst' | 'projectile' | 'shield_aura' | 'snipe_beam';

export interface SkillDefinition {
  id: string;
  slot: 1 | 2 | 3;
  name: string;
  desc: string;
  cooldown: number;
  manaCost: number;
  range: number;
  radius: number;
  damageScale: number;
  kind: SkillKind;
  standShout: string;
  auraHex: string;
}

export interface LatestSkillDefinition extends SkillDefinition {
  coinCost: number;
}

export interface SpiritSkin {
  id: string;
  name: string;
  coinCost: number;
  fighterPrimary: string;
  fighterTrim: string;
  standPrimary: string;
  standEmissive: string;
  auraHex: string;
}

export interface SpiritDefinition {
  id: SpiritId;
  name: string;
  fighterName: string;
  role: 'Fighter' | 'Assassin' | 'Mage' | 'Tank' | 'Marksman';
  lane: string;
  element: string;
  portraitUrl: string;
  tagline: string;
  baseStats: {
    hp: number;
    mp: number;
    atk: number;
    def: number;
    speed: number;
    range: number;
  };
  skills: [SkillDefinition, SkillDefinition, SkillDefinition];
  latestSkill: LatestSkillDefinition;
  skins: SpiritSkin[];
}

export interface PlayerProgression {
  uid: string;
  displayName: string;
  friendId: string;
  coins: number;
  diamonds: number;
  rankStars: number;
  rankTier: RankTier;
  wins: number;
  losses: number;
  selectedSpiritId: SpiritId;
  spiritLevels: Record<SpiritId, number>;
  unlockedSkins: string[];
  equippedSkins: Record<SpiritId, string>;
  unlockedSkills: string[];
  equippedAltSkills: Record<SpiritId, boolean>;
  unlockedSpirits?: SpiritId[];
  spiritCounts?: Record<SpiritId, number>;
  spiritCooldowns?: Partial<Record<SpiritId, number>>;
  isRegistered?: boolean;
  hasSpirit?: boolean;
  birthYear?: number | null;
  age18FreeUpgradeClaimed?: boolean;
}

export interface MatchSummaryRecord {
  id: string;
  mode: GameMode;
  spiritId: SpiritId;
  result: 'win' | 'loss';
  kills: number;
  deaths: number;
  assists: number;
  coinsEarned: number;
  diamondsEarned: number;
  durationSec: number;
  createdAtMs: number;
}

export interface LobbySlot {
  slotIndex: number; // 0..4 blue, 5..9 red
  team: TeamSide;
  lane: LaneId;
  isBot: boolean;
  playerId: string | null;
  friendId?: string;
  playerName: string;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  useLatestSkill: boolean;
  ready: boolean;
}

export interface OnlineRoomState {
  roomId: string;
  mode: GameMode;
  hostId: string;
  status: 'waiting' | 'in_match' | 'finished';
  slots: LobbySlot[];
}

export interface HeroSimState {
  id: string;
  slotIndex: number;
  name: string;
  team: TeamSide;
  lane: LaneId;
  isBot: boolean;
  isLocalPlayer?: boolean;
  spiritId: SpiritId;
  skinId: string;
  spiritLevel: number;
  useLatestSkill: boolean;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  shield: number;
  atk: number;
  def: number;
  speed: number;
  level: number;
  exp: number;
  gold: number;
  kills: number;
  deaths: number;
  assists: number;
  respawnTimer: number;
  cooldowns: [number, number, number];
  maxCooldowns: [number, number, number];
  attackCd: number;
  standActiveTimer: number;
  standSkillSlot: 0 | 1 | 2 | 3;
  standShout: string;
  standPosX: number;
  standPosZ: number;
  itemsBought: string[];
  buffTimer: number;
  recallTimer: number;
}

export interface MinionSimState {
  id: string;
  team: TeamSide;
  lane: LaneId;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  waypointIndex: number;
}

export interface TowerSimState {
  id: string;
  team: TeamSide;
  lane: LaneId | 'base';
  tier: 1 | 2 | 3 | 4; // 4 = Base Crystal / Nexus
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  attackTargetId: string | null;
  attackFlash: number;
}

export interface JungleCampState {
  id: string;
  name: string;
  buffType: 'mana_cdr' | 'atk_burn';
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
}

export interface SkillEffectEvent {
  id: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  color: string;
  kind: SkillDefinition['kind'] | 'basic' | 'tower_shot';
  radius: number;
  age: number;
  duration: number;
  spiritId?: SpiritId;
  isUltimate?: boolean;
  isLocal?: boolean;
  hitCount?: number;
}

export interface WorldMatchSnapshot {
  elapsedSec: number;
  mode: GameMode;
  status: 'playing' | 'victory_blue' | 'victory_red';
  blueKills: number;
  redKills: number;
  heroes: HeroSimState[];
  minions: MinionSimState[];
  towers: TowerSimState[];
  camps: JungleCampState[];
  effects: SkillEffectEvent[];
  killFeed: { id: string; text: string; team: TeamSide; time: number }[];
}
