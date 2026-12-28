import { RankTier, SpiritDefinition, SpiritId, SpiritRankGrade } from '../types/game.ts';

export const SPIRITS: Record<SpiritId, SpiritDefinition> = {
  guruh: {
    id: 'guruh',
    name: 'Sang Guruh',
    fighterName: 'Jotaro Wira',
    role: 'Fighter',
    lane: 'Top Lane (EXP)',
    element: 'Petir Astral',
    portraitUrl: '/src/assets/images/spirit_face_guruh_1798201751301.jpg',
    tagline: 'Roh penumbuk kilat yang memecahkan barisan hadapan musuh.',
    baseStats: {
      hp: 2550,
      mp: 500,
      atk: 145,
      def: 36,
      speed: 12.2,
      range: 4.5,
    },
    skills: [
      {
        id: 'guruh_s1',
        slot: 1,
        name: 'Tumbukan Kilat (ORA!)',
        desc: 'Roh Sang Guruh muncul di hadapan dan melepaskan tumbukan bertubi-tubi berkelajuan tinggi.',
        cooldown: 5,
        manaCost: 55,
        range: 6.5,
        radius: 5.5,
        damageScale: 2.1,
        kind: 'rush',
        standShout: 'GURUH! ORA-ORA!',
        auraHex: '#a855f7',
      },
      {
        id: 'guruh_s2',
        slot: 2,
        name: 'Lompatan Petir',
        desc: 'Pemanggil meluru ke hadapan sambil Roh Penjaga menghentam tanah dengan gelombang kejutan.',
        cooldown: 8,
        manaCost: 70,
        range: 11,
        radius: 5.8,
        damageScale: 1.75,
        kind: 'dash_slam',
        standShout: 'KILAT SAMBAR!',
        auraHex: '#f59e0b',
      },
      {
        id: 'guruh_s3',
        slot: 3,
        name: 'Mahkota Petir Astral',
        desc: 'Roh Sang Guruh membesar dan memanggil ribut petir ke atas musuh di kawasan luas.',
        cooldown: 16,
        manaCost: 130,
        range: 9,
        radius: 8.5,
        damageScale: 3.1,
        kind: 'aoe_burst',
        standShout: 'BADAI MAHKOTA GURUH!',
        auraHex: '#c084fc',
      },
    ],
    latestSkill: {
      id: 'guruh_latest',
      slot: 3,
      coinCost: 900,
      name: 'Guruh Requiem: Henti Masa',
      desc: 'Skill Terbaru: Roh Sang Guruh membekukan ruang sekitar dan melepaskan ledakan petir berganda.',
      cooldown: 14,
      manaCost: 130,
      range: 10,
      radius: 9.8,
      damageScale: 3.85,
      kind: 'aoe_burst',
      standShout: 'REQUIEM! DUNIA TERHENTI!',
      auraHex: '#fde047',
    },
    skins: [
      {
        id: 'guruh_default',
        name: 'Ungu Astral (Asal)',
        coinCost: 0,
        fighterPrimary: '#1e1b4b',
        fighterTrim: '#f59e0b',
        standPrimary: '#7e22ce',
        standEmissive: '#a855f7',
        auraHex: '#a855f7',
      },
      {
        id: 'guruh_gold',
        name: 'Maharaja Emas',
        coinCost: 750,
        fighterPrimary: '#451a03',
        fighterTrim: '#fde047',
        standPrimary: '#d97706',
        standEmissive: '#facc15',
        auraHex: '#fde047',
      },
      {
        id: 'guruh_platinum',
        name: 'Bintang Platinum',
        coinCost: 1400,
        fighterPrimary: '#0f172a',
        fighterTrim: '#38bdf8',
        standPrimary: '#4338ca',
        standEmissive: '#38bdf8',
        auraHex: '#38bdf8',
      },
    ],
  },
  bayang: {
    id: 'bayang',
    name: 'Bayang Keris',
    fighterName: 'Kael Siluman',
    role: 'Assassin',
    lane: 'Jungle / Mid',
    element: 'Bayang Gelap',
    portraitUrl: '/src/assets/images/spirit_face_bayang_1798201753801.jpg',
    tagline: 'Roh pembunuh bertopeng sabit yang menebas sasaran sekelip mata.',
    baseStats: {
      hp: 2050,
      mp: 480,
      atk: 172,
      def: 24,
      speed: 13.6,
      range: 4.2,
    },
    skills: [
      {
        id: 'bayang_s1',
        slot: 1,
        name: 'Tetakan Sabit Merah',
        desc: 'Bayang Keris muncul menyilang bilah sabit bayang dalam arka luas.',
        cooldown: 4.5,
        manaCost: 50,
        range: 6.8,
        radius: 5.5,
        damageScale: 2.25,
        kind: 'rush',
        standShout: 'SABIT BAYANG!',
        auraHex: '#ef4444',
      },
      {
        id: 'bayang_s2',
        slot: 2,
        name: 'Langkah Siluman',
        desc: 'Pemanggil meluncur pantas ke sasaran sementara Roh Penjaga menikam dari belakang.',
        cooldown: 7,
        manaCost: 65,
        range: 13,
        radius: 4.8,
        damageScale: 1.95,
        kind: 'dash_slam',
        standShout: 'SILUMAN MELAYANG!',
        auraHex: '#dc2626',
      },
      {
        id: 'bayang_s3',
        slot: 3,
        name: 'Penjara Seribu Keris',
        desc: 'Bayang Keris mencipta pusaran bayang merah yang menetak semua musuh berdekatan.',
        cooldown: 15,
        manaCost: 120,
        range: 8.5,
        radius: 8,
        damageScale: 3.35,
        kind: 'aoe_burst',
        standShout: 'PENJARA SERIBU KERIS!',
        auraHex: '#f43f5e',
      },
    ],
    latestSkill: {
      id: 'bayang_latest',
      slot: 3,
      coinCost: 950,
      name: 'Gerhana Keris Crimson',
      desc: 'Skill Terbaru: Roh Bayang meledakkan gerhana sabit kritikal dengan kuasa sedutan nyawa.',
      cooldown: 13,
      manaCost: 120,
      range: 10,
      radius: 9.2,
      damageScale: 4.0,
      kind: 'aoe_burst',
      standShout: 'GERHANA DARAH!',
      auraHex: '#fb7185',
    },
    skins: [
      {
        id: 'bayang_default',
        name: 'Merah Delima (Asal)',
        coinCost: 0,
        fighterPrimary: '#18181b',
        fighterTrim: '#ef4444',
        standPrimary: '#27272a',
        standEmissive: '#ef4444',
        auraHex: '#ef4444',
      },
      {
        id: 'bayang_eclipse',
        name: 'Gerhana Nilam',
        coinCost: 800,
        fighterPrimary: '#1e1b4b',
        fighterTrim: '#e11d48',
        standPrimary: '#312e81',
        standEmissive: '#fb7185',
        auraHex: '#fb7185',
      },
      {
        id: 'bayang_ivory',
        name: 'Hantu Putih Perak',
        coinCost: 1500,
        fighterPrimary: '#334155',
        fighterTrim: '#f8fafc',
        standPrimary: '#e2e8f0',
        standEmissive: '#38bdf8',
        auraHex: '#e2e8f0',
      },
    ],
  },
  bara: {
    id: 'bara',
    name: 'Bara Langit',
    fighterName: 'Surya Iskandar',
    role: 'Mage',
    lane: 'Mid Lane',
    element: 'Api Suria',
    portraitUrl: '/src/assets/images/spirit_face_bara_1798201753207.jpg',
    tagline: 'Roh matahari berapi yang menghujani arena dengan meteor suria.',
    baseStats: {
      hp: 1950,
      mp: 720,
      atk: 162,
      def: 22,
      speed: 11.8,
      range: 10.5,
    },
    skills: [
      {
        id: 'bara_s1',
        slot: 1,
        name: 'Bola Suria',
        desc: 'Bara Langit muncul melontar bebola api suria yang meletup sebaik mengenai musuh.',
        cooldown: 4.5,
        manaCost: 60,
        range: 16,
        radius: 4.5,
        damageScale: 2.1,
        kind: 'projectile',
        standShout: 'BARA SURIA!',
        auraHex: '#f97316',
      },
      {
        id: 'bara_s2',
        slot: 2,
        name: 'Gelanggang Api',
        desc: 'Roh Bara Langit memancarkan lingkaran api menyala di sekeliling pemanggil.',
        cooldown: 8.5,
        manaCost: 85,
        range: 7,
        radius: 7.2,
        damageScale: 1.9,
        kind: 'aoe_burst',
        standShout: 'LINGKARAN NERAKA!',
        auraHex: '#fb923c',
      },
      {
        id: 'bara_s3',
        slot: 3,
        name: 'Komet Matahari',
        desc: 'Bara Langit menyeru komet suria gergasi jatuh tepat ke kawasan sasaran.',
        cooldown: 16,
        manaCost: 150,
        range: 15,
        radius: 9.2,
        damageScale: 3.45,
        kind: 'aoe_burst',
        standShout: 'KOMET MATAHARI JATUH!',
        auraHex: '#facc15',
      },
    ],
    latestSkill: {
      id: 'bara_latest',
      slot: 3,
      coinCost: 900,
      name: 'Supernova Biru Suria',
      desc: 'Skill Terbaru: Roh Api menukar nyalaan kepada api biru supernova berskala besar.',
      cooldown: 14,
      manaCost: 145,
      range: 16.5,
      radius: 10.5,
      damageScale: 4.1,
      kind: 'aoe_burst',
      standShout: 'SUPERNOVA BIRU!',
      auraHex: '#38bdf8',
    },
    skins: [
      {
        id: 'bara_default',
        name: 'Suria Jingga (Asal)',
        coinCost: 0,
        fighterPrimary: '#7c2d12',
        fighterTrim: '#fbbf24',
        standPrimary: '#ea580c',
        standEmissive: '#f59e0b',
        auraHex: '#f59e0b',
      },
      {
        id: 'bara_cobalt',
        name: 'Nyalaan Kobalt',
        coinCost: 800,
        fighterPrimary: '#1e3a8a',
        fighterTrim: '#60a5fa',
        standPrimary: '#0284c7',
        standEmissive: '#38bdf8',
        auraHex: '#38bdf8',
      },
      {
        id: 'bara_phoenix',
        name: 'Phoenix Abadi',
        coinCost: 1450,
        fighterPrimary: '#881337',
        fighterTrim: '#fde047',
        standPrimary: '#e11d48',
        standEmissive: '#fbbf24',
        auraHex: '#fb7185',
      },
    ],
  },
  benteng: {
    id: 'benteng',
    name: 'Benteng Besi',
    fighterName: 'Panglima Tuah',
    role: 'Tank',
    lane: 'Roam / Bot',
    element: 'Batu Zamrud',
    portraitUrl: '/src/assets/images/spirit_face_benteng_1798201754125.jpg',
    tagline: 'Roh kolosus batu zamrud yang menjadi perisai kebal pasukan.',
    baseStats: {
      hp: 3450,
      mp: 460,
      atk: 112,
      def: 54,
      speed: 11.4,
      range: 4.0,
    },
    skills: [
      {
        id: 'benteng_s1',
        slot: 1,
        name: 'Perisai Zamrud',
        desc: 'Benteng Besi menyelubungi pemanggil dengan perisai batu zamrud dan merempuh musuh.',
        cooldown: 6,
        manaCost: 55,
        range: 5,
        radius: 5.5,
        damageScale: 1.5,
        kind: 'shield_aura',
        standShout: 'BENTENG KEBAL!',
        auraHex: '#10b981',
      },
      {
        id: 'benteng_s2',
        slot: 2,
        name: 'Hentaman Gempa',
        desc: 'Roh Kolosus menghentam bumi, menggegarkan musuh di sekitar dengan kerosakan berat.',
        cooldown: 8,
        manaCost: 70,
        range: 8.5,
        radius: 7.0,
        damageScale: 2.0,
        kind: 'dash_slam',
        standShout: 'GEMPA ZAMRUD!',
        auraHex: '#34d399',
      },
      {
        id: 'benteng_s3',
        slot: 3,
        name: 'Kuburan Raksasa',
        desc: 'Benteng Besi menjulang gergasi, menghancurkan tanah dan memberi perisai besar kepada diri.',
        cooldown: 16,
        manaCost: 110,
        range: 8,
        radius: 9.0,
        damageScale: 2.75,
        kind: 'aoe_burst',
        standShout: 'KUBU RAKSASA!',
        auraHex: '#06b6d4',
      },
    ],
    latestSkill: {
      id: 'benteng_latest',
      slot: 3,
      coinCost: 850,
      name: 'Benteng Maharaja Titan',
      desc: 'Skill Terbaru: Roh Kolosus meletupkan gelombang zamrud suci yang memulihkan HP serta menumbangkan musuh.',
      cooldown: 14,
      manaCost: 110,
      range: 9,
      radius: 10.2,
      damageScale: 3.3,
      kind: 'aoe_burst',
      standShout: 'TITAN ZAMRUD BANGKIT!',
      auraHex: '#2dd4bf',
    },
    skins: [
      {
        id: 'benteng_default',
        name: 'Zamrud Purba (Asal)',
        coinCost: 0,
        fighterPrimary: '#064e3b',
        fighterTrim: '#d97706',
        standPrimary: '#059669',
        standEmissive: '#2dd4bf',
        auraHex: '#10b981',
      },
      {
        id: 'benteng_obsidian',
        name: 'Baja Obsidian',
        coinCost: 750,
        fighterPrimary: '#1e293b',
        fighterTrim: '#22d3ee',
        standPrimary: '#334155',
        standEmissive: '#22d3ee',
        auraHex: '#22d3ee',
      },
      {
        id: 'benteng_imperial',
        name: 'Gangsa Diraja',
        coinCost: 1350,
        fighterPrimary: '#451a03',
        fighterTrim: '#34d399',
        standPrimary: '#92400e',
        standEmissive: '#34d399',
        auraHex: '#34d399',
      },
    ],
  },
  panah: {
    id: 'panah',
    name: 'Panah Roh',
    fighterName: 'Aria Lestari',
    role: 'Marksman',
    lane: 'Bot Lane (Gold)',
    element: 'Panah Cakerawala',
    portraitUrl: '/src/assets/images/spirit_face_panah_1798201753635.jpg',
    tagline: 'Roh pemanah cakerawala dengan bidikan tepat dari jarak jauh.',
    baseStats: {
      hp: 1920,
      mp: 540,
      atk: 168,
      def: 20,
      speed: 12.6,
      range: 12.5,
    },
    skills: [
      {
        id: 'panah_s1',
        slot: 1,
        name: 'Tembakan Roh',
        desc: 'Panah Roh muncul menarik busur tenaga dan menembak anak panah menembusi musuh.',
        cooldown: 4,
        manaCost: 45,
        range: 18,
        radius: 3.8,
        damageScale: 2.15,
        kind: 'projectile',
        standShout: 'PANAH CAKERAWALA!',
        auraHex: '#06b6d4',
      },
      {
        id: 'panah_s2',
        slot: 2,
        name: 'Hujan Anak Panah',
        desc: 'Roh Pemanah memanah ke langit, menurunkan hujan panah astral ke atas kawasan musuh.',
        cooldown: 8,
        manaCost: 75,
        range: 15,
        radius: 6.8,
        damageScale: 2.0,
        kind: 'aoe_burst',
        standShout: 'HUJAN PANAH ROH!',
        auraHex: '#22d3ee',
      },
      {
        id: 'panah_s3',
        slot: 3,
        name: 'Panah Penembus Takdir',
        desc: 'Panah Roh melancarkan pancaran laser astral jarak jauh yang merentasi medan perang.',
        cooldown: 15,
        manaCost: 125,
        range: 24,
        radius: 4.5,
        damageScale: 3.4,
        kind: 'snipe_beam',
        standShout: 'TEMBUS TAKDIR!',
        auraHex: '#67e8f9',
      },
    ],
    latestSkill: {
      id: 'panah_latest',
      slot: 3,
      coinCost: 950,
      name: 'Bintang Laser Nova',
      desc: 'Skill Terbaru: Roh Pemanah menembak pancaran bintang nova berganda dengan jarak melampau.',
      cooldown: 13,
      manaCost: 125,
      range: 28,
      radius: 5.5,
      damageScale: 4.05,
      kind: 'snipe_beam',
      standShout: 'LASER NOVA BINTANG!',
      auraHex: '#a5f3fc',
    },
    skins: [
      {
        id: 'panah_default',
        name: 'Perak Sian (Asal)',
        coinCost: 0,
        fighterPrimary: '#0f172a',
        fighterTrim: '#22d3ee',
        standPrimary: '#475569',
        standEmissive: '#22d3ee',
        auraHex: '#22d3ee',
      },
      {
        id: 'panah_emerald',
        name: 'Bayu Rimba',
        coinCost: 780,
        fighterPrimary: '#064e3b',
        fighterTrim: '#a7f3d0',
        standPrimary: '#047857',
        standEmissive: '#34d399',
        auraHex: '#34d399',
      },
      {
        id: 'panah_celestial',
        name: 'Cahaya Kayangan',
        coinCost: 1450,
        fighterPrimary: '#312e81',
        fighterTrim: '#fde047',
        standPrimary: '#6366f1',
        standEmissive: '#fde047',
        auraHex: '#fde047',
      },
    ],
  },
};

