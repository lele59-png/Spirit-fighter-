import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { SPIRITS } from './src/data/spirits.ts';
import {
  applyTrainingAction,
  createMobaSimEngine,
  HeroInputCommand,
  MobaSimEngine,
  stepMobaSim,
} from './src/game/mobaSim.ts';
import { GameMode, LaneId, LobbySlot, OnlineRoomState, SpiritId, TeamSide } from './src/types/game.ts';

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

const rooms = new Map<string, ServerRoom>();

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
