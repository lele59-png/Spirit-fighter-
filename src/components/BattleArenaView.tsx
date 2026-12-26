import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Flame,
  Gem,
  Move,
  Pause,
  Play,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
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
import { ARENA_STAGE_MAP, BOT_DIFFICULTY_MAP } from '../data/arenaConfig.ts';
import { getSpiritGradeInfo, SPIRITS } from '../data/spirits.ts';
import { FighterSimEngine } from '../game/fighterSim.ts';
import { FighterThreeRenderer } from '../game/FighterThreeRenderer.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import { FighterInput, FightSnapshot } from '../types/fighter.ts';
import {
  ArenaStageId,
  BotDifficulty,
  ConnectionMode,
  GameMode,
  PlayerProgression,
  SpiritId,
  WorldMatchSnapshot,
} from '../types/game.ts';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface BattleArenaViewProps {
  profile: PlayerProgression;
  mode: GameMode;
  connectionMode: ConnectionMode;
  botDifficulty?: BotDifficulty;
  arenaId?: ArenaStageId;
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
    defeatedSpiritIds: SpiritId[];
    lostThreeRoundMatch: boolean;
  }) => Promise<{
    coinsEarned: number;
    diamondsEarned: number;
    starDelta: number;
    capturedSpirits: SpiritId[];
    lockedSpiritUntilMs: number | null;
  }>;
  onExitToTitle: () => void;
  onPlayAgainOffline: () => void;
}

function vibrateHit(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration restrictions in embedded environments
    }
  }
}

