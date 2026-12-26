import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Gem,
  Move,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  clampHudPos,
  cloneHudLayout,
  DEFAULT_HUD_LAYOUT,
  HUD_CONTROL_LABELS,
  HudControlId,
  HudLayout,
  loadHudLayout,
  saveHudLayout,
  screenToStageDelta,
} from '../data/hudLayout.ts';
import { MATCH_ITEMS, SPIRITS } from '../data/spirits.ts';
import {
  applyTrainingAction,
  createMobaSimEngine,
  createOfflineSlots,
  HeroInputCommand,
  MobaSimEngine,
  stepMobaSim,
} from '../game/mobaSim.ts';
import { MobaThreeRenderer } from '../game/MobaThreeRenderer.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import {
  ConnectionMode,
  GameMode,
  HeroSimState,
  PlayerProgression,
  WorldMatchSnapshot,
} from '../types/game.ts';
import { Minimap } from './Minimap.tsx';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface BattleArenaViewProps {
  profile: PlayerProgression;
  mode: GameMode;
  connectionMode: ConnectionMode;
  t: UITranslations;
  onlineWs?: WebSocket | null;
  onlinePlayerId?: string;
  initialOnlineSnapshot?: WorldMatchSnapshot | null;
  onMatchFinished: (result: {
    won: boolean;
    kills: number;
    deaths: number;
    assists: number;
    durationSec: number;
  }) => Promise<{ coinsEarned: number; diamondsEarned: number; starDelta: number }>;
  onExitToTitle: () => void;
  onPlayAgainOffline: () => void;
}