export const SPIRIT_LIST: SpiritDefinition[] = [
  SPIRITS.guruh,
  SPIRITS.bayang,
  SPIRITS.bara,
  SPIRITS.benteng,
  SPIRITS.panah,
];

export interface SpiritFinisherScript {
  moveName: string;
  attackerLine1: string;
  victimRetort: string;
  spiritBarrageCry: string;
  closingLine: string;
}

export const SPIRIT_FINISHER_SCRIPTS: Record<SpiritId, SpiritFinisherScript> = {
  guruh: {
    moveName: 'PENYUDUHAN PETIR ASTRAL',
    attackerLine1: 'Cukup sampai di sini... Petir Roh Penjagaku tidak pernah tersasar!',
    victimRetort: 'Kilat sekuat itu?! Aku masih belum boleh tumbang di sini!',
    spiritBarrageCry: 'SANG GURUH! RIBUT SERIBU HALILINTAR — O-RAAA!!',
    closingLine: 'Pertarungan ini berakhir dengan gema halilintar.',
  },
  bayang: {
    moveName: 'GERHANA SERIBU KERIS',
    attackerLine1: 'Bayanganmu sudah terperangkap di hujung bilah keris malam ini.',
    victimRetort: 'Terlalu pantas...! Dari mana datangnya semua bilah bayang ini?!',
    spiritBarrageCry: 'BAYANG KERIS! TEBASAN GERHANA TERAKHIR — A-RIII!!',
    closingLine: 'Sunyi kembali menguasai gelanggang... tiada lagi langkah darimu.',
  },
  bara: {
    moveName: 'SUPERNOVA HUKUMAN SURIA',
    attackerLine1: 'Rasakan bahang matahari teras! Segala pertahananmu akan menjadi abu!',
    victimRetort: 'Panasnya membakar seluruh ruang! Mustahil aku mampu menahannya!',
    spiritBarrageCry: 'BARA LANGIT! LETUPAN KOMET PENGHABISAN — DO-RAAA!!',
    closingLine: 'Hanya bara dan abu yang tinggal selepas cahaya suria.',
  },
  benteng: {
    moveName: 'HEMPASAN MONOLIT ZAMRUD',
    attackerLine1: 'Tiada siapa dapat menembusi tekad perisai zamrud yang berdiri teguh!',
    victimRetort: 'Tekanan batu raksasa ini... seluruh bumi seakan mahu terbelah!',
    spiritBarrageCry: 'BENTENG BESI! RUNTUHAN TITAN ZAMRUD — O-RAAA!!',
    closingLine: 'Gunung mungkin bergoncang, namun pendirian kami tetap utuh.',
  },
  panah: {
    moveName: 'PANAH CAKERAWALA PENGHABISAN',
    attackerLine1: 'Satu bidikan terakhir merentasi takdir... dan semuanya selesai.',
    victimRetort: 'Cahaya anak panah itu mengunci setiap langkahku — tidak!',
    spiritBarrageCry: 'PANAH ROH! HUJAN BINTANG LASER NOVA — A-RIII!!',
    closingLine: 'Tepat di sasaran. Bintang kemenangan menyala terang.',
  },
};

