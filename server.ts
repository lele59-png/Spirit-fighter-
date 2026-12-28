import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { SPIRITS } from './src/data/spirits.ts';
import { FighterSimEngine } from './src/game/fighterSim.ts';
import {
  applyTrainingAction,
  createMobaSimEngine,
  HeroInputCommand,
  MobaSimEngine,
  stepMobaSim,
} from './src/game/mobaSim.ts';
import { FighterInput } from './src/types/fighter.ts';
import {
  ArenaStageId,
  DuelAudioEvent,
  DuelRoomPlayer,
  DuelRoomState,
  DuelRoomSummary,
  GameMode,
  LaneId,
  LobbySlot,
  OnlineRoomState,
  SpiritId,
  TeamSide,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RoomMember {
  ws: WebSocket;
  playerId: string;
  slotIndex: number;
}

interface ServerRoom {
  state: OnlineRoomState;
  members: Map<string, RoomMember>;
  engine: MobaSimEngine | null;
  tickInterval: NodeJS.Timeout | null;
  lastTickMs: number;
}

interface DuelServerRoom {
  state: DuelRoomState;
  sockets: Map<string, WebSocket>;
  engine: FighterSimEngine | null;
  tickInterval: NodeJS.Timeout | null;
  lastTickMs: number;
  seq: number;
  moveInputs: {
    p1: { moveX: number; moveY: number; block: boolean };
    p2: { moveX: number; moveY: number; block: boolean };
  };
  tapQueues: {
    p1: Partial<FighterInput>;
    p2: Partial<FighterInput>;
  };
  audioQueue: DuelAudioEvent[];
}

const rooms = new Map<string, ServerRoom>();
const duelRooms = new Map<string, DuelServerRoom>();

function normalizeWorldCode(raw: string): string {
  const cleaned = String(raw || '').trim();
  // Accept classic Minecraft-style direct addresses like "sf-1234", "host:3000/SF-1234", or bare "1234"
  const afterSlash = cleaned.includes('/') ? cleaned.split('/').pop() || cleaned : cleaned;
  const upper = afterSlash.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  if (/^\d{4}$/.test(upper)) return `SF-${upper}`;
  return upper;
}

function generateDuelRoomCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const code = `SF-${rand}`;
  return duelRooms.has(code) ? generateDuelRoomCode() : code;
}

function sanitizeArena(id: unknown): ArenaStageId {
  if (id === 'bandar_malam' || id === 'kuil_purba' || id === 'gunung_berapi') return id;
  return 'bandar_malam';
}

function broadcastDuelRoom(room: DuelServerRoom, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const sock of room.sockets.values()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(msg);
    }
  }
}

function cleanupDuelRoomIfEmpty(roomId: string): void {
  const room = duelRooms.get(roomId);
  if (!room) return;
  if (room.sockets.size === 0) {
    if (room.tickInterval) clearInterval(room.tickInterval);
    duelRooms.delete(roomId);
  }
}

function buildDuelRoomSummaries(): DuelRoomSummary[] {
  const list: DuelRoomSummary[] = [];
  for (const room of duelRooms.values()) {
    if (!room.state.isPublic || room.state.status === 'finished') continue;
    const count = (room.state.p1.connected ? 1 : 0) + (room.state.p2?.connected ? 1 : 0);
    if (count <= 0) continue;
    list.push({
      roomId: room.state.roomId,
      worldName: room.state.worldName,
      hostName: room.state.p1.name,
      hostSpiritId: room.state.p1.spiritId,
      arenaId: room.state.arenaId,
      playerCount: count,
      maxPlayers: 2,
      status: room.state.status === 'in_match' ? 'in_match' : 'waiting',
    });
  }
  return list.sort((a, b) => a.playerCount - b.playerCount);
}

