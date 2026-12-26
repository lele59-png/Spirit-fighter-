import { MATCH_ITEMS, SPIRITS } from '../data/spirits.ts';
import {
  GameMode,
  HeroSimState,
  JungleCampState,
  LaneId,
  LobbySlot,
  MinionSimState,
  SkillDefinition,
  SkillEffectEvent,
  SpiritId,
  TeamSide,
  TowerSimState,
  WorldMatchSnapshot,
} from '../types/game.ts';

export const MAP_HALF = 76;
export const BLUE_BASE = { x: -64, z: 64 };
export const RED_BASE = { x: 64, z: -64 };

export const LANE_WAYPOINTS: Record<LaneId, { x: number; z: number }[]> = {
  top: [
    { x: -64, z: 64 },
    { x: -64, z: 12 },
    { x: -64, z: -56 },
    { x: -12, z: -64 },
    { x: 64, z: -64 },
  ],
  mid: [
    { x: -64, z: 64 },
    { x: -32, z: 32 },
    { x: 0, z: 0 },
    { x: 32, z: -32 },
    { x: 64, z: -64 },
  ],
  bot: [
    { x: -64, z: 64 },
    { x: 12, z: 64 },
    { x: 64, z: 56 },
    { x: 64, z: -12 },
    { x: 64, z: -64 },
  ],
};

export interface HeroInputCommand {
  moveX: number; // -1..1 normalized or 0
  moveZ: number; // -1..1 normalized or 0
  targetPoint?: { x: number; z: number } | null;
  basicAttack?: boolean;
  castSkill?: 1 | 2 | 3 | null;
  buyItemId?: string | null;
  recall?: boolean;
}