export const RANK_TIERS: { tier: RankTier; minStars: number; color: string }[] = [
  { tier: 'Pahlawan', minStars: 0, color: '#94a3b8' },
  { tier: 'Elit', minStars: 3, color: '#38bdf8' },
  { tier: 'Master', minStars: 7, color: '#a855f7' },
  { tier: 'Grandmaster', minStars: 12, color: '#f59e0b' },
  { tier: 'Epik', minStars: 18, color: '#10b981' },
  { tier: 'Lagenda', minStars: 25, color: '#ef4444' },
  { tier: 'Mitos', minStars: 35, color: '#fde047' },
];

export function getRankTierFromStars(stars: number): RankTier {
  let current: RankTier = 'Pahlawan';
  for (const entry of RANK_TIERS) {
    if (stars >= entry.minStars) {
      current = entry.tier;
    }
  }
  return current;
}

export function getDiamondUpgradeCost(currentLevel: number): number {
  return 15 + currentLevel * 12;
}

export interface SpiritGradeInfo {
  grade: SpiritRankGrade;
  level: number;
  rarityLabel: string;
  color: string;
  borderHex: string;
  bgHex: string;
  textClass: string;
  badgeStyleClass: string;
  statMultiplier: number;
  isSSS: boolean;
}

export const SPIRIT_GRADE_TIERS: {
  grade: SpiritRankGrade;
  minLevel: number;
  maxLevel: number;
  rarityLabel: string;
  color: string;
  borderHex: string;
  bgHex: string;
  textClass: string;
  badgeStyleClass: string;
}[] = [
  {
    grade: 'C',
    minLevel: 1,
    maxLevel: 2,
    rarityLabel: 'Biasa',
    color: '#cbd5e1',
    borderHex: '#64748b',
    bgHex: 'rgba(15, 23, 42, 0.92)',
    textClass: 'text-slate-300',
    badgeStyleClass: 'border-slate-500/80 bg-slate-900/90 text-slate-200',
  },
  {
    grade: 'B',
    minLevel: 3,
    maxLevel: 4,
    rarityLabel: 'Jarang',
    color: '#38bdf8',
    borderHex: '#0284c7',
    bgHex: 'rgba(8, 47, 73, 0.92)',
    textClass: 'text-sky-300',
    badgeStyleClass: 'border-sky-400/80 bg-sky-950/90 text-sky-200',
  },
  {
    grade: 'A',
    minLevel: 5,
    maxLevel: 6,
    rarityLabel: 'Epik',
    color: '#c084fc',
    borderHex: '#9333ea',
    bgHex: 'rgba(59, 7, 100, 0.92)',
    textClass: 'text-purple-300',
    badgeStyleClass: 'border-purple-400/80 bg-purple-950/90 text-purple-200',
  },
  {
    grade: 'S',
    minLevel: 7,
    maxLevel: 9,
    rarityLabel: 'Lagenda',
    color: '#fbbf24',
    borderHex: '#f59e0b',
    bgHex: 'rgba(69, 26, 3, 0.92)',
    textClass: 'text-amber-300',
    badgeStyleClass: 'border-amber-400/90 bg-amber-950/90 text-amber-200',
  },
  {
    grade: 'SSS',
    minLevel: 10,
    maxLevel: 10,
    rarityLabel: 'Paling Langka · Terkuat',
    color: '#fde047',
    borderHex: '#f43f5e',
    bgHex: 'rgba(76, 5, 25, 0.95)',
    textClass: 'text-yellow-300',
    badgeStyleClass:
      'border-yellow-300 bg-gradient-to-r from-rose-900 via-red-800 to-amber-700 text-yellow-200 shadow-[0_0_12px_rgba(250,204,21,0.65)]',
  },
];