function startDuelSimulation(room: DuelServerRoom): void {
  if (room.tickInterval) clearInterval(room.tickInterval);
  const p1 = room.state.p1;
  const p2 = room.state.p2;
  const hasHumanP2 = Boolean(p2 && p2.connected);

  room.audioQueue = [];
  room.tapQueues = { p1: {}, p2: {} };
  room.moveInputs = {
    p1: { moveX: 0, moveY: 0, block: false },
    p2: { moveX: 0, moveY: 0, block: false },
  };
  room.seq = 0;

  const hooks = {
    onHit: (
      kind: 'light' | 'heavy' | 'launcher' | 'counter' | 'wall',
      spiritId: SpiritId,
      comboStep?: number,
      isAirborne?: boolean,
      airStep?: number,
    ) => {
      room.audioQueue.push({ kind: 'hit', subKind: kind, spiritId, comboStep, isAirborne, airStep });
    },
    onBlock: () => {
      room.audioQueue.push({ kind: 'block' });
    },
    onParry: () => {
      room.audioQueue.push({ kind: 'parry' });
    },
    onSummonCry: (spiritId: SpiritId, isEnemy: boolean, intensity: number) => {
      room.audioQueue.push({ kind: 'summonCry', spiritId, isEnemy, intensity });
    },
    onAirComboCry: (spiritId: SpiritId, airStep: number, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'airComboCry', spiritId, airStep, isEnemy });
    },
    onWallCrash: (spiritId: SpiritId, isStageBreak: boolean, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'wallCrash', spiritId, isStageBreak, isEnemy });
    },
    onSpecialReady: (spiritId: SpiritId, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'specialReady', spiritId, isEnemy });
    },
    onSpecialUnleash: (slot: 1 | 2 | 3, spiritId: SpiritId, isPlayer: boolean) => {
      room.audioQueue.push({ kind: 'specialUnleash', slot, spiritId, isPlayer });
    },
    onRageStart: (spiritId: SpiritId, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'rageStart', spiritId, isEnemy });
    },
    onRageImpact: (spiritId: SpiritId, hitCount: number) => {
      room.audioQueue.push({ kind: 'rageImpact', spiritId, hitCount });
    },
    onTeamComboStart: (leadSpiritId: SpiritId, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'teamComboStart', spiritId: leadSpiritId, isEnemy });
    },
    onFinisherStart: (spiritId: SpiritId, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'finisherStart', spiritId, isEnemy });
    },
    onFinisherImpact: (spiritId: SpiritId, isEnemy: boolean) => {
      room.audioQueue.push({ kind: 'finisherImpact', spiritId, isEnemy });
    },
    onKo: () => {
      room.audioQueue.push({ kind: 'ko' });
    },
    onCallout: (kind: string) => {
      room.audioQueue.push({ kind: 'callout', subKind: kind });
    },
  };

  room.engine = new FighterSimEngine(
    'classic',
    {
      name: p1.name,
      spiritId: p1.spiritId,
      skinId: p1.skinId,
      spiritLevel: p1.spiritLevel,
      useLatestSkill: p1.useLatestSkill,
    },
    p2 ? p2.spiritId : undefined,
    hooks,
    'normal',
    hasHumanP2,
  );
  if (p2) {
    room.engine.state.p2.name = p2.name;
    room.engine.state.p2.skinId = p2.skinId;
    room.engine.state.p2.spiritLevel = p2.spiritLevel;
    room.engine.state.p2.useLatestSkill = p2.useLatestSkill;
  }

  room.state.status = 'in_match';
  room.lastTickMs = Date.now();

  broadcastDuelRoom(room, {
    type: 'duel:started',
    room: room.state,
    snapshot: room.engine.state,
  });

  room.tickInterval = setInterval(() => {
    if (!room.engine) return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.008, (now - room.lastTickMs) / 1000));
    room.lastTickMs = now;

    const p1Cmd: FighterInput = {
      moveX: room.moveInputs.p1.moveX,
      moveY: room.moveInputs.p1.moveY,
      block: room.moveInputs.p1.block,
      ...room.tapQueues.p1,
    };
    room.tapQueues.p1 = {};

    const p2Cmd: FighterInput | undefined = hasHumanP2
      ? {
          moveX: room.moveInputs.p2.moveX,
          moveY: room.moveInputs.p2.moveY,
          block: room.moveInputs.p2.block,
          ...room.tapQueues.p2,
        }
      : undefined;
    room.tapQueues.p2 = {};

    room.engine.step(dt, p1Cmd, p2Cmd);
    const events = room.audioQueue.length > 0 ? room.audioQueue.splice(0, room.audioQueue.length) : [];
    room.seq += 1;

    broadcastDuelRoom(room, {
      type: 'duel:state',
      seq: room.seq,
      snapshot: room.engine.state,
      events,
    });

    if (room.engine.state.phase === 'match_over') {
      room.state.status = 'finished';
      if (room.tickInterval) {
        clearInterval(room.tickInterval);
        room.tickInterval = null;
      }
    }
  }, 33);
}