export const BattleArenaView: React.FC<BattleArenaViewProps> = ({
  profile,
  mode,
  botDifficulty = 'normal',
  arenaId = 'gunung_berapi',
  t,
  onMatchFinished,
  onExitToTitle,
  onPlayAgainOffline,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<FighterThreeRenderer | null>(null);
  const engineRef = useRef<FighterSimEngine | null>(null);

  const heldKeysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const blockHeldRef = useRef(false);
  const pendingTapRef = useRef<Partial<FighterInput>>({});
  const lastDirTapRef = useRef<{ code: string; time: number } | null>(null);
  const pausedRef = useRef(false);
  const finishedHandledRef = useRef(false);

  const [snapshot, setSnapshot] = useState<FightSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(soundSynth.muted);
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
    capturedSpirits: SpiritId[];
    lockedSpiritUntilMs: number | null;
  } | null>(null);
  const [hitImpactFx, setHitImpactFx] = useState<{
    id: number;
    label: string;
    color: string;
    isHeavy: boolean;
  } | null>(null);
  const hitFxTimeoutRef = useRef<number | null>(null);

  // Initialize Tekken 8 3D Fighter Renderer + Sim Loop + JoJo Battle BGM
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const triggerHitFx = (label: string, color: string, isHeavy: boolean) => {
      if (hitFxTimeoutRef.current) {
        window.clearTimeout(hitFxTimeoutRef.current);
      }
      setHitImpactFx({ id: performance.now() + Math.random(), label, color, isHeavy });
      hitFxTimeoutRef.current = window.setTimeout(
        () => {
          setHitImpactFx(null);
        },
        isHeavy ? 320 : 220,
      );
    };

    soundSynth.startBattleBgm();

    const sp = SPIRITS[profile.selectedSpiritId];
    const engine = new FighterSimEngine(
      mode,
      {
        name: profile.displayName,
        spiritId: profile.selectedSpiritId,
        skinId: profile.equippedSkins[profile.selectedSpiritId] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[profile.selectedSpiritId] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[profile.selectedSpiritId]),
      },
      undefined,
      {
        onHit: (kind, spiritId) => {
          if (kind === 'wall') {
            soundSynth.playWallSplat();
            vibrateHit([65, 20, 95]);
            triggerHitFx('HANCUR!', '#ef4444', true);
          } else if (kind === 'counter') {
            soundSynth.playCriticalHit();
            vibrateHit([50, 18, 80]);
            triggerHitFx('COUNTER!', '#f59e0b', true);
          } else if (kind === 'launcher') {
            soundSynth.playSkillExplosion('dash_slam', spiritId);
            vibrateHit([48, 18, 72]);
            triggerHitFx('LAMBUNG!', '#fb923c', true);
          } else if (kind === 'heavy') {
            soundSynth.playBasicHit(true);
            vibrateHit([45, 18, 68]);
            triggerHitFx('KRITIKAL!', '#facc15', true);
          } else {
            soundSynth.playBasicHit(false);
            vibrateHit(32);
            triggerHitFx('KENA!', '#ffffff', false);
          }
        },
        onBlock: () => {
          soundSynth.playGuardBlock();
          vibrateHit(20);
          triggerHitFx('TANGKIS!', '#38bdf8', false);
        },
        onParry: () => {
          soundSynth.playParryRing();
          vibrateHit([28, 18, 52]);
          triggerHitFx('PARRY!!', '#22d3ee', true);
        },
        onSummonCry: (spiritId, isEnemy, intensity) => {
          soundSynth.playSpiritSummonCry(spiritId, intensity, isEnemy);
        },
        onSpecialReady: (spiritId) => {
          soundSynth.playSpecialReadyStinger(spiritId);
        },
        onSpecialUnleash: (slot, spiritId, isPlayer) => {
          soundSynth.playStandRushShout(
            isPlayer ? 'ora' : 'muda',
            spiritId,
            slot === 3 ? 6 : 4,
            slot === 3 ? 0.12 : 0.03,
            isPlayer ? 1.0 : 1.06,
          );
          vibrateHit([36, 16, 48]);
        },
        onRageStart: (spiritId, isEnemy) => {
          soundSynth.playUltimateBlast(spiritId);
          soundSynth.playStandRushShout(isEnemy ? 'muda' : 'ora', spiritId, 6, 0.16, isEnemy ? 1.08 : 1.0);
          vibrateHit([60, 24, 85]);
        },
        onRageImpact: (spiritId, hitCount) => {
          soundSynth.playUltimateImpact(spiritId, hitCount, 1.05);
          vibrateHit([75, 25, 55, 25, 115]);
          triggerHitFx('ULTIMATE!!', '#facc15', true);
        },
        onTeamComboStart: (leadSpiritId) => {
          soundSynth.playTeamComboAssault(leadSpiritId);
          vibrateHit([55, 20, 55, 20, 95]);
          triggerHitFx('ORA!! 5v5', '#e879f9', true);
        },
        onKo: () => {
          soundSynth.playKoImpact();
          vibrateHit([120, 40, 140]);
          triggerHitFx('K.O.!!', '#ef4444', true);
        },
        onCallout: (kind) => {
          if (kind === 'round' || kind === 'fight') soundSynth.playRoundBell();
        },
      },
      botDifficulty,
    );
    engineRef.current = engine;

    const renderer = new FighterThreeRenderer(host, arenaId);
    rendererRef.current = renderer;
    renderer.updateSnapshot(engine.state);
    setSnapshot({ ...engine.state });

    let lastTs = performance.now();
    let hudTick = 0;
    let rafId = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!pausedRef.current && engineRef.current) {
        const keys = heldKeysRef.current;
        let moveX = joystickVecRef.current.x;
        let moveY = -joystickVecRef.current.z; // Joystick up (-z) -> jump (+y)
        if (keys.KeyA || keys.ArrowLeft) moveX = -1;
        else if (keys.KeyD || keys.ArrowRight) moveX = 1;
        if (keys.KeyW || keys.ArrowUp) moveY = 1;
        else if (keys.KeyS || keys.ArrowDown) moveY = -1;

        const cmd: FighterInput = {
          moveX,
          moveY,
          block: blockHeldRef.current || Boolean(keys.KeyL || keys.ShiftLeft || keys.ShiftRight),
          ...pendingTapRef.current,
        };
        pendingTapRef.current = {};

        engineRef.current.step(dt, cmd);
        rendererRef.current?.updateSnapshot(engineRef.current.state);

        hudTick += dt;
        if (hudTick >= 0.04) {
          hudTick = 0;
          const st = engineRef.current.state;
          setSnapshot({
            ...st,
            p1: { ...st.p1 },
            p2: { ...st.p2 },
            callouts: [...st.callouts],
            alliedStands: [...st.alliedStands],
            mangaFx: st.mangaFx ? { ...st.mangaFx } : null,
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (hitFxTimeoutRef.current) {
        window.clearTimeout(hitFxTimeoutRef.current);
        hitFxTimeoutRef.current = null;
      }
      soundSynth.stopBattleBgm();
      renderer.dispose();
      rendererRef.current = null;
      engineRef.current = null;
    };
  }, [mode, profile, botDifficulty, arenaId]);

  // Pause/unpause Battle BGM alongside modals & HUD editor
  useEffect(() => {
    soundSynth.setBgmPaused(paused || hudEditMode || Boolean(rewards));
  }, [paused, hudEditMode, rewards]);

  // Match Finish -> Reward coins, diamonds, stars, capture defeated spirits, apply 3-round defeat cooldown
  useEffect(() => {
    if (!snapshot || snapshot.phase !== 'match_over' || finishedHandledRef.current) return;
    finishedHandledRef.current = true;
    const won = mode === 'arcade' ? snapshot.opponentsDefeated >= 1 : snapshot.winner === 'p1';
    const lostThreeRoundMatch = mode !== 'training' && snapshot.winner === 'p2';
    soundSynth.playVictory(won);
    onMatchFinished({
      won,
      kills: mode === 'arcade' ? snapshot.opponentsDefeated : snapshot.p1.roundsWon,
      deaths: mode === 'arcade' ? snapshot.stageNumber : snapshot.p2.roundsWon,
      assists: snapshot.p1Stats.maxCombo,
      durationSec: Math.max(1, Math.round(snapshot.elapsedSec)),
      defeatedSpiritIds: [...(snapshot.defeatedSpiritIds || [])],
      lostThreeRoundMatch,
    }).then((res) => {
      setRewards({ won, ...res });
    });
  }, [mode, snapshot, onMatchFinished]);

  // Keyboard shortcuts for Tekken 8 / MK fighting controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Escape') {
        setPaused((p) => {
          const next = !p;
          pausedRef.current = next;
          return next;
        });
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight') {
        const now = performance.now();
        const prev = lastDirTapRef.current;
        const isLeft = e.code === 'KeyA' || e.code === 'ArrowLeft';
        if (prev && prev.code === e.code && now - prev.time < 240) {
          pendingTapRef.current.dash = isLeft ? 'back' : 'fwd';
          lastDirTapRef.current = null;
        } else {
          lastDirTapRef.current = { code: e.code, time: now };
        }
      } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
        pendingTapRef.current.punch = true;
      } else if (e.code === 'KeyK' || e.code === 'KeyX') {
        pendingTapRef.current.kick = true;
      } else if (e.code === 'KeyU' || e.code === 'Digit1') {
        pendingTapRef.current.special1 = true;
      } else if (e.code === 'KeyI' || e.code === 'Digit2') {
        pendingTapRef.current.special2 = true;
      } else if (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Digit3') {
        e.preventDefault();
        pendingTapRef.current.rageArt = true;
      } else if (e.code === 'KeyT' || e.code === 'Digit4') {
        pendingTapRef.current.teamCombo = true;
      } else if (e.code === 'KeyQ') {
        pendingTapRef.current.dash = 'back';
      } else if (e.code === 'KeyE') {
        pendingTapRef.current.dash = 'fwd';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = false;
    };

    const onBlur = () => {
      heldKeysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
      blockHeldRef.current = false;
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

  // Customizable HUD drag-and-drop editor handlers
  const openHudEditor = () => {
    setDraftLayout(cloneHudLayout(hudLayout));
    setHudEditMode(true);
    setPaused(false);
    pausedRef.current = true;
  };

  const closeHudEditor = (save: boolean) => {
    if (save) {
      setHudLayout(cloneHudLayout(draftLayout));
      saveHudLayout(draftLayout);
    }
    setHudEditMode(false);
    pausedRef.current = false;
  };

  const startControlDrag = (id: HudControlId, e: React.PointerEvent) => {
    if (!hudEditMode) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedControl(id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originXPct: draftLayout[id].xPct,
      originYPct: draftLayout[id].yPct,
    };
  };

  const moveControlDrag = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    const layer = hudLayerRef.current;
    if (!st || !layer || st.pointerId !== e.pointerId) return;
    const w = layer.clientWidth || 1;
    const h = layer.clientHeight || 1;
    const delta = screenToStageDelta(e.clientX - st.startClientX, e.clientY - st.startClientY);
    const next = clampHudPos({
      xPct: st.originXPct + (delta.dx / w) * 100,
      yPct: st.originYPct + (delta.dy / h) * 100,
      scale: draftLayout[st.id].scale,
    });
    setDraftLayout((prev) => ({ ...prev, [st.id]: next }));
  };

  const endControlDrag = (e: React.PointerEvent) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const activeLayout = hudEditMode ? draftLayout : hudLayout;
  const controlStyle = (id: HudControlId): React.CSSProperties => ({
    left: `${activeLayout[id].xPct}%`,
    top: `${activeLayout[id].yPct}%`,
    transform: `translate(-50%, -50%) scale(${activeLayout[id].scale})`,
  });

  const p1 = snapshot?.p1;
  const p2 = snapshot?.p2;
  const p1HpPct = p1 ? Math.max(0, Math.min(100, (p1.hp / p1.maxHp) * 100)) : 100;
  const p1WhitePct = p1 ? Math.max(p1HpPct, Math.min(100, (p1.whiteHp / p1.maxHp) * 100)) : 100;
  const p2HpPct = p2 ? Math.max(0, Math.min(100, (p2.hp / p2.maxHp) * 100)) : 100;
  const p2WhitePct = p2 ? Math.max(p2HpPct, Math.min(100, (p2.whiteHp / p2.maxHp) * 100)) : 100;
  const p1RageReady = Boolean(p1 && (p1.heat >= 100 || p1HpPct <= 34) && p1.cooldowns[2] <= 0);
  const p2RageReady = Boolean(p2 && (p2.heat >= 100 || p2HpPct <= 34));
  const p1TeamPct = p1 ? Math.min(100, Math.round(p1.teamGauge)) : 0;
  const p1TeamReady = Boolean(p1 && (mode === 'training' || p1.teamGauge >= 100));
  const p1SpecialLocked = Boolean(mode !== 'training' && p1 && p1.specialCharges <= 0);
  const p1MaxSpecial = p1?.maxSpecialCharges || 3;
  const p2MaxSpecial = p2?.maxSpecialCharges || 3;
  const roundPips = Array.from({ length: snapshot?.maxRoundsToWin || (mode === 'arcade' ? 3 : 2) }, (_, idx) => idx);
  const latestCallout = snapshot?.callouts[snapshot.callouts.length - 1] || null;
  const maxRoundsTotal = (snapshot?.maxRoundsToWin || 2) * 2 - 1;
  const roundLabel =
    snapshot?.round && snapshot.round >= maxRoundsTotal ? 'RF' : `R${snapshot?.round || 1}`;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07050a]">
      {/* Isolated 3D Tekken 8 WebGL Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 h-full w-full" />

      {/* Top Subtle Crimson-Vignette Scrim for HUD legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />

      {/* Visceral 2D Hit Impact Flash + Manga Pop Overlay on Every Hit */}
      {hitImpactFx && (
        <div key={hitImpactFx.id} className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
          <div
            className="animate-hit-flash absolute inset-0"
            style={{
              background: hitImpactFx.isHeavy
                ? `radial-gradient(circle at 50% 48%, ${hitImpactFx.color}38 0%, transparent 56%, ${hitImpactFx.color}55 100%)`
                : `radial-gradient(circle at 50% 48%, ${hitImpactFx.color}24 0%, transparent 62%)`,
              boxShadow: hitImpactFx.isHeavy ? `inset 0 0 65px ${hitImpactFx.color}` : undefined,
            }}
          />
          <div className="animate-hit-pop absolute left-1/2 top-[22%] -translate-x-1/2">
            <div
              className="border-2 border-black bg-black/88 px-4 py-1 -skew-x-[14deg] shadow-[4px_4px_0_#000]"
              style={{ borderColor: hitImpactFx.color }}
            >
              <span
                className="font-display text-lg sm:text-2xl font-bold uppercase tracking-widest drop-shadow-[2px_2px_0_#000]"
                style={{ color: hitImpactFx.color }}
              >
                {hitImpactFx.label}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tekken 8 Iconic Broadcast Top HUD */}
      <div className="safe-pad pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 sm:gap-4 px-2 sm:px-5 pt-1.5 sm:pt-2.5">
        {/* Player 1 Slanted Health + Heat Bar */}
        <div className="flex flex-1 items-start gap-2 min-w-0">
          {p1 && (
            <div className="relative h-11 w-11 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-lg border-2 border-amber-400/90 bg-zinc-950 shadow-[0_0_16px_rgba(245,158,11,0.45)]">
              <SpiritFacePortrait spiritId={p1.spiritId} level={p1.spiritLevel} className="h-full w-full" />
              <div
                className={`absolute bottom-0 right-0 border-l border-t px-1 font-display text-[9px] font-bold tracking-wider ${
                  getSpiritGradeInfo(p1.spiritLevel).badgeStyleClass
                }`}
              >
                {getSpiritGradeInfo(p1.spiritLevel).grade}
              </div>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <span className="truncate font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {p1?.name || profile.displayName}
              </span>
              <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                {p1 ? SPIRITS[p1.spiritId].name : ''}
              </span>
            </div>
            {/* Slanted Health Gauge */}
            <div className="relative h-4 sm:h-5 w-full -skew-x-[14deg] overflow-hidden border border-amber-300/75 bg-black/80 shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              <div
                className="absolute inset-y-0 left-0 bg-red-500/80 transition-[width] duration-150"
                style={{ width: `${p1WhitePct}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
                  p1RageReady
                    ? 'bg-gradient-to-r from-red-600 via-orange-500 to-yellow-300'
                    : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-200'
                }`}
                style={{ width: `${p1HpPct}%` }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-white/25 to-transparent" />
            </div>
            {/* Heat / Rage Gauge + Round Win Diamonds */}
            <div className="mt-1 flex items-center justify-between gap-2 px-0.5">
              <div className="relative h-2 flex-1 max-w-[180px] -skew-x-[14deg] overflow-hidden border border-red-900/80 bg-black/80">
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] duration-100 ${
                    p1RageReady
                      ? 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-200'
                      : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                  }`}
                  style={{ width: `${Math.min(100, p1?.heat || 0)}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5">
                {p1RageReady && (
                  <span className="font-display text-[9px] sm:text-[10px] font-bold tracking-wider text-yellow-300">
                    RAGE ART
                  </span>
                )}
                {roundPips.map((idx) => (
                  <div
                    key={idx}
                    className={`h-2.5 w-2.5 sm:h-3 sm:w-3 rotate-45 border ${
                      (p1?.roundsWon || 0) > idx
                        ? 'border-amber-200 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                        : 'border-zinc-500/80 bg-black/70'
                    }`}
                  />
                ))}
              </div>
            </div>
            {p1 && (
              <div className="mt-1 flex flex-wrap items-center gap-2 px-0.5">
                {mode !== 'training' && (
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-purple-300">
                      SPECIAL
                    </span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: p1MaxSpecial }, (_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 w-2 rotate-45 border ${
                            p1.specialCharges > idx
                              ? 'border-purple-200 bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.85)]'
                              : 'border-zinc-700 bg-black/80'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-mono-num text-[9px] font-bold text-purple-200">
                      {p1.specialCharges}/{p1MaxSpecial}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-fuchsia-300">
                    5v5 ROH
                  </span>
                  <div className="relative h-1.5 w-16 sm:w-20 -skew-x-[14deg] overflow-hidden border border-fuchsia-700/80 bg-black/85">
                    <div
                      className={`absolute inset-y-0 left-0 transition-[width] duration-100 ${
                        p1TeamReady
                          ? 'bg-gradient-to-r from-fuchsia-400 via-amber-300 to-yellow-200'
                          : 'bg-gradient-to-r from-violet-600 to-fuchsia-400'
                      }`}
                      style={{ width: `${mode === 'training' ? 100 : p1TeamPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[9px] font-bold text-amber-200">
                    {mode === 'training' ? 'SIAP' : `${p1TeamPct}%`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Tekken 8 Round Clock & Utility Controls */}
        <div className="flex shrink-0 flex-col items-center">
          <div className="flex h-12 w-14 sm:h-14 sm:w-16 flex-col items-center justify-center border border-red-500/75 bg-[#0b0609]/92 shadow-[0_4px_18px_rgba(220,38,38,0.35)]">
            <span className="text-[9px] font-bold uppercase tracking-widest text-red-400">
              {mode === 'training' ? 'LATIH' : roundLabel}
            </span>
            <span className="font-mono-num text-xl sm:text-2xl font-bold leading-none text-white">
              {mode === 'training' ? '∞' : Math.ceil(snapshot?.roundTimer || 0)}
            </span>
          </div>
          {mode === 'arcade' && snapshot ? (
            <div className="mt-1 -skew-x-[12deg] border border-amber-500/70 bg-[#120709]/90 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300 shadow">
              LAWAN #{snapshot.stageNumber} · ×{snapshot.enemyPowerScale.toFixed(2)} · TEWAS {snapshot.opponentsDefeated}
            </div>
          ) : null}
          <div className="mt-0.5 flex items-center gap-1.5 text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">
            <span className={BOT_DIFFICULTY_MAP[botDifficulty].textClass}>
              BOT: {BOT_DIFFICULTY_MAP[botDifficulty].label}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-300">{ARENA_STAGE_MAP[arenaId].shortName}</span>
          </div>
          <div className="pointer-events-auto mt-1 flex items-center gap-1">
            <button
              onClick={openHudEditor}
              aria-label="Susun Butang"
              className="flex h-6 w-6 items-center justify-center rounded border border-red-900/80 bg-black/80 text-zinc-200 hover:border-amber-400 cursor-pointer"
            >
              <Move className="h-3 w-3" />
            </button>
            <button
              onClick={() => {
                soundSynth.muted = !soundSynth.muted;
                setMuted(soundSynth.muted);
              }}
              aria-label="Bunyi"
              className="flex h-6 w-6 items-center justify-center rounded border border-red-900/80 bg-black/80 text-zinc-200 hover:border-red-400 cursor-pointer"
            >
              {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            </button>
            <button
              onClick={() => {
                const next = !paused;
                setPaused(next);
                pausedRef.current = next;
              }}
              aria-label="Jeda"
              className="flex h-6 w-6 items-center justify-center rounded border border-red-900/80 bg-black/80 text-zinc-200 hover:border-red-400 cursor-pointer"
            >
              <Pause className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Player 2 (Rival) Mirrored Slanted Health + Heat Bar */}
        <div className="flex flex-1 flex-row-reverse items-start gap-2 min-w-0">
          {p2 && (
            <div className="relative h-11 w-11 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-lg border-2 border-red-500/90 bg-zinc-950 shadow-[0_0_16px_rgba(239,68,68,0.45)]">
              <SpiritFacePortrait spiritId={p2.spiritId} level={p2.spiritLevel} className="h-full w-full" />
              <div
                className={`absolute bottom-0 left-0 border-r border-t px-1 font-display text-[9px] font-bold tracking-wider ${
                  getSpiritGradeInfo(p2.spiritLevel).badgeStyleClass
                }`}
              >
                {getSpiritGradeInfo(p2.spiritLevel).grade}
              </div>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-row-reverse items-baseline justify-between gap-2 px-1">
              <span className="truncate font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {p2?.name || 'Rival'}
              </span>
              <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wide text-red-300">
                {p2 ? SPIRITS[p2.spiritId].name : ''}
              </span>
            </div>
            {/* Mirrored Slanted Health Gauge */}
            <div className="relative h-4 sm:h-5 w-full skew-x-[14deg] overflow-hidden border border-red-400/75 bg-black/80 shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              <div
                className="absolute inset-y-0 right-0 bg-amber-300/80 transition-[width] duration-150"
                style={{ width: `${p2WhitePct}%` }}
              />
              <div
                className="absolute inset-y-0 right-0 bg-gradient-to-l from-red-600 via-rose-500 to-amber-400 transition-[width] duration-75"
                style={{ width: `${p2HpPct}%` }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-white/25 to-transparent" />
            </div>
            {/* Heat / Rage Gauge + Round Win Diamonds */}
            <div className="mt-1 flex flex-row-reverse items-center justify-between gap-2 px-0.5">
              <div className="relative h-2 flex-1 max-w-[180px] skew-x-[14deg] overflow-hidden border border-red-900/80 bg-black/80">
                <div
                  className={`absolute inset-y-0 right-0 transition-[width] duration-100 ${
                    p2RageReady
                      ? 'bg-gradient-to-l from-yellow-300 via-amber-500 to-red-600'
                      : 'bg-gradient-to-l from-red-500 to-orange-400'
                  }`}
                  style={{ width: `${Math.min(100, p2?.heat || 0)}%` }}
                />
              </div>
              <div className="flex flex-row-reverse items-center gap-1.5">
                {p2RageReady && (
                  <span className="font-display text-[9px] sm:text-[10px] font-bold tracking-wider text-red-400">
                    RAGE
                  </span>
                )}
                {roundPips.map((idx) => (
                  <div
                    key={idx}
                    className={`h-2.5 w-2.5 sm:h-3 sm:w-3 rotate-45 border ${
                      (p2?.roundsWon || 0) > idx
                        ? 'border-red-200 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]'
                        : 'border-zinc-500/80 bg-black/70'
                    }`}
                  />
                ))}
              </div>
            </div>
            {mode !== 'training' && p2 && (
              <div className="mt-1 flex flex-row-reverse items-center gap-1 px-0.5">
                <span className="text-[9px] font-bold uppercase tracking-wider text-rose-300">
                  SPECIAL
                </span>
                <div className="flex flex-row-reverse items-center gap-1">
                  {Array.from({ length: p2MaxSpecial }, (_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 w-2 rotate-45 border ${
                        p2.specialCharges > idx
                          ? 'border-rose-200 bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.85)]'
                          : 'border-zinc-700 bg-black/80'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-num text-[9px] font-bold text-rose-200">
                  {p2.specialCharges}/{p2MaxSpecial}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Side Combo Counters (Tekken 8 Slanted Typography) */}
      {p1 && p1.comboHits >= 2 && (
        <div className="pointer-events-none absolute left-4 sm:left-8 top-24 sm:top-28 z-10 -skew-x-[12deg]">
          <div className="font-display text-4xl sm:text-5xl font-bold leading-none text-amber-300 drop-shadow-[0_3px_12px_rgba(245,158,11,0.85)] font-mono-num">
            {p1.comboHits} <span className="text-xl sm:text-2xl text-white">HITS</span>
          </div>
          <div className="font-mono-num text-xs sm:text-sm font-bold text-red-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {p1.comboDamage} DMG
          </div>
        </div>
      )}
      {p2 && p2.comboHits >= 2 && (
        <div className="pointer-events-none absolute right-4 sm:right-8 top-24 sm:top-28 z-10 skew-x-[12deg] text-right">
          <div className="font-display text-4xl sm:text-5xl font-bold leading-none text-red-400 drop-shadow-[0_3px_12px_rgba(239,68,68,0.85)] font-mono-num">
            {p2.comboHits} <span className="text-xl sm:text-2xl text-white">HITS</span>
          </div>
          <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {p2.comboDamage} DMG
          </div>
        </div>
      )}

      {/* Dramatic Center Callout Banner (RONDE / LAWAN / K.O. / PARRY / COUNTER / SPECIAL READY) */}
      {latestCallout && !snapshot?.cinematicBanner && snapshot?.phase !== 'next_challenger' && (
        <div className="pointer-events-none absolute inset-x-0 top-[26%] z-20 flex flex-col items-center justify-center">
          <div
            key={latestCallout.id}
            className="animate-ritual-scene -skew-x-[12deg] px-6 py-1.5 text-center"
          >
            <div
              className={`font-display text-3xl sm:text-5xl font-bold uppercase tracking-wider drop-shadow-[0_4px_20px_rgba(0,0,0,0.95)] ${
                latestCallout.kind === 'ko' || latestCallout.kind === 'wall_splat'
                  ? 'text-red-500'
                  : latestCallout.kind === 'parry' || latestCallout.kind === 'perfect'
                    ? 'text-amber-300'
                    : latestCallout.kind === 'special_ready'
                      ? 'text-purple-300'
                      : latestCallout.kind === 'counter'
                        ? 'text-orange-400'
                        : 'text-white'
              }`}
            >
              {latestCallout.title}
            </div>
            {latestCallout.subtitle && (
              <div className="mt-0.5 text-xs sm:text-sm font-bold uppercase tracking-[0.25em] text-zinc-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                {latestCallout.subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* One By One Next Challenger Transition Card */}
      {snapshot?.phase === 'next_challenger' && snapshot.nextChallengerBanner && (
        <div className="pointer-events-none absolute inset-0 z-25 flex flex-col justify-between bg-black/65">
          <div className="h-10 sm:h-14 w-full bg-black/95" />
          <div className="mx-auto flex w-full max-w-2xl items-center justify-center gap-4 sm:gap-6 border-y-2 border-amber-400/85 bg-gradient-to-r from-black/90 via-[#2a0912]/95 to-black/90 px-4 py-4 sm:py-5 shadow-[0_0_40px_rgba(245,158,11,0.35)]">
            <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-lg border-2 border-red-400 bg-black shadow-[0_0_20px_rgba(239,68,68,0.65)]">
              <SpiritFacePortrait
                spiritId={snapshot.nextChallengerBanner.spiritId}
                level={snapshot.nextChallengerBanner.spiritLevel}
                className="h-full w-full"
              />
              <div
                className={`absolute bottom-0 right-0 border-l border-t px-1.5 py-0.5 font-display text-[10px] font-bold tracking-wider ${
                  getSpiritGradeInfo(snapshot.nextChallengerBanner.spiritLevel).badgeStyleClass
                }`}
              >
                {getSpiritGradeInfo(snapshot.nextChallengerBanner.spiritLevel).grade}
              </div>
            </div>
            <div className="-skew-x-[12deg] text-left">
              <div className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.26em] text-amber-300">
                TUKAR LAWAN · TEWAS: {snapshot.opponentsDefeated}
              </div>
              <div className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-wider text-white drop-shadow-[0_2px_12px_rgba(239,68,68,0.9)]">
                LAWAN #{snapshot.nextChallengerBanner.stageNumber}: {snapshot.nextChallengerBanner.challengerName}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-red-200">
                <span>{SPIRITS[snapshot.nextChallengerBanner.spiritId].name}</span>
                <span className="border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 font-mono-num text-amber-300">
                  KUASA ×{snapshot.nextChallengerBanner.powerScale.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
          <div className="h-10 sm:h-14 w-full bg-black/95" />
        </div>
      )}

      {/* Full-Screen Diagonal Manga Screen-Cut Cinematic (Ultimate Special / Rage Art / 5v5 Team Combo) */}
      {(snapshot?.mangaFx || snapshot?.cinematicBanner) && (() => {
        const fx = snapshot?.mangaFx;
        const cine = snapshot?.cinematicBanner;
        const activeSide = fx?.side || cine?.side || 'p1';
        const attackerSpiritId = fx?.spiritId || cine?.spiritId || 'guruh';
        const defenderSpiritId = activeSide === 'p1' ? p2?.spiritId || 'bara' : p1?.spiritId || 'guruh';
        const attackerLevel = activeSide === 'p1' ? p1?.spiritLevel || 1 : p2?.spiritLevel || 1;
        const defenderLevel = activeSide === 'p1' ? p2?.spiritLevel || 1 : p1?.spiritLevel || 1;
        const attackerName = cine?.fighterName || fx?.fighterName || (activeSide === 'p1' ? p1?.name : p2?.name) || '';
        const defenderName = activeSide === 'p1' ? p2?.name || 'Rival' : p1?.name || profile.displayName;
        const cutKey = fx?.id || cine?.moveName || 'screencut';
        const isTeam = fx?.kind === 'team_combo';
        const accentHex = isTeam ? '#e879f9' : activeSide === 'p1' ? '#facc15' : '#f43f5e';

        return (
          <div key={cutKey} className="pointer-events-none absolute inset-0 z-25 overflow-hidden bg-black/70">
            {/* Full-Viewport Animated Manga Speedlines & Halftone */}
            <div className="manga-speedlines animate-speedline-flicker pointer-events-none absolute inset-[-10%] opacity-85" />
            <div className="manga-speedlines-intense animate-speedline-flicker pointer-events-none absolute inset-[-10%] opacity-70" />
            <div className="manga-halftone pointer-events-none absolute inset-0 opacity-40" />

            {/* Upper Diagonal Cut-Blade: Attacker / 5 Guardian Spirits */}
            <div
              className="animate-screencut-top absolute inset-0 bg-gradient-to-br from-[#230626] via-[#4a0b28] to-[#0b0614] border-b-4 border-black"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 42%, 0 64%)' }}
            >
              <div className="manga-speedlines pointer-events-none absolute inset-0 opacity-45" />
              <div className="relative z-10 flex h-[52%] items-center justify-between gap-3 px-4 sm:px-10 pt-2">
                <div className="flex items-center gap-3 sm:gap-5">
                  {fx?.allies && fx.allies.length > 1 ? (
                    <div className="flex items-center -space-x-2 sm:-space-x-1.5">
                      {fx.allies.map((spId) => (
                        <div
                          key={spId}
                          className="h-14 w-11 sm:h-20 sm:w-16 overflow-hidden border-2 border-black bg-zinc-950 shadow-[3px_3px_0_#facc15]"
                        >
                          <SpiritFacePortrait spiritId={spId} level={8} className="h-full w-full" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-20 w-20 sm:h-28 sm:w-28 shrink-0 overflow-hidden border-[3px] border-black bg-zinc-950 shadow-[5px_5px_0_#facc15]">
                      <SpiritFacePortrait spiritId={attackerSpiritId} level={attackerLevel} className="h-full w-full" />
                    </div>
                  )}
                  <div className="-skew-x-[12deg]">
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.26em] text-amber-300 drop-shadow-[2px_2px_0_#000]">
                      {isTeam
                        ? 'KOMBO 5v5 · 5 ROH SERENTAK'
                        : cine
                          ? `ULTIMATE RAGE ART · ${attackerName}`
                          : `SPECIAL SCREEN-CUT · ${attackerName}`}
                    </div>
                    <div className="font-display text-2xl sm:text-4xl font-bold uppercase text-white drop-shadow-[3px_3px_0_#000]">
                      {activeSide === 'p1' ? 'ORA ORA ORA!!' : 'MUDA MUDA MUDA!!'}
                    </div>
                  </div>
                </div>
                <span className="animate-jojo-sfx hidden sm:inline font-display text-3xl sm:text-5xl font-bold tracking-widest text-fuchsia-300 drop-shadow-[3px_3px_0_#000]">
                  {activeSide === 'p1' ? 'オラオラ!!' : '無駄無駄!!'}
                </span>
              </div>
            </div>

            {/* Lower Diagonal Cut-Blade: Opposing Challenger Clash */}
            <div
              className="animate-screencut-bot absolute inset-0 bg-gradient-to-tl from-[#090814] via-[#1c0a18] to-[#340914]"
              style={{ clipPath: 'polygon(0 64%, 100% 42%, 100% 100%, 0 100%)' }}
            >
              <div className="manga-halftone pointer-events-none absolute inset-0 opacity-35" />
              <div className="relative z-10 flex h-full items-end justify-between gap-3 px-4 sm:px-10 pb-8 sm:pb-12">
                <span className="animate-jojo-sfx font-display text-2xl sm:text-4xl font-bold tracking-widest text-amber-300 drop-shadow-[3px_3px_0_#000]">
                  ゴゴゴゴ!!
                </span>
                <div className="flex flex-row-reverse items-center gap-3 sm:gap-5">
                  <div className="h-18 w-18 sm:h-24 sm:w-24 shrink-0 overflow-hidden border-[3px] border-black bg-zinc-950 shadow-[-5px_5px_0_#ef4444]">
                    <SpiritFacePortrait spiritId={defenderSpiritId} level={defenderLevel} className="h-full w-full" />
                  </div>
                  <div className="-skew-x-[12deg] text-right">
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-rose-300 drop-shadow-[2px_2px_0_#000]">
                      SASARAN · {defenderName}
                    </div>
                    <div className="font-display text-xl sm:text-3xl font-bold uppercase text-white drop-shadow-[3px_3px_0_#000]">
                      {SPIRITS[defenderSpiritId].name}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Razor Diagonal Slash Seam Dividing Both Cut Panels */}
            <div
              className="animate-screencut-beam pointer-events-none absolute left-[-10%] top-[53%] h-3 sm:h-4 w-[120%] bg-white"
              style={{
                boxShadow: `0 0 28px ${accentHex}, 0 0 10px #fff`,
                borderTop: '2px solid #000',
                borderBottom: '2px solid #000',
              }}
            />

            {/* Center Manga Title Card Slam */}
            <div className="absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 px-3">
              <div
                className="animate-manga-slam mx-auto max-w-2xl border-[3px] border-black bg-black/92 px-5 py-3 text-center"
                style={{ boxShadow: `6px 6px 0 ${accentHex}, 0 0 36px rgba(0,0,0,0.95)` }}
              >
                <div className="truncate font-display text-2xl sm:text-5xl font-bold uppercase tracking-wider text-white drop-shadow-[3px_3px_0_#000]">
                  {cine?.moveName || fx?.subText}
                </div>
                <div className="mt-0.5 text-xs sm:text-base font-bold uppercase tracking-widest text-amber-300 drop-shadow-[1px_1px_0_#000]">
                  {cine?.shout ? `"${cine.shout}"` : fx?.sfxText}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Training Mode Utility Buttons */}
      {mode === 'training' && !hudEditMode && !paused && (
        <div className="pointer-events-auto absolute left-3 top-[68px] sm:top-[76px] z-10 flex flex-wrap gap-1.5">
          <button
            onClick={() => {
              const eng = engineRef.current;
              if (!eng) return;
              eng.setTrainingAutoDummy(!eng.state.trainingAutoDummy);
            }}
            className="rounded border border-red-800/80 bg-black/80 px-2.5 py-1 text-[10px] font-bold text-zinc-100 hover:border-amber-400 cursor-pointer"
          >
            {snapshot?.trainingAutoDummy ? 'AI: Lawan' : 'AI: Patung'}
          </button>
          <button
            onClick={() => {
              engineRef.current?.fillBothHeat();
              engineRef.current?.healBoth();
            }}
            className="rounded border border-amber-500/70 bg-black/80 px-2.5 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-950/60 cursor-pointer"
          >
            Penuh Heat & HP
          </button>
        </div>
      )}

      {/* Customizable Draggable Fighting Controls HUD Layer */}
      <div
        ref={hudLayerRef}
        className="pointer-events-none absolute inset-0 z-20"
        onPointerMove={moveControlDrag}
        onPointerUp={endControlDrag}
        onPointerCancel={endControlDrag}
      >
        {/* Left Analog Virtual Joystick */}
        <div
          style={controlStyle('joystick')}
          onPointerDown={(e) => startControlDrag('joystick', e)}
          className={`pointer-events-auto absolute ${
            hudEditMode
              ? `rounded-full p-1 ring-2 cursor-move ${
                  selectedControl === 'joystick' ? 'ring-amber-300 bg-amber-500/15' : 'ring-red-400/70'
                }`
              : ''
          }`}
        >
          <VirtualJoystick
            disabled={hudEditMode}
            onChange={(x, z) => {
              joystickVecRef.current = { x, z };
            }}
          />
        </div>

        {/* Punch (P) — Dial-a-Combo Jab/Cross/Uppercut */}
        <div
          style={controlStyle('punch')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('punch', e);
            else {
              e.preventDefault();
              pendingTapRef.current.punch = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'punch' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] flex-col items-center justify-center rounded-full border-2 border-amber-300/90 bg-gradient-to-b from-amber-500/90 to-red-700/95 text-white shadow-[0_6px_18px_rgba(245,158,11,0.45)] active:scale-95 cursor-pointer"
          >
            <Swords className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="font-display text-[10px] font-bold tracking-wider">TUMBUK</span>
          </button>
        </div>

        {/* Kick (K) — Roundhouse / Low Sweep / Air Kick */}
        <div
          style={controlStyle('kick')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('kick', e);
            else {
              e.preventDefault();
              pendingTapRef.current.kick = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'kick' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            className="flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border-2 border-red-400/90 bg-gradient-to-b from-red-600/90 to-red-950/95 text-white shadow-[0_6px_16px_rgba(220,38,38,0.45)] active:scale-95 cursor-pointer"
          >
            <Flame className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[9px] font-bold tracking-wider">TENDANG</span>
          </button>
        </div>

        {/* Block / Just-Frame Parry (BLK) */}
        <div
          style={controlStyle('block')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('block', e);
            else {
              e.preventDefault();
              blockHeldRef.current = true;
            }
          }}
          onPointerUp={() => {
            blockHeldRef.current = false;
          }}
          onPointerLeave={() => {
            blockHeldRef.current = false;
          }}
          onPointerCancel={() => {
            blockHeldRef.current = false;
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'block' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            className="flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 border-sky-400/90 bg-gradient-to-b from-sky-700/90 to-slate-950/95 text-sky-100 shadow-[0_4px_14px_rgba(56,189,248,0.4)] active:scale-95 cursor-pointer"
          >
            <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] font-bold tracking-wider">TANGKIS</span>
          </button>
        </div>

        {/* Dodge / Dash Cancel (ELAK) */}
        <div
          style={controlStyle('dodge')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('dodge', e);
            else {
              e.preventDefault();
              pendingTapRef.current.dash = 'auto';
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'dodge' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            className="flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 border-cyan-400/90 bg-gradient-to-b from-cyan-700/90 to-slate-950/95 text-cyan-100 shadow-[0_4px_14px_rgba(34,211,238,0.38)] active:scale-95 cursor-pointer"
          >
            <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] font-bold tracking-wider">ELAK</span>
          </button>
        </div>

        {/* Spirit Special 1 (S1 — Max 3 uses per round) */}
        <div
          style={controlStyle('skill1')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('skill1', e);
            else {
              e.preventDefault();
              if (!p1SpecialLocked) pendingTapRef.current.special1 = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'skill1' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={p1SpecialLocked && !hudEditMode}
            className={`relative flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1SpecialLocked
                ? 'border-zinc-700 bg-zinc-950/90 text-zinc-500 opacity-55 grayscale cursor-not-allowed'
                : 'border-purple-400/90 bg-[#1a0d26]/95 text-purple-100 active:scale-95 cursor-pointer'
            }`}
          >
            <span className="font-display text-xs font-bold leading-none">S1</span>
            <span className="font-mono-num text-[8px] font-bold text-purple-200">
              {mode === 'training' ? '∞' : p1SpecialLocked ? 'HABIS' : `${p1?.specialCharges ?? 3}/${p1MaxSpecial}`}
            </span>
            {!p1SpecialLocked && (p1?.cooldowns[0] || 0) > 0 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 font-mono-num text-xs font-bold text-white">
                {p1?.cooldowns[0].toFixed(1)}
              </div>
            )}
          </button>
        </div>

        {/* Spirit Launcher Special 2 (S2 — Max 3 uses per round) */}
        <div
          style={controlStyle('skill2')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('skill2', e);
            else {
              e.preventDefault();
              if (!p1SpecialLocked) pendingTapRef.current.special2 = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'skill2' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={p1SpecialLocked && !hudEditMode}
            className={`relative flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1SpecialLocked
                ? 'border-zinc-700 bg-zinc-950/90 text-zinc-500 opacity-55 grayscale cursor-not-allowed'
                : 'border-rose-400/90 bg-[#2b0b12]/95 text-rose-100 active:scale-95 cursor-pointer'
            }`}
          >
            <span className="font-display text-xs font-bold leading-none">S2</span>
            <span className="font-mono-num text-[8px] font-bold text-rose-200">
              {mode === 'training' ? '∞' : p1SpecialLocked ? 'HABIS' : `${p1?.specialCharges ?? 3}/${p1MaxSpecial}`}
            </span>
            {!p1SpecialLocked && (p1?.cooldowns[1] || 0) > 0 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 font-mono-num text-xs font-bold text-white">
                {p1?.cooldowns[1].toFixed(1)}
              </div>
            )}
          </button>
        </div>

        {/* 5v5 TEAM COMBO (5× Guardian Spirits Synchronized Assault) */}
        <div
          style={controlStyle('teamCombo')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('teamCombo', e);
            else {
              e.preventDefault();
              if (p1TeamReady) pendingTapRef.current.teamCombo = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'teamCombo' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={!p1TeamReady && !hudEditMode}
            className={`relative flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1TeamReady
                ? 'border-amber-300 bg-gradient-to-b from-fuchsia-600 via-purple-700 to-indigo-950 text-white shadow-[0_0_22px_rgba(217,70,239,0.85)] active:scale-95 cursor-pointer'
                : 'border-fuchsia-950/90 bg-[#13071c]/90 text-fuchsia-300/70 opacity-75 cursor-not-allowed'
            }`}
          >
            <Users className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] sm:text-[9px] font-bold leading-none tracking-wider">
              5v5 ROH
            </span>
            <span className="font-mono-num text-[7px] font-bold text-amber-200">
              {mode === 'training' ? '∞' : p1TeamReady ? 'SIAP' : `${p1TeamPct}%`}
            </span>
          </button>
        </div>

        {/* RAGE ART / FATAL BLOW (Ultimate) */}
        <div
          style={controlStyle('rage')}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('rage', e);
            else {
              e.preventDefault();
              pendingTapRef.current.rageArt = true;
            }
          }}
          className={`pointer-events-auto absolute ${
            hudEditMode && selectedControl === 'rage' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            className={`relative flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center overflow-hidden rounded-full border-2 active:scale-95 cursor-pointer ${
              p1RageReady
                ? 'border-yellow-300 bg-gradient-to-b from-red-600 via-orange-600 to-amber-500 text-white shadow-[0_0_24px_rgba(251,191,36,0.9)]'
                : 'border-red-900/80 bg-[#140709]/92 text-zinc-400'
            }`}
          >
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[9px] font-bold tracking-wider">RAGE</span>
            {!p1RageReady && (p1?.cooldowns[2] || 0) > 0 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 font-mono-num text-xs font-bold text-white">
                {p1?.cooldowns[2].toFixed(0)}
              </div>
            )}
          </button>
        </div>

        {/* HUD Layout Editor Bottom Bar */}
        {hudEditMode && (
          <div className="pointer-events-auto absolute left-1/2 top-20 z-30 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-amber-400/70 bg-[#0d0709]/95 p-3 shadow-2xl">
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
                  className="w-24 accent-amber-400"
                />
                <span className="w-9 font-mono-num text-amber-300">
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
                  className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer"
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
            <p className="mt-2 text-xs text-zinc-300">
              A/D Gerak · 2×A/D atau Q/E Elak · S+Elak Gelongsor · W Lompat 2× · Dekat Dinding+W Lompat Dinding · J Tumbuk · K Tendang · L Tangkis/Parry · U/I Special (3×/Ronde) · R Rage Art · T Kombo 5v5
            </p>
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
                className="flex items-center justify-center gap-2 rounded-lg border border-amber-500/70 bg-amber-950/40 py-2.5 text-sm font-bold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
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

      {/* Match Victory / Defeat Screen */}
      {rewards && (
        <div className="safe-pad absolute inset-0 z-40 flex items-center justify-center bg-black/85">
          <div className="crimson-panel max-h-full w-full max-w-md overflow-y-auto rounded-xl border p-5 sm:p-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/80 bg-red-950/60">
              {rewards.won ? (
                <Sparkles className="h-7 w-7 text-amber-300" />
              ) : (
                <ShieldAlert className="h-7 w-7 text-red-500" />
              )}
            </div>
            <h2
              className={`font-display text-3xl font-bold uppercase tracking-wider ${
                rewards.won ? 'text-amber-300 drop-shadow-[0_2px_12px_rgba(245,158,11,0.65)]' : 'text-red-500'
              }`}
            >
              {mode === 'arcade'
                ? rewards.won
                  ? `ONE BY ONE · ${snapshot?.opponentsDefeated || 0} LAWAN TEWAS`
                  : t.defeat
                : rewards.won
                  ? t.victory
                  : t.defeat}
            </h2>
            <p className="mt-1 text-sm font-mono-num text-zinc-200">
              {mode === 'arcade'
                ? `Lawan Dikalahkan: ${snapshot?.opponentsDefeated || 0} · Lawan Tertinggi: #${snapshot?.stageNumber || 1} · Kombo Maks ${snapshot?.p1Stats.maxCombo || 0}×`
                : `Ronde ${p1?.roundsWon || 0} - ${p2?.roundsWon || 0} · Kombo Maks ${snapshot?.p1Stats.maxCombo || 0}× · Parry ${snapshot?.p1Stats.parries || 0}`}
            </p>
            <p className="mt-0.5 text-xs font-mono-num text-zinc-400">
              Serangan Kena: {snapshot?.p1Stats.hitsLanded || 0} · Jumlah Kerosakan: {snapshot?.p1Stats.damageDealt || 0}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-red-950/80 bg-[#070405]/85 p-4">
              <div>
                <div className="text-xs text-zinc-400">{t.coinsLabel}</div>
                <div className="mt-1 flex items-center justify-center gap-1.5 font-mono-num text-xl font-bold text-zinc-100">
                  <Coins className="h-5 w-5 text-amber-400" />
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
              <div className="mt-3 text-sm font-semibold text-amber-300 font-mono-num">
                {t.starsLabel}: {rewards.starDelta >= 0 ? `+${rewards.starDelta}` : rewards.starDelta}
              </div>
            )}

            {rewards.capturedSpirits.length > 0 && (
              <div className="mt-4 rounded-lg border border-emerald-500/60 bg-emerald-950/35 p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Spirit Lawan Berjaya Didapatkan! (+{rewards.capturedSpirits.length})
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {rewards.capturedSpirits.map((spId, idx) => (
                    <div
                      key={`${spId}_${idx}`}
                      className="flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-black/75 px-2 py-1"
                    >
                      <SpiritFacePortrait spiritId={spId} level={1} compact className="h-7 w-7 rounded" />
                      <span className="text-xs font-bold text-white">{SPIRITS[spId].name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rewards.lockedSpiritUntilMs && (
              <div className="mt-4 rounded-lg border border-red-500/75 bg-red-950/45 p-3 text-xs font-semibold text-red-200">
                Kalah 3 ronde — <strong className="text-white">{SPIRITS[profile.selectedSpiritId].name}</strong> direhatkan selama{' '}
                <strong className="font-mono-num text-amber-300">3 minit</strong> sebelum boleh digunakan semula.
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <button
                disabled={Boolean(rewards.lockedSpiritUntilMs)}
                onClick={onPlayAgainOffline}
                className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 cursor-pointer"
              >
                {rewards.lockedSpiritUntilMs ? 'Spirit Rehat' : t.playAgain}
              </button>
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