const SPIRIT_LEVEL_MULTIPLIERS: Record<number, number> = {
  1: 1.0,
  2: 1.12,
  3: 1.25,
  4: 1.38,
  5: 1.54,
  6: 1.7,
  7: 1.92,
  8: 2.15,
  9: 2.4,
  10: 2.9,
};

export function getSpiritGradeInfo(level: number): SpiritGradeInfo {
  const safeLv = Math.max(1, Math.min(10, Math.round(level || 1)));
  const tier =
    SPIRIT_GRADE_TIERS.find((t) => safeLv >= t.minLevel && safeLv <= t.maxLevel) ||
    SPIRIT_GRADE_TIERS[0];
  return {
    grade: tier.grade,
    level: safeLv,
    rarityLabel: tier.rarityLabel,
    color: tier.color,
    borderHex: tier.borderHex,
    bgHex: tier.bgHex,
    textClass: tier.textClass,
    badgeStyleClass: tier.badgeStyleClass,
    statMultiplier: SPIRIT_LEVEL_MULTIPLIERS[safeLv] ?? 1.0,
    isSSS: tier.grade === 'SSS',
  };
}

export function formatSpiritGradeLabel(level: number): string {
  const info = getSpiritGradeInfo(level);
  return `${info.grade} · Lv.${info.level}`;
}

