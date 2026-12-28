import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Coins,
  Flame,
  Gem,
  Move,
  Pause,
  Play,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Wind,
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
  DuelAudioEvent,
  GameMode,
  PlayerProgression,
  SpiritId,
} from '../types/game.ts';
import { OnlineDuelMatchHandoff } from './OnlineLobbyModal.tsx';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface BattleArenaViewProps {
  profile: PlayerProgression;
  mode: GameMode;
  connectionMode: ConnectionMode;
  botDifficulty?: BotDifficulty;
  arenaId?: ArenaStageId;
  p2SpiritOverride?: SpiritId;
  onlineDuel?: OnlineDuelMatchHandoff | null;
  t: UITranslations;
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
  connectionMode,
  botDifficulty = 'normal',
  arenaId = 'gunung_berapi',
  p2SpiritOverride,
  onlineDuel = null,
  t,
  onMatchFinished,
  onExitToTitle,
  onPlayAgainOffline,
}) => {
  const isMultiplayer = connectionMode === 'multiplayer';
  const isOnlineDuel = Boolean(onlineDuel);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<FighterThreeRenderer | null>(null);
  const engineRef = useRef<FighterSimEngine | null>(null);
  const onlineSnapRef = useRef<FightSnapshot | null>(onlineDuel?.initialSnapshot ?? null);
  const [onlinePingMs, setOnlinePingMs] = useState<number | null>(null);
  const [opponentLeftMsg, setOpponentLeftMsg] = useState<string | null>(null);

  const heldKeysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const blockHeldRef = useRef(false);
  const pendingTapRef = useRef<Partial<FighterInput>>({});
  const p2BlockHeldRef = useRef(false);
  const p2MoveTouchRef = useRef<number>(0);
  const p2PendingTapRef = useRef<Partial<FighterInput>>({});
  const lastDirTapRef = useRef<{ code: string; time: number } | null>(null);
  const pausedRef = useRef(false);
  const finishedHandledRef = useRef(false);
  const activePointerButtonsRef = useRef<Map<number, string>>(new Map());
  const [activeButtons, setActiveButtons] = useState<Record<string, boolean>>({});
  const [showP2TouchPad, setShowP2TouchPad] = useState(false);

  const markButtonDown = (pointerId: number, btnId: string) => {
    activePointerButtonsRef.current.set(pointerId, btnId);
    setActiveButtons((prev) => (prev[btnId] ? prev : { ...prev, [btnId]: true }));
  };

  const markButtonUp = (pointerId: number) => {
    const btnId = activePointerButtonsRef.current.get(pointerId);
    if (!btnId) return;
    activePointerButtonsRef.current.delete(pointerId);
    let stillHeld = false;
    activePointerButtonsRef.current.forEach((v) => {
      if (v === btnId) stillHeld = true;
    });
    if (!stillHeld) {
      setActiveButtons((prev) => {
        if (!prev[btnId]) return prev;
        const next = { ...prev };
        delete next[btnId];
        return next;
      });
    }
  };

  const [snapshot, setSnapshot] = useState<FightSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(soundSynth.muted);
  const [cameraMode, setCameraMode] = useState<'auto' | 'back' | 'side'>(() => {
    try {
      const saved = localStorage.getItem('spirit_fighter_camera_mode_v2');
      if (saved === 'back' || saved === 'side' || saved === 'auto') return saved;
      return 'auto';
    } catch {
      return 'auto';
    }
  });
  const cameraModeRef = useRef<'auto' | 'back' | 'side'>(cameraMode);
  const effectiveBackFlipRef = useRef<boolean>(true);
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
  const [rageScreenFx, setRageScreenFx] = useState<{
    id: number;
    phase: 'launch' | 'impact';
    color: string;
    title: string;
    isEnemy: boolean;
  } | null>(null);
  const rageFxTimeoutRef = useRef<number | null>(null);

  // Initialize 3D Fighter Renderer + Sim Loop + Battle BGM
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

    const triggerRageScreenFx = (
      phase: 'launch' | 'impact',
      spiritId: SpiritId,
      isEnemy: boolean,
    ) => {
      if (rageFxTimeoutRef.current) {
        window.clearTimeout(rageFxTimeoutRef.current);
      }
      const sp = SPIRITS[spiritId];
      const color = sp.skins[0]?.auraHex || (isEnemy ? '#f43f5e' : '#facc15');
      setRageScreenFx({
        id: performance.now() + Math.random(),
        phase,
        color,
        title: phase === 'impact' ? 'LETUPAN ULTIMATE!' : `${sp.name.toUpperCase()} · RAGE ART`,
        isEnemy,
      });
      rageFxTimeoutRef.current = window.setTimeout(
        () => {
          setRageScreenFx(null);
        },
        phase === 'impact' ? 920 : 1080,
      );
    };

    const playEventAudio = (ev: DuelAudioEvent) => {
      if (ev.kind === 'hit') {
        const spId = ev.spiritId || 'guruh';
        if (ev.subKind === 'wall') {
          vibrateHit([65, 20, 95]);
          triggerHitFx('HANCUR!', '#ef4444', true);
        } else if (ev.subKind === 'counter') {
          soundSynth.playVariedHit({
            variant: 'counter',
            spiritId: spId,
            comboStep: ev.comboStep,
            isAirborne: ev.isAirborne,
            airStep: ev.airStep,
          });
          vibrateHit([50, 18, 80]);
          triggerHitFx('COUNTER!', '#f59e0b', true);
        } else if (ev.subKind === 'launcher') {
          soundSynth.playVariedHit({
            variant: 'launcher',
            spiritId: spId,
            comboStep: ev.comboStep,
            isAirborne: true,
            airStep: ev.airStep,
          });
          vibrateHit([48, 18, 72]);
          triggerHitFx('LAMBUNG!', '#fb923c', true);
        } else if (ev.subKind === 'heavy') {
          soundSynth.playVariedHit({
            variant: 'heavy',
            spiritId: spId,
            comboStep: ev.comboStep,
            isAirborne: ev.isAirborne,
            airStep: ev.airStep,
          });
          vibrateHit([45, 18, 68]);
          triggerHitFx('KRITIKAL!', '#facc15', true);
        } else {
          soundSynth.playVariedHit({
            variant: 'light',
            spiritId: spId,
            comboStep: ev.comboStep,
            isAirborne: ev.isAirborne,
            airStep: ev.airStep,
          });
          vibrateHit(32);
          triggerHitFx('KENA!', '#ffffff', false);
        }
      } else if (ev.kind === 'block') {
        soundSynth.playGuardBlock();
        vibrateHit(20);
        triggerHitFx('TANGKIS!', '#38bdf8', false);
      } else if (ev.kind === 'parry') {
        soundSynth.playParryRing();
        vibrateHit([28, 18, 52]);
        triggerHitFx('PARRY!!', '#22d3ee', true);
      } else if (ev.kind === 'summonCry' && ev.spiritId) {
        soundSynth.playSpiritSummonCry(ev.spiritId, ev.intensity ?? 0.9, Boolean(ev.isEnemy));
      } else if (ev.kind === 'airComboCry' && ev.spiritId) {
        soundSynth.playAirComboStandCry(ev.spiritId, ev.airStep ?? 1, Boolean(ev.isEnemy));
      } else if (ev.kind === 'wallCrash') {
        soundSynth.playWallCrashVariant(ev.spiritId, Boolean(ev.isStageBreak), Boolean(ev.isEnemy));
        vibrateHit(ev.isStageBreak ? [95, 25, 120] : [65, 20, 95]);
      } else if (ev.kind === 'specialReady' && ev.spiritId) {
        soundSynth.playSpecialReadyStinger(ev.spiritId);
      } else if (ev.kind === 'specialUnleash' && ev.spiritId) {
        const slot = ev.slot || 1;
        soundSynth.playStandRushShout(
          ev.isPlayer ? 'ora' : 'muda',
          ev.spiritId,
          slot === 3 ? 6 : 4,
          slot === 3 ? 0.12 : 0.03,
          ev.isPlayer ? 1.0 : 1.06,
        );
        vibrateHit([36, 16, 48]);
      } else if (ev.kind === 'rageStart' && ev.spiritId) {
        soundSynth.playUltimateBlast(ev.spiritId);
        soundSynth.playUltimateExplosion(ev.spiritId, 0.92);
        soundSynth.playStandRushShout(ev.isEnemy ? 'muda' : 'ora', ev.spiritId, 6, 0.16, ev.isEnemy ? 1.08 : 1.0);
        vibrateHit([60, 24, 85, 22, 110]);
        triggerRageScreenFx('launch', ev.spiritId, Boolean(ev.isEnemy));
      } else if (ev.kind === 'rageImpact' && ev.spiritId) {
        soundSynth.playUltimateImpact(ev.spiritId, ev.hitCount ?? 1, 1.15);
        soundSynth.playUltimateExplosion(ev.spiritId, 1.2);
        vibrateHit([95, 25, 70, 25, 130]);
        triggerHitFx('ULTIMATE!!', '#facc15', true);
        triggerRageScreenFx('impact', ev.spiritId, Boolean(ev.isEnemy));
      } else if (ev.kind === 'teamComboStart' && ev.spiritId) {
        soundSynth.playTeamComboAssault(ev.spiritId);
        vibrateHit([55, 20, 55, 20, 95]);
        triggerHitFx('ORA!! 5v5', '#e879f9', true);
      } else if (ev.kind === 'finisherStart' && ev.spiritId) {
        soundSynth.playUltimateBlast(ev.spiritId);
        soundSynth.playSpecialReadyStinger(ev.spiritId);
        vibrateHit([75, 25, 95]);
        triggerHitFx('PENGHABISAN!', '#f43f5e', true);
      } else if (ev.kind === 'finisherImpact' && ev.spiritId) {
        soundSynth.playUltimateImpact(ev.spiritId, 5, 1.25);
        soundSynth.playUltimateExplosion(ev.spiritId, 1.25);
        vibrateHit([110, 30, 85, 30, 145]);
        triggerHitFx('PENGHABISAN!!', '#facc15', true);
        triggerRageScreenFx('impact', ev.spiritId, Boolean(ev.isEnemy));
      } else if (ev.kind === 'ko') {
        soundSynth.playKoImpact();
        vibrateHit([120, 40, 140]);
        triggerHitFx('K.O.!!', '#ef4444', true);
      } else if (ev.kind === 'callout' && (ev.subKind === 'round' || ev.subKind === 'fight')) {
        soundSynth.playRoundBell();
      }
    };

    soundSynth.startBattleBgm();

    const renderer = new FighterThreeRenderer(host, arenaId);
    renderer.setCameraMode(cameraModeRef.current);
    rendererRef.current = renderer;

    // ONLINE SERVER-AUTHORITATIVE WEBSOCKET DUEL MODE
    if (onlineDuel) {
      const ws = onlineDuel.ws;
      const myRole = onlineDuel.role;
      onlineSnapRef.current = onlineDuel.initialSnapshot;
      renderer.updateSnapshot(onlineDuel.initialSnapshot);
      setSnapshot({ ...onlineDuel.initialSnapshot });
      setOpponentLeftMsg(null);

      let lastSig = '';
      let hudTick = 0;
      let inputSendTick = 0;
      let lastMoveSig = '';
      let rafId = 0;

      const onMessage = (ev: MessageEvent) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'pong' && typeof msg.ts === 'number') {
            setOnlinePingMs(Math.max(1, Date.now() - msg.ts));
          } else if (msg.type === 'duel:started') {
            finishedHandledRef.current = false;
            setRewards(null);
            setOpponentLeftMsg(null);
            const init = msg.snapshot as FightSnapshot;
            onlineSnapRef.current = init;
            rendererRef.current?.updateSnapshot(init);
            setSnapshot({ ...init });
          } else if (msg.type === 'duel:state') {
            const st = msg.snapshot as FightSnapshot;
            onlineSnapRef.current = st;
            rendererRef.current?.updateSnapshot(st);
            const events = (msg.events || []) as DuelAudioEvent[];
            for (let i = 0; i < events.length; i++) {
              playEventAudio(events[i]);
            }
            const sig = `${st.phase}|${st.round}|${st.winner}|${st.p1.hp}|${st.p2.hp}|${st.p1.comboHits}|${st.p2.comboHits}|${st.p1.specialCharges}|${st.p2.specialCharges}|${st.p1.airComboStep}|${st.p1.finisherUsed ? 1 : 0}|${st.p2.finisherUsed ? 1 : 0}|${st.callouts.length}|${st.alliedStands.length}|${st.finisherCutscene?.id ?? 0}|${st.finisherCutscene?.activeDialogueIdx ?? -1}|${st.finisherCutscene?.stage ?? ''}|${st.slowMoScale < 0.72 ? 1 : 0}`;
            if (sig !== lastSig || hudTick >= 0.055) {
              hudTick = 0;
              lastSig = sig;
              setSnapshot({
                ...st,
                p1: { ...st.p1 },
                p2: { ...st.p2 },
                callouts: st.callouts.length > 0 ? [...st.callouts] : st.callouts,
                alliedStands: st.alliedStands.length > 0 ? [...st.alliedStands] : st.alliedStands,
                mangaFx: st.mangaFx ? { ...st.mangaFx } : null,
                finisherCutscene: st.finisherCutscene
                  ? { ...st.finisherCutscene, dialogues: st.finisherCutscene.dialogues }
                  : null,
              });
            }
          } else if (msg.type === 'duel:opponent_left') {
            setOpponentLeftMsg(String(msg.reason || 'Lawan telah keluar dari arena.'));
          }
        } catch {
          // Ignore malformed packet
        }
      };

      const onClose = () => {
        setOpponentLeftMsg((prev) => prev || 'Sambungan ke server terputus.');
      };

      ws.addEventListener('message', onMessage);
      ws.addEventListener('close', onClose);
      const pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        }
      }, 2500);

      let lastTs = performance.now();
      const onlineLoop = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        hudTick += dt;
        inputSendTick += dt;

        const keys = heldKeysRef.current;
        let moveX = joystickVecRef.current.x;
        let moveY = -joystickVecRef.current.z;
        if (keys.KeyA || keys.ArrowLeft) moveX = -1;
        else if (keys.KeyD || keys.ArrowRight) moveX = 1;
        if (keys.KeyW || keys.ArrowUp) moveY = 1;
        else if (keys.KeyS || keys.ArrowDown) moveY = -1;

        const myFacing =
          myRole === 'p1'
            ? onlineSnapRef.current?.p1.facing ?? 1
            : onlineSnapRef.current?.p2.facing ?? -1;
        const rawMovingX = Math.abs(moveX) > 0.15;
        const viewIsBack =
          cameraModeRef.current === 'back'
            ? true
            : cameraModeRef.current === 'side'
              ? false
              : (rendererRef.current?.getEffectiveCameraView() ?? 'back') === 'back';
        if (!rawMovingX) {
          effectiveBackFlipRef.current = viewIsBack;
        }
        if (
          cameraModeRef.current === 'back' ||
          (cameraModeRef.current === 'auto' && effectiveBackFlipRef.current)
        ) {
          moveX *= myFacing;
        }

        const taps = pendingTapRef.current;
        const hasTap = Boolean(
          taps.punch ||
            taps.kick ||
            taps.airCombo ||
            taps.special1 ||
            taps.special2 ||
            taps.rageArt ||
            taps.teamCombo ||
            taps.finisher ||
            taps.dash,
        );
        const block = blockHeldRef.current || Boolean(keys.KeyL || keys.ShiftLeft);
        const moveSig = `${moveX.toFixed(2)}|${moveY.toFixed(2)}|${block ? 1 : 0}`;

        if (ws.readyState === WebSocket.OPEN && (hasTap || moveSig !== lastMoveSig || inputSendTick >= 0.06)) {
          lastMoveSig = moveSig;
          inputSendTick = 0;
          const cmd: FighterInput = {
            moveX,
            moveY,
            block,
            ...taps,
          };
          pendingTapRef.current = {};
          ws.send(JSON.stringify({ type: 'duel:input', input: cmd }));
        }

        rafId = requestAnimationFrame(onlineLoop);
      };
      rafId = requestAnimationFrame(onlineLoop);

      return () => {
        cancelAnimationFrame(rafId);
        clearInterval(pingTimer);
        ws.removeEventListener('message', onMessage);
        ws.removeEventListener('close', onClose);
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'duel:leave' }));
            ws.close();
          }
        } catch {
          // Ignore close errors
        }
        if (hitFxTimeoutRef.current) {
          window.clearTimeout(hitFxTimeoutRef.current);
          hitFxTimeoutRef.current = null;
        }
        if (rageFxTimeoutRef.current) {
          window.clearTimeout(rageFxTimeoutRef.current);
          rageFxTimeoutRef.current = null;
        }
        soundSynth.stopBattleBgm();
        renderer.dispose();
        rendererRef.current = null;
        engineRef.current = null;
      };
    }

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
      isMultiplayer ? p2SpiritOverride : undefined,
      {
        onHit: (kind, spiritId, comboStep, isAirborne, airStep) =>
          playEventAudio({ kind: 'hit', subKind: kind, spiritId, comboStep, isAirborne, airStep }),
        onBlock: () => playEventAudio({ kind: 'block' }),
        onParry: () => playEventAudio({ kind: 'parry' }),
        onSummonCry: (spiritId, isEnemy, intensity) =>
          playEventAudio({ kind: 'summonCry', spiritId, isEnemy, intensity }),
        onAirComboCry: (spiritId, airStep, isEnemy) =>
          playEventAudio({ kind: 'airComboCry', spiritId, airStep, isEnemy }),
        onWallCrash: (spiritId, isStageBreak, isEnemy) =>
          playEventAudio({ kind: 'wallCrash', spiritId, isStageBreak, isEnemy }),
        onSpecialReady: (spiritId) => playEventAudio({ kind: 'specialReady', spiritId }),
        onSpecialUnleash: (slot, spiritId, isPlayer) =>
          playEventAudio({ kind: 'specialUnleash', slot, spiritId, isPlayer }),
        onRageStart: (spiritId, isEnemy) =>
          playEventAudio({ kind: 'rageStart', spiritId, isEnemy }),
        onRageImpact: (spiritId, hitCount) =>
          playEventAudio({ kind: 'rageImpact', spiritId, hitCount }),
        onTeamComboStart: (leadSpiritId) =>
          playEventAudio({ kind: 'teamComboStart', spiritId: leadSpiritId }),
        onFinisherStart: (spiritId, isEnemy) =>
          playEventAudio({ kind: 'finisherStart', spiritId, isEnemy }),
        onFinisherImpact: (spiritId, isEnemy) =>
          playEventAudio({ kind: 'finisherImpact', spiritId, isEnemy }),
        onKo: () => playEventAudio({ kind: 'ko' }),
        onCallout: (kind) => playEventAudio({ kind: 'callout', subKind: kind }),
      },
      botDifficulty,
      isMultiplayer,
      arenaId,
    );
    engineRef.current = engine;
    renderer.updateSnapshot(engine.state);
    setSnapshot({ ...engine.state });

    let lastTs = performance.now();
    let hudTick = 0;
    let lastSig = '';
    let rafId = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!pausedRef.current && engineRef.current) {
        const keys = heldKeysRef.current;
        let moveX = joystickVecRef.current.x;
        let moveY = -joystickVecRef.current.z; // Joystick up (-z) -> jump (+y)
        if (keys.KeyA || (!isMultiplayer && keys.ArrowLeft)) moveX = -1;
        else if (keys.KeyD || (!isMultiplayer && keys.ArrowRight)) moveX = 1;
        // Keep horizontal input consistent with active view, updating flip only when neutral
        // so movement never reverses unexpectedly mid-hold during an auto camera sweep.
        const rawMovingX = Math.abs(moveX) > 0.15;
        const viewIsBack =
          cameraModeRef.current === 'back'
            ? true
            : cameraModeRef.current === 'side'
              ? false
              : (rendererRef.current?.getEffectiveCameraView() ?? 'back') === 'back';
        if (!rawMovingX) {
          effectiveBackFlipRef.current = viewIsBack;
        }
        if (cameraModeRef.current === 'back' || (cameraModeRef.current === 'auto' && effectiveBackFlipRef.current)) {
          moveX *= engineRef.current.state.p1.facing;
        }
        if (keys.KeyW || (!isMultiplayer && keys.ArrowUp)) moveY = 1;
        else if (keys.KeyS || (!isMultiplayer && keys.ArrowDown)) moveY = -1;

        const cmd: FighterInput = {
          moveX,
          moveY,
          block: blockHeldRef.current || Boolean(keys.KeyL || keys.ShiftLeft),
          ...pendingTapRef.current,
        };
        pendingTapRef.current = {};

        let p2Cmd: FighterInput | undefined;
        if (isMultiplayer) {
          let p2X = p2MoveTouchRef.current;
          let p2Y = 0;
          if (keys.ArrowLeft) p2X = -1;
          else if (keys.ArrowRight) p2X = 1;
          if (keys.ArrowUp) p2Y = 1;
          else if (keys.ArrowDown) p2Y = -1;
          p2Cmd = {
            moveX: p2X,
            moveY: p2Y,
            block: p2BlockHeldRef.current || Boolean(keys.Slash || keys.Numpad3 || keys.ShiftRight),
            ...p2PendingTapRef.current,
          };
          p2PendingTapRef.current = {};
        }

        engineRef.current.step(dt, cmd, p2Cmd);
        const st = engineRef.current.state;
        rendererRef.current?.updateSnapshot(st);

        hudTick += dt;
        const sig = `${st.phase}|${st.round}|${st.winner}|${st.stageNumber}|${st.arenaId}|${st.stageTransition?.toArenaId ?? ''}|${st.p1.hp}|${st.p2.hp}|${st.p1.comboHits}|${st.p2.comboHits}|${st.p1.specialCharges}|${st.p2.specialCharges}|${st.p1.airComboStep}|${st.p1.finisherUsed ? 1 : 0}|${st.p2.finisherUsed ? 1 : 0}|${st.p1.y > 0.35 || st.p2.y > 0.35 ? 1 : 0}|${st.callouts.length}|${st.mangaFx?.id ?? 0}|${st.cinematicBanner?.moveName ?? ''}|${st.alliedStands.length}|${st.finisherCutscene?.id ?? 0}|${st.finisherCutscene?.activeDialogueIdx ?? -1}|${st.finisherCutscene?.stage ?? ''}|${st.slowMoScale < 0.72 ? 1 : 0}`;
        const discreteChanged = sig !== lastSig;

        if (discreteChanged || hudTick >= 0.066) {
          hudTick = 0;
          lastSig = sig;
          setSnapshot({
            ...st,
            p1: { ...st.p1 },
            p2: { ...st.p2 },
            callouts: st.callouts.length > 0 ? [...st.callouts] : st.callouts,
            alliedStands: st.alliedStands.length > 0 ? [...st.alliedStands] : st.alliedStands,
            mangaFx: st.mangaFx ? { ...st.mangaFx } : null,
            finisherCutscene: st.finisherCutscene
              ? { ...st.finisherCutscene, dialogues: st.finisherCutscene.dialogues }
              : null,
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
  }, [mode, profile, botDifficulty, arenaId, isMultiplayer, p2SpiritOverride, onlineDuel]);

  // Pause/unpause Battle BGM alongside modals & HUD editor
  useEffect(() => {
    soundSynth.setBgmPaused(paused || hudEditMode || Boolean(rewards));
  }, [paused, hudEditMode, rewards]);

  // Match Finish -> Reward coins, diamonds, stars, capture defeated spirits, apply 3-round defeat cooldown (skip lock in friendly 2P)
  useEffect(() => {
    if (!snapshot || snapshot.phase !== 'match_over' || finishedHandledRef.current) return;
    finishedHandledRef.current = true;
    const won = isOnlineDuel && onlineDuel
      ? snapshot.winner === onlineDuel.role
      : mode === 'arcade'
        ? snapshot.opponentsDefeated >= 1
        : snapshot.winner === 'p1';
    const isPractice = mode === 'training' || mode === 'boss_training';
    const lostThreeRoundMatch = !isMultiplayer && !isOnlineDuel && !isPractice && snapshot.winner === 'p2';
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
  }, [mode, snapshot, onMatchFinished, isMultiplayer, isOnlineDuel, onlineDuel]);

  // Keyboard shortcuts for arena fighting controls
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
      } else if (e.code === 'KeyF' || e.code === 'KeyC') {
        pendingTapRef.current.airCombo = true;
      } else if (e.code === 'KeyU' || e.code === 'Digit1') {
        pendingTapRef.current.special1 = true;
      } else if (e.code === 'KeyI' || e.code === 'Digit2') {
        pendingTapRef.current.special2 = true;
      } else if (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Digit3') {
        e.preventDefault();
        pendingTapRef.current.rageArt = true;
      } else if (e.code === 'KeyT' || e.code === 'Digit4') {
        pendingTapRef.current.teamCombo = true;
      } else if (e.code === 'KeyG' || e.code === 'Digit5') {
        pendingTapRef.current.finisher = true;
      } else if (e.code === 'KeyQ') {
        pendingTapRef.current.dash = 'back';
      } else if (e.code === 'KeyE') {
        pendingTapRef.current.dash = 'fwd';
      } else if (isMultiplayer && (e.code === 'Semicolon' || e.code === 'Numpad1')) {
        p2PendingTapRef.current.punch = true;
      } else if (isMultiplayer && (e.code === 'Quote' || e.code === 'Numpad2')) {
        p2PendingTapRef.current.kick = true;
      } else if (isMultiplayer && (e.code === 'Backslash' || e.code === 'Numpad8')) {
        p2PendingTapRef.current.airCombo = true;
      } else if (isMultiplayer && (e.code === 'KeyO' || e.code === 'Numpad4')) {
        p2PendingTapRef.current.special1 = true;
      } else if (isMultiplayer && (e.code === 'KeyP' || e.code === 'Numpad5')) {
        p2PendingTapRef.current.special2 = true;
      } else if (isMultiplayer && (e.code === 'BracketLeft' || e.code === 'Numpad6')) {
        p2PendingTapRef.current.rageArt = true;
      } else if (isMultiplayer && (e.code === 'BracketRight' || e.code === 'Numpad7')) {
        p2PendingTapRef.current.teamCombo = true;
      } else if (isMultiplayer && (e.code === 'Equal' || e.code === 'Numpad9')) {
        p2PendingTapRef.current.finisher = true;
      } else if (isMultiplayer && (e.code === 'Period' || e.code === 'Numpad0')) {
        p2PendingTapRef.current.dash = 'auto';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = false;
    };

    const onBlur = () => {
      heldKeysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
      blockHeldRef.current = false;
      p2BlockHeldRef.current = false;
      p2MoveTouchRef.current = 0;
      activePointerButtonsRef.current.clear();
      setActiveButtons({});
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isMultiplayer]);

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
    markButtonUp(e.pointerId);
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
  const isPractice = mode === 'training' || mode === 'boss_training';
  const isBossTraining = mode === 'boss_training';
  const p1TeamPct = p1 ? Math.min(100, Math.round(p1.teamGauge)) : 0;
  const p1TeamReady = Boolean(p1 && (isPractice || p1.teamGauge >= 100));
  const p1FinisherReady = Boolean(
    p1 &&
      p2 &&
      snapshot?.phase === 'fight' &&
      !snapshot?.finisherCutscene &&
      !snapshot?.stageTransition &&
      !p1.finisherUsed &&
      p1.action !== 'ko' &&
      p2.action !== 'ko' &&
      (p1HpPct <= 30 || p2HpPct <= 30),
  );
  const p2FinisherReady = Boolean(
    p1 &&
      p2 &&
      snapshot?.phase === 'fight' &&
      !snapshot?.finisherCutscene &&
      !snapshot?.stageTransition &&
      !p2.finisherUsed &&
      p1.action !== 'ko' &&
      p2.action !== 'ko' &&
      (p1HpPct <= 30 || p2HpPct <= 30),
  );
  const p1SpecialLocked = Boolean(!isPractice && p1 && p1.specialCharges <= 0);
  const p1MaxSpecial = p1?.maxSpecialCharges || 3;
  const p2MaxSpecial = p2?.maxSpecialCharges || 3;
  const roundPips = Array.from({ length: snapshot?.maxRoundsToWin || (mode === 'arcade' ? 3 : 2) }, (_, idx) => idx);
  const latestCallout = snapshot?.callouts[snapshot.callouts.length - 1] || null;
  const maxRoundsTotal = (snapshot?.maxRoundsToWin || 2) * 2 - 1;
  const roundLabel =
    snapshot?.round && snapshot.round >= maxRoundsTotal ? 'RF' : `R${snapshot?.round || 1}`;

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#07050a] ${
        rageScreenFx?.phase === 'impact' || snapshot?.stageTransition ? 'animate-rage-shake' : ''
      }`}
    >
      {/* Isolated 3D WebGL Arena Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 h-full w-full" />

      {/* Cinematic Letterbox & Time-Dilation Vignette during Ultimate / Rage Slow-Motion */}
      {(snapshot?.slowMoScale ?? 1) < 0.72 && (
        <div className="pointer-events-none absolute inset-0 z-12 flex flex-col justify-between transition-opacity duration-150">
          <div className="h-7 sm:h-10 w-full bg-gradient-to-b from-black via-black/85 to-transparent" />
          <div
            className="flex-1"
            style={{
              boxShadow: 'inset 0 0 75px rgba(56,189,248,0.28)',
            }}
          />
          <div className="h-7 sm:h-10 w-full bg-gradient-to-t from-black via-black/85 to-transparent" />
        </div>
      )}

      {/* Dramatic Full-Screen Ultimate (Rage Art) Visual Explosion Overlay */}
      {rageScreenFx && (
        <div
          key={rageScreenFx.id}
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
        >
          {/* Spirit-colored pulsing vignette & glowing energy border */}
          <div
            className="animate-rage-vignette absolute inset-0"
            style={{
              background: `radial-gradient(circle at center, transparent 22%, ${rageScreenFx.color}55 68%, ${rageScreenFx.color}cc 100%)`,
              boxShadow: `inset 0 0 90px ${rageScreenFx.color}`,
            }}
          />
          {/* Brief blinding white-hot detonation flash */}
          <div
            className="animate-rage-flash absolute inset-0"
            style={{
              background:
                rageScreenFx.phase === 'impact'
                  ? `radial-gradient(circle at center, #ffffff 0%, #fef08a 38%, ${rageScreenFx.color}99 80%, transparent 100%)`
                  : `radial-gradient(circle at center, #ffffffcc 0%, ${rageScreenFx.color}55 55%, transparent 100%)`,
            }}
          />
          {/* Twin concentric viewport shockwave rings */}
          <div
            className="animate-rage-ring absolute left-1/2 top-1/2 h-[42vmax] w-[42vmax] rounded-full border-[6px]"
            style={{
              borderColor: '#fef08a',
              boxShadow: `0 0 42px ${rageScreenFx.color}, inset 0 0 36px ${rageScreenFx.color}`,
            }}
          />
          <div
            className="animate-rage-ring absolute left-1/2 top-1/2 h-[28vmax] w-[28vmax] rounded-full border-[4px]"
            style={{
              borderColor: '#ffffff',
              animationDelay: '0.08s',
              boxShadow: `0 0 28px ${rageScreenFx.color}`,
            }}
          />
          {/* Sweeping diagonal anime energy slash streaks along upper/lower thirds */}
          <div
            className="animate-rage-slash absolute left-0 top-[20%] h-2.5 w-full"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${rageScreenFx.color} 35%, #ffffff 55%, ${rageScreenFx.color} 80%, transparent 100%)`,
              boxShadow: `0 0 24px ${rageScreenFx.color}`,
            }}
          />
          <div
            className="animate-rage-slash absolute left-0 bottom-[22%] h-2 w-full"
            style={{
              animationDelay: '0.06s',
              background: `linear-gradient(90deg, transparent 0%, #fef08a 30%, #ffffff 55%, ${rageScreenFx.color} 82%, transparent 100%)`,
              boxShadow: `0 0 20px ${rageScreenFx.color}`,
            }}
          />
          {/* High-impact Ultimate Edge Banner */}
          <div className="absolute inset-x-0 top-[14%] sm:top-[16%] flex justify-center px-4">
            <div
              className="animate-rage-banner border-2 border-white bg-black/82 px-5 py-1.5 sm:px-8 sm:py-2"
              style={{
                boxShadow: `0 0 36px ${rageScreenFx.color}, 5px 5px 0 ${rageScreenFx.color}`,
              }}
            >
              <div className="font-display text-lg sm:text-3xl font-bold uppercase tracking-[0.2em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                {rageScreenFx.title}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Subtle Crimson-Vignette Scrim for HUD legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />

      {/* Compact Top Hit Impact Badge (never flashes or obscures the fighters) */}
      {hitImpactFx && (
        <div
          key={hitImpactFx.id}
          className="animate-hit-pop pointer-events-none absolute left-1/2 top-[13%] z-15 -translate-x-1/2"
        >
          <div
            className="border-2 border-black bg-black/82 px-3 py-0.5 -skew-x-[12deg] shadow-[3px_3px_0_#000]"
            style={{ borderColor: hitImpactFx.color }}
          >
            <span
              className="font-display text-sm sm:text-lg font-bold uppercase tracking-widest drop-shadow-[1px_1px_0_#000]"
              style={{ color: hitImpactFx.color }}
            >
              {hitImpactFx.label}
            </span>
          </div>
        </div>
      )}

      {/* Top Broadcast HUD */}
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
                {!isPractice && (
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
                      style={{ width: `${isPractice ? 100 : p1TeamPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[9px] font-bold text-amber-200">
                    {isPractice ? 'SIAP' : `${p1TeamPct}%`}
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
              {isBossTraining ? 'BOSS' : mode === 'training' ? 'LATIH' : roundLabel}
            </span>
            <span className="font-mono-num text-xl sm:text-2xl font-bold leading-none text-white">
              {isPractice ? '∞' : Math.ceil(snapshot?.roundTimer || 0)}
            </span>
          </div>
          {mode === 'arcade' && snapshot ? (
            <div className="mt-1 -skew-x-[12deg] border border-amber-500/70 bg-[#120709]/90 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300 shadow">
              LAWAN #{snapshot.stageNumber} · ×{snapshot.enemyPowerScale.toFixed(2)} · TEWAS {snapshot.opponentsDefeated}
            </div>
          ) : isBossTraining && snapshot ? (
            <div className="mt-1 -skew-x-[12deg] border border-amber-400/80 bg-red-950/90 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.4)]">
              BOSS MEGA LV.10 · TUMBANG {snapshot.p1Stats.kos}
            </div>
          ) : null}
          <div className="mt-0.5 flex items-center gap-1.5 text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">
            {isOnlineDuel && onlineDuel ? (
              <span className="text-emerald-300">
                ONLINE · {onlineDuel.room.roomId} ({onlineDuel.role.toUpperCase()})
                {onlinePingMs !== null ? ` · ${onlinePingMs}ms` : ''}
              </span>
            ) : isMultiplayer ? (
              <span className="text-amber-300">2P · P1 vs P2</span>
            ) : (
              <span className={BOT_DIFFICULTY_MAP[botDifficulty].textClass}>
                BOT: {BOT_DIFFICULTY_MAP[botDifficulty].label}
              </span>
            )}
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-300">{ARENA_STAGE_MAP[snapshot?.arenaId || arenaId].shortName}</span>
          </div>
          {(snapshot?.slowMoScale ?? 1) < 0.72 && (
            <div className="mt-0.5 rounded border border-amber-300/90 bg-black/90 px-2 py-0.5 font-display text-[8px] sm:text-[9px] font-bold uppercase tracking-[0.22em] text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.5)]">
              GERAK PERLAHAN · SINEMATIK
            </div>
          )}
          <div className="pointer-events-auto mt-1 flex items-center gap-1">
            {isMultiplayer && (
              <button
                onClick={() => setShowP2TouchPad((v) => !v)}
                aria-label="Pad Sentuh P2"
                className={`flex h-6 items-center rounded border px-1.5 text-[9px] font-bold uppercase cursor-pointer ${
                  showP2TouchPad
                    ? 'border-rose-400 bg-rose-950/85 text-rose-200'
                    : 'border-red-900/80 bg-black/80 text-zinc-200 hover:border-rose-400'
                }`}
              >
                Pad P2
              </button>
            )}
            <button
              onClick={() => {
                const next: 'auto' | 'back' | 'side' =
                  cameraMode === 'auto' ? 'back' : cameraMode === 'back' ? 'side' : 'auto';
                cameraModeRef.current = next;
                setCameraMode(next);
                rendererRef.current?.setCameraMode(next);
                try {
                  localStorage.setItem('spirit_fighter_camera_mode_v2', next);
                } catch {
                  // Ignore storage errors
                }
              }}
              aria-label="Tukar Kamera"
              className={`flex h-6 items-center gap-1 rounded border px-1.5 text-[9px] font-bold uppercase tracking-wider cursor-pointer ${
                cameraMode === 'auto' || cameraMode === 'back'
                  ? 'border-amber-400 bg-amber-950/85 text-amber-200'
                  : 'border-red-900/80 bg-black/80 text-zinc-200 hover:border-amber-400'
              }`}
            >
              <Camera className="h-3 w-3" />
              <span>{cameraMode === 'auto' ? 'Auto' : cameraMode === 'back' ? 'Belakang' : 'Tepi'}</span>
            </button>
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
            <div
              className={`relative h-4 sm:h-5 w-full skew-x-[14deg] overflow-hidden border bg-black/80 ${
                isBossTraining
                  ? 'border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                  : 'border-red-400/75 shadow-[0_2px_10px_rgba(0,0,0,0.75)]'
              }`}
            >
              <div
                className="absolute inset-y-0 right-0 bg-amber-300/80 transition-[width] duration-150"
                style={{ width: `${p2WhitePct}%` }}
              />
              <div
                className={`absolute inset-y-0 right-0 transition-[width] duration-75 ${
                  isBossTraining
                    ? 'bg-gradient-to-l from-purple-700 via-red-600 to-amber-300'
                    : 'bg-gradient-to-l from-red-600 via-rose-500 to-amber-400'
                }`}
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
            {!isPractice && p2 && (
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

      {/* Round / KO Callout Banner positioned high so center fight stays completely clear */}
      {latestCallout &&
        !snapshot?.cinematicBanner &&
        !snapshot?.mangaFx &&
        !snapshot?.stageTransition &&
        !snapshot?.finisherCutscene &&
        snapshot?.phase !== 'next_challenger' && (
          <div className="pointer-events-none absolute inset-x-0 top-[15%] z-20 flex flex-col items-center justify-center">
            <div
              key={latestCallout.id}
              className="animate-ritual-scene -skew-x-[12deg] px-4 py-0.5 text-center"
            >
              <div
                className={`font-display text-xl sm:text-3xl font-bold uppercase tracking-wider drop-shadow-[0_3px_14px_rgba(0,0,0,0.95)] ${
                  latestCallout.kind === 'ko' || latestCallout.kind === 'wall_splat'
                    ? 'text-red-500'
                    : latestCallout.kind === 'stage_transition'
                      ? 'text-amber-300'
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
                <div className="mt-0.5 text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-zinc-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                  {latestCallout.subtitle}
                </div>
              )}
            </div>
          </div>
        )}

      {/* Dramatic Destructible Wall Shatter -> Arena Transition Overlay */}
      {snapshot?.stageTransition && (
        <div
          key={snapshot.stageTransition.id}
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
        >
          {/* Impact Flash radiating from shattered wall edge */}
          <div
            className="animate-wall-flash absolute inset-0"
            style={{
              background:
                snapshot.stageTransition.dir < 0
                  ? 'radial-gradient(circle at 12% 52%, #ffffff 0%, #fef08a 24%, rgba(249,115,22,0.72) 60%, transparent 100%)'
                  : 'radial-gradient(circle at 88% 52%, #ffffff 0%, #fef08a 24%, rgba(249,115,22,0.72) 60%, transparent 100%)',
            }}
          />
          {/* Cinematic Transition Curtain */}
          <div
            className="animate-wall-curtain absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(10,5,12,0.92) 0%, rgba(154,52,18,0.42) 50%, rgba(10,5,12,0.92) 100%)',
            }}
          />
          {/* Shattered Fissure Crack SVG centered on impact wall side */}
          <svg
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="animate-wall-crack absolute inset-0 h-full w-full opacity-90"
            style={{
              transform: snapshot.stageTransition.dir < 0 ? 'scaleX(-1)' : undefined,
            }}
          >
            <g stroke="#fde047" strokeWidth="4" fill="none" strokeLinecap="round">
              <polyline points="940,300 790,260 660,180 510,140 360,65" />
              <polyline points="940,300 760,335 610,415 440,460 280,545" />
              <polyline points="940,300 720,295 530,315 350,275" />
              <polyline points="660,180 620,90 540,30" />
              <polyline points="610,415 585,510 510,575" />
            </g>
          </svg>
          {/* Flying Shatter Shards */}
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="animate-wall-shard absolute h-4 w-32 sm:w-48 bg-gradient-to-r from-amber-200 via-orange-500 to-transparent shadow-[0_0_18px_#f97316]"
              style={{
                top: `${18 + idx * 14}%`,
                left: '-12%',
                animationDelay: `${idx * 40}ms`,
              }}
            />
          ))}
          {/* Slam Banner */}
          <div className="absolute inset-x-0 top-[20%] flex flex-col items-center justify-center">
            <div className="animate-wall-banner border-y-2 border-amber-300 bg-black/92 px-10 py-3 text-center shadow-[0_0_45px_rgba(249,115,22,0.75)]">
              <div className="font-display text-2xl sm:text-5xl font-bold uppercase tracking-[0.18em] text-amber-300 drop-shadow-[0_4px_16px_rgba(234,88,12,0.95)]">
                TEMBUS DINDING!
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-white">
                PINDAH KE {ARENA_STAGE_MAP[snapshot.stageTransition.toArenaId].shortName.toUpperCase()}
              </div>
            </div>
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

      {/* Dramatic Finisher Cutscene + Multi-Turn Spirit Dialogue Overlay */}
      {snapshot?.finisherCutscene && (() => {
        const fc = snapshot.finisherCutscene;
        const activeLine = fc.dialogues[fc.activeDialogueIdx] || fc.dialogues[0];
        const stageLabel =
          fc.stage === 'clash_talk'
            ? 'KONFRONTASI AKHIR'
            : fc.stage === 'barrage'
              ? 'SERBUAN ROH PENJAGA!'
              : 'PUKULAN PENGHABISAN!!';
        const isVictimSpeaking = activeLine?.speaker === 'victim';
        const accentBorder = isVictimSpeaking ? 'border-rose-500' : 'border-amber-400';
        const accentBadge = isVictimSpeaking
          ? 'bg-rose-600/90 text-white'
          : 'bg-amber-400 text-black';

        return (
          <div
            key={fc.id}
            className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between"
          >
            {/* Cinematic Top Letterbox + Finisher Move Title */}
            <div className="flex flex-col items-center bg-gradient-to-b from-black via-black/90 to-transparent pt-2 sm:pt-3 pb-5 px-4">
              <div className="flex items-center gap-2 rounded-full border border-rose-500/80 bg-black/85 px-3 py-0.5 shadow-[0_0_24px_rgba(244,63,94,0.65)]">
                <Skull className="h-3.5 w-3.5 text-rose-400" />
                <span className="font-display text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-amber-300">
                  KOMBO PENGHABISAN · {stageLabel}
                </span>
              </div>
              <div className="mt-1 font-display text-lg sm:text-2xl font-bold uppercase tracking-[0.16em] text-white drop-shadow-[0_3px_12px_rgba(244,63,94,0.9)]">
                {fc.moveName}
              </div>
            </div>

            {/* Cinematic Bottom Letterbox + Sequential Fighter/Spirit Dialogue Card */}
            {activeLine && (
              <div className="bg-gradient-to-t from-black via-black/92 to-transparent px-3 sm:px-8 pb-4 sm:pb-7 pt-6">
                <div
                  key={`${fc.id}-${fc.activeDialogueIdx}`}
                  className={`mx-auto flex w-full max-w-2xl items-center gap-3 sm:gap-4 rounded-xl border-2 ${accentBorder} bg-[#0e060b]/92 px-3 py-2.5 sm:px-5 sm:py-3.5 shadow-[0_8px_36px_rgba(0,0,0,0.92)] ${
                    isVictimSpeaking ? 'flex-row-reverse text-right' : 'text-left'
                  }`}
                >
                  <div
                    className={`relative h-14 w-14 sm:h-18 sm:w-18 shrink-0 overflow-hidden rounded-lg border-2 ${accentBorder} bg-black shadow-lg`}
                  >
                    <SpiritFacePortrait
                      spiritId={activeLine.spiritId}
                      level={activeLine.spiritLevel}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-center gap-2 ${
                        isVictimSpeaking ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${accentBadge}`}
                      >
                        {isVictimSpeaking ? 'LAWAN' : 'PENYERANG'}
                      </span>
                      <span className="truncate font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-200">
                        {activeLine.speakerName}
                      </span>
                    </div>
                    <p className="mt-1 text-sm sm:text-lg font-bold leading-snug text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                      “{activeLine.text}”
                    </p>
                    <div
                      className={`mt-2 flex items-center gap-1.5 ${
                        isVictimSpeaking ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {fc.dialogues.map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === fc.activeDialogueIdx
                              ? 'w-7 bg-amber-300'
                              : idx < fc.activeDialogueIdx
                                ? 'w-3 bg-rose-400/80'
                                : 'w-3 bg-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Compact Corner Skill Toast (ZERO full-screen overlay or speedlines — fight stays 100% open!) */}
      {(snapshot?.mangaFx || snapshot?.cinematicBanner) && (() => {
        const fx = snapshot?.mangaFx;
        const cine = snapshot?.cinematicBanner;
        const activeSide = fx?.side || cine?.side || 'p1';
        const attackerSpiritId = fx?.spiritId || cine?.spiritId || 'guruh';
        const attackerLevel = activeSide === 'p1' ? p1?.spiritLevel || 1 : p2?.spiritLevel || 1;
        const cutKey = fx?.id || cine?.moveName || 'skilltoast';
        const isTeam = fx?.kind === 'team_combo';
        const accentHex = isTeam ? '#e879f9' : activeSide === 'p1' ? '#facc15' : '#f43f5e';
        const labelTitle = isTeam
          ? 'KOMBO 5v5'
          : cine
            ? 'ULTIMATE'
            : 'SPECIAL';
        const moveLine = cine?.moveName || fx?.subText || '';

        return (
          <div
            key={cutKey}
            className={`animate-skill-toast pointer-events-none absolute top-[72px] sm:top-[84px] z-20 ${
              activeSide === 'p1' ? 'left-2 sm:left-4' : 'right-2 sm:right-4'
            }`}
          >
            <div
              className={`flex max-w-[230px] sm:max-w-[300px] items-center gap-2 border border-black bg-black/80 px-2 py-1 ${
                activeSide === 'p1' ? '-skew-x-[10deg]' : 'flex-row-reverse skew-x-[10deg] text-right'
              }`}
              style={{ boxShadow: `3px 3px 0 ${accentHex}` }}
            >
              {fx?.allies && fx.allies.length > 1 ? (
                <div className="flex items-center -space-x-1.5 shrink-0">
                  {fx.allies.slice(0, 5).map((spId) => (
                    <div
                      key={spId}
                      className="h-7 w-6 overflow-hidden border border-black bg-zinc-950"
                    >
                      <SpiritFacePortrait spiritId={spId} level={8} className="h-full w-full" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-8 w-8 shrink-0 overflow-hidden border border-black bg-zinc-950">
                  <SpiritFacePortrait spiritId={attackerSpiritId} level={attackerLevel} className="h-full w-full" />
                </div>
              )}
              <div className="min-w-0">
                <div
                  className="truncate text-[9px] font-bold uppercase tracking-wider"
                  style={{ color: accentHex }}
                >
                  {labelTitle} · {activeSide === 'p1' ? 'ORA ORA!' : 'MUDA MUDA!'}
                </div>
                <div className="truncate font-display text-[11px] sm:text-xs font-bold uppercase leading-tight text-white">
                  {moveLine}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Training & Boss Training Mode Utility Buttons */}
      {isPractice && !hudEditMode && !paused && (
        <div className="pointer-events-auto absolute left-3 top-[68px] sm:top-[76px] z-10 flex flex-wrap gap-1.5">
          <button
            onClick={() => {
              const eng = engineRef.current;
              if (!eng) return;
              eng.setTrainingAutoDummy(!eng.state.trainingAutoDummy);
            }}
            className="rounded border border-red-800/80 bg-black/80 px-2.5 py-1 text-[10px] font-bold text-zinc-100 hover:border-amber-400 cursor-pointer"
          >
            {snapshot?.trainingAutoDummy ? (isBossTraining ? 'AI: Boss' : 'AI: Lawan') : 'AI: Patung'}
          </button>
          {isBossTraining && (
            <button
              onClick={() => {
                engineRef.current?.cycleTrainingBoss();
              }}
              className="rounded border border-red-500/80 bg-red-950/85 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:border-amber-300 cursor-pointer"
            >
              Tukar Boss
            </button>
          )}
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

      {/* Customizable Draggable Fighting Controls HUD Layer (hidden cleanly during Finisher Cutscene) */}
      <div
        ref={hudLayerRef}
        className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-200 ${
          snapshot?.finisherCutscene && !hudEditMode ? 'opacity-0 pointer-events-none' : ''
        }`}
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

        {/* Punch (P) — Joystick-Aimed Dial-a-Combo Jab/Cross/Uppercut */}
        <div
          style={{ ...controlStyle('punch'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('punch', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'punch');
              pendingTapRef.current.punch = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'punch' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`flex h-16 w-16 sm:h-[72px] sm:w-[72px] flex-col items-center justify-center rounded-full border-2 border-amber-300/90 bg-gradient-to-b from-amber-500/90 to-red-700/95 text-white shadow-[0_6px_18px_rgba(245,158,11,0.45)] transition-transform cursor-pointer ${
              activeButtons.punch ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'
            }`}
          >
            <Swords className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="font-display text-[10px] font-bold tracking-wider">TUMBUK</span>
          </button>
        </div>

        {/* Kick (K) — Joystick-Aimed Roundhouse / Low Sweep / Air Kick */}
        <div
          style={{ ...controlStyle('kick'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('kick', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'kick');
              pendingTapRef.current.kick = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'kick' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border-2 border-red-400/90 bg-gradient-to-b from-red-600/90 to-red-950/95 text-white shadow-[0_6px_16px_rgba(220,38,38,0.45)] transition-transform cursor-pointer ${
              activeButtons.kick ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'
            }`}
          >
            <Flame className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[9px] font-bold tracking-wider">TENDANG</span>
          </button>
        </div>

        {/* Dedicated Air Combo Launcher & Chain Button (UDARA) */}
        <div
          style={{ ...controlStyle('airCombo'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('airCombo', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'airCombo');
              pendingTapRef.current.airCombo = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'airCombo' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 text-white cursor-pointer transition ${
              (p1?.y ?? 0) > 0.35 || (p2?.y ?? 0) > 0.35
                ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 via-teal-600 to-cyan-900 shadow-[0_0_22px_rgba(52,211,153,0.85)]'
                : 'border-teal-300/90 bg-gradient-to-b from-teal-600/92 to-cyan-950/95 shadow-[0_5px_15px_rgba(20,184,166,0.5)]'
            } ${activeButtons.airCombo ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
          >
            <Wind className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] font-bold leading-none tracking-wider">UDARA</span>
            {(p1?.airComboStep ?? 0) > 0 && (
              <span className="font-mono-num text-[7px] font-bold text-amber-200 leading-none">
                {p1?.airComboStep}/4
              </span>
            )}
          </button>
        </div>

        {/* Block / Just-Frame Parry (BLK) */}
        <div
          style={{ ...controlStyle('block'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('block', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'block');
              blockHeldRef.current = true;
            }
          }}
          onPointerUp={(e) => {
            markButtonUp(e.pointerId);
            blockHeldRef.current = false;
          }}
          onPointerLeave={(e) => {
            markButtonUp(e.pointerId);
            blockHeldRef.current = false;
          }}
          onPointerCancel={(e) => {
            markButtonUp(e.pointerId);
            blockHeldRef.current = false;
          }}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'block' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 border-sky-400/90 bg-gradient-to-b from-sky-700/90 to-slate-950/95 text-sky-100 shadow-[0_4px_14px_rgba(56,189,248,0.4)] transition-transform cursor-pointer ${
              activeButtons.block ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'
            }`}
          >
            <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] font-bold tracking-wider">TANGKIS</span>
          </button>
        </div>

        {/* Single Directional Dash (Joystick + DASH = forward / backward / sky-dash) */}
        <div
          style={{ ...controlStyle('dash'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('dash', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'dash');
              pendingTapRef.current.dash = 'auto';
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'dash' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 border-cyan-400/90 bg-gradient-to-b from-cyan-600/90 to-slate-950/95 text-cyan-100 shadow-[0_4px_14px_rgba(34,211,238,0.42)] transition-transform cursor-pointer ${
              activeButtons.dash ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'
            }`}
          >
            <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] font-bold tracking-wider">DASH</span>
          </button>
        </div>

        {/* Spirit Special 1 (S1 — Max 3 uses per round) */}
        <div
          style={{ ...controlStyle('skill1'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('skill1', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'skill1');
              if (!p1SpecialLocked) pendingTapRef.current.special1 = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'skill1' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={p1SpecialLocked && !hudEditMode}
            style={{ touchAction: 'none' }}
            className={`relative flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1SpecialLocked
                ? 'border-zinc-700 bg-zinc-950/90 text-zinc-500 opacity-55 grayscale cursor-not-allowed'
                : 'border-purple-400/90 bg-[#1a0d26]/95 text-purple-100 cursor-pointer'
            } ${activeButtons.skill1 && !p1SpecialLocked ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
          >
            <span className="font-display text-xs font-bold leading-none">S1</span>
            <span className="font-mono-num text-[8px] font-bold text-purple-200">
              {isPractice ? '∞' : p1SpecialLocked ? 'HABIS' : `${p1?.specialCharges ?? 3}/${p1MaxSpecial}`}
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
          style={{ ...controlStyle('skill2'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('skill2', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'skill2');
              if (!p1SpecialLocked) pendingTapRef.current.special2 = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'skill2' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={p1SpecialLocked && !hudEditMode}
            style={{ touchAction: 'none' }}
            className={`relative flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1SpecialLocked
                ? 'border-zinc-700 bg-zinc-950/90 text-zinc-500 opacity-55 grayscale cursor-not-allowed'
                : 'border-rose-400/90 bg-[#2b0b12]/95 text-rose-100 cursor-pointer'
            } ${activeButtons.skill2 && !p1SpecialLocked ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
          >
            <span className="font-display text-xs font-bold leading-none">S2</span>
            <span className="font-mono-num text-[8px] font-bold text-rose-200">
              {isPractice ? '∞' : p1SpecialLocked ? 'HABIS' : `${p1?.specialCharges ?? 3}/${p1MaxSpecial}`}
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
          style={{ ...controlStyle('teamCombo'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('teamCombo', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'teamCombo');
              if (p1TeamReady) pendingTapRef.current.teamCombo = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'teamCombo' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={!p1TeamReady && !hudEditMode}
            style={{ touchAction: 'none' }}
            className={`relative flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1TeamReady
                ? 'border-amber-300 bg-gradient-to-b from-fuchsia-600 via-purple-700 to-indigo-950 text-white shadow-[0_0_22px_rgba(217,70,239,0.85)] cursor-pointer'
                : 'border-fuchsia-950/90 bg-[#13071c]/90 text-fuchsia-300/70 opacity-75 cursor-not-allowed'
            } ${activeButtons.teamCombo && p1TeamReady ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
          >
            <Users className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[8px] sm:text-[9px] font-bold leading-none tracking-wider">
              5v5 ROH
            </span>
            <span className="font-mono-num text-[7px] font-bold text-amber-200">
              {isPractice ? '∞' : p1TeamReady ? 'SIAP' : `${p1TeamPct}%`}
            </span>
          </button>
        </div>

        {/* RAGE ART / FATAL BLOW (Ultimate) */}
        <div
          style={{ ...controlStyle('rage'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('rage', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'rage');
              pendingTapRef.current.rageArt = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'rage' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            style={{ touchAction: 'none' }}
            className={`relative flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition-transform cursor-pointer ${
              p1RageReady
                ? 'border-yellow-300 bg-gradient-to-b from-red-600 via-orange-600 to-amber-500 text-white shadow-[0_0_24px_rgba(251,191,36,0.9)]'
                : 'border-red-900/80 bg-[#140709]/92 text-zinc-400'
            } ${activeButtons.rage ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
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

        {/* SPECIAL FINISHER COMBO (Penghabisan — unlocks ONLY when P1 or P2 HP <= 30%, 1x/Round) */}
        <div
          style={{ ...controlStyle('finisher'), touchAction: 'none' }}
          onPointerDown={(e) => {
            if (hudEditMode) startControlDrag('finisher', e);
            else {
              e.stopPropagation();
              e.preventDefault();
              markButtonDown(e.pointerId, 'finisher');
              if (p1FinisherReady) pendingTapRef.current.finisher = true;
            }
          }}
          onPointerUp={(e) => markButtonUp(e.pointerId)}
          onPointerCancel={(e) => markButtonUp(e.pointerId)}
          className={`pointer-events-auto absolute select-none ${
            hudEditMode && selectedControl === 'finisher' ? 'ring-2 ring-amber-300 rounded-full' : ''
          }`}
        >
          <button
            type="button"
            disabled={!p1FinisherReady && !hudEditMode}
            style={{ touchAction: 'none' }}
            className={`relative flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center overflow-hidden rounded-full border-2 transition ${
              p1FinisherReady
                ? 'animate-pulse border-amber-200 bg-gradient-to-b from-rose-600 via-red-700 to-amber-500 text-white shadow-[0_0_26px_rgba(244,63,94,0.95)] cursor-pointer'
                : 'border-zinc-800 bg-[#12070c]/88 text-zinc-500 opacity-65 cursor-not-allowed'
            } ${activeButtons.finisher && p1FinisherReady ? 'scale-90 brightness-125 ring-2 ring-white/80' : 'active:scale-90'}`}
          >
            <Skull className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="font-display text-[7px] sm:text-[8px] font-bold leading-none tracking-wider">
              AKHIR
            </span>
            <span className="font-mono-num text-[7px] font-bold text-amber-200 leading-none">
              {p1?.finisherUsed ? 'DIGUNA' : p1FinisherReady ? 'SIAP!' : '≤30% HP'}
            </span>
          </button>
        </div>

        {/* Optional Compact P2 Touch Pad for Same-Device Mobile/Tablet Multiplayer */}
        {isMultiplayer && showP2TouchPad && !hudEditMode && (
          <div style={{ touchAction: 'none' }} className="pointer-events-auto absolute right-2 top-[76px] z-25 flex flex-col items-end gap-1 rounded-lg border border-rose-500/70 bg-black/78 p-1.5 select-none">
            <div className="text-[8px] font-bold uppercase tracking-wider text-rose-300">
              KAWALAN P2
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2MoveTouchRef.current = -1; }}
                onPointerUp={() => (p2MoveTouchRef.current = 0)}
                onPointerLeave={() => (p2MoveTouchRef.current = 0)}
                onPointerCancel={() => (p2MoveTouchRef.current = 0)}
                className="h-8 w-8 rounded border border-rose-400/70 bg-rose-950/80 text-[10px] font-bold text-white active:scale-90 cursor-pointer"
              >
                ◀
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2MoveTouchRef.current = 1; }}
                onPointerUp={() => (p2MoveTouchRef.current = 0)}
                onPointerLeave={() => (p2MoveTouchRef.current = 0)}
                onPointerCancel={() => (p2MoveTouchRef.current = 0)}
                className="h-8 w-8 rounded border border-rose-400/70 bg-rose-950/80 text-[10px] font-bold text-white active:scale-90 cursor-pointer"
              >
                ▶
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.dash = 'auto'; }}
                className="h-8 px-2 rounded border border-cyan-400/70 bg-cyan-950/80 text-[9px] font-bold text-cyan-200 active:scale-90 cursor-pointer"
              >
                DASH
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2BlockHeldRef.current = true; }}
                onPointerUp={() => (p2BlockHeldRef.current = false)}
                onPointerLeave={() => (p2BlockHeldRef.current = false)}
                onPointerCancel={() => (p2BlockHeldRef.current = false)}
                className="h-8 px-2 rounded border border-sky-400/70 bg-sky-950/80 text-[9px] font-bold text-sky-200 active:scale-90 cursor-pointer"
              >
                BLK
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.punch = true; }}
                className="h-8 px-2 rounded border border-amber-400/80 bg-amber-900/80 text-[9px] font-bold text-white active:scale-90 cursor-pointer"
              >
                P
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.kick = true; }}
                className="h-8 px-2 rounded border border-orange-400/80 bg-orange-900/80 text-[9px] font-bold text-white active:scale-90 cursor-pointer"
              >
                K
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.airCombo = true; }}
                className="h-8 px-2 rounded border border-emerald-400/80 bg-teal-900/85 text-[9px] font-bold text-emerald-200 active:scale-90 cursor-pointer"
              >
                UDARA
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.special1 = true; }}
                className="h-8 px-2 rounded border border-purple-400/80 bg-purple-950/80 text-[9px] font-bold text-purple-200 active:scale-90 cursor-pointer"
              >
                S1
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); p2PendingTapRef.current.rageArt = true; }}
                className="h-8 px-2 rounded border border-yellow-400/80 bg-red-900/90 text-[9px] font-bold text-yellow-200 active:scale-90 cursor-pointer"
              >
                RAGE
              </button>
              <button
                type="button"
                disabled={!p2FinisherReady}
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  if (p2FinisherReady) p2PendingTapRef.current.finisher = true;
                }}
                className={`h-8 px-2 rounded border text-[9px] font-bold active:scale-90 ${
                  p2FinisherReady
                    ? 'border-amber-300 bg-rose-700 text-white cursor-pointer'
                    : 'border-zinc-700 bg-zinc-900/80 text-zinc-500 opacity-60 cursor-not-allowed'
                }`}
              >
                AKHIR
              </button>
            </div>
          </div>
        )}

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
              A/D Gerak · 2×A/D atau Q/E Elak · S+Elak Gelongsor · W Lompat 2× · Dekat Dinding+W Lompat Dinding · J Tumbuk · K Tendang · L Tangkis/Parry · U/I Special (3×/Ronde) · R Rage Art · T Kombo 5v5 · G Penghabisan (HP ≤30%)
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
                disabled={Boolean(rewards.lockedSpiritUntilMs) || (isOnlineDuel && onlineDuel?.role === 'p2')}
                onClick={() => {
                  if (isOnlineDuel && onlineDuel) {
                    if (onlineDuel.ws.readyState === WebSocket.OPEN) {
                      onlineDuel.ws.send(JSON.stringify({ type: 'duel:rematch' }));
                    }
                  } else {
                    onPlayAgainOffline();
                  }
                }}
                className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 cursor-pointer"
              >
                {rewards.lockedSpiritUntilMs
                  ? 'Spirit Rehat'
                  : isOnlineDuel && onlineDuel?.role === 'p2'
                    ? 'Tunggu Hos'
                    : t.playAgain}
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

      {/* Online Opponent Disconnect Notice */}
      {opponentLeftMsg && !rewards && (
        <div className="safe-pad absolute inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="crimson-panel max-w-sm rounded-xl border border-amber-500/70 p-5 text-center">
            <h3 className="font-display text-xl font-bold text-amber-300">Sambungan Tamat</h3>
            <p className="mt-2 text-xs text-zinc-200">{opponentLeftMsg}</p>
            <button
              onClick={onExitToTitle}
              className="mt-4 w-full rounded-lg bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
            >
              Kembali ke Lobi
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
