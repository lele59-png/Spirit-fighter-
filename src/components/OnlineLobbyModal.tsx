import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, Copy, Play, Plus, RefreshCw, Users, Wifi, X } from 'lucide-react';
import { getSpiritGradeInfo, SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { UITranslations } from '../i18n/translations.ts';
import {
  GameMode,
  OnlineRoomState,
  PlayerProgression,
  SpiritId,
  WorldMatchSnapshot,
} from '../types/game.ts';

interface OpenRoomSummary {
  roomId: string;
  hostName?: string;
  hostFriendId?: string;
  mode: GameMode;
  humanCount: number;
  maxPlayers: number;
}

interface OnlineLobbyModalProps {
  profile: PlayerProgression;
  mode: GameMode;
  t: UITranslations;
  onClose: () => void;
  onMatchStarted: (
    ws: WebSocket,
    room: OnlineRoomState,
    initialSnapshot: WorldMatchSnapshot,
    playerId: string,
  ) => void;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  profile,
  mode,
  t,
  onClose,
  onMatchStarted,
}) => {
  const [wsConnected, setWsConnected] = useState(false);
  const [pingMs, setPingMs] = useState(50);
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pickedSpirit, setPickedSpirit] = useState<SpiritId>(profile.selectedSpiritId);
  const [copiedId, setCopiedId] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const localIdRef = useRef(`p_${profile.uid}_${Math.floor(Math.random() * 10000)}`);
  const handoffToMatchRef = useRef(false);

  const refreshOpenRooms = async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: OpenRoomSummary[] };
        setOpenRooms(data.rooms || []);
      }
    } catch {
      // Ignore fetch errors
    }
  };

  useEffect(() => {
    refreshOpenRooms();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    let pingInterval: number | null = null;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      pingInterval = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        }
      }, 2000);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'pong' && typeof msg.ts === 'number') {
          setPingMs(Math.max(1, Date.now() - msg.ts));
        } else if (msg.type === 'lobby:joined' || msg.type === 'lobby:state') {
          setRoom(msg.room as OnlineRoomState);
          setErrorMsg(null);
        } else if (msg.type === 'lobby:error') {
          setErrorMsg(String(msg.message || 'Ralat bilik.'));
        } else if (msg.type === 'match:started') {
          handoffToMatchRef.current = true;
          onMatchStarted(
            ws,
            msg.room as OnlineRoomState,
            msg.snapshot as WorldMatchSnapshot,
            localIdRef.current,
          );
        }
      } catch {
        // Ignore parse errors
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      setPingMs(50);
    };

    return () => {
      if (pingInterval) clearInterval(pingInterval);
      if (!handoffToMatchRef.current) {
        try {
          ws.send(JSON.stringify({ type: 'lobby:leave' }));
          ws.close();
        } catch {
          // Ignore close errors
        }
      }
    };
  }, [onMatchStarted]);

  const sendPickPayload = (type: string, extra: Record<string, unknown> = {}) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const sp = SPIRITS[pickedSpirit];
    ws.send(
      JSON.stringify({
        type,
        mode,
        playerId: localIdRef.current,
        playerName: profile.displayName,
        friendId: profile.friendId,
        spiritId: pickedSpirit,
        skinId: profile.equippedSkins[pickedSpirit] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[pickedSpirit] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[pickedSpirit]),
        ...extra,
      }),
    );
  };

  const handleChangeSpiritInRoom = (id: SpiritId) => {
    setPickedSpirit(id);
    if (!room || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const sp = SPIRITS[id];
    wsRef.current.send(
      JSON.stringify({
        type: 'lobby:update_pick',
        spiritId: id,
        skinId: profile.equippedSkins[id] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[id] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[id]),
      }),
    );
  };

  const isHost = room?.hostId === localIdRef.current;

  return (
    <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-black/85">
      <div className="crimson-panel relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.back}
          title="Keluar"
          className="absolute right-2.5 top-2.5 z-30 flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/80 px-4 py-3 pr-14 sm:px-6">
          <div>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white">{t.lobbyTitle}</h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-zinc-400">
              {mode.toUpperCase()} 5v5 · {t.botBackfillHint}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold font-mono-num text-emerald-400">
            <Wifi className="h-4 w-4" />
            <span>{wsConnected ? `${pingMs} ms` : '50 ms'}</span>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          {errorMsg && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-sm text-red-300">
              {errorMsg}
            </div>
          )}

          {!room ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-6">
                <div className="rounded-xl border border-red-950/90 bg-[#0d0709] p-4">
                  <div className="text-sm font-semibold text-zinc-200">
                    Pilih Roh Penjaga Anda
                  </div>
                  <div className="mt-3 grid grid-cols-5 gap-2">
                    {SPIRIT_LIST.map((sp) => (
                      <button
                        key={sp.id}
                        onClick={() => setPickedSpirit(sp.id)}
                        className={`overflow-hidden rounded-lg border p-1 transition-all cursor-pointer ${
                          pickedSpirit === sp.id
                            ? 'border-red-500 bg-red-950/55'
                            : 'border-zinc-800 bg-black hover:border-red-800'
                        }`}
                      >
                        <img
                          src={sp.portraitUrl}
                          alt={sp.name}
                          referrerPolicy="no-referrer"
                          className="aspect-square w-full rounded object-cover"
                        />
                        <div className="mt-1 truncate text-center text-[11px] font-semibold text-zinc-200">
                          {sp.name}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    disabled={!wsConnected}
                    onClick={() => sendPickPayload('lobby:quick')}
                    className="flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Users className="h-4 w-4" />
                    <span>{t.quickMatch}</span>
                  </button>
                  <button
                    disabled={!wsConnected}
                    onClick={() => sendPickPayload('lobby:create')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-red-700/70 bg-red-950/45 px-4 py-3 text-sm font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.createRoom}</span>
                  </button>
                </div>

                <div className="rounded-xl border border-red-900/60 bg-red-950/20 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-red-400">{t.yourPlayerId}</div>
                      <div className="font-mono-num text-base font-bold text-white">
                        {profile.friendId}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(profile.friendId).catch(() => {});
                        setCopiedId(true);
                        window.setTimeout(() => setCopiedId(false), 1600);
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-red-700/60 bg-red-950/50 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/60 cursor-pointer"
                    >
                      {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedId ? t.copied : t.copyId}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-400">{t.joinFriendHint}</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Contoh: PEMAIN-4829"
                      className="flex-1 rounded-lg border border-red-950 bg-black px-3.5 py-2.5 text-sm font-mono-num text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                    />
                    <button
                      disabled={!wsConnected || !joinCode.trim()}
                      onClick={() => sendPickPayload('lobby:join', { roomId: joinCode.trim() })}
                      className="rounded-lg border border-red-900/70 bg-zinc-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-950/70 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      {t.joinRoom}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-red-950/90 bg-[#0d0709] p-4 md:col-span-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-zinc-200">
                    Bilik Terbuka ({openRooms.length})
                  </span>
                  <button
                    onClick={refreshOpenRooms}
                    className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Segar Semula</span>
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {openRooms.length === 0 ? (
                    <div className="py-10 text-center text-xs text-zinc-500">
                      Tiada bilik menunggu buat masa ini. Cipta bilik baru untuk bermain bersama rakan atau AI Bot!
                    </div>
                  ) : (
                    openRooms.map((r) => (
                      <div
                        key={r.roomId}
                        className="flex items-center justify-between rounded-lg border border-red-950/80 bg-black/75 px-4 py-3"
                      >
                        <div>
                          <div className="font-mono-num text-sm font-bold text-red-400">
                            {r.roomId}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {r.hostFriendId || r.hostName} · {r.mode.toUpperCase()} · {r.humanCount}/10
                          </div>
                        </div>
                        <button
                          onClick={() => sendPickPayload('lobby:join', { roomId: r.roomId })}
                          className="rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
                        >
                          {t.joinRoom}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-950/90 bg-[#0d0709] px-5 py-3">
                <div>
                  <span className="text-xs text-zinc-400">{t.roomCodeLabel}: </span>
                  <span className="font-mono-num text-xl font-bold text-red-400">
                    {room.roomId}
                  </span>
                  <span className="ml-3 text-xs text-zinc-400">
                    · {room.slots.filter((s) => !s.isBot).length} Pemain ·{' '}
                    {room.slots.filter((s) => s.isBot).length} AI Bot
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {SPIRIT_LIST.map((sp) => {
                    const unlocked = Boolean(profile.unlockedSpirits?.includes(sp.id));
                    const resting = Boolean(
                      profile.spiritCooldowns?.[sp.id] && (profile.spiritCooldowns[sp.id] || 0) > Date.now(),
                    );
                    const disabled = !unlocked || resting;
                    return (
                      <button
                        key={sp.id}
                        disabled={disabled}
                        onClick={() => handleChangeSpiritInRoom(sp.id)}
                        title={
                          !unlocked
                            ? `${sp.name} (Terkunci)`
                            : resting
                              ? `${sp.name} (Sedang Rehat)`
                              : sp.name
                        }
                        className={`relative h-10 w-10 overflow-hidden rounded-lg border transition-transform ${
                          disabled
                            ? 'border-zinc-800 opacity-35 grayscale cursor-not-allowed'
                            : pickedSpirit === sp.id
                              ? 'scale-105 border-red-500 cursor-pointer'
                              : 'border-zinc-800 opacity-70 hover:opacity-100 cursor-pointer'
                        }`}
                      >
                        <img
                          src={sp.portraitUrl}
                          alt={sp.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {(['blue', 'red'] as const).map((team) => (
                  <div key={team} className="space-y-2">
                    <h3
                      className={`font-display text-sm font-bold ${
                        team === 'blue' ? 'text-sky-400' : 'text-red-500'
                      }`}
                    >
                      {team === 'blue' ? t.blueTeam : t.redTeam} (5)
                    </h3>
                    {room.slots
                      .filter((s) => s.team === team)
                      .map((slot) => {
                        const sp = SPIRITS[slot.spiritId];
                        return (
                          <div
                            key={slot.slotIndex}
                            className="flex items-center gap-3 rounded-lg border border-red-950/80 bg-[#0d0709] p-2.5"
                          >
                            <img
                              src={sp.portraitUrl}
                              alt={sp.name}
                              referrerPolicy="no-referrer"
                              className="h-11 w-11 rounded-md border border-red-900/60 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-white">
                                  {slot.playerName}
                                </span>
                                {slot.isBot ? (
                                  <Bot className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                                ) : (
                                  slot.friendId && (
                                    <span className="font-mono-num text-[11px] font-semibold text-red-400">
                                      ({slot.friendId})
                                    </span>
                                  )
                                )}
                              </div>
                              <div className="text-xs text-zinc-400">
                                {sp.name} · {slot.lane.toUpperCase()} ·{' '}
                                <span className={`font-bold ${getSpiritGradeInfo(slot.spiritLevel).textClass}`}>
                                  {getSpiritGradeInfo(slot.spiritLevel).grade}
                                </span>{' '}
                                <span className="font-mono-num">Lv.{slot.spiritLevel}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                {isHost ? (
                  <button
                    onClick={() => wsRef.current?.send(JSON.stringify({ type: 'lobby:start' }))}
                    className="flex items-center gap-2 rounded-lg bg-red-600 px-6 py-3 text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <Play className="h-4 w-4" />
                    <span>{t.startMatchNow}</span>
                  </button>
                ) : (
                  <div className="text-sm text-zinc-300">
                    Menunggu hos memulakan perlawanan 5v5...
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