export interface SpiritArmorInfo {
  level: number;
  name: string;
  piece: string;
  bonusDef: number;
}

export const SPIRIT_ARMOR_TIERS: SpiritArmorInfo[] = [
  { level: 1, name: 'Roh Asas', piece: 'Bentuk Roh Murni', bonusDef: 0 },
  { level: 2, name: 'Pelindung Dada', piece: 'Cuirass Dada & Teras Roh', bonusDef: 8 },
  { level: 3, name: 'Perisai Bahu', piece: 'Pauldron Berbucu & Tanduk', bonusDef: 16 },
  { level: 4, name: 'Kolar & Sabuk Besi', piece: 'Gorget Leher & Tali Pinggang', bonusDef: 26 },
  { level: 5, name: 'Sarung Tangan Besi', piece: 'Gauntlet Lengan & Visor Dagu', bonusDef: 38 },
  { level: 6, name: 'Sirip Tempur', piece: 'Sirip Siku & Topeng Pipi', bonusDef: 52 },
  { level: 7, name: 'Sayap Roh Emas', piece: 'Sayap Bilah Emas & Jambul', bonusDef: 68 },
  { level: 8, name: 'Jubah Perang & Halo', piece: 'Mantel Besi & Halo Rune', bonusDef: 86 },
  { level: 9, name: 'Aegis Diraja', piece: 'Sayap Tiga Bilah & Perisai Dada', bonusDef: 108 },
  { level: 10, name: 'Armor Maharaja SSS', piece: 'Regalia Emas & 6 Perisai Orbit', bonusDef: 140 },
];