export interface MobaSimEngine {
  state: WorldMatchSnapshot;
  inputs: Map<string, HeroInputCommand>;
  moveTargets: Map<string, { x: number; z: number }>;
  minionWaveTimer: number;
  idCounter: number;
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  return Math.hypot(dx, dz);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createInitialTowers(): TowerSimState[] {
  const defs: {
    id: string;
    team: TeamSide;
    lane: LaneId | 'base';
    tier: 1 | 2 | 3 | 4;
    x: number;
    z: number;
    hp: number;
  }[] = [
    // Blue Towers
    { id: 'b_top_1', team: 'blue', lane: 'top', tier: 1, x: -64, z: -26, hp: 2400 },
    { id: 'b_top_2', team: 'blue', lane: 'top', tier: 2, x: -64, z: 12, hp: 2900 },
    { id: 'b_top_3', team: 'blue', lane: 'top', tier: 3, x: -64, z: 42, hp: 3400 },
    { id: 'b_mid_1', team: 'blue', lane: 'mid', tier: 1, x: -16, z: 16, hp: 2400 },
    { id: 'b_mid_2', team: 'blue', lane: 'mid', tier: 2, x: -34, z: 34, hp: 2900 },
    { id: 'b_mid_3', team: 'blue', lane: 'mid', tier: 3, x: -49, z: 49, hp: 3400 },
    { id: 'b_bot_1', team: 'blue', lane: 'bot', tier: 1, x: 26, z: 64, hp: 2400 },
    { id: 'b_bot_2', team: 'blue', lane: 'bot', tier: 2, x: -12, z: 64, hp: 2900 },
    { id: 'b_bot_3', team: 'blue', lane: 'bot', tier: 3, x: -42, z: 64, hp: 3400 },
    { id: 'b_crystal', team: 'blue', lane: 'base', tier: 4, x: BLUE_BASE.x, z: BLUE_BASE.z, hp: 5600 },

    // Red Towers
    { id: 'r_top_1', team: 'red', lane: 'top', tier: 1, x: -26, z: -64, hp: 2400 },
    { id: 'r_top_2', team: 'red', lane: 'top', tier: 2, x: 12, z: -64, hp: 2900 },
    { id: 'r_top_3', team: 'red', lane: 'top', tier: 3, x: 42, z: -64, hp: 3400 },
    { id: 'r_mid_1', team: 'red', lane: 'mid', tier: 1, x: 16, z: -16, hp: 2400 },
    { id: 'r_mid_2', team: 'red', lane: 'mid', tier: 2, x: 34, z: -34, hp: 2900 },
    { id: 'r_mid_3', team: 'red', lane: 'mid', tier: 3, x: 49, z: -49, hp: 3400 },
    { id: 'r_bot_1', team: 'red', lane: 'bot', tier: 1, x: 64, z: 26, hp: 2400 },
    { id: 'r_bot_2', team: 'red', lane: 'bot', tier: 2, x: 64, z: -12, hp: 2900 },
    { id: 'r_bot_3', team: 'red', lane: 'bot', tier: 3, x: 64, z: -42, hp: 3400 },
    { id: 'r_crystal', team: 'red', lane: 'base', tier: 4, x: RED_BASE.x, z: RED_BASE.z, hp: 5600 },
  ];

  return defs.map((d) => ({
    ...d,
    maxHp: d.hp,
    alive: true,
    attackTargetId: null,
    attackFlash: 0,
  }));
}

function createInitialCamps(): JungleCampState[] {
  return [
    {
      id: 'camp_b_mana',
      name: 'Penjaga Biru',
      buffType: 'mana_cdr',
      x: -36,
      z: -12,
      hp: 1500,
      maxHp: 1500,
      alive: true,
      respawnTimer: 0,
    },
    {
      id: 'camp_b_atk',
      name: 'Golem Bara',
      buffType: 'atk_burn',
      x: 12,
      z: 36,
      hp: 1500,
      maxHp: 1500,
      alive: true,
      respawnTimer: 0,
    },
    {
      id: 'camp_r_mana',
      name: 'Penjaga Merah',
      buffType: 'mana_cdr',
      x: 36,
      z: 12,
      hp: 1500,
      maxHp: 1500,
      alive: true,
      respawnTimer: 0,
    },
    {
      id: 'camp_r_atk',
      name: 'Golem Api',
      buffType: 'atk_burn',
      x: -12,
      z: -36,
      hp: 1500,
      maxHp: 1500,
      alive: true,
      respawnTimer: 0,
    },
  ];
}

function buildHeroFromSlot(slot: LobbySlot, localPlayerId?: string): HeroSimState {
  const spirit = SPIRITS[slot.spiritId];
  const upgradeMul = 1 + (Math.max(1, slot.spiritLevel) - 1) * 0.055;
  const maxHp = Math.round(spirit.baseStats.hp * upgradeMul);
  const maxMp = spirit.baseStats.mp;
  const atk = Math.round(spirit.baseStats.atk * upgradeMul);
  const basePos = slot.team === 'blue' ? BLUE_BASE : RED_BASE;
  const angleOffset = (slot.slotIndex % 5) * 0.7 - 1.4;
  const spawnX = basePos.x + Math.cos(angleOffset) * (slot.team === 'blue' ? 5 : -5);
  const spawnZ = basePos.z + Math.sin(angleOffset) * (slot.team === 'blue' ? -5 : 5);

  const skill3 = slot.useLatestSkill ? spirit.latestSkill : spirit.skills[2];
  const cdrFactor = Math.max(0.75, 1 - (Math.max(1, slot.spiritLevel) - 1) * 0.02);

  return {
    id: slot.playerId || `bot_${slot.slotIndex}`,
    slotIndex: slot.slotIndex,
    name: slot.playerName,
    team: slot.team,
    lane: slot.lane,
    isBot: slot.isBot,
    isLocalPlayer: Boolean(localPlayerId && slot.playerId === localPlayerId),
    spiritId: slot.spiritId,
    skinId: slot.skinId || spirit.skins[0].id,
    spiritLevel: Math.max(1, slot.spiritLevel),
    useLatestSkill: slot.useLatestSkill,
    x: spawnX,
    z: spawnZ,
    facing: slot.team === 'blue' ? -Math.PI / 4 : (Math.PI * 3) / 4,
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    shield: 0,
    atk,
    def: spirit.baseStats.def,
    speed: spirit.baseStats.speed,
    level: 1,
    exp: 0,
    gold: 400,
    kills: 0,
    deaths: 0,
    assists: 0,
    respawnTimer: 0,
    cooldowns: [0, 0, 0],
    maxCooldowns: [
      Number((spirit.skills[0].cooldown * cdrFactor).toFixed(1)),
      Number((spirit.skills[1].cooldown * cdrFactor).toFixed(1)),
      Number((skill3.cooldown * cdrFactor).toFixed(1)),
    ],
    attackCd: 0,
    standActiveTimer: 0,
    standSkillSlot: 0,
    standShout: '',
    standPosX: spawnX,
    standPosZ: spawnZ,
    itemsBought: [],
    buffTimer: 0,
    recallTimer: 0,
  };
}

export function createOfflineSlots(
  playerName: string,
  spiritId: SpiritId,
  skinId: string,
  spiritLevel: number,
  useLatestSkill: boolean,
): LobbySlot[] {
  const spiritRotation: SpiritId[] = ['guruh', 'bayang', 'bara', 'benteng', 'panah'];
  const lanes: LaneId[] = ['top', 'mid', 'mid', 'bot', 'bot'];
  const botNames = [
    'Hang Nadim',
    'Putri Santubong',
    'Laksamana Jebat',
    'Sri Kandi',
    'Raja Bersiong',
    'Panglima Hitam',
    'Dewi Purnama',
    'Pendekar Mustar',
    'Siti Zubaidah',
    'Sultan Alauddin',
  ];

  // Put human player in their spirit's natural role slot on Blue Team
  const humanSlotIdx = spiritRotation.indexOf(spiritId);
  const slots: LobbySlot[] = [];

  for (let i = 0; i < 10; i++) {
    const team: TeamSide = i < 5 ? 'blue' : 'red';
    const roleIdx = i % 5;
    const isHuman = i === humanSlotIdx;
    const assignedSpirit = isHuman ? spiritId : spiritRotation[roleIdx];
    const spiritDef = SPIRITS[assignedSpirit];

    slots.push({
      slotIndex: i,
      team,
      lane: lanes[roleIdx],
      isBot: !isHuman,
      playerId: isHuman ? 'local_player' : `bot_${i}`,
      playerName: isHuman ? playerName : `${botNames[i]} [BOT]`,
      spiritId: assignedSpirit,
      skinId: isHuman ? skinId : spiritDef.skins[0].id,
      spiritLevel: isHuman ? spiritLevel : Math.max(1, Math.min(5, spiritLevel)),
      useLatestSkill: isHuman ? useLatestSkill : false,
      ready: true,
    });
  }
  return slots;
}

export function createMobaSimEngine(
  mode: GameMode,
  slots: LobbySlot[],
  localPlayerId?: string,
): MobaSimEngine {
  const heroes = slots.map((s) => buildHeroFromSlot(s, localPlayerId));
  const engine: MobaSimEngine = {
    state: {
      elapsedSec: 0,
      mode,
      status: 'playing',
      blueKills: 0,
      redKills: 0,
      heroes,
      minions: [],
      towers: createInitialTowers(),
      camps: createInitialCamps(),
      effects: [],
      killFeed: [],
    },
    inputs: new Map(),
    moveTargets: new Map(),
    minionWaveTimer: 1.5, // Spawn first wave right away
    idCounter: 1,
  };
  return engine;
}

function getHeroActiveSkill(hero: HeroSimState, slot: 1 | 2 | 3): SkillDefinition {
  const spirit = SPIRITS[hero.spiritId];
  if (slot === 3 && hero.useLatestSkill) {
    return spirit.latestSkill;
  }
  return spirit.skills[slot - 1];
}

function spawnMinionWave(engine: MobaSimEngine): void {
  const lanes: LaneId[] = ['top', 'mid', 'bot'];
  for (const lane of lanes) {
    for (let k = 0; k < 2; k++) {
      const offset = (k - 0.5) * 2.6;
      engine.state.minions.push({
        id: `m_${engine.idCounter++}`,
        team: 'blue',
        lane,
        x: BLUE_BASE.x + 6 + offset,
        z: BLUE_BASE.z - 6 + offset,
        facing: -Math.PI / 4,
        hp: 460 + Math.floor(engine.state.elapsedSec * 2),
        maxHp: 460 + Math.floor(engine.state.elapsedSec * 2),
        waypointIndex: 1,
      });
      engine.state.minions.push({
        id: `m_${engine.idCounter++}`,
        team: 'red',
        lane,
        x: RED_BASE.x - 6 + offset,
        z: RED_BASE.z + 6 + offset,
        facing: (Math.PI * 3) / 4,
        hp: 460 + Math.floor(engine.state.elapsedSec * 2),
        maxHp: 460 + Math.floor(engine.state.elapsedSec * 2),
        waypointIndex: LANE_WAYPOINTS[lane].length - 2,
      });
    }
  }
}

function addEffect(
  engine: MobaSimEngine,
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  color: string,
  kind: SkillEffectEvent['kind'],
  radius: number,
  duration = 0.55,
  meta?: Pick<SkillEffectEvent, 'spiritId' | 'isUltimate' | 'isLocal' | 'hitCount'>,
): void {
  engine.state.effects.push({
    id: `fx_${engine.idCounter++}`,
    x,
    z,
    targetX,
    targetZ,
    color,
    kind,
    radius,
    age: 0,
    duration,
    ...(meta || {}),
  });
}

function pushKillFeed(engine: MobaSimEngine, text: string, team: TeamSide): void {
  engine.state.killFeed.unshift({
    id: `kf_${engine.idCounter++}`,
    text,
    team,
    time: engine.state.elapsedSec,
  });
  if (engine.state.killFeed.length > 5) {
    engine.state.killFeed.length = 5;
  }
}

function grantHeroExpAndGold(hero: HeroSimState, exp: number, gold: number): void {
  hero.gold += gold;
  if (hero.level >= 15) return;
  hero.exp += exp;
  const needed = 120 + hero.level * 55;
  if (hero.exp >= needed) {
    hero.exp -= needed;
    hero.level += 1;
    hero.maxHp += 155;
    hero.hp = Math.min(hero.maxHp, hero.hp + 200);
    hero.maxMp += 35;
    hero.mp = Math.min(hero.maxMp, hero.mp + 60);
    hero.atk += 14;
    hero.def += 3;
  }
}

function applyDamageToHero(
  engine: MobaSimEngine,
  target: HeroSimState,
  rawDamage: number,
  attackerHero: HeroSimState | null,
  attackerLabel: string,
): void {
  if (target.respawnTimer > 0) return;
  const mitigation = 100 / (100 + target.def);
  let dmg = Math.max(12, Math.round(rawDamage * mitigation));

  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }

  target.hp -= dmg;
  if (target.hp <= 0) {
    target.hp = 0;
    target.deaths += 1;
    target.respawnTimer = 6 + Math.min(12, target.level);
    target.recallTimer = 0;
    if (attackerHero) {
      attackerHero.kills += 1;
      grantHeroExpAndGold(attackerHero, 140, 240);
      if (attackerHero.team === 'blue') engine.state.blueKills += 1;
      else engine.state.redKills += 1;
      pushKillFeed(
        engine,
        `${attackerHero.name} menumpaskan ${target.name}`,
        attackerHero.team,
      );
    } else {
      if (target.team === 'blue') engine.state.redKills += 1;
      else engine.state.blueKills += 1;
      pushKillFeed(
        engine,
        `${attackerLabel} menumpaskan ${target.name}`,
        target.team === 'blue' ? 'red' : 'blue',
      );
    }
  }
}

function isTowerVulnerable(engine: MobaSimEngine, tower: TowerSimState): boolean {
  if (tower.tier === 1) return true;
  if (tower.tier === 2 || tower.tier === 3) {
    const prevTier = (tower.tier - 1) as 1 | 2;
    const prevAlive = engine.state.towers.some(
      (t) => t.team === tower.team && t.lane === tower.lane && t.tier === prevTier && t.alive,
    );
    return !prevAlive;
  }
  // Tier 4 Base Crystal: vulnerable if ANY Tier 3 inhibitor tower of same team is down
  const anyInhibDown = engine.state.towers.some(
    (t) => t.team === tower.team && t.tier === 3 && !t.alive,
  );
  return anyInhibDown;
}