export const BattleArenaView: React.FC<BattleArenaViewProps> = ({
  profile,
  mode,
  connectionMode,
  t,
  onlineWs,
  onlinePlayerId,
  initialOnlineSnapshot,
  onMatchFinished,
  onExitToTitle,
  onPlayAgainOffline,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<MobaThreeRenderer | null>(null);
  const engineRef = useRef<MobaSimEngine | null>(null);

  const heldKeysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const pendingInputRef = useRef<Partial<HeroInputCommand>>({});
  const pausedRef = useRef(false);
  const finishedHandledRef = useRef(false);
  const standBannerTimeoutRef = useRef<number | null>(null);
  const lastKillCountRef = useRef(0);

  const [snapshot, setSnapshot] = useState<WorldMatchSnapshot | null>(initialOnlineSnapshot || null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(soundSynth.muted);
  const [pingMs, setPingMs] = useState<number>(50);
  const [standBanner, setStandBanner] = useState<{ shout: string; name: string } | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [hudLayout, setHudLayout] = useState<HudLayout>(() => loadHudLayout());
  const [hudEditMode, setHudEditMode] = useState(false);
  const [selectedControl, setSelectedControl] = useState<HudControlId>('joystick');
  const [draftLayout, setDraftLayout] = useState<HudLayout>(() => loadHudLayout());
  const hudLayerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    id: HudControlId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originXPct: number;
    originYPct: number;
  } | null>(null);
  const [rewards, setRewards] = useState<{
    won: boolean;
    coinsEarned: number;
    diamondsEarned: number;
    starDelta: number;
  } | null>(null);

  const localPlayerId = connectionMode === 'online' && onlinePlayerId ? onlinePlayerId : 'local_player';

  // Play crisp kill confirmation chime whenever a new hero elimination occurs
  const totalArenaKills = snapshot?.heroes
    ? snapshot.heroes.reduce((sum, h) => sum + (h.kills || 0), 0)
    : 0;
  useEffect(() => {
    if (totalArenaKills > lastKillCountRef.current) {
      soundSynth.playKillConfirm();
    }
    lastKillCountRef.current = totalArenaKills;
  }, [totalArenaKills]);

  // Keep pingMs strictly at 50 ms when offline or navigator.onLine is false
  useEffect(() => {
    if (connectionMode === 'offline') {
      setPingMs(50);
      return;
    }

    let intervalId: number | null = null;
    if (onlineWs && onlineWs.readyState === WebSocket.OPEN) {
      onlineWs.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      intervalId = window.setInterval(() => {
        if (!navigator.onLine || onlineWs.readyState !== WebSocket.OPEN) {
          setPingMs(50);
          return;
        }
        onlineWs.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      }, 2000);
    }

    const onOffline = () => setPingMs(50);
    window.addEventListener('offline', onOffline);

    return () => {
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener('offline', onOffline);
    };
  }, [connectionMode, onlineWs]);

  // Mount Three.js renderer once in isolated container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const renderer = new MobaThreeRenderer(host);
    rendererRef.current = renderer;

    renderer.onGroundMoveClick = (x, z) => {
      pendingInputRef.current.targetPoint = { x, z };
      if (connectionMode === 'online' && onlineWs && onlineWs.readyState === WebSocket.OPEN) {
        onlineWs.send(
          JSON.stringify({
            type: 'match:input',
            input: { moveX: 0, moveZ: 0, targetPoint: { x, z } },
          }),
        );
      }
    };

    renderer.onStandTriggered = (hero) => {
      const sp = SPIRITS[hero.spiritId];
      soundSynth.playStandSummon((hero.standSkillSlot || 1) as 1 | 2 | 3, hero.spiritId);
      setStandBanner({ shout: hero.standShout || sp.name, name: sp.name });
      if (standBannerTimeoutRef.current) {
        clearTimeout(standBannerTimeoutRef.current);
      }
      standBannerTimeoutRef.current = window.setTimeout(() => {
        setStandBanner(null);
      }, 1550);
    };

    renderer.onNearbyStandCry = (hero, intensity, isEnemy) => {
      soundSynth.playSpiritSummonCry(hero.spiritId, intensity, isEnemy);
    };

    renderer.onCriticalHit = () => {
      soundSynth.playCriticalHit();
    };

    renderer.onSkillExplosion = (fx, intensity) => {
      soundSynth.playSkillExplosion(fx.kind, fx.spiritId, Boolean(fx.isUltimate), fx.hitCount || 0, intensity);
    };

    return () => {
      if (standBannerTimeoutRef.current) {
        clearTimeout(standBannerTimeoutRef.current);
        standBannerTimeoutRef.current = null;
      }
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [connectionMode, onlineWs]);

  // Simulation or Online WebSocket loop
  useEffect(() => {
    if (connectionMode === 'offline') {
      const sp = SPIRITS[profile.selectedSpiritId];
      const slots = createOfflineSlots(
        profile.displayName,
        profile.selectedSpiritId,
        profile.equippedSkins[profile.selectedSpiritId] || sp.skins[0].id,
        profile.spiritLevels[profile.selectedSpiritId] || 1,
        Boolean(profile.equippedAltSkills[profile.selectedSpiritId]),
      );
      const engine = createMobaSimEngine(mode, slots, 'local_player');
      engineRef.current = engine;
      rendererRef.current?.updateSnapshot(engine.state);
      setSnapshot({ ...engine.state });

      let lastTs = performance.now();
      let hudTick = 0;
      let rafId = 0;

      const loop = () => {
        const now = performance.now();
        const dt = Math.min((now - lastTs) / 1000, 0.05);
        lastTs = now;

        if (!pausedRef.current && engine.state.status === 'playing') {
          const keys = heldKeysRef.current;
          let mx = joystickVecRef.current.x;
          let mz = joystickVecRef.current.z;
          if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
          if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
          if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
          if (keys['KeyD'] || keys['ArrowRight']) mx += 1;

          const pending = pendingInputRef.current;
          engine.inputs.set('local_player', {
            moveX: mx,
            moveZ: mz,
            targetPoint: pending.targetPoint || null,
            basicAttack: pending.basicAttack,
            castSkill: pending.castSkill,
            buyItemId: pending.buyItemId,
            recall: pending.recall,
          });
          pendingInputRef.current = {};

          stepMobaSim(engine, dt);
          rendererRef.current?.updateSnapshot(engine.state);

          hudTick += dt;
          if (hudTick >= 0.08 || engine.state.status !== 'playing') {
            hudTick = 0;
            setSnapshot({
              ...engine.state,
              heroes: engine.state.heroes.map((h) => ({ ...h })),
              towers: engine.state.towers.map((t) => ({ ...t })),
              killFeed: [...engine.state.killFeed],
            });
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);

      return () => {
        cancelAnimationFrame(rafId);
        engineRef.current = null;
      };
    }

    // Online Mode via WebSocket
    if (!onlineWs) return;
    if (initialOnlineSnapshot) {
      const patched = {
        ...initialOnlineSnapshot,
        heroes: initialOnlineSnapshot.heroes.map((h) => ({
          ...h,
          isLocalPlayer: h.id === localPlayerId,
        })),
      };
      rendererRef.current?.updateSnapshot(patched);
      setSnapshot(patched);
    }

    const onMsg = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'pong' && typeof msg.ts === 'number') {
          setPingMs(!navigator.onLine ? 50 : Math.max(1, Date.now() - msg.ts));
        } else if (msg.type === 'match:snapshot') {
          const snap = msg.snapshot as WorldMatchSnapshot;
          const patched: WorldMatchSnapshot = {
            ...snap,
            heroes: snap.heroes.map((h) => ({
              ...h,
              isLocalPlayer: h.id === localPlayerId,
            })),
          };
          rendererRef.current?.updateSnapshot(patched);
          setSnapshot(patched);
        }
      } catch {
        // Ignore parse errors
      }
    };

    onlineWs.addEventListener('message', onMsg);

    const inputTimer = window.setInterval(() => {
      if (onlineWs.readyState !== WebSocket.OPEN) return;
      const keys = heldKeysRef.current;
      let mx = joystickVecRef.current.x;
      let mz = joystickVecRef.current.z;
      if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
      const pending = pendingInputRef.current;
      if (mx !== 0 || mz !== 0 || pending.basicAttack || pending.castSkill || pending.recall || pending.buyItemId) {
        onlineWs.send(
          JSON.stringify({
            type: 'match:input',
            input: {
              moveX: mx,
              moveZ: mz,
              basicAttack: pending.basicAttack,
              castSkill: pending.castSkill,
              buyItemId: pending.buyItemId,
              recall: pending.recall,
            },
          }),
        );
        pendingInputRef.current = {};
      }
    }, 50);

    return () => {
      onlineWs.removeEventListener('message', onMsg);
      clearInterval(inputTimer);
    };
  }, [connectionMode, mode, profile, onlineWs, localPlayerId, initialOnlineSnapshot]);

  // Handle Match Completion & Coin/Diamond Rewards
  useEffect(() => {
    if (!snapshot || snapshot.status === 'playing' || finishedHandledRef.current) return;
    finishedHandledRef.current = true;
    const localHero = snapshot.heroes.find((h) => h.isLocalPlayer) || snapshot.heroes[0];
    const localTeam = localHero?.team || 'blue';
    const won =
      (snapshot.status === 'victory_blue' && localTeam === 'blue') ||
      (snapshot.status === 'victory_red' && localTeam === 'red');
    soundSynth.playVictory(won);
    onMatchFinished({
      won,
      kills: localHero?.kills || 0,
      deaths: localHero?.deaths || 0,
      assists: localHero?.assists || 0,
      durationSec: Math.max(1, Math.round(snapshot.elapsedSec)),
    }).then((res) => {
      setRewards({ won, ...res });
    });
  }, [snapshot, onMatchFinished]);

  // Keyboard Controls & Blur Reset
  useEffect(() => {
    const triggerSkill = (slot: 1 | 2 | 3) => {
      pendingInputRef.current.castSkill = slot;
    };
    const triggerAttack = () => {
      pendingInputRef.current.basicAttack = true;
      soundSynth.playBasicHit();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Escape') {
        setPaused((p) => {
          const next = !p;
          pausedRef.current = next;
          return next;
        });
      } else if (e.code === 'Digit1' || e.code === 'KeyQ') {
        triggerSkill(1);
      } else if (e.code === 'Digit2' || e.code === 'KeyE') {
        triggerSkill(2);
      } else if (e.code === 'Digit3' || e.code === 'KeyR') {
        triggerSkill(3);
      } else if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        triggerAttack();
      } else if (e.code === 'KeyB') {
        pendingInputRef.current.recall = true;
      } else if (e.code === 'KeyY') {
        rendererRef.current?.resetCameraPan();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = false;
    };

    const onBlur = () => {
      heldKeysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const localHero: HeroSimState | undefined =
    snapshot?.heroes.find((h) => h.isLocalPlayer) || snapshot?.heroes[0];
  const spiritDef = localHero ? SPIRITS[localHero.spiritId] : SPIRITS[profile.selectedSpiritId];
  const activeSkills = [
    spiritDef.skills[0],
    spiritDef.skills[1],
    localHero?.useLatestSkill ? spiritDef.latestSkill : spiritDef.skills[2],
  ];

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleTraining = (action: 'add_gold' | 'level_up' | 'reset_cd' | 'spawn_wave') => {
    if (connectionMode === 'offline' && engineRef.current) {
      applyTrainingAction(engineRef.current, 'local_player', action);
    } else if (connectionMode === 'online' && onlineWs?.readyState === WebSocket.OPEN) {
      onlineWs.send(JSON.stringify({ type: 'match:training_action', action }));
    }
  };

  const openHudEditor = () => {
    setDraftLayout(cloneHudLayout(hudLayout));
    setShopOpen(false);
    setPaused(false);
    pausedRef.current = true;
    joystickVecRef.current = { x: 0, z: 0 };
    setHudEditMode(true);
  };

  const closeHudEditor = (save: boolean) => {
    if (save) {
      saveHudLayout(draftLayout);
      setHudLayout(cloneHudLayout(draftLayout));
    }
    dragStateRef.current = null;
    setHudEditMode(false);
    pausedRef.current = false;
    setPaused(false);
  };

  const handleControlDragStart = (
    id: HudControlId,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!hudEditMode) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedControl(id);
    dragStateRef.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originXPct: draftLayout[id].xPct,
      originYPct: draftLayout[id].yPct,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleControlDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const host = hudLayerRef.current;
    if (!hudEditMode || !drag || drag.pointerId !== e.pointerId || !host) return;
    e.stopPropagation();
    const rawDx = e.clientX - drag.startClientX;
    const rawDy = e.clientY - drag.startClientY;
    const { dx, dy } = screenToStageDelta(rawDx, rawDy);
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    const nextXPct = drag.originXPct + (dx / w) * 100;
    const nextYPct = drag.originYPct + (dy / h) * 100;

    setDraftLayout((prev) => ({
      ...prev,
      [drag.id]: clampHudPos({
        ...prev[drag.id],
        xPct: nextXPct,
        yPct: nextYPct,
      }),
    }));
  };

  const handleControlDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore already released pointer
    }
    dragStateRef.current = null;
  };

  const activeLayout = hudEditMode ? draftLayout : hudLayout;

  const renderMovableSlot = (id: HudControlId, children: React.ReactNode) => {
    const pos = activeLayout[id];
    const isSelected = hudEditMode && selectedControl === id;
    return (
      <div
        key={id}
        onPointerDown={(e) => handleControlDragStart(id, e)}
        onPointerMove={handleControlDragMove}
        onPointerUp={handleControlDragEnd}
        onPointerCancel={handleControlDragEnd}
        style={{
          left: `${pos.xPct}%`,
          top: `${pos.yPct}%`,
          transform: `translate(-50%, -50%) scale(${pos.scale})`,
          touchAction: hudEditMode ? 'none' : undefined,
        }}
        className={`pointer-events-auto absolute ${
          hudEditMode
            ? `z-30 cursor-move rounded-2xl p-1 ${
                isSelected
                  ? 'ring-2 ring-amber-400 bg-red-950/55 shadow-[0_0_20px_rgba(250,204,21,0.45)]'
                  : 'ring-1 ring-dashed ring-red-400/80 bg-black/35'
              }`
            : 'z-10'
        }`}
      >
        {hudEditMode && (
          <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-red-500/80 bg-[#090406]/95 px-1.5 py-0.5 text-[9px] font-bold leading-none text-red-200">
            {HUD_CONTROL_LABELS[id]}
          </div>
        )}
        <div className={hudEditMode ? 'pointer-events-none' : ''}>{children}</div>
      </div>
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090d16] select-none">
      {/* Isolated Three.js Canvas Host */}
      <div ref={canvasHostRef} className="absolute inset-0 h-full w-full" />

      {/* Low-Occlusion HUD Overlay */}
      <div
        ref={hudLayerRef}
        className="safe-pad pointer-events-none absolute inset-0 z-10 overflow-hidden"
      >
        {/* Subtle Grid Overlay when Editing Button Positions */}
        {hudEditMode && (
          <div
            className="pointer-events-none absolute inset-0 z-20 bg-black/45"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(239,68,68,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(239,68,68,0.2) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
        )}

        {/* Top Row: Radar Map pinned at VERY TOP-LEFT | KDA + Scoreboard | Susun Butang, Audio & Pause */}
        <div className="relative z-10 flex items-start justify-between gap-2">
          {/* Very Top-Left: 5v5 Radar Mini-Map right against the top edge, KDA beside it */}
          <div className="flex items-start gap-2">
            <Minimap
              snapshot={snapshot}
              onPanToWorld={(x, z) => rendererRef.current?.panCameraFromMinimap(x, z)}
              onResetPan={() => rendererRef.current?.resetCameraPan()}
            />
            <div className="pointer-events-auto flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 rounded-lg border border-red-900/70 bg-[#090406]/92 px-2 sm:px-3 py-1 text-[10px] sm:text-xs shadow-lg shadow-black/70">
                <div className="font-display text-[11px] sm:text-xs font-bold text-red-400">
                  {spiritDef.name} · Lv.{localHero?.level || 1}
                </div>
                <span className="text-red-900">|</span>
                <div className="font-mono-num font-bold text-zinc-100">
                  {localHero?.kills || 0}/{localHero?.deaths || 0}/{localHero?.assists || 0}
                </div>
                <span className="text-red-900">|</span>
                <div className="flex items-center gap-1 font-mono-num font-bold text-zinc-100">
                  <Coins className="h-3 w-3 text-red-400" />
                  <span>{Math.floor(localHero?.gold || 0)}</span>
                </div>
                <span className="hidden md:inline text-red-900">|</span>
                <div
                  className={`hidden md:flex items-center gap-1 font-mono-num font-bold ${
                    pingMs <= 65 ? 'text-emerald-400' : pingMs <= 120 ? 'text-amber-400' : 'text-red-400'
                  }`}
                >
                  <Wifi className="h-3 w-3" />
                  <span>{connectionMode === 'offline' ? '50 ms' : `${pingMs} ms`}</span>
                </div>
              </div>
              {/* Compact HP / MP bar pinned neatly next to top map */}
              <div className="flex flex-col gap-0.5 rounded-md border border-red-950/80 bg-[#090406]/85 px-2 py-1 max-w-[200px]">
                <div className="flex items-center justify-between text-[9px] font-mono-num font-bold">
                  <span className="text-emerald-400">HP {Math.round(localHero?.hp || 0)}</span>
                  <span className="text-red-300">MP {Math.round(localHero?.mp || 0)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-900">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, ((localHero?.hp || 0) / (localHero?.maxHp || 1)) * 100))}%`,
                    }}
                  />
                </div>
                <div className="h-1 w-full overflow-hidden rounded bg-zinc-900">
                  <div
                    className="h-full bg-red-600 transition-all duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, ((localHero?.mp || 0) / (localHero?.maxMp || 1)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Top-Center: 5v5 Match Scoreboard */}
          <div className="hidden sm:flex items-center gap-3.5 rounded-lg border border-red-900/70 bg-[#090406]/92 px-4 py-1.5 shadow-lg shadow-black/70">
            <span className="font-mono-num text-base font-bold text-sky-400">
              {snapshot?.blueKills ?? 0}
            </span>
            <div className="text-center">
              <div className="font-mono-num text-xs font-bold text-zinc-100">
                {formatClock(snapshot?.elapsedSec ?? 0)}
              </div>
              <div className="text-[9px] font-semibold text-red-400">
                {mode.toUpperCase()} 5v5
              </div>
            </div>
            <span className="font-mono-num text-base font-bold text-red-500">
              {snapshot?.redKills ?? 0}
            </span>
          </div>

          {/* Top-Right: HUD Layout Editor, Audio & Pause */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              onClick={openHudEditor}
              title="Susun Kedudukan Butang"
              aria-label="Susun Kedudukan Butang"
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-red-800/80 bg-[#090406]/92 text-red-300 hover:bg-red-950/70 cursor-pointer"
            >
              <Move className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                soundSynth.muted = !soundSynth.muted;
                setMuted(soundSynth.muted);
              }}
              aria-label={muted ? t.soundOff : t.soundOn}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-red-900/70 bg-[#090406]/92 text-zinc-200 hover:bg-red-950/70 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                setPaused((p) => {
                  const next = !p;
                  pausedRef.current = next;
                  return next;
                });
              }}
              aria-label={t.paused}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-red-900/70 bg-[#090406]/92 text-zinc-200 hover:bg-red-950/70 cursor-pointer"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center Top Alerts: Stand Summon Shout + Kill Feed + Respawn */}
        {!hudEditMode && (
          <div className="pointer-events-none absolute left-1/2 top-14 sm:top-16 flex -translate-x-1/2 flex-col items-center gap-1.5 z-10 w-[min(86%,320px)]">
            {standBanner && (
              <div className="rounded-lg border border-red-500/80 bg-[#140407]/95 px-4 py-1.5 text-center shadow-2xl shadow-red-950/90">
                <div className="text-[10px] font-bold tracking-wider text-red-400">
                  ROH PENJAGA MUNCUL · {standBanner.name}
                </div>
                <div className="font-display text-sm sm:text-base font-bold text-white drop-shadow-[0_2px_8px_rgba(239,68,68,0.85)]">
                  &ldquo;{standBanner.shout}&rdquo;
                </div>
              </div>
            )}

            {localHero && localHero.respawnTimer > 0 && (
              <div className="rounded-lg border border-red-600/70 bg-[#1a0508]/95 px-3.5 py-1.5 font-mono-num text-xs sm:text-sm font-bold text-red-200">
                {t.respawning} {Math.ceil(localHero.respawnTimer)}s
              </div>
            )}

            {snapshot && snapshot.killFeed.length > 0 && (
              <div className="space-y-0.5 text-center">
                {snapshot.killFeed.slice(0, 2).map((kf) => (
                  <div
                    key={kf.id}
                    className={`text-[11px] font-semibold drop-shadow ${
                      kf.team === 'blue' ? 'text-sky-300' : 'text-red-300'
                    }`}
                  >
                    {kf.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Training Panel (if in Training Mode & not editing layout) */}
        {mode === 'training' && !hudEditMode && (
          <div className="pointer-events-auto absolute right-3 top-14 flex flex-col gap-1 rounded-lg border border-red-800/70 bg-[#090406]/92 p-2 z-10">
            <div className="text-[10px] font-bold text-red-400">{t.trainingTools}</div>
            <button
              onClick={() => handleTraining('add_gold')}
              className="rounded border border-red-950 bg-black/70 px-2.5 py-1 text-left text-[11px] font-semibold text-zinc-200 hover:border-red-600 cursor-pointer"
            >
              {t.addGold}
            </button>
            <button
              onClick={() => handleTraining('level_up')}
              className="rounded border border-red-950 bg-black/70 px-2.5 py-1 text-left text-[11px] font-semibold text-red-300 hover:border-red-600 cursor-pointer"
            >
              {t.levelUp}
            </button>
            <button
              onClick={() => handleTraining('reset_cd')}
              className="rounded border border-red-950 bg-black/70 px-2.5 py-1 text-left text-[11px] font-semibold text-emerald-300 hover:border-red-600 cursor-pointer"
            >
              {t.resetCd}
            </button>
            <button
              onClick={() => handleTraining('spawn_wave')}
              className="rounded border border-red-950 bg-black/70 px-2.5 py-1 text-left text-[11px] font-semibold text-zinc-200 hover:border-red-600 cursor-pointer"
            >
              {t.spawnWave}
            </button>
          </div>
        )}

        {/* Floating Quick Shop Drawer */}
        {shopOpen && !hudEditMode && (
          <div className="pointer-events-auto absolute left-1/2 top-1/2 z-20 w-64 max-h-[82%] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-red-800/85 bg-[#090406]/96 p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-red-400">
              <span>{t.shopTitle}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num">{Math.floor(localHero?.gold || 0)} G</span>
                <button
                  onClick={() => setShopOpen(false)}
                  aria-label="Tutup Kedai"
                  className="flex h-6 w-6 items-center justify-center rounded border border-red-600 bg-red-950/70 text-red-200 hover:bg-red-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              {MATCH_ITEMS.map((item) => (
                <button
                  key={item.id}
                  disabled={(localHero?.gold || 0) < item.goldCost || (localHero?.itemsBought.length || 0) >= 6}
                  onClick={() => {
                    pendingInputRef.current.buyItemId = item.id;
                    soundSynth.playPurchase();
                  }}
                  className="flex w-full items-center justify-between rounded border border-red-950/90 bg-black/80 px-2.5 py-1.5 text-left text-xs hover:border-red-500 disabled:opacity-45 cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-zinc-100">{item.name}</div>
                    <div className="text-[10px] text-zinc-400">{item.desc}</div>
                  </div>
                  <span className="font-mono-num font-bold text-red-400">{item.goldCost}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Movable Controls (Each individually draggable & resizable!) */}
        {renderMovableSlot(
          'joystick',
          <VirtualJoystick
            disabled={hudEditMode}
            onChange={(x, z) => {
              joystickVecRef.current = { x, z };
            }}
          />,
        )}

        {renderMovableSlot(
          'shop',
          <button
            onClick={() => setShopOpen((s) => !s)}
            className="flex h-10 sm:h-11 items-center gap-1.5 rounded-lg border border-red-700/80 bg-[#090406]/92 px-3 text-xs font-bold text-red-300 hover:bg-red-950/70 cursor-pointer whitespace-nowrap shadow-lg"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{t.shopTitle}</span>
          </button>,
        )}

        {renderMovableSlot(
          'recall',
          <button
            onClick={() => {
              pendingInputRef.current.recall = true;
            }}
            className="flex h-11 w-11 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full border border-red-800/85 bg-[#090406]/92 text-[9px] font-bold text-red-300 hover:bg-red-950/70 cursor-pointer shadow-lg"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t.recallBtn}</span>
          </button>,
        )}

        {(['skill1', 'skill2', 'skill3'] as const).map((slotId, idx) => {
          const sk = activeSkills[idx];
          const cd = localHero?.cooldowns[idx] || 0;
          const onCd = cd > 0.05;
          const lowMp = (localHero?.mp || 0) < sk.manaCost;
          return renderMovableSlot(
            slotId,
            <button
              disabled={onCd || lowMp}
              onClick={() => {
                pendingInputRef.current.castSkill = (idx + 1) as 1 | 2 | 3;
              }}
              title={`${sk.name}: ${sk.desc}`}
              className={`relative flex h-12 w-12 sm:h-14 sm:w-14 md:h-16 md:w-16 flex-col items-center justify-center overflow-hidden rounded-full border-2 shadow-lg transition-transform active:scale-95 cursor-pointer ${
                idx === 2
                  ? 'border-red-500 bg-[#1e0409] shadow-red-950/90'
                  : 'border-red-800/90 bg-[#120508] shadow-black/80'
              } disabled:opacity-55`}
            >
              <SpiritFacePortrait
                spiritId={spiritDef.id}
                level={localHero?.spiritLevel || profile.spiritLevels[spiritDef.id] || 1}
                className="absolute inset-0 h-full w-full opacity-45"
              />
              <span className="relative z-10 font-display text-[10px] sm:text-xs font-bold text-white drop-shadow">
                {idx === 2 ? (localHero?.useLatestSkill ? 'REQ' : 'ULT') : `S${idx + 1}`}
              </span>
              <span className="relative z-10 font-mono-num text-[9px] sm:text-[10px] font-bold text-red-300">
                {idx + 1}
              </span>
              {onCd && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 font-mono-num text-xs sm:text-sm font-bold text-white">
                  {cd.toFixed(1)}
                </div>
              )}
            </button>,
          );
        })}

        {renderMovableSlot(
          'attack',
          <button
            onClick={() => {
              pendingInputRef.current.basicAttack = true;
              soundSynth.playBasicHit();
            }}
            className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] md:h-20 md:w-20 flex-col items-center justify-center rounded-full border-2 border-red-400 bg-gradient-to-b from-red-600 to-red-900 text-white shadow-xl shadow-red-950/95 hover:from-red-500 hover:to-red-800 active:scale-95 transition-transform cursor-pointer"
          >
            <Swords className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="mt-0.5 text-[9px] sm:text-[11px] font-bold">{t.attackBtn}</span>
          </button>,
        )}

        {/* HUD Layout Editor Floating Toolbar */}
        {hudEditMode && (
          <div className="pointer-events-auto absolute left-1/2 top-3 z-40 flex w-[min(94%,460px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-red-500/85 bg-[#0a0406]/96 p-2.5 shadow-2xl shadow-red-950/90">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-red-300">
                Seret Butang · <span className="text-amber-300">{HUD_CONTROL_LABELS[selectedControl]}</span>
              </div>
              <button
                onClick={() => closeHudEditor(false)}
                aria-label="Tutup Editor"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-500 bg-red-600 text-white hover:bg-red-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[10px] font-semibold text-zinc-300">
                <span>Saiz</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.45}
                  step={0.05}
                  value={draftLayout[selectedControl].scale}
                  onChange={(e) => {
                    const nextScale = Number(e.target.value);
                    setDraftLayout((prev) => ({
                      ...prev,
                      [selectedControl]: clampHudPos({
                        ...prev[selectedControl],
                        scale: nextScale,
                      }),
                    }));
                  }}
                  className="w-24 accent-red-500"
                />
                <span className="w-9 font-mono-num text-red-300">
                  {Math.round(draftLayout[selectedControl].scale * 100)}%
                </span>
              </label>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setDraftLayout(cloneHudLayout(DEFAULT_HUD_LAYOUT))}
                  className="rounded-lg border border-red-900/80 bg-black/75 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:border-red-500 cursor-pointer"
                >
                  Set Semula
                </button>
                <button
                  onClick={() => closeHudEditor(true)}
                  className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pause Modal */}
      {paused && !rewards && !hudEditMode && (
        <div className="safe-pad absolute inset-0 z-30 flex items-center justify-center bg-black/80">
          <div className="crimson-panel max-h-full w-full max-w-sm overflow-y-auto rounded-xl border p-5 sm:p-6 text-center">
            <h3 className="font-display text-2xl font-bold text-white">{t.paused}</h3>
            <p className="mt-2 text-xs text-zinc-400">{t.controlsHint}</p>
            <div className="mt-6 flex flex-col gap-3">
              <button
                onClick={() => {
                  setPaused(false);
                  pausedRef.current = false;
                }}
                className="flex items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>{t.resume}</span>
              </button>
              <button
                onClick={openHudEditor}
                className="flex items-center justify-center gap-2 rounded-lg border border-red-700/80 bg-red-950/60 py-2.5 text-sm font-bold text-red-200 hover:bg-red-900/60 cursor-pointer"
              >
                <Move className="h-4 w-4" />
                <span>Susun Butang & Joystick</span>
              </button>
              <button
                onClick={onExitToTitle}
                className="rounded-lg border border-red-900/70 bg-black/70 py-2.5 text-sm font-bold text-zinc-200 hover:bg-red-950/60 cursor-pointer"
              >
                {t.exitMatch}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {rewards && (
        <div className="safe-pad absolute inset-0 z-40 flex items-center justify-center bg-black/85">
          <div className="crimson-panel max-h-full w-full max-w-md overflow-y-auto rounded-xl border p-5 sm:p-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-red-500/70 bg-red-950/60">
              {rewards.won ? (
                <Sparkles className="h-7 w-7 text-red-400" />
              ) : (
                <ShieldAlert className="h-7 w-7 text-red-500" />
              )}
            </div>
            <h2
              className={`font-display text-3xl font-bold ${
                rewards.won ? 'text-white drop-shadow-[0_2px_12px_rgba(239,68,68,0.85)]' : 'text-red-500'
              }`}
            >
              {rewards.won ? t.victory : t.defeat}
            </h2>
            <p className="mt-1 text-sm text-zinc-300 font-mono-num">
              K/D/A: {localHero?.kills || 0}/{localHero?.deaths || 0}/{localHero?.assists || 0} ·{' '}
              {formatClock(snapshot?.elapsedSec || 0)}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-red-950/80 bg-[#070405]/85 p-4">
              <div>
                <div className="text-xs text-zinc-400">{t.coinsLabel}</div>
                <div className="mt-1 flex items-center justify-center gap-1.5 font-mono-num text-xl font-bold text-zinc-100">
                  <Coins className="h-5 w-5 text-red-400" />
                  +{rewards.coinsEarned}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">{t.diamondsLabel}</div>
                <div className="mt-1 flex items-center justify-center gap-1.5 font-mono-num text-xl font-bold text-red-400">
                  <Gem className="h-5 w-5" />
                  +{rewards.diamondsEarned}
                </div>
              </div>
            </div>

            {mode === 'ranked' && (
              <div className="mt-3 text-sm font-semibold text-red-300 font-mono-num">
                {t.starsLabel}: {rewards.starDelta >= 0 ? `+${rewards.starDelta}` : rewards.starDelta}
              </div>
            )}

            <div className="mt-6 flex gap-3">
              {connectionMode === 'offline' && (
                <button
                  onClick={onPlayAgainOffline}
                  className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
                >
                  {t.playAgain}
                </button>
              )}
              <button
                onClick={onExitToTitle}
                className="flex-1 rounded-lg border border-red-900/70 bg-black/70 py-2.5 text-sm font-bold text-zinc-100 hover:bg-red-950/60 cursor-pointer"
              >
                {t.returnLobby}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