function createEmpty10Slots(): LobbySlot[] {
  const spiritRotation: SpiritId[] = ['guruh', 'bayang', 'bara', 'benteng', 'panah'];
  const lanes: LaneId[] = ['top', 'mid', 'mid', 'bot', 'bot'];
  const botNames = [
    'Hang Nadim [BOT]',
    'Putri Santubong [BOT]',
    'Laksamana Jebat [BOT]',
    'Sri Kandi [BOT]',
    'Raja Bersiong [BOT]',
    'Panglima Hitam [BOT]',
    'Dewi Purnama [BOT]',
    'Pendekar Mustar [BOT]',
    'Siti Zubaidah [BOT]',
    'Sultan Alauddin [BOT]',
  ];

  const slots: LobbySlot[] = [];
  for (let i = 0; i < 10; i++) {
    const team: TeamSide = i < 5 ? 'blue' : 'red';
    const roleIdx = i % 5;
    const sp = spiritRotation[roleIdx];
    slots.push({
      slotIndex: i,
      team,
      lane: lanes[roleIdx],
      isBot: true,
      playerId: `bot_${i}`,
      playerName: botNames[i],
      spiritId: sp,
      skinId: SPIRITS[sp].skins[0].id,
      spiritLevel: 1,
      useLatestSkill: false,
      ready: true,
    });
  }
  return slots;
}

function generateRoomCode(hostName: string): string {
  const prefix =
    hostName
      .trim()
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 10)
      .toUpperCase() || 'PEMAIN';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const code = `${prefix}-${rand}`;
  return rooms.has(code) ? generateRoomCode(hostName) : code;
}

function broadcastRoom(room: ServerRoom, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const member of room.members.values()) {
    if (member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(msg);
    }
  }
}

function cleanupRoomIfEmpty(roomId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.members.size === 0) {
    if (room.tickInterval) clearInterval(room.tickInterval);
    rooms.delete(roomId);
  }
}