function damageTower(
  engine: MobaSimEngine,
  tower: TowerSimState,
  rawDamage: number,
  attackerHero: HeroSimState | null,
): void {
  if (!tower.alive) return;
  const vulnerable = isTowerVulnerable(engine, tower);
  const effectiveDamage = vulnerable ? rawDamage : Math.max(4, rawDamage * 0.15);
  tower.hp -= effectiveDamage;
  if (tower.hp <= 0) {
    tower.hp = 0;
    tower.alive = false;
    if (attackerHero) {
      grantHeroExpAndGold(attackerHero, 120, 220);
    }
    if (tower.tier === 4) {
      engine.state.status = tower.team === 'red' ? 'victory_blue' : 'victory_red';
      pushKillFeed(
        engine,
        tower.team === 'red'
          ? 'KRISTAL MERAH MUSNAH! PASUKAN BIRU MENANG!'
          : 'KRISTAL BIRU MUSNAH! PASUKAN MERAH MENANG!',
        tower.team === 'red' ? 'blue' : 'red',
      );
    } else {
      pushKillFeed(
        engine,
        `Menara ${tower.team === 'red' ? 'Merah' : 'Biru'} (${tower.lane.toUpperCase()}) dimusnahkan!`,
        tower.team === 'red' ? 'blue' : 'red',
      );
    }
  }
}

function executeHeroSkill(
  engine: MobaSimEngine,
  hero: HeroSimState,
  slot: 1 | 2 | 3,
): void {
  if (hero.respawnTimer > 0) return;
  const idx = slot - 1;
  if (hero.cooldowns[idx] > 0) return;

  const skill = getHeroActiveSkill(hero, slot);
  if (hero.mp < skill.manaCost) return;

  const skin =
    SPIRITS[hero.spiritId].skins.find((s) => s.id === hero.skinId) ||
    SPIRITS[hero.spiritId].skins[0];
  const auraColor = slot === 3 && hero.useLatestSkill ? skill.auraHex : skin.auraHex;

  hero.mp -= skill.manaCost;
  hero.cooldowns[idx] = hero.maxCooldowns[idx];
  hero.recallTimer = 0;

  // CRITICAL MECHANIC: Summon Guardian Spirit (Stand) whenever any skill is called!
  hero.standActiveTimer = 1.65;
  hero.standSkillSlot = slot;
  hero.standShout = skill.standShout;

  // Find nearest enemy target in range to aim toward
  let bestEnemy: HeroSimState | null = null;
  let bestDist = skill.range + 4;
  for (const other of engine.state.heroes) {
    if (other.team !== hero.team && other.respawnTimer <= 0) {
      const d = dist2D(hero.x, hero.z, other.x, other.z);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = other;
      }
    }
  }

  let dirX = Math.sin(hero.facing);
  let dirZ = Math.cos(hero.facing);
  if (bestEnemy) {
    const dx = bestEnemy.x - hero.x;
    const dz = bestEnemy.z - hero.z;
    const len = Math.hypot(dx, dz) || 1;
    dirX = dx / len;
    dirZ = dz / len;
    hero.facing = Math.atan2(dirX, dirZ);
  }

  let impactX = hero.x + dirX * Math.min(skill.range * 0.65, bestEnemy ? bestDist : 5.5);
  let impactZ = hero.z + dirZ * Math.min(skill.range * 0.65, bestEnemy ? bestDist : 5.5);

  if (skill.kind === 'dash_slam') {
    const dashDist = bestEnemy ? Math.min(bestDist - 1.5, skill.range * 0.75) : 7.5;
    hero.x = clamp(hero.x + dirX * dashDist, -MAP_HALF, MAP_HALF);
    hero.z = clamp(hero.z + dirZ * dashDist, -MAP_HALF, MAP_HALF);
    impactX = hero.x + dirX * 2.2;
    impactZ = hero.z + dirZ * 2.2;
  } else if (skill.kind === 'shield_aura') {
    hero.shield += Math.round(280 + hero.maxHp * 0.14);
    impactX = hero.x;
    impactZ = hero.z;
  } else if (skill.kind === 'rush') {
    impactX = hero.x + dirX * 3.4;
    impactZ = hero.z + dirZ * 3.4;
  }

  // Position the manifested Guardian Spirit right in front/beside the Fighter
  hero.standPosX = clamp(hero.x + dirX * 2.1, -MAP_HALF, MAP_HALF);
  hero.standPosZ = clamp(hero.z + dirZ * 2.1, -MAP_HALF, MAP_HALF);

  const skillDmg = hero.atk * skill.damageScale * (1 + (hero.buffTimer > 0 ? 0.18 : 0));

  // Hit enemy heroes
  let heroHits = 0;
  for (const other of engine.state.heroes) {
    if (other.team !== hero.team && other.respawnTimer <= 0) {
      const hitDist =
        skill.kind === 'snipe_beam'
          ? pointToSegmentDist(other.x, other.z, hero.x, hero.z, hero.x + dirX * skill.range, hero.z + dirZ * skill.range)
          : dist2D(impactX, impactZ, other.x, other.z);
      if (hitDist <= skill.radius) {
        heroHits += 1;
        applyDamageToHero(engine, other, skillDmg, hero, hero.name);
        if (slot === 3 && hero.useLatestSkill && hero.spiritId === 'bayang') {
          hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(skillDmg * 0.35));
        }
      }
    }
  }

  // Heal self for Benteng latest skill
  if (slot === 3 && hero.useLatestSkill && hero.spiritId === 'benteng') {
    hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.2));
  }

  // Hit enemy minions
  for (const m of engine.state.minions) {
    if (m.team !== hero.team && m.hp > 0) {
      const hitDist =
        skill.kind === 'snipe_beam'
          ? pointToSegmentDist(m.x, m.z, hero.x, hero.z, hero.x + dirX * skill.range, hero.z + dirZ * skill.range)
          : dist2D(impactX, impactZ, m.x, m.z);
      if (hitDist <= skill.radius + 0.8) {
        m.hp -= skillDmg;
        if (m.hp <= 0) {
          grantHeroExpAndGold(hero, 42, 46);
        }
      }
    }
  }

  // Hit jungle camps
  for (const camp of engine.state.camps) {
    if (camp.alive && dist2D(impactX, impactZ, camp.x, camp.z) <= skill.radius + 1.5) {
      camp.hp -= skillDmg;
      if (camp.hp <= 0) {
        camp.hp = 0;
        camp.alive = false;
        camp.respawnTimer = 28;
        hero.buffTimer = 25;
        hero.hp = Math.min(hero.maxHp, hero.hp + 300);
        grantHeroExpAndGold(hero, 110, 145);
      }
    }
  }

  // Hit enemy towers if close
  for (const tower of engine.state.towers) {
    if (tower.alive && tower.team !== hero.team && dist2D(impactX, impactZ, tower.x, tower.z) <= skill.radius + 2.0) {
      damageTower(engine, tower, skillDmg * 0.65, hero);
    }
  }

  const fxTargetX = skill.kind === 'snipe_beam' ? hero.x + dirX * skill.range : impactX;
  const fxTargetZ = skill.kind === 'snipe_beam' ? hero.z + dirZ * skill.range : impactZ;
  addEffect(
    engine,
    hero.standPosX,
    hero.standPosZ,
    fxTargetX,
    fxTargetZ,
    auraColor,
    skill.kind,
    skill.radius,
    slot === 3 ? 0.92 : 0.72,
    {
      spiritId: hero.spiritId,
      isUltimate: slot === 3,
      isLocal: hero.isLocalPlayer,
      hitCount: heroHits,
    },
  );
}

function pointToSegmentDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return Math.hypot(px - ax, pz - az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
  const b = c1 / c2;
  const pbx = ax + b * vx;
  const pbz = az + b * vz;
  return Math.hypot(px - pbx, pz - pbz);
}

function executeBasicAttack(engine: MobaSimEngine, hero: HeroSimState): void {
  if (hero.respawnTimer > 0 || hero.attackCd > 0) return;
  const spirit = SPIRITS[hero.spiritId];
  const range = spirit.baseStats.range + 1.5;

  // Priority: Enemy Hero -> Enemy Minion -> Enemy Tower -> Jungle Camp
  let targetHero: HeroSimState | null = null;
  let bestHeroDist = range;
  for (const other of engine.state.heroes) {
    if (other.team !== hero.team && other.respawnTimer <= 0) {
      const d = dist2D(hero.x, hero.z, other.x, other.z);
      if (d <= bestHeroDist) {
        bestHeroDist = d;
        targetHero = other;
      }
    }
  }

  if (targetHero) {
    hero.attackCd = 0.75;
    hero.facing = Math.atan2(targetHero.x - hero.x, targetHero.z - hero.z);
    applyDamageToHero(engine, targetHero, hero.atk, hero, hero.name);
    addEffect(engine, hero.x, hero.z, targetHero.x, targetHero.z, spirit.skins[0].auraHex, 'basic', 1.4, 0.25);
    return;
  }

  let targetMinion: MinionSimState | null = null;
  let bestMinionDist = range + 1;
  for (const m of engine.state.minions) {
    if (m.team !== hero.team && m.hp > 0) {
      const d = dist2D(hero.x, hero.z, m.x, m.z);
      if (d <= bestMinionDist) {
        bestMinionDist = d;
        targetMinion = m;
      }
    }
  }

  if (targetMinion) {
    hero.attackCd = 0.75;
    hero.facing = Math.atan2(targetMinion.x - hero.x, targetMinion.z - hero.z);
    targetMinion.hp -= hero.atk;
    if (targetMinion.hp <= 0) {
      grantHeroExpAndGold(hero, 42, 46);
    }
    addEffect(engine, hero.x, hero.z, targetMinion.x, targetMinion.z, '#e2e8f0', 'basic', 1.2, 0.22);
    return;
  }

  for (const tower of engine.state.towers) {
    if (tower.alive && tower.team !== hero.team && dist2D(hero.x, hero.z, tower.x, tower.z) <= range + 3.2) {
      hero.attackCd = 0.78;
      hero.facing = Math.atan2(tower.x - hero.x, tower.z - hero.z);
      damageTower(engine, tower, hero.atk * 0.9, hero);
      addEffect(engine, hero.x, hero.z, tower.x, tower.z, '#fbbf24', 'basic', 1.6, 0.25);
      return;
    }
  }

  for (const camp of engine.state.camps) {
    if (camp.alive && dist2D(hero.x, hero.z, camp.x, camp.z) <= range + 2) {
      hero.attackCd = 0.78;
      hero.facing = Math.atan2(camp.x - hero.x, camp.z - hero.z);
      camp.hp -= hero.atk;
      if (camp.hp <= 0) {
        camp.hp = 0;
        camp.alive = false;
        camp.respawnTimer = 28;
        hero.buffTimer = 25;
        hero.hp = Math.min(hero.maxHp, hero.hp + 300);
        grantHeroExpAndGold(hero, 110, 145);
      }
      addEffect(engine, hero.x, hero.z, camp.x, camp.z, '#38bdf8', 'basic', 1.4, 0.22);
      return;
    }
  }
}

