import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ARENA_STAGES, ARENA_STAGE_MAP } from '../data/arenaConfig.ts';
import { getSpiritGradeInfo, SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { FightSnapshot } from '../types/fighter.ts';
import {
  ArenaStageId,
  DuelRoomState,
  DuelRoomSummary,
  PlayerProgression,
  SpiritId,
} from '../types/game.ts';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';

type LobbyTab = 'worlds' | 'direct' | 'host';

interface SavedServerEntry {
  roomId: string;
  worldName: string;
  lastSeenMs: number;
}

const SAVED_SERVERS_KEY = 'spirit_fighter_recent_servers_v1';

function loadSavedServers(): SavedServerEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_SERVERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveServerEntry(entry: SavedServerEntry): SavedServerEntry[] {
  const prev = loadSavedServers().filter((e) => e.roomId !== entry.roomId);
  const next = [entry, ...prev].slice(0, 6);
  try {
    localStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

function removeServerEntry(roomId: string): SavedServerEntry[] {
  const next = loadSavedServers().filter((e) => e.roomId !== roomId);
  try {
    localStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export interface OnlineDuelMatchHandoff {
  ws: WebSocket;
  room: DuelRoomState;
  role: 'p1' | 'p2';
  playerId: string;
  initialSnapshot: FightSnapshot;
}

interface OnlineLobbyModalProps {
  profile: PlayerProgression;
  defaultArenaId: ArenaStageId;
  onClose: () => void;
  onMatchStarted: (handoff: OnlineDuelMatchHandoff) => void;
  onSwitchToLocal2P: () => void;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  profile,
  defaultArenaId,
  onClose,
  onMatchStarted,
  onSwitchToLocal2P,
}) => {
  const [tab, setTab] = useState<LobbyTab>('worlds');
  const [wsConnected, setWsConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [room, setRoom] = useState<DuelRoomState | null>(null);
  const [myRole, setMyRole] = useState<'p1' | 'p2'>('p1');

  const [openRooms, setOpenRooms] = useState<DuelRoomSummary[]>([]);
  const [savedServers, setSavedServers] = useState<SavedServerEntry[]>(() => loadSavedServers());
  const [refreshing, setRefreshing] = useState(false);
  const [directAddress, setDirectAddress] = useState('');
  const [worldName, setWorldName] = useState(`Arena ${profile.displayName || 'Pendekar'}`.slice(0, 26));
  const [hostArena, setHostArena] = useState<ArenaStageId>(defaultArenaId);
  const [isPublic, setIsPublic] = useState(true);
  const [pickedSpirit, setPickedSpirit] = useState<SpiritId>(profile.selectedSpiritId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const localIdRef = useRef(`duel_${profile.uid}_${Math.floor(Math.random() * 100000)}`);
  const roleRef = useRef<'p1' | 'p2'>('p1');
  const handoffRef = useRef(false);

  const refreshOpenRooms = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/duel-rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms?: DuelRoomSummary[] };
        setOpenRooms(data.rooms || []);
      }
    } catch {
      // Ignore fetch errors
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Real WebSocket connection with automatic reconnect handling
  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: number | null = null;
    let pingInterval: number | null = null;
    let pollInterval: number | null = null;

    const connect = () => {
      if (closedByUser) return;
      setConnecting(true);
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setConnecting(false);
        setErrorMsg(null);
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        ws.send(JSON.stringify({ type: 'duel:list' }));
        if (pingInterval) clearInterval(pingInterval);
        pingInterval = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          }
        }, 2200);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'pong' && typeof msg.ts === 'number') {
            setPingMs(Math.max(1, Date.now() - msg.ts));
          } else if (msg.type === 'duel:rooms') {
            setOpenRooms((msg.rooms as DuelRoomSummary[]) || []);
          } else if (msg.type === 'duel:joined') {
            const joined = msg.room as DuelRoomState;
            const role: 'p1' | 'p2' = msg.role === 'p2' ? 'p2' : 'p1';
            roleRef.current = role;
            setMyRole(role);
            setRoom(joined);
            setErrorMsg(null);
            setSavedServers(
              saveServerEntry({
                roomId: joined.roomId,
                worldName: joined.worldName,
                lastSeenMs: Date.now(),
              }),
            );
          } else if (msg.type === 'duel:lobby') {
            setRoom(msg.room as DuelRoomState);
          } else if (msg.type === 'duel:error') {
            setErrorMsg(String(msg.message || 'Gagal menyambung ke dunia.'));
          } else if (msg.type === 'duel:started') {
            handoffRef.current = true;
            onMatchStarted({
              ws,
              room: msg.room as DuelRoomState,
              role: roleRef.current,
              playerId: localIdRef.current,
              initialSnapshot: msg.snapshot as FightSnapshot,
            });
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        if (handoffRef.current) return;
        setWsConnected(false);
        setPingMs(null);
        setConnecting(false);
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    refreshOpenRooms();
    connect();
    pollInterval = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN && !handoffRef.current) {
        wsRef.current.send(JSON.stringify({ type: 'duel:list' }));
      }
    }, 3500);

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingInterval) clearInterval(pingInterval);
      if (pollInterval) clearInterval(pollInterval);
      if (!handoffRef.current && wsRef.current) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'duel:leave' }));
          wsRef.current.close();
        } catch {
          // Ignore close errors
        }
      }
    };
  }, [onMatchStarted, refreshOpenRooms]);

  const sendHostWorld = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const sp = SPIRITS[pickedSpirit];
    setErrorMsg(null);
    ws.send(
      JSON.stringify({
        type: 'duel:host',
        playerId: localIdRef.current,
        playerName: profile.displayName || 'Hos',
        spiritId: pickedSpirit,
        skinId: profile.equippedSkins[pickedSpirit] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[pickedSpirit] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[pickedSpirit]),
        worldName: worldName.trim() || `Arena ${profile.displayName}`,
        arenaId: hostArena,
        isPublic,
      }),
    );
  };

  const sendJoinWorld = (rawCode: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const code = rawCode.trim();
    if (!code) {
      setErrorMsg('Sila masukkan Kod Dunia atau Alamat Server (cth: SF-4821).');
      return;
    }
    const sp = SPIRITS[pickedSpirit];
    setErrorMsg(null);
    ws.send(
      JSON.stringify({
        type: 'duel:join',
        roomId: code,
        playerId: localIdRef.current,
        playerName: profile.displayName || 'Pencabar',
        spiritId: pickedSpirit,
        skinId: profile.equippedSkins[pickedSpirit] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[pickedSpirit] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[pickedSpirit]),
      }),
    );
  };

  const handleSelectSpirit = (id: SpiritId) => {
    setPickedSpirit(id);
    const ws = wsRef.current;
    if (room && ws && ws.readyState === WebSocket.OPEN) {
      const sp = SPIRITS[id];
      ws.send(
        JSON.stringify({
          type: 'duel:update',
          spiritId: id,
          skinId: profile.equippedSkins[id] || sp.skins[0].id,
          spiritLevel: profile.spiritLevels[id] || 1,
          useLatestSkill: Boolean(profile.equippedAltSkills[id]),
        }),
      );
    }
  };

  const handleChangeArenaInRoom = (arenaId: ArenaStageId) => {
    setHostArena(arenaId);
    const ws = wsRef.current;
    if (room && myRole === 'p1' && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'duel:update', arenaId }));
    }
  };

  const handleLeaveRoom = () => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'duel:leave' }));
    }
    setRoom(null);
    setErrorMsg(null);
    refreshOpenRooms();
  };

  const isHost = room?.hostId === localIdRef.current;
  const inviteAddress = room ? `${window.location.host}/${room.roomId}` : '';

  const renderPingSignal = (ms: number | null) => {
    const bars = ms === null ? 0 : ms < 70 ? 4 : ms < 140 ? 3 : ms < 240 ? 2 : 1;
    return (
      <div className="flex items-end gap-0.5 h-3.5" title={ms !== null ? `${ms} ms` : 'Terputus'}>
        {[1, 2, 3, 4].map((b) => (
          <span
            key={b}
            style={{ height: `${b * 25}%` }}
            className={`w-1 rounded-sm ${
              b <= bars
                ? bars >= 3
                  ? 'bg-emerald-400'
                  : bars === 2
                    ? 'bg-amber-400'
                    : 'bg-red-500'
                : 'bg-zinc-700'
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-2 sm:p-4">
      <div className="crimson-panel relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-red-700/70 shadow-2xl">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-2.5 top-2.5 z-30 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white hover:bg-red-500 active:scale-95 transition cursor-pointer"
        >
          <X className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.8]" />
        </button>

        {/* Classic Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/90 bg-[#0b0508] px-4 py-2.5 pr-12 sm:px-5 sm:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-amber-500/70 bg-amber-950/60 text-amber-300">
              <Server className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-wide text-white truncate">
                Multiplayer Online · Direct Connect
              </h2>
              <p className="text-[10px] sm:text-xs text-zinc-400 truncate">
                Pilih dunia terbuka, sambung terus guna Kod Dunia, atau buka dunia anda sendiri
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded border border-zinc-800 bg-black/75 px-2.5 py-1 text-[11px] font-mono-num">
              {wsConnected ? (
                <>
                  {renderPingSignal(pingMs)}
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="font-bold text-emerald-300">{pingMs ?? '...'} ms</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-red-400" />
                  <span className="font-bold text-red-300">
                    {connecting ? 'Menyambung...' : 'Terputus'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {errorMsg && (
            <div className="rounded-lg border border-red-500/60 bg-red-950/50 px-3 py-2 text-xs font-semibold text-red-200">
              {errorMsg}
            </div>
          )}

          {!room ? (
            <>
              {/* Classic 3-Tab Server Browser Switcher + 2P Local Shortcut */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid grid-cols-3 gap-1.5 flex-1 min-w-[260px]">
                  {(
                    [
                      { id: 'worlds' as LobbyTab, label: 'Senarai Dunia', icon: Globe },
                      { id: 'direct' as LobbyTab, label: 'Sambung Terus', icon: Link2 },
                      { id: 'host' as LobbyTab, label: 'Buka Dunia', icon: Plus },
                    ]
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setErrorMsg(null);
                          if (item.id === 'worlds') refreshOpenRooms();
                        }}
                        className={`flex items-center justify-center gap-1.5 -skew-x-[8deg] border px-2.5 py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-gradient-to-b from-red-700 to-red-900 text-white shadow'
                            : 'border-zinc-800 bg-black/75 text-zinc-300 hover:border-red-700'
                        }`}
                      >
                        <Icon className="skew-x-[8deg] h-3.5 w-3.5 shrink-0" />
                        <span className="skew-x-[8deg] truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onSwitchToLocal2P}
                  className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900/90 px-3 py-2 text-[11px] font-bold text-amber-200 hover:border-amber-400 cursor-pointer whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>2P Peranti Sama</span>
                </button>
              </div>

              {/* Compact Spirit Selector Strip */}
              <div className="flex items-center gap-2 rounded-lg border border-red-950/90 bg-[#0d070a] px-2.5 py-1.5">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Roh Anda:
                </span>
                <div className="flex flex-1 items-center gap-1.5 overflow-x-auto">
                  {SPIRIT_LIST.map((sp) => {
                    const active = pickedSpirit === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => handleSelectSpirit(sp.id)}
                        className={`flex shrink-0 items-center gap-1.5 rounded border px-1.5 py-0.5 transition cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                            : 'border-zinc-800 bg-black/60 text-zinc-400 hover:border-red-700 hover:text-white'
                        }`}
                      >
                        <SpiritFacePortrait spiritId={sp.id} level={profile.spiritLevels[sp.id] || 1} compact className="h-6 w-6 rounded" />
                        <span className="text-[10px] font-bold">{sp.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB 1: Live Open Worlds / LAN Discovery List */}
              {tab === 'worlds' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="rounded-lg border border-zinc-800 bg-[#090608] p-3 md:col-span-8 flex flex-col">
                    <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Dunia Terbuka Dalam Talian ({openRooms.length})
                      </span>
                      <button
                        type="button"
                        onClick={refreshOpenRooms}
                        className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-200 hover:border-amber-400 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>Segar</span>
                      </button>
                    </div>

                    <div className="mt-2 space-y-2 flex-1 min-h-[150px]">
                      {openRooms.length === 0 ? (
                        <div className="flex h-full min-h-[140px] flex-col items-center justify-center rounded border border-dashed border-zinc-800 bg-black/40 p-4 text-center">
                          <Server className="h-7 w-7 text-zinc-600 mb-1.5" />
                          <p className="text-xs font-semibold text-zinc-300">
                            Tiada dunia terbuka buat masa ini
                          </p>
                          <p className="mt-0.5 text-[10px] text-zinc-500">
                            Tekan &quot;Buka Dunia&quot; untuk jadi hos dan beri kod kepada rakan!
                          </p>
                          <button
                            type="button"
                            onClick={() => setTab('host')}
                            className="mt-2.5 flex items-center gap-1.5 rounded bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Buka Dunia Baru</span>
                          </button>
                        </div>
                      ) : (
                        openRooms.map((r) => {
                          const full = r.playerCount >= r.maxPlayers || r.status !== 'waiting';
                          return (
                            <div
                              key={r.roomId}
                              className="flex items-center justify-between gap-2 rounded border border-zinc-700/80 bg-[#120b0f] px-3 py-2 hover:border-amber-500/70 transition"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <SpiritFacePortrait
                                  spiritId={r.hostSpiritId}
                                  level={1}
                                  compact
                                  className="h-9 w-9 shrink-0 rounded border border-red-900/70"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate font-display text-sm font-bold text-white">
                                      {r.worldName}
                                    </span>
                                    <span className="shrink-0 rounded bg-black/80 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300 border border-amber-500/40">
                                      {r.roomId}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-zinc-400 truncate">
                                    Hos: {r.hostName} · {ARENA_STAGE_MAP[r.arenaId].shortName} ·{' '}
                                    {r.status === 'in_match' ? 'Sedang Berlawan' : 'Menunggu'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <div className="flex flex-col items-end">
                                  <span className="font-mono-num text-xs font-bold text-zinc-200">
                                    {r.playerCount}/{r.maxPlayers}
                                  </span>
                                  {renderPingSignal(pingMs)}
                                </div>
                                <button
                                  type="button"
                                  disabled={!wsConnected || full}
                                  onClick={() => sendJoinWorld(r.roomId)}
                                  className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                                >
                                  {full ? 'Penuh' : 'Sertai'}
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Classic Saved / Recent Servers */}
                  <div className="rounded-lg border border-zinc-800 bg-[#090608] p-3 md:col-span-4">
                    <div className="border-b border-zinc-800/80 pb-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                      Dunia Terkini
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {savedServers.length === 0 ? (
                        <div className="py-6 text-center text-[10px] text-zinc-500">
                          Sejarah sambungan anda akan disimpan di sini untuk sambung semula cepat.
                        </div>
                      ) : (
                        savedServers.map((s) => (
                          <div
                            key={s.roomId}
                            className="flex items-center justify-between gap-1.5 rounded border border-zinc-800 bg-black/70 px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => sendJoinWorld(s.roomId)}
                              className="min-w-0 flex-1 text-left cursor-pointer group"
                            >
                              <div className="truncate text-[11px] font-bold text-zinc-100 group-hover:text-amber-300">
                                {s.worldName}
                              </div>
                              <div className="font-mono-num text-[10px] text-amber-400">
                                {s.roomId}
                              </div>
                            </button>
                            <button
                              type="button"
                              title="Buang"
                              onClick={() => setSavedServers(removeServerEntry(s.roomId))}
                              className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Classic Direct Connect (Minecraft Style Address/Code Input) */}
              {tab === 'direct' && (
                <div className="mx-auto max-w-xl rounded-lg border border-zinc-700/80 bg-[#090608] p-4 sm:p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold uppercase tracking-wide text-amber-300">
                      Sambung Terus ke Dunia Rakan
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Masukkan Kod Dunia (contoh: <span className="font-mono-num text-zinc-200">SF-4821</span> atau nombor{' '}
                      <span className="font-mono-num text-zinc-200">4821</span>) atau alamat pautan bilik hos.
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Alamat Server / Kod Dunia
                    </label>
                    <input
                      type="text"
                      value={directAddress}
                      onChange={(e) => setDirectAddress(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && directAddress.trim()) {
                          sendJoinWorld(directAddress);
                        }
                      }}
                      placeholder="Contoh: SF-4821"
                      className="w-full rounded border-2 border-zinc-700 bg-black px-3.5 py-2.5 font-mono-num text-base font-bold tracking-wider text-white placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTab('worlds')}
                      className="rounded border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={!wsConnected || !directAddress.trim()}
                      onClick={() => sendJoinWorld(directAddress)}
                      className="flex items-center gap-2 rounded bg-emerald-600 px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                    >
                      <Link2 className="h-4 w-4" />
                      <span>Sambung ke Server</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: Host / Open to LAN (Create World) */}
              {tab === 'host' && (
                <div className="mx-auto max-w-xl rounded-lg border border-zinc-700/80 bg-[#090608] p-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                        Nama Dunia / Server
                      </label>
                      <input
                        type="text"
                        maxLength={28}
                        value={worldName}
                        onChange={(e) => setWorldName(e.target.value)}
                        placeholder="Arena Pendekar"
                        className="w-full rounded border border-zinc-700 bg-black px-3 py-2 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                        Gelanggang Arena
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {ARENA_STAGES.map((stage) => {
                          const active = hostArena === stage.id;
                          return (
                            <button
                              key={stage.id}
                              type="button"
                              onClick={() => setHostArena(stage.id)}
                              className={`rounded border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                active
                                  ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                                  : 'border-zinc-800 bg-black/70 text-zinc-400 hover:border-red-700'
                              }`}
                            >
                              {stage.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsPublic((v) => !v)}
                      className={`sm:col-span-2 flex items-center justify-between rounded border px-3 py-2 text-left transition cursor-pointer ${
                        isPublic
                          ? 'border-emerald-500/70 bg-emerald-950/35 text-emerald-200'
                          : 'border-zinc-700 bg-zinc-900/70 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isPublic ? <Globe className="h-4 w-4 text-emerald-400" /> : <Lock className="h-4 w-4 text-zinc-400" />}
                        <div>
                          <div className="text-xs font-bold">
                            {isPublic ? 'Buka di Senarai Dunia (Awam / LAN)' : 'Dunia Peribadi (Kod Sahaja)'}
                          </div>
                          <div className="text-[10px] opacity-80">
                            {isPublic
                              ? 'Rakan boleh nampak dan tekan Sertai terus dari senarai'
                              : 'Hanya rakan yang ada Kod Dunia boleh menyertai'}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-[10px] font-bold uppercase">
                        {isPublic ? 'HIDUP' : 'TERTUTUP'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      disabled={!wsConnected}
                      onClick={sendHostWorld}
                      className="flex items-center gap-2 rounded bg-red-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Cipta &amp; Buka Dunia</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* WAITING ROOM (INSIDE HOSTED / JOINED WORLD) */
            <div className="space-y-3">
              {/* World Address & Invite Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/60 bg-[#12090d] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-base sm:text-lg font-bold text-white truncate">
                      {room.worldName}
                    </span>
                    <span className="rounded bg-black px-2 py-0.5 font-mono-num text-sm font-bold text-amber-300 border border-amber-400/60">
                      {room.roomId}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate">
                    Alamat Sambung Terus: <span className="font-mono-num text-zinc-200">{inviteAddress}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(room.roomId).catch(() => {});
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="flex items-center gap-1 rounded border border-amber-500/60 bg-amber-950/60 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/70 cursor-pointer"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode ? 'Disalin!' : 'Salin Kod'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteAddress).catch(() => {});
                      setCopiedAddr(true);
                      window.setTimeout(() => setCopiedAddr(false), 1500);
                    }}
                    className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-amber-400 cursor-pointer"
                  >
                    {copiedAddr ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                    <span>{copiedAddr ? 'Disalin!' : 'Salin Alamat'}</span>
                  </button>
                </div>
              </div>

              {/* P1 vs P2 Slot Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['p1', 'p2'] as const).map((slotKey) => {
                  const player = slotKey === 'p1' ? room.p1 : room.p2;
                  const sp = player ? SPIRITS[player.spiritId] : null;
                  const isMe = player?.playerId === localIdRef.current;
                  return (
                    <div
                      key={slotKey}
                      className={`rounded-lg border p-3 ${
                        player
                          ? isMe
                            ? 'border-amber-400 bg-[#170c10]'
                            : 'border-red-800/80 bg-[#10080b]'
                          : 'border-dashed border-zinc-700 bg-black/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider mb-2">
                        <span className={slotKey === 'p1' ? 'text-amber-300' : 'text-sky-300'}>
                          {slotKey === 'p1' ? 'Pemain 1 (Hos)' : 'Pemain 2 (Pencabar)'}
                        </span>
                        {isMe && <span className="text-emerald-400">ANDA</span>}
                      </div>

                      {player && sp ? (
                        <div className="flex items-center gap-3">
                          <SpiritFacePortrait
                            spiritId={player.spiritId}
                            level={player.spiritLevel}
                            compact
                            showBadge
                            className="h-14 w-14 shrink-0 rounded-lg border border-amber-400/70"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-display text-base font-bold text-white">
                              {player.name}
                            </div>
                            <div className="text-xs text-zinc-300 truncate">
                              {sp.name} ·{' '}
                              <span className={`font-bold ${getSpiritGradeInfo(player.spiritLevel).textClass}`}>
                                {getSpiritGradeInfo(player.spiritLevel).grade}
                              </span>{' '}
                              Lv.{player.spiritLevel}
                            </div>
                            <div className="mt-1 text-[10px] font-bold text-emerald-400">
                              ● Bersambung &amp; Sedia
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-14 flex-col items-center justify-center text-center">
                          <span className="text-xs font-semibold text-zinc-400">
                            Menunggu rakan menyertai...
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Kongsi kod <strong className="font-mono-num text-amber-300">{room.roomId}</strong> atau tekan Mula lawan Bot
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Switch Spirit & Arena inside waiting room */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-black/70 px-3 py-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <span className="text-[10px] font-bold uppercase text-zinc-400 shrink-0 mr-1">
                    Tukar Roh:
                  </span>
                  {SPIRIT_LIST.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => handleSelectSpirit(sp.id)}
                      className={`shrink-0 rounded border p-0.5 cursor-pointer ${
                        pickedSpirit === sp.id
                          ? 'border-amber-400 bg-amber-950/60'
                          : 'border-zinc-800 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <SpiritFacePortrait spiritId={sp.id} level={profile.spiritLevels[sp.id] || 1} compact className="h-8 w-8 rounded" />
                    </button>
                  ))}
                </div>

                {isHost ? (
                  <div className="flex items-center gap-1">
                    {ARENA_STAGES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleChangeArenaInRoom(st.id)}
                        className={`rounded border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          room.arenaId === st.id
                            ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                            : 'border-zinc-800 text-zinc-400 hover:border-red-700'
                        }`}
                      >
                        {st.shortName}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-zinc-300">
                    Arena: {ARENA_STAGE_MAP[room.arenaId].shortName}
                  </span>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="rounded border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-200 hover:border-red-500 cursor-pointer"
                >
                  Keluar Dunia
                </button>

                {isHost ? (
                  <button
                    type="button"
                    onClick={() => wsRef.current?.send(JSON.stringify({ type: 'duel:start' }))}
                    className="flex items-center gap-2 rounded bg-emerald-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 shadow-lg cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{room.p2 ? 'Mula Perlawanan 1v1!' : 'Mula Sekarang (Bot)'}</span>
                  </button>
                ) : (
                  <div className="text-xs font-semibold text-amber-300">
                    Menunggu hos memulakan perlawanan...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
