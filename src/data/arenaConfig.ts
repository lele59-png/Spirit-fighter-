import { ArenaStageId, BotDifficulty } from '../types/game.ts';

export interface BotDifficultySpec {
  id: BotDifficulty;
  label: string;
  shortDesc: string;
  powerScale: number;
  aggrOffset: number;
  blockOffset: number;
  minThinkMs: number;
  thinkSpreadMs: number;
  airTechBonus: number;
  rageProb: number;
  specialAggroBonus: number;
  dashBonus: number;
  coinMult: number;
  textClass: string;
  activeClass: string;
}

export const BOT_DIFFICULTIES: BotDifficultySpec[] = [
  {
    id: 'senang',
    label: 'Senang',
    shortDesc: 'Santai & mesra pemain baru',
    powerScale: 0.82,
    aggrOffset: -0.22,
    blockOffset: -0.18,
    minThinkMs: 360,
    thinkSpreadMs: 260,
    airTechBonus: -0.22,
    rageProb: 0.08,
    specialAggroBonus: -0.12,
    dashBonus: -0.15,
    coinMult: 0.85,
    textClass: 'text-emerald-300',
    activeClass: 'border-emerald-400 bg-emerald-950/75 text-emerald-100',
  },
  {
    id: 'normal',
    label: 'Normal',
    shortDesc: 'Seimbang untuk pertarungan harian',
    powerScale: 1.0,
    aggrOffset: 0,
    blockOffset: 0,
    minThinkMs: 220,
    thinkSpreadMs: 180,
    airTechBonus: 0,
    rageProb: 0.22,
    specialAggroBonus: 0,
    dashBonus: 0,
    coinMult: 1.0,
    textClass: 'text-sky-300',
    activeClass: 'border-sky-400 bg-sky-950/75 text-sky-100',
  },
  {
    id: 'ganas',
    label: 'Ganas',
    shortDesc: 'Agresif, kombo laju & kerap serang',
    powerScale: 1.18,
    aggrOffset: 0.16,
    blockOffset: 0.14,
    minThinkMs: 145,
    thinkSpreadMs: 115,
    airTechBonus: 0.18,
    rageProb: 0.36,
    specialAggroBonus: 0.12,
    dashBonus: 0.16,
    coinMult: 1.25,
    textClass: 'text-amber-300',
    activeClass: 'border-amber-400 bg-amber-950/75 text-amber-100',
  },
  {
    id: 'sukar',
    label: 'Sukar',
    shortDesc: 'Tindak balas pantas, tangkis & kejam',
    powerScale: 1.36,
    aggrOffset: 0.28,
    blockOffset: 0.28,
    minThinkMs: 92,
    thinkSpreadMs: 75,
    airTechBonus: 0.34,
    rageProb: 0.5,
    specialAggroBonus: 0.22,
    dashBonus: 0.25,
    coinMult: 1.5,
    textClass: 'text-rose-300',
    activeClass: 'border-rose-400 bg-rose-950/85 text-yellow-100',
  },
];

export const BOT_DIFFICULTY_MAP: Record<BotDifficulty, BotDifficultySpec> = {
  senang: BOT_DIFFICULTIES[0],
  normal: BOT_DIFFICULTIES[1],
  ganas: BOT_DIFFICULTIES[2],
  sukar: BOT_DIFFICULTIES[3],
};

export interface ArenaStageSpec {
  id: ArenaStageId;
  name: string;
  shortName: string;
  subtitle: string;
  atmosphereTag: string;
  accentHex: string;
  secondaryHex: string;
  previewGradient: string;
  glowClass: string;
  badgeClass: string;
  emberColors: [string, string];
}

export const ARENA_STAGES: ArenaStageSpec[] = [
  {
    id: 'bandar_malam',
    name: 'Gelanggang Bandar Malam',
    shortName: 'Bandar Malam',
    subtitle: 'Bumbung pencakar langit neon siber dengan sinaran hujan & lampu sorot kota.',
    atmosphereTag: 'NEON · MALAM',
    accentHex: '#38bdf8',
    secondaryHex: '#ec4899',
    previewGradient: 'linear-gradient(160deg, #04081a 0%, #0d1b3e 42%, #1d1038 72%, #3b0764 100%)',
    glowClass: 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.45)]',
    badgeClass: 'border-sky-400/70 bg-sky-950/85 text-sky-200',
    emberColors: ['#38bdf8', '#f472b6'],
  },
  {
    id: 'kuil_purba',
    name: 'Kuil Purba',
    shortName: 'Kuil Purba',
    subtitle: 'Laman batu purba berlampu tanglung emas, gerbang merah tua dan kabus senja.',
    atmosphereTag: 'MISTIK · EMAS',
    accentHex: '#f59e0b',
    secondaryHex: '#dc2626',
    previewGradient: 'linear-gradient(160deg, #160c14 0%, #2a1414 45%, #451a03 78%, #1c1917 100%)',
    glowClass: 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.45)]',
    badgeClass: 'border-amber-400/70 bg-amber-950/85 text-amber-200',
    emberColors: ['#fde047', '#f59e0b'],
  },
  {
    id: 'gunung_berapi',
    name: 'Puncak Gunung Berapi',
    shortName: 'Gunung Berapi',
    subtitle: 'Kawah gunung berapi dengan sungai magma membara, gerhana merah dan abu panas.',
    atmosphereTag: 'LAHAR · EKSTREM',
    accentHex: '#ef4444',
    secondaryHex: '#f97316',
    previewGradient: 'linear-gradient(160deg, #0f0306 0%, #2b0709 42%, #7c1708 75%, #c2410c 100%)',
    glowClass: 'border-red-500 shadow-[0_0_24px_rgba(239,68,68,0.5)]',
    badgeClass: 'border-red-400/75 bg-red-950/85 text-red-200',
    emberColors: ['#ef4444', '#f97316'],
  },
];

export const ARENA_STAGE_MAP: Record<ArenaStageId, ArenaStageSpec> = {
  bandar_malam: ARENA_STAGES[0],
  kuil_purba: ARENA_STAGES[1],
  gunung_berapi: ARENA_STAGES[2],
};

const STORAGE_DIFF_KEY = 'spirit_fighter_bot_difficulty_v1';
const STORAGE_ARENA_KEY = 'spirit_fighter_arena_stage_v1';

export function loadSavedBotDifficulty(): BotDifficulty {
  try {
    const raw = localStorage.getItem(STORAGE_DIFF_KEY);
    if (raw === 'senang' || raw === 'normal' || raw === 'ganas' || raw === 'sukar') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'normal';
}

export function saveBotDifficulty(diff: BotDifficulty): void {
  try {
    localStorage.setItem(STORAGE_DIFF_KEY, diff);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedArenaStage(): ArenaStageId {
  try {
    const raw = localStorage.getItem(STORAGE_ARENA_KEY);
    if (raw === 'bandar_malam' || raw === 'kuil_purba' || raw === 'gunung_berapi') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'gunung_berapi';
}

export function saveArenaStage(stage: ArenaStageId): void {
  try {
    localStorage.setItem(STORAGE_ARENA_KEY, stage);
  } catch {
    // Ignore storage errors
  }
}