function buyItemForHero(hero: HeroSimState, itemId: string): void {
  if (hero.itemsBought.length >= 6) return;
  const item = MATCH_ITEMS.find((it) => it.id === itemId);
  if (!item || hero.gold < item.goldCost) return;
  hero.gold -= item.goldCost;
  hero.itemsBought.push(item.id);
  hero.atk += item.atkBonus;
  hero.maxHp += item.hpBonus;
  hero.hp = Math.min(hero.maxHp, hero.hp + item.hpBonus);
  hero.def += item.defBonus;
  hero.speed += item.speedBonus;
}

function runBotAI(engine: MobaSimEngine, bot: HeroSimState, dt: number): void {
  if (bot.respawnTimer > 0) return;

  // Auto-buy recommended item when rich
  if (bot.itemsBought.length < 4 && bot.gold >= 420) {
    const candidate = MATCH_ITEMS[bot.itemsBought.length % MATCH_ITEMS.length];
    if (bot.gold >= candidate.goldCost) {
      buyItemForHero(bot, candidate.id);
    }
  }

  const homeBase = bot.team === 'blue' ? BLUE_BASE : RED_BASE;
  const waypoints = LANE_WAYPOINTS[bot.lane];
  const hpRatio = bot.hp / bot.maxHp;

  // Retreat to base if low HP
  if (hpRatio < 0.26) {
    const dx = homeBase.x - bot.x;
    const dz = homeBase.z - bot.z;
    const d = Math.hypot(dx, dz);
    if (d > 4) {
      bot.x = clamp(bot.x + (dx / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
      bot.z = clamp(bot.z + (dz / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
      bot.facing = Math.atan2(dx, dz);
    }
    return;
  }

  // Look for nearby enemy hero or minion or tower
  let nearestHero: HeroSimState | null = null;
  let nearestHeroDist = 17;
  for (const h of engine.state.heroes) {
    if (h.team !== bot.team && h.respawnTimer <= 0) {
      const d = dist2D(bot.x, bot.z, h.x, h.z);
      if (d < nearestHeroDist) {
        nearestHeroDist = d;
        nearestHero = h;
      }
    }
  }

  const spirit = SPIRITS[bot.spiritId];
  const combatRange = spirit.baseStats.range + 1.2;

  if (nearestHero) {
    const dx = nearestHero.x - bot.x;
    const dz = nearestHero.z - bot.z;
    bot.facing = Math.atan2(dx, dz);
    if (nearestHeroDist <= 9.5) {
      if (bot.cooldowns[2] <= 0 && bot.mp >= 120) executeHeroSkill(engine, bot, 3);
      else if (bot.cooldowns[0] <= 0 && bot.mp >= 55) executeHeroSkill(engine, bot, 1);
      else if (bot.cooldowns[1] <= 0 && bot.mp >= 70) executeHeroSkill(engine, bot, 2);
    }
    if (nearestHeroDist > combatRange) {
      bot.x = clamp(bot.x + (dx / nearestHeroDist) * bot.speed * dt, -MAP_HALF, MAP_HALF);
      bot.z = clamp(bot.z + (dz / nearestHeroDist) * bot.speed * dt, -MAP_HALF, MAP_HALF);
    } else {
      executeBasicAttack(engine, bot);
    }
    return;
  }

  // Check enemy tower in sight
  for (const t of engine.state.towers) {
    if (t.alive && t.team !== bot.team) {
      const d = dist2D(bot.x, bot.z, t.x, t.z);
      if (d <= 15) {
        // Only push tower if friendly minion nearby or tower HP low
        const hasFriendlyMinion = engine.state.minions.some(
          (m) => m.team === bot.team && m.hp > 0 && dist2D(m.x, m.z, t.x, t.z) <= 13,
        );
        if (hasFriendlyMinion || t.hp < 500) {
          if (d > combatRange + 1.5) {
            const dx = t.x - bot.x;
            const dz = t.z - bot.z;
            bot.x = clamp(bot.x + (dx / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
            bot.z = clamp(bot.z + (dz / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
            bot.facing = Math.atan2(dx, dz);
          } else {
            executeBasicAttack(engine, bot);
          }
          return;
        }
      }
    }
  }

  // Check enemy minion
  let nearestMinion: MinionSimState | null = null;
  let nearestMinionDist = 14;
  for (const m of engine.state.minions) {
    if (m.team !== bot.team && m.hp > 0) {
      const d = dist2D(bot.x, bot.z, m.x, m.z);
      if (d < nearestMinionDist) {
        nearestMinionDist = d;
        nearestMinion = m;
      }
    }
  }
  if (nearestMinion) {
    const dx = nearestMinion.x - bot.x;
    const dz = nearestMinion.z - bot.z;
    bot.facing = Math.atan2(dx, dz);
    if (nearestMinionDist > combatRange) {
      bot.x = clamp(bot.x + (dx / nearestMinionDist) * bot.speed * dt, -MAP_HALF, MAP_HALF);
      bot.z = clamp(bot.z + (dz / nearestMinionDist) * bot.speed * dt, -MAP_HALF, MAP_HALF);
    } else {
      if (bot.cooldowns[0] <= 0 && bot.mp > 150) executeHeroSkill(engine, bot, 1);
      executeBasicAttack(engine, bot);
    }
    return;
  }

  // Otherwise march along assigned lane toward enemy base
  const ordered = bot.team === 'blue' ? waypoints : [...waypoints].reverse();
  let targetWp = ordered[ordered.length - 1];
  for (let i = 1; i < ordered.length; i++) {
    const wp = ordered[i];
    const progressDist = dist2D(homeBase.x, homeBase.z, wp.x, wp.z);
    const botDist = dist2D(homeBase.x, homeBase.z, bot.x, bot.z);
    if (progressDist > botDist + 4) {
      targetWp = wp;
      break;
    }
  }
  const dx = targetWp.x - bot.x;
  const dz = targetWp.z - bot.z;
  const d = Math.hypot(dx, dz) || 1;
  if (d > 2) {
    bot.x = clamp(bot.x + (dx / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
    bot.z = clamp(bot.z + (dz / d) * bot.speed * dt, -MAP_HALF, MAP_HALF);
    bot.facing = Math.atan2(dx, dz);
  }
}

export function stepMobaSim(engine: MobaSimEngine, rawDt: number): void {
  if (engine.state.status !== 'playing') return;
  const dt = Math.min(rawDt, 0.05);
  engine.state.elapsedSec += dt;

  // Spawn minion waves
  engine.minionWaveTimer -= dt;
  if (engine.minionWaveTimer <= 0) {
    engine.minionWaveTimer = 17;
    spawnMinionWave(engine);
  }

  // Respawn jungle camps
  for (const camp of engine.state.camps) {
    if (!camp.alive) {
      camp.respawnTimer -= dt;
      if (camp.respawnTimer <= 0) {
        camp.alive = true;
        camp.hp = camp.maxHp;
      }
    }
  }

  // Age effects
  for (const fx of engine.state.effects) {
    fx.age += dt;
  }
  engine.state.effects = engine.state.effects.filter((fx) => fx.age < fx.duration);

  // Update Heroes
  for (const hero of engine.state.heroes) {
    if (hero.respawnTimer > 0) {
      hero.respawnTimer -= dt;
      if (hero.respawnTimer <= 0) {
        hero.respawnTimer = 0;
        hero.hp = hero.maxHp;
        hero.mp = hero.maxMp;
        const base = hero.team === 'blue' ? BLUE_BASE : RED_BASE;
        hero.x = base.x + (hero.team === 'blue' ? 4 : -4);
        hero.z = base.z + (hero.team === 'blue' ? -4 : 4);
      }
      continue;
    }

    // Passive gold + mana/hp fountain regen
    hero.gold += dt * 4.5;
    hero.mp = Math.min(hero.maxMp, hero.mp + dt * (hero.buffTimer > 0 ? 22 : 10));
    const homeBase = hero.team === 'blue' ? BLUE_BASE : RED_BASE;
    if (dist2D(hero.x, hero.z, homeBase.x, homeBase.z) <= 10.5) {
      hero.hp = Math.min(hero.maxHp, hero.hp + dt * 260);
      hero.mp = Math.min(hero.maxMp, hero.mp + dt * 120);
    }

    hero.cooldowns[0] = Math.max(0, hero.cooldowns[0] - dt);
    hero.cooldowns[1] = Math.max(0, hero.cooldowns[1] - dt);
    hero.cooldowns[2] = Math.max(0, hero.cooldowns[2] - dt);
    hero.attackCd = Math.max(0, hero.attackCd - dt);
    hero.buffTimer = Math.max(0, hero.buffTimer - dt);

    if (hero.standActiveTimer > 0) {
      hero.standActiveTimer = Math.max(0, hero.standActiveTimer - dt);
      if (hero.standActiveTimer === 0) {
        hero.standSkillSlot = 0;
      }
    }

    // Recall channel
    if (hero.recallTimer > 0) {
      hero.recallTimer -= dt;
      if (hero.recallTimer <= 0) {
        hero.recallTimer = 0;
        hero.x = homeBase.x + (hero.team === 'blue' ? 4 : -4);
        hero.z = baseOffsetZ(hero.team);
        engine.moveTargets.delete(hero.id);
      }
    }

    if (hero.isBot) {
      runBotAI(engine, hero, dt);
      continue;
    }

    const cmd = engine.inputs.get(hero.id);
    if (cmd) {
      if (cmd.targetPoint) {
        engine.moveTargets.set(hero.id, cmd.targetPoint);
        cmd.targetPoint = null;
      }
      if (cmd.moveX !== 0 || cmd.moveZ !== 0) {
        engine.moveTargets.delete(hero.id);
        hero.recallTimer = 0;
        const len = Math.hypot(cmd.moveX, cmd.moveZ) || 1;
        const vx = cmd.moveX / len;
        const vz = cmd.moveZ / len;
        hero.x = clamp(hero.x + vx * hero.speed * dt, -MAP_HALF, MAP_HALF);
        hero.z = clamp(hero.z + vz * hero.speed * dt, -MAP_HALF, MAP_HALF);
        hero.facing = Math.atan2(vx, vz);
      } else {
        const mt = engine.moveTargets.get(hero.id);
        if (mt) {
          const dx = mt.x - hero.x;
          const dz = mt.z - hero.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.7) {
            engine.moveTargets.delete(hero.id);
          } else {
            hero.recallTimer = 0;
            hero.x = clamp(hero.x + (dx / d) * hero.speed * dt, -MAP_HALF, MAP_HALF);
            hero.z = clamp(hero.z + (dz / d) * hero.speed * dt, -MAP_HALF, MAP_HALF);
            hero.facing = Math.atan2(dx, dz);
          }
        }
      }

      if (cmd.recall && hero.recallTimer === 0) {
        hero.recallTimer = 2.6;
        cmd.recall = false;
      }
      if (cmd.buyItemId) {
        buyItemForHero(hero, cmd.buyItemId);
        cmd.buyItemId = null;
      }
      if (cmd.castSkill) {
        executeHeroSkill(engine, hero, cmd.castSkill);
        cmd.castSkill = null;
      }
      if (cmd.basicAttack) {
        executeBasicAttack(engine, hero);
        cmd.basicAttack = false;
      }
    }
  }

  // Update Minions
  for (const m of engine.state.minions) {
    if (m.hp <= 0) continue;
    const wps = LANE_WAYPOINTS[m.lane];

    // Attack nearby enemy minion / tower / hero
    let attacked = false;
    for (const em of engine.state.minions) {
      if (em.team !== m.team && em.hp > 0 && dist2D(m.x, m.z, em.x, em.z) <= 5.2) {
        em.hp -= 44 * dt;
        m.facing = Math.atan2(em.x - m.x, em.z - m.z);
        attacked = true;
        break;
      }
    }
    if (!attacked) {
      for (const t of engine.state.towers) {
        if (t.alive && t.team !== m.team && dist2D(m.x, m.z, t.x, t.z) <= 6.5) {
          damageTower(engine, t, 52 * dt, null);
          m.facing = Math.atan2(t.x - m.x, t.z - m.z);
          attacked = true;
          break;
        }
      }
    }
    if (!attacked) {
      const targetWp = wps[clamp(m.waypointIndex, 0, wps.length - 1)];
      const dx = targetWp.x - m.x;
      const dz = targetWp.z - m.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.2) {
        if (m.team === 'blue' && m.waypointIndex < wps.length - 1) m.waypointIndex += 1;
        if (m.team === 'red' && m.waypointIndex > 0) m.waypointIndex -= 1;
      } else {
        m.x += (dx / d) * 7.8 * dt;
        m.z += (dz / d) * 7.8 * dt;
        m.facing = Math.atan2(dx, dz);
      }
    }
  }
  engine.state.minions = engine.state.minions.filter((m) => m.hp > 0);

  // Update Towers firing
  for (const t of engine.state.towers) {
    if (!t.alive) continue;
    t.attackFlash = Math.max(0, t.attackFlash - dt);
    if (t.attackFlash > 0) continue;

    const towerRange = t.tier === 4 ? 15.5 : 13.5;
    let targetMinion: MinionSimState | null = null;
    for (const m of engine.state.minions) {
      if (m.team !== t.team && m.hp > 0 && dist2D(t.x, t.z, m.x, m.z) <= towerRange) {
        targetMinion = m;
        break;
      }
    }

    if (targetMinion) {
      targetMinion.hp -= 190;
      t.attackFlash = 1.05;
      t.attackTargetId = targetMinion.id;
      addEffect(engine, t.x, t.z, targetMinion.x, targetMinion.z, t.team === 'blue' ? '#38bdf8' : '#ef4444', 'tower_shot', 1.4, 0.28);
      continue;
    }

    for (const h of engine.state.heroes) {
      if (h.team !== t.team && h.respawnTimer <= 0 && dist2D(t.x, t.z, h.x, h.z) <= towerRange) {
        applyDamageToHero(engine, h, t.tier === 4 ? 260 : 210, null, 'Menara Pertahanan');
        t.attackFlash = 1.1;
        t.attackTargetId = h.id;
        addEffect(engine, t.x, t.z, h.x, h.z, t.team === 'blue' ? '#38bdf8' : '#ef4444', 'tower_shot', 1.8, 0.32);
        break;
      }
    }
  }
}

function baseOffsetZ(team: TeamSide): number {
  return team === 'blue' ? BLUE_BASE.z - 4 : RED_BASE.z + 4;
}

export function applyTrainingAction(
  engine: MobaSimEngine,
  heroId: string,
  action: 'add_gold' | 'level_up' | 'reset_cd' | 'spawn_wave',
): void {
  if (engine.state.mode !== 'training') return;
  const hero = engine.state.heroes.find((h) => h.id === heroId);
  if (!hero) return;
  if (action === 'add_gold') {
    hero.gold += 1000;
  } else if (action === 'level_up') {
    grantHeroExpAndGold(hero, 500, 0);
  } else if (action === 'reset_cd') {
    hero.cooldowns = [0, 0, 0];
    hero.mp = hero.maxMp;
    hero.hp = hero.maxHp;
  } else if (action === 'spawn_wave') {
    spawnMinionWave(engine);
  }
}