export function getSpiritArmorInfo(level: number): SpiritArmorInfo {
  const safeLv = Math.max(1, Math.min(10, Math.floor(level || 1)));
  return SPIRIT_ARMOR_TIERS[safeLv - 1] || SPIRIT_ARMOR_TIERS[0];
}

export const SPIRIT_DEFEAT_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes rest after losing 3 rounds

export const SPIRIT_UNLOCK_COSTS: Record<SpiritId, number> = {
  guruh: 600,
  bayang: 650,
  bara: 700,
  benteng: 600,
  panah: 650,
};

export function isSpiritUnlocked(
  unlockedSpirits: SpiritId[] | undefined,
  spiritId: SpiritId,
): boolean {
  return Boolean(unlockedSpirits && unlockedSpirits.includes(spiritId));
}

export function getSpiritCooldownRemainingSec(
  spiritCooldowns: Partial<Record<SpiritId, number>> | undefined,
  spiritId: SpiritId,
  nowMs: number = Date.now(),
): number {
  const until = spiritCooldowns?.[spiritId];
  if (!until || until <= nowMs) return 0;
  return Math.ceil((until - nowMs) / 1000);
}

export function formatCooldownMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTotalOwnedSpiritCount(
  spiritCounts: Record<SpiritId, number> | undefined,
): number {
  if (!spiritCounts) return 0;
  return Object.values(spiritCounts).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
}

export const MATCH_ITEMS = [
  {
    id: 'pedang_roh',
    name: 'Pedang Roh',
    desc: '+35 ATK',
    goldCost: 350,
    atkBonus: 35,
    hpBonus: 0,
    defBonus: 0,
    speedBonus: 0,
  },
  {
    id: 'perisai_naga',
    name: 'Perisai Naga',
    desc: '+450 HP · +18 DEF',
    goldCost: 420,
    atkBonus: 0,
    hpBonus: 450,
    defBonus: 18,
    speedBonus: 0,
  },
  {
    id: 'kasut_kilat',
    name: 'Kasut Kilat',
    desc: '+2.4 Kelajuan',
    goldCost: 300,
    atkBonus: 0,
    hpBonus: 0,
    defBonus: 0,
    speedBonus: 2.4,
  },
  {
    id: 'mahkota_astral',
    name: 'Mahkota Astral',
    desc: '+55 ATK · +250 HP',
    goldCost: 650,
    atkBonus: 55,
    hpBonus: 250,
    defBonus: 8,
    speedBonus: 0.6,
  },
];