function startRoomSimulation(room: ServerRoom): void {
  if (room.tickInterval) clearInterval(room.tickInterval);
  room.state.status = 'in_match';
  room.engine = createMobaSimEngine(room.state.mode, room.state.slots);
  room.lastTickMs = Date.now();

  broadcastRoom(room, {
    type: 'match:started',
    room: room.state,
    snapshot: room.engine.state,
  });

  room.tickInterval = setInterval(() => {
    if (!room.engine) return;
    const now = Date.now();
    const dt = (now - room.lastTickMs) / 1000;
    room.lastTickMs = now;
    stepMobaSim(room.engine, dt);

    broadcastRoom(room, {
      type: 'match:snapshot',
      snapshot: room.engine.state,
    });

    if (room.engine.state.status !== 'playing') {
      room.state.status = 'finished';
      if (room.tickInterval) {
        clearInterval(room.tickInterval);
        room.tickInterval = null;
      }
    }
  }, 50);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/duel-rooms', (_req, res) => {
    res.json({ rooms: buildDuelRoomSummaries() });
  });

  app.get('/api/rooms', (_req, res) => {
    const waiting = [];
    for (const room of rooms.values()) {
      if (room.state.status === 'waiting') {
        const humanCount = room.state.slots.filter((s) => !s.isBot).length;
        const hostSlot = room.state.slots.find((s) => s.playerId === room.state.hostId);
        waiting.push({
          roomId: room.state.roomId,
          hostName: hostSlot?.playerName || 'Pemain',
          hostFriendId: hostSlot?.friendId || room.state.roomId,
          mode: room.state.mode,
          humanCount,
          maxPlayers: 10,
        });
      }
    }
    res.json({ rooms: waiting });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentRoomId: string | null = null;
    let currentPlayerId: string | null = null;
    let currentDuelRoomId: string | null = null;
    let currentDuelPlayerId: string | null = null;

    const leaveCurrentDuelRoom = () => {
      if (!currentDuelRoomId || !currentDuelPlayerId) return;
      const room = duelRooms.get(currentDuelRoomId);
      if (room) {
        room.sockets.delete(currentDuelPlayerId);
        if (room.state.p1.playerId === currentDuelPlayerId) {
          if (room.state.p2 && room.state.p2.connected && room.state.status === 'waiting') {
            // Promote P2 to host if host leaves waiting lobby
            const nextHost: DuelRoomPlayer = { ...room.state.p2, role: 'p1' };
            room.state.p1 = nextHost;
            room.state.p2 = null;
            room.state.hostId = nextHost.playerId;
            broadcastDuelRoom(room, { type: 'duel:lobby', room: room.state });
          } else {
            room.state.p1.connected = false;
            if (room.state.status === 'in_match') {
              if (room.tickInterval) {
                clearInterval(room.tickInterval);
                room.tickInterval = null;
              }
              room.state.status = 'finished';
              broadcastDuelRoom(room, { type: 'duel:opponent_left', reason: 'Hos telah keluar dari arena.' });
            }
          }
        } else if (room.state.p2 && room.state.p2.playerId === currentDuelPlayerId) {
          if (room.state.status === 'waiting') {
            room.state.p2 = null;
            broadcastDuelRoom(room, { type: 'duel:lobby', room: room.state });
          } else {
            room.state.p2.connected = false;
            if (room.state.status === 'in_match') {
              if (room.tickInterval) {
                clearInterval(room.tickInterval);
                room.tickInterval = null;
              }
              room.state.status = 'finished';
              broadcastDuelRoom(room, { type: 'duel:opponent_left', reason: 'Lawan telah terputus sambungan.' });
            }
          }
        }
        cleanupDuelRoomIfEmpty(currentDuelRoomId);
      }
      currentDuelRoomId = null;
      currentDuelPlayerId = null;
    };

    const leaveCurrentRoom = () => {
      if (!currentRoomId || !currentPlayerId) return;
      const room = rooms.get(currentRoomId);
      if (room) {
        const member = room.members.get(currentPlayerId);
        if (member) {
          const slot = room.state.slots[member.slotIndex];
          if (slot) {
            slot.isBot = true;
            slot.playerId = `bot_${slot.slotIndex}`;
            slot.friendId = undefined;
            slot.playerName = `Bot #${slot.slotIndex + 1} [BOT]`;
          }
          if (room.engine) {
            const hero = room.engine.state.heroes.find((h) => h.id === currentPlayerId);
            if (hero) {
              hero.isBot = true;
            }
          }
          room.members.delete(currentPlayerId);
          if (room.state.hostId === currentPlayerId && room.members.size > 0) {
            const nextHost = Array.from(room.members.values())[0];
            room.state.hostId = nextHost.playerId;
          }
          broadcastRoom(room, { type: 'lobby:state', room: room.state });
        }
        cleanupRoomIfEmpty(currentRoomId);
      }
      currentRoomId = null;
      currentPlayerId = null;
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));

        if (msg.type === 'lobby:create' || msg.type === 'lobby:quick') {
          leaveCurrentRoom();
          const mode: GameMode =
            msg.mode === 'ranked' || msg.mode === 'training' ? msg.mode : 'classic';
          const playerId = String(msg.playerId || `p_${Date.now()}`);
          const playerName = String(msg.playerName || 'Pemanggil').slice(0, 24);
          const friendId = String(msg.friendId || generateRoomCode(playerName)).slice(0, 32);
          const spiritId: SpiritId = SPIRITS[msg.spiritId as SpiritId] ? msg.spiritId : 'guruh';
          const skinId = String(msg.skinId || SPIRITS[spiritId].skins[0].id);
          const spiritLevel = Math.max(1, Math.min(10, Number(msg.spiritLevel || 1)));
          const useLatestSkill = Boolean(msg.useLatestSkill);

          if (msg.type === 'lobby:quick') {
            for (const room of rooms.values()) {
              if (room.state.status === 'waiting' && room.state.mode === mode) {
                const openSlot = room.state.slots.find((s) => s.isBot);
                if (openSlot) {
                  openSlot.isBot = false;
                  openSlot.playerId = playerId;
                  openSlot.friendId = friendId;
                  openSlot.playerName = playerName;
                  openSlot.spiritId = spiritId;
                  openSlot.skinId = skinId;
                  openSlot.spiritLevel = spiritLevel;
                  openSlot.useLatestSkill = useLatestSkill;
                  openSlot.ready = true;
                  room.members.set(playerId, { ws, playerId, slotIndex: openSlot.slotIndex });
                  currentRoomId = room.state.roomId;
                  currentPlayerId = playerId;
                  ws.send(JSON.stringify({ type: 'lobby:joined', room: room.state, yourSlot: openSlot.slotIndex }));
                  broadcastRoom(room, { type: 'lobby:state', room: room.state });
                  return;
                }
              }
            }
          }

          const roomId = generateRoomCode(playerName);
          const slots = createEmpty10Slots();
          slots[0].isBot = false;
          slots[0].playerId = playerId;
          slots[0].friendId = friendId;
          slots[0].playerName = playerName;
          slots[0].spiritId = spiritId;
          slots[0].skinId = skinId;
          slots[0].spiritLevel = spiritLevel;
          slots[0].useLatestSkill = useLatestSkill;
          slots[0].ready = true;

          const newRoom: ServerRoom = {
            state: {
              roomId,
              mode,
              hostId: playerId,
              status: 'waiting',
              slots,
            },
            members: new Map([[playerId, { ws, playerId, slotIndex: 0 }]]),
            engine: null,
            tickInterval: null,
            lastTickMs: Date.now(),
          };
          rooms.set(roomId, newRoom);
          currentRoomId = roomId;
          currentPlayerId = playerId;
          ws.send(JSON.stringify({ type: 'lobby:joined', room: newRoom.state, yourSlot: 0 }));
          return;
        }

        if (msg.type === 'lobby:join') {
          leaveCurrentRoom();
          const lookupCode = String(msg.roomId || '').trim().toUpperCase();
          let room: ServerRoom | undefined;
          for (const candidate of rooms.values()) {
            if (candidate.state.status !== 'waiting') continue;
            if (candidate.state.roomId.toUpperCase() === lookupCode) {
              room = candidate;
              break;
            }
            const hasFriend = candidate.state.slots.some(
              (s) => !s.isBot && s.friendId && s.friendId.toUpperCase() === lookupCode,
            );
            if (hasFriend) {
              room = candidate;
              break;
            }
          }
          if (!room) {
            ws.send(JSON.stringify({ type: 'lobby:error', message: 'ID Kawan atau Kod Bilik tidak ditemui.' }));
            return;
          }
          const openSlot = room.state.slots.find((s) => s.isBot);
          if (!openSlot) {
            ws.send(JSON.stringify({ type: 'lobby:error', message: 'Bilik telah penuh (10/10 pemain).' }));
            return;
          }
          const playerId = String(msg.playerId || `p_${Date.now()}`);
          const playerName = String(msg.playerName || 'Pemanggil').slice(0, 24);
          const friendId = String(msg.friendId || generateRoomCode(playerName)).slice(0, 32);
          const spiritId: SpiritId = SPIRITS[msg.spiritId as SpiritId] ? msg.spiritId : 'guruh';
          openSlot.isBot = false;
          openSlot.playerId = playerId;
          openSlot.friendId = friendId;
          openSlot.playerName = playerName;
          openSlot.spiritId = spiritId;
          openSlot.skinId = String(msg.skinId || SPIRITS[spiritId].skins[0].id);
          openSlot.spiritLevel = Math.max(1, Math.min(10, Number(msg.spiritLevel || 1)));
          openSlot.useLatestSkill = Boolean(msg.useLatestSkill);
          openSlot.ready = true;

          room.members.set(playerId, { ws, playerId, slotIndex: openSlot.slotIndex });
          currentRoomId = room.state.roomId;
          currentPlayerId = playerId;
          ws.send(JSON.stringify({ type: 'lobby:joined', room: room.state, yourSlot: openSlot.slotIndex }));
          broadcastRoom(room, { type: 'lobby:state', room: room.state });
          return;
        }

        if (msg.type === 'lobby:update_pick' && currentRoomId && currentPlayerId) {
          const room = rooms.get(currentRoomId);
          if (!room || room.state.status !== 'waiting') return;
          const member = room.members.get(currentPlayerId);
          if (!member) return;
          const slot = room.state.slots[member.slotIndex];
          if (!slot) return;
          if (msg.spiritId && SPIRITS[msg.spiritId as SpiritId]) {
            slot.spiritId = msg.spiritId;
          }
          if (msg.skinId) slot.skinId = String(msg.skinId);
          if (typeof msg.spiritLevel === 'number') {
            slot.spiritLevel = Math.max(1, Math.min(10, msg.spiritLevel));
          }
          if (typeof msg.useLatestSkill === 'boolean') {
            slot.useLatestSkill = msg.useLatestSkill;
          }
          broadcastRoom(room, { type: 'lobby:state', room: room.state });
          return;
        }

        if (msg.type === 'lobby:start' && currentRoomId && currentPlayerId) {
          const room = rooms.get(currentRoomId);
          if (!room || room.state.status !== 'waiting') return;
          if (room.state.hostId !== currentPlayerId) return;
          startRoomSimulation(room);
          return;
        }

        if (msg.type === 'match:input' && currentRoomId && currentPlayerId) {
          const room = rooms.get(currentRoomId);
          if (!room || !room.engine || room.state.status !== 'in_match') return;
          const input = msg.input as HeroInputCommand;
          const prev = room.engine.inputs.get(currentPlayerId);
          room.engine.inputs.set(currentPlayerId, {
            moveX: Number(input.moveX || 0),
            moveZ: Number(input.moveZ || 0),
            targetPoint: input.targetPoint || prev?.targetPoint || null,
            basicAttack: Boolean(input.basicAttack || prev?.basicAttack),
            castSkill: input.castSkill || prev?.castSkill || null,
            buyItemId: input.buyItemId || prev?.buyItemId || null,
            recall: Boolean(input.recall || prev?.recall),
          });
          return;
        }

        if (msg.type === 'match:training_action' && currentRoomId && currentPlayerId) {
          const room = rooms.get(currentRoomId);
          if (!room || !room.engine) return;
          applyTrainingAction(room.engine, currentPlayerId, msg.action);
          return;
        }

        if (msg.type === 'duel:list') {
          ws.send(JSON.stringify({ type: 'duel:rooms', rooms: buildDuelRoomSummaries() }));
          return;
        }

        if (msg.type === 'duel:host') {
          leaveCurrentDuelRoom();
          leaveCurrentRoom();
          const playerId = String(msg.playerId || `p_${Date.now()}`);
          const playerName = String(msg.playerName || 'Pemain').slice(0, 22);
          const spiritId: SpiritId = SPIRITS[msg.spiritId as SpiritId] ? msg.spiritId : 'guruh';
          const skinId = String(msg.skinId || SPIRITS[spiritId].skins[0].id);
          const spiritLevel = Math.max(1, Math.min(10, Number(msg.spiritLevel || 1)));
          const useLatestSkill = Boolean(msg.useLatestSkill);
          const worldName = String(msg.worldName || `Arena ${playerName}`).trim().slice(0, 28) || `Arena ${playerName}`;
          const arenaId = sanitizeArena(msg.arenaId);
          const isPublic = msg.isPublic !== false;
          const roomId = generateDuelRoomCode();

          const p1: DuelRoomPlayer = {
            playerId,
            role: 'p1',
            name: playerName,
            spiritId,
            skinId,
            spiritLevel,
            useLatestSkill,
            ready: true,
            connected: true,
          };

          const room: DuelServerRoom = {
            state: {
              roomId,
              worldName,
              arenaId,
              isPublic,
              hostId: playerId,
              status: 'waiting',
              p1,
              p2: null,
              createdAtMs: Date.now(),
            },
            sockets: new Map([[playerId, ws]]),
            engine: null,
            tickInterval: null,
            lastTickMs: Date.now(),
            seq: 0,
            moveInputs: {
              p1: { moveX: 0, moveY: 0, block: false },
              p2: { moveX: 0, moveY: 0, block: false },
            },
            tapQueues: { p1: {}, p2: {} },
            audioQueue: [],
          };
          duelRooms.set(roomId, room);
          currentDuelRoomId = roomId;
          currentDuelPlayerId = playerId;
          ws.send(JSON.stringify({ type: 'duel:joined', room: room.state, role: 'p1', playerId }));
          return;
        }

        if (msg.type === 'duel:join') {
          leaveCurrentDuelRoom();
          leaveCurrentRoom();
          const code = normalizeWorldCode(String(msg.roomId || ''));
          if (!code) {
            ws.send(JSON.stringify({ type: 'duel:error', message: 'Sila masukkan Kod Dunia atau Alamat Server.' }));
            return;
          }
          const room = duelRooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'duel:error', message: `Dunia "${code}" tidak ditemui atau telah ditutup.` }));
            return;
          }
          if (room.state.status !== 'waiting') {
            ws.send(JSON.stringify({ type: 'duel:error', message: 'Perlawanan di dunia ini sudah bermula.' }));
            return;
          }
          if (room.state.p2 && room.state.p2.connected) {
            ws.send(JSON.stringify({ type: 'duel:error', message: 'Dunia ini sudah penuh (2/2 pemain).' }));
            return;
          }

          const playerId = String(msg.playerId || `p_${Date.now()}`);
          const playerName = String(msg.playerName || 'Pencabar').slice(0, 22);
          const spiritId: SpiritId = SPIRITS[msg.spiritId as SpiritId] ? msg.spiritId : 'bayang';
          const skinId = String(msg.skinId || SPIRITS[spiritId].skins[0].id);
          const spiritLevel = Math.max(1, Math.min(10, Number(msg.spiritLevel || 1)));
          const useLatestSkill = Boolean(msg.useLatestSkill);

          room.state.p2 = {
            playerId,
            role: 'p2',
            name: playerName,
            spiritId,
            skinId,
            spiritLevel,
            useLatestSkill,
            ready: true,
            connected: true,
          };
          room.sockets.set(playerId, ws);
          currentDuelRoomId = room.state.roomId;
          currentDuelPlayerId = playerId;

          ws.send(JSON.stringify({ type: 'duel:joined', room: room.state, role: 'p2', playerId }));
          broadcastDuelRoom(room, { type: 'duel:lobby', room: room.state });
          return;
        }

        if (msg.type === 'duel:update' && currentDuelRoomId && currentDuelPlayerId) {
          const room = duelRooms.get(currentDuelRoomId);
          if (!room || room.state.status !== 'waiting') return;
          const target =
            room.state.p1.playerId === currentDuelPlayerId
              ? room.state.p1
              : room.state.p2?.playerId === currentDuelPlayerId
                ? room.state.p2
                : null;
          if (!target) return;

          if (msg.spiritId && SPIRITS[msg.spiritId as SpiritId]) {
            target.spiritId = msg.spiritId;
          }
          if (msg.skinId) target.skinId = String(msg.skinId);
          if (typeof msg.spiritLevel === 'number') {
            target.spiritLevel = Math.max(1, Math.min(10, msg.spiritLevel));
          }
          if (typeof msg.useLatestSkill === 'boolean') {
            target.useLatestSkill = msg.useLatestSkill;
          }
          if (typeof msg.ready === 'boolean') {
            target.ready = msg.ready;
          }
          if (currentDuelPlayerId === room.state.hostId && msg.arenaId) {
            room.state.arenaId = sanitizeArena(msg.arenaId);
          }
          broadcastDuelRoom(room, { type: 'duel:lobby', room: room.state });
          return;
        }

        if (msg.type === 'duel:start' && currentDuelRoomId && currentDuelPlayerId) {
          const room = duelRooms.get(currentDuelRoomId);
          if (!room || room.state.status !== 'waiting') return;
          if (room.state.hostId !== currentDuelPlayerId) return;
          startDuelSimulation(room);
          return;
        }

        if (msg.type === 'duel:rematch' && currentDuelRoomId && currentDuelPlayerId) {
          const room = duelRooms.get(currentDuelRoomId);
          if (!room) return;
          if (room.state.hostId !== currentDuelPlayerId && room.state.p1.connected) return;
          if (room.state.status === 'finished') {
            startDuelSimulation(room);
          }
          return;
        }

        if (msg.type === 'duel:input' && currentDuelRoomId && currentDuelPlayerId) {
          const room = duelRooms.get(currentDuelRoomId);
          if (!room || !room.engine || room.state.status !== 'in_match') return;
          const role =
            room.state.p1.playerId === currentDuelPlayerId
              ? 'p1'
              : room.state.p2?.playerId === currentDuelPlayerId
                ? 'p2'
                : null;
          if (!role) return;
          const input = (msg.input || {}) as Partial<FighterInput>;
          room.moveInputs[role] = {
            moveX: Math.max(-1, Math.min(1, Number(input.moveX || 0))),
            moveY: Math.max(-1, Math.min(1, Number(input.moveY || 0))),
            block: Boolean(input.block),
          };
          const q = room.tapQueues[role];
          if (input.punch) q.punch = true;
          if (input.kick) q.kick = true;
          if (input.airCombo) q.airCombo = true;
          if (input.special1) q.special1 = true;
          if (input.special2) q.special2 = true;
          if (input.rageArt) q.rageArt = true;
          if (input.teamCombo) q.teamCombo = true;
          if (input.dash) q.dash = input.dash;
          return;
        }

        if (msg.type === 'duel:leave') {
          leaveCurrentDuelRoom();
          return;
        }

        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: msg.ts }));
          return;
        }

        if (msg.type === 'lobby:leave') {
          leaveCurrentRoom();
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      leaveCurrentDuelRoom();
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Spirit Fighter server running on port ${PORT}`);
  });
}

startServer();
