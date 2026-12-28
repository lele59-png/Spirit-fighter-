import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Flame,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { ARENA_STAGE_MAP, BOT_DIFFICULTY_MAP } from '../data/arenaConfig.ts';
import { getSpiritGradeInfo, SPIRITS } from '../data/spirits.ts';
import {
  RPG_HALF_X,
  RPG_MAX_Z,
  RPG_MIN_Z,
  RPG_ZONES,
  RpgInput,
  RpgSimEngine,
  RpgSnapshot,
} from '../game/rpgSim.ts';
import { RpgThreeRenderer } from '../game/RpgThreeRenderer.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { BotDifficulty, PlayerProgression } from '../types/game.ts';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface RpgArenaViewProps {
  profile: PlayerProgression;
  botDifficulty: BotDifficulty;
  onExit: () => void;
  onMatchFinished: (result: {
    won: boolean;
    kills: number;
    deaths: number;
    assists: number;
    durationSec: number;
    defeatedSpiritIds: import('../types/game.ts').SpiritId[];
    lostThreeRoundMatch: boolean;
    bonusDiamonds?: number;
  }) => Promise<{
    coinsEarned: number;
    diamondsEarned: number;
    starDelta: number;
  }>;
}

export const RpgArenaView: React.FC<RpgArenaViewProps> = ({
  profile,
  botDifficulty,
  onExit,
  onMatchFinished,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<RpgThreeRenderer | null>(null);
  const engineRef = useRef<RpgSimEngine | null>(null);

  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const heldKeysRef = useRef<Record<string, boolean>>({});
  const blockHeldRef = useRef(false);
  const pausedRef = useRef(false);
  const pendingTapRef = useRef<
    Partial<
      Pick<
        RpgInput,
        'punch' | 'kick' | 'airCombo' | 'special1' | 'special2' | 'rageArt' | 'teamCombo' | 'dash'
      >
    >
  >({});

  const [snapshot, setSnapshot] = useState<RpgSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(soundSynth.muted);
  const [zoomMode, setZoomMode] = useState<'high' | 'close'>('high');
  const [rewards, setRewards] = useState<{ coins: number; diamonds: number; stars: number } | null>(
    null,
  );
  const [activeBtns, setActiveBtns] = useState<Record<string, boolean>>({});
  const activePointersRef = useRef<Map<number, string>>(new Map());
  const finishedHandledRef = useRef(false);

  const markBtnDown = (id: string, pointerId: number) => {
    activePointersRef.current.set(pointerId, id);
    setActiveBtns((prev) => ({ ...prev, [id]: true }));
  };

  const markBtnUp = (pointerId: number) => {
    const id = activePointersRef.current.get(pointerId);
    if (!id) return;
    activePointersRef.current.delete(pointerId);
    setActiveBtns((prev) => ({ ...prev, [id]: false }));
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    finishedHandledRef.current = false;
    setRewards(null);

    const renderer = new RpgThreeRenderer(host);
    rendererRef.current = renderer;
    soundSynth.startBattleBgm();

    const sp = SPIRITS[profile.selectedSpiritId];
    const engine = new RpgSimEngine(
      {
        name: profile.displayName,
        spiritId: profile.selectedSpiritId,
        skinId: profile.equippedSkins[profile.selectedSpiritId] || sp.skins[0].id,
        spiritLevel: profile.spiritLevels[profile.selectedSpiritId] || 1,
        useLatestSkill: Boolean(profile.equippedAltSkills[profile.selectedSpiritId]),
      },
      botDifficulty,
      {
        onHit: (kind, spiritId, comboStep = 0, isAirborne = false, airStep = 0) => {
          if (kind === 'special' || kind === 'rage') {
            soundSynth.playUltimateImpact(spiritId, 1, 1.15);
          } else {
            soundSynth.playVariedHit({
              variant: kind === 'heavy' ? 'heavy' : 'light',
              spiritId,
              comboStep,
              isAirborne,
              airStep,
            });
          }
        },
        onBlock: () => soundSynth.playGuardBlock(),
        onSummonCry: (spiritId, intensity) =>
          soundSynth.playSpiritSummonCry(spiritId, intensity === 'rage' ? 1.3 : 1, false),
        onAirComboCry: (spiritId, airStep) =>
          soundSynth.playAirComboStandCry(spiritId, airStep, false),
        onBossSpecialWarning: (spiritId) =>
          soundSynth.playBossSpecialWarning(spiritId),
        onSpecialUnleash: (slot, spiritId) => soundSynth.playStandSummon(slot, spiritId),
        onRageStart: (spiritId) => {
          soundSynth.duckBgm(1.1);
          soundSynth.playUltimateBlast(spiritId);
        },
        onRageImpact: (spiritId) => soundSynth.playUltimateExplosion(spiritId, 1.25),
        onTeamComboStart: (spiritId) => {
          soundSynth.duckBgm(1.2);
          soundSynth.playTeamComboAssault(spiritId);
        },
        onWallBreak: (spiritId, isZoneBreak) =>
          soundSynth.playWallCrashVariant(spiritId, isZoneBreak, false),
        onWaveClear: () => soundSynth.playRoundBell(),
        onVictory: () => soundSynth.playVictory(true),
        onDefeat: () => soundSynth.playVictory(false),
      },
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
        let moveZ = joystickVecRef.current.z;
        if (keys.KeyA || keys.ArrowLeft) moveX = -1;
        else if (keys.KeyD || keys.ArrowRight) moveX = 1;
        if (keys.KeyW || keys.ArrowUp) moveZ = -1;
        else if (keys.KeyS || keys.ArrowDown) moveZ = 1;

        const cmd: RpgInput = {
          moveX,
          moveZ,
          block: blockHeldRef.current || Boolean(keys.KeyL || keys.ShiftLeft),
          ...pendingTapRef.current,
        };
        pendingTapRef.current = {};

        engineRef.current.step(dt, cmd);
        const st = engineRef.current.state;
        rendererRef.current?.updateSnapshot(st);

        hudTick += dt;
        const activeWall = st.walls.find((w) => !w.broken && w.zoneIndex === st.zoneIndex);
        const activeBoss = st.enemies.find((e) => !e.dead && (e.kind === 'boss' || e.kind === 'miniboss'));
        const sig = `${st.phase}|${st.zoneIndex}|${st.wave}|${st.enemiesRemaining}|${st.hero.hp}|${st.hero.level}|${st.hero.comboHits}|${st.hero.specialCharges}|${st.hero.bonusDiamonds}|${activeBoss ? `${activeBoss.id}_${activeBoss.hp}_${activeBoss.action}_${activeBoss.pendingSpecialKind ?? ''}` : ''}|${st.fireZones.length}|${st.bossEntranceFx?.id ?? 0}|${st.slowMoScale < 0.72 ? 1 : 0}|${activeWall ? activeWall.hp : -1}|${st.wallTransition?.toArenaId ?? ''}|${st.banner?.id ?? 0}|${st.rageScreenFx?.id ?? 0}_${st.rageScreenFx?.phase ?? ''}`;
        if (sig !== lastSig || hudTick >= 0.06) {
          hudTick = 0;
          lastSig = sig;
          setSnapshot({
            ...st,
            hero: { ...st.hero },
            enemies: [...st.enemies],
            orbs: [...st.orbs],
            fireZones: st.fireZones.map((f) => ({ ...f })),
            walls: st.walls.map((w) => ({ ...w })),
            banner: st.banner ? { ...st.banner } : null,
            wallTransition: st.wallTransition ? { ...st.wallTransition } : null,
            rageScreenFx: st.rageScreenFx ? { ...st.rageScreenFx } : null,
            bossEntranceFx: st.bossEntranceFx ? { ...st.bossEntranceFx } : null,
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      soundSynth.stopBattleBgm();
      renderer.dispose();
      rendererRef.current = null;
      engineRef.current = null;
    };
  }, [profile, botDifficulty]);

  // Keyboard controls for RPG
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'KeyJ') pendingTapRef.current.punch = true;
      else if (e.code === 'KeyK') pendingTapRef.current.kick = true;
      else if (e.code === 'KeyU') pendingTapRef.current.airCombo = true;
      else if (e.code === 'Space') {
        e.preventDefault();
        pendingTapRef.current.dash = true;
      } else if (e.code === 'Digit1') pendingTapRef.current.special1 = true;
      else if (e.code === 'Digit2') pendingTapRef.current.special2 = true;
      else if (e.code === 'Digit3') pendingTapRef.current.rageArt = true;
      else if (e.code === 'Digit4') pendingTapRef.current.teamCombo = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current[e.code] = false;
    };
    const onBlur = () => {
      heldKeysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
      blockHeldRef.current = false;
      activePointersRef.current.clear();
      setActiveBtns({});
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

  useEffect(() => {
    soundSynth.setBgmPaused(paused || Boolean(rewards));
  }, [paused, rewards]);

  useEffect(() => {
    if (!snapshot || snapshot.phase === 'playing' || finishedHandledRef.current) return;
    finishedHandledRef.current = true;
    onMatchFinished({
      won: snapshot.phase === 'victory',
      kills: snapshot.hero.kills,
      deaths: snapshot.zoneIndex + 1,
      assists: snapshot.hero.maxCombo,
      durationSec: Math.round(snapshot.time),
      defeatedSpiritIds: [],
      lostThreeRoundMatch: false,
      bonusDiamonds: snapshot.hero.bonusDiamonds,
    })
      .then((res) =>
        setRewards({
          coins: res.coinsEarned,
          diamonds: res.diamondsEarned,
          stars: res.starDelta,
        }),
      )
      .catch(() => setRewards({ coins: 60, diamonds: 4 + (snapshot.hero.bonusDiamonds || 0), stars: 0 }));
  }, [snapshot, onMatchFinished]);

  const hero = snapshot?.hero;
  const heroHpPct = hero ? Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100)) : 100;
  const heroXpPct = hero ? Math.max(0, Math.min(100, (hero.xp / hero.nextXp) * 100)) : 0;
  const rageReady = Boolean(hero && (hero.heat >= 100 || heroHpPct <= 35) && hero.cooldowns[2] <= 0);
  const teamReady = Boolean(hero && hero.teamGauge >= 100);
  const activeWall = snapshot?.walls.find((w) => !w.broken && w.zoneIndex === snapshot.zoneIndex);
  const activeBoss = snapshot?.enemies.find((e) => !e.dead && (e.kind === 'boss' || e.kind === 'miniboss'));
  const bossHpPct = activeBoss ? Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100)) : 0;
  const wallHpPct = activeWall ? Math.max(0, Math.min(100, (activeWall.hp / activeWall.maxHp) * 100)) : 0;
  const curZone = RPG_ZONES[snapshot?.zoneIndex ?? 0];
  const rageFx = snapshot?.rageScreenFx;
  const bossEnt = snapshot?.bossEntranceFx;

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#07050a] ${
        rageFx?.phase === 'impact' || snapshot?.wallTransition || bossEnt ? 'animate-rage-shake' : ''
      }`}
    >
      {/* Top-Down 3D World Canvas */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      {/* Cinematic Letterbox & Time-Dilation Vignette during Slow-Motion */}
      {(snapshot?.slowMoScale ?? 1) < 0.72 && !bossEnt && (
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

      {/* Cinematic Mini-Boss / Boss Sky-Drop Entrance Overlay */}
      {bossEnt && (
        <div key={bossEnt.id} className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between overflow-hidden">
          <div
            className="absolute inset-0"
            style={{
              background: bossEnt.isFiery
                ? 'radial-gradient(circle at center, rgba(251,146,60,0.14) 24%, rgba(220,38,38,0.48) 76%, rgba(0,0,0,0.9) 100%)'
                : 'radial-gradient(circle at center, rgba(168,85,247,0.14) 24%, rgba(88,28,135,0.46) 76%, rgba(0,0,0,0.9) 100%)',
            }}
          />
          <div className="relative h-9 sm:h-12 w-full bg-gradient-to-b from-black via-black/95 to-transparent" />

          <div className="relative mx-auto flex w-full max-w-2xl items-center justify-center px-4">
            <div
              className="flex w-full items-center gap-3 sm:gap-5 -skew-x-[10deg] rounded-lg border-2 px-4 py-3 sm:px-6 sm:py-4 backdrop-blur-md shadow-[0_18px_50px_rgba(0,0,0,0.9)]"
              style={{
                borderColor: bossEnt.color,
                background: bossEnt.isFiery
                  ? 'linear-gradient(105deg, rgba(45,8,4,0.94), rgba(124,25,11,0.92), rgba(20,5,5,0.95))'
                  : 'linear-gradient(105deg, rgba(18,7,32,0.94), rgba(62,18,108,0.9), rgba(12,6,22,0.95))',
                boxShadow: `0 0 42px ${bossEnt.color}88`,
              }}
            >
              <div
                className="h-14 w-14 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-black"
                style={{ borderColor: bossEnt.color }}
              >
                <SpiritFacePortrait spiritId={bossEnt.spiritId} level={3} className="h-full w-full" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-1.5 text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.26em] text-amber-300">
                  <Flame className="h-3.5 w-3.5 text-orange-400" />
                  <span>{bossEnt.isFiery ? 'KEMUNCULAN MINI-BOSS BERAPI!' : 'KEMUNCULAN PENJAGA ELIT!'}</span>
                </div>
                <div className="mt-0.5 truncate font-display text-lg sm:text-3xl font-bold uppercase tracking-wider text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)]">
                  {bossEnt.name}
                </div>
                <div className="mt-0.5 truncate text-[10px] sm:text-xs font-semibold text-orange-200/95">
                  {bossEnt.subtitle}
                </div>
              </div>
            </div>
          </div>

          <div className="relative h-9 sm:h-12 w-full bg-gradient-to-t from-black via-black/95 to-transparent" />
        </div>
      )}

      {/* Dramatic Full-Screen Rage Art Explosion Overlay */}
      {rageFx && (
        <div key={rageFx.id} className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
          <div
            className="animate-rage-vignette absolute inset-0"
            style={{
              background: `radial-gradient(circle at center, transparent 22%, ${rageFx.color}55 68%, ${rageFx.color}cc 100%)`,
              boxShadow: `inset 0 0 90px ${rageFx.color}`,
            }}
          />
          <div
            className="animate-rage-flash absolute inset-0"
            style={{
              background:
                rageFx.phase === 'impact'
                  ? `radial-gradient(circle at center, #ffffff 0%, #fef08a 38%, ${rageFx.color}99 80%, transparent 100%)`
                  : `radial-gradient(circle at center, #ffffffcc 0%, ${rageFx.color}55 55%, transparent 100%)`,
            }}
          />
        </div>
      )}

      {/* Top Scrim */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />

      {/* Top RPG HUD */}
      <div className="safe-pad pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 sm:gap-4 px-2 sm:px-5 pt-1.5 sm:pt-2.5">
        {/* Left: Hero Portrait, HP, Heat, XP, Charges */}
        <div className="flex items-start gap-2 min-w-0 max-w-[44%]">
          {hero && (
            <div className="relative h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-lg border-2 border-amber-400/90 bg-zinc-950 shadow-[0_0_16px_rgba(245,158,11,0.45)]">
              <SpiritFacePortrait spiritId={hero.spiritId} level={hero.spiritLevel} className="h-full w-full" />
              <div
                className={`absolute bottom-0 right-0 border-l border-t px-1 font-display text-[9px] font-bold ${
                  getSpiritGradeInfo(hero.spiritLevel).badgeStyleClass
                }`}
              >
                LV.{hero.level}
              </div>
            </div>
          )}
          <div className="flex-1 min-w-[140px] sm:min-w-[220px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
                {hero?.name || profile.displayName}
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300">
                {hero ? `${hero.hp}/${hero.maxHp}` : ''}
              </span>
            </div>
            {/* HP Bar */}
            <div className="relative h-3.5 sm:h-4 w-full -skew-x-[12deg] overflow-hidden border border-amber-300/75 bg-black/80">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-lime-400 to-amber-300 transition-[width] duration-75"
                style={{ width: `${heroHpPct}%` }}
              />
            </div>
            {/* Heat & XP */}
            <div className="mt-1 flex items-center gap-1.5">
              <div className="relative h-2 flex-1 -skew-x-[12deg] overflow-hidden border border-red-900/80 bg-black/80">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    rageReady
                      ? 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-200'
                      : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                  }`}
                  style={{ width: `${Math.min(100, hero?.heat || 0)}%` }}
                />
              </div>
              <div className="relative h-2 w-16 -skew-x-[12deg] overflow-hidden border border-indigo-700/80 bg-black/80">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-300"
                  style={{ width: `${heroXpPct}%` }}
                />
              </div>
            </div>
            {/* Special & 5-Spirit Gauge */}
            <div className="mt-1 flex items-center gap-2 text-[9px] font-bold uppercase text-purple-200">
              <div className="flex items-center gap-1">
                {Array.from({ length: hero?.maxSpecialCharges || 3 }, (_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 w-2 rotate-45 border ${
                      (hero?.specialCharges || 0) > idx
                        ? 'border-purple-200 bg-purple-400'
                        : 'border-zinc-700 bg-black/80'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sky-300">5 ROH: {Math.round(hero?.teamGauge || 0)}%</span>
            </div>
          </div>
        </div>

        {/* Center: Zone, Wave & Destructible Wall Progress */}
        <div className="flex flex-col items-center text-center">
          <div className="rounded border border-amber-500/75 bg-[#0c0710]/90 px-3 py-1 shadow-[0_4px_16px_rgba(0,0,0,0.7)]">
            <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-amber-300">
              ZON {(snapshot?.zoneIndex ?? 0) + 1}/3 · {ARENA_STAGE_MAP[curZone.arenaId].shortName}
            </div>
            <div className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
              GELOMBANG {snapshot?.wave || 1}/{snapshot?.maxWaves || 6} · MUSUH: {snapshot?.enemiesRemaining ?? 0}
            </div>
          </div>

          {activeWall && (
            <div className="mt-1 w-40 sm:w-52 rounded border border-orange-500/70 bg-black/85 px-2 py-1">
              <div className="flex items-center justify-between text-[8px] sm:text-[9px] font-bold uppercase text-orange-300">
                <span>{activeWall.vulnerable ? 'PECAHKAN DINDING!' : 'DINDING PENJAGA'}</span>
                <span className="font-mono-num">{activeWall.hp}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className={`h-full transition-[width] duration-100 ${
                    activeWall.vulnerable ? 'bg-emerald-400' : 'bg-orange-500'
                  }`}
                  style={{ width: `${wallHpPct}%` }}
                />
              </div>
            </div>
          )}

          {activeBoss && (
            <div
              className={`mt-1 w-48 sm:w-64 rounded border px-2 py-1 shadow-md ${
                activeBoss.action === 'special_ready'
                  ? 'border-red-400 bg-red-950/90 shadow-[0_0_16px_rgba(239,68,68,0.75)]'
                  : activeBoss.kind === 'boss' ||
                      activeBoss.miniBossArchetype === 'inferno_valkyrie' ||
                      activeBoss.miniBossArchetype === 'lava_titan'
                    ? 'border-orange-400/85 bg-[#190807]/90'
                    : 'border-purple-400/85 bg-[#10081a]/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[8px] sm:text-[9px] font-bold uppercase">
                <span className="truncate text-purple-200">{activeBoss.name}</span>
                <span className="shrink-0 font-mono-num text-cyan-300">+{activeBoss.diamondReward} ◆</span>
              </div>
              <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    activeBoss.kind === 'boss' ||
                    activeBoss.miniBossArchetype === 'inferno_valkyrie' ||
                    activeBoss.miniBossArchetype === 'lava_titan'
                      ? 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-300'
                      : 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-300'
                  }`}
                  style={{ width: `${bossHpPct}%` }}
                />
              </div>
              {activeBoss.action === 'special_ready' && (
                <div className="mt-0.5 flex items-center justify-center gap-1 text-[8px] font-bold uppercase tracking-wider text-orange-300 animate-pulse">
                  <Flame className="h-2.5 w-2.5 text-red-400" />
                  <span>
                    {activeBoss.pendingSpecialKind === 'fire_aoe'
                      ? 'AMARAN: LETUPAN API AoE!'
                      : 'AMARAN: SERANGAN KHAS!'}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-300">
            TEWAS: <span className="text-amber-300">{hero?.kills || 0}</span> · BONUS:{' '}
            <span className="text-cyan-300">+{hero?.bonusDiamonds || 0} ◆</span> · BOT:{' '}
            <span className={BOT_DIFFICULTY_MAP[botDifficulty].textClass}>
              {BOT_DIFFICULTY_MAP[botDifficulty].label}
            </span>
          </div>
          {(snapshot?.slowMoScale ?? 1) < 0.72 && (
            <div className="mt-0.5 rounded border border-amber-300/90 bg-black/90 px-2 py-0.5 font-display text-[8px] sm:text-[9px] font-bold uppercase tracking-[0.22em] text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.5)]">
              GERAK PERLAHAN · SINEMATIK
            </div>
          )}
        </div>

        {/* Right: Camera, Sound, Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() => {
              const next = zoomMode === 'high' ? 'close' : 'high';
              setZoomMode(next);
              rendererRef.current?.setZoomMode(next);
            }}
            className="flex h-7 items-center gap-1 rounded border border-amber-500/75 bg-black/80 px-2 text-[10px] font-bold uppercase text-amber-200 hover:bg-amber-950/80 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{zoomMode === 'high' ? 'Atas Jauh' : 'Atas Dekat'}</span>
          </button>
          <button
            onClick={() => {
              soundSynth.muted = !soundSynth.muted;
              setMuted(soundSynth.muted);
            }}
            aria-label="Bunyi"
            className="flex h-7 w-7 items-center justify-center rounded border border-red-900/80 bg-black/80 text-zinc-200 hover:border-red-400 cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => {
              const next = !paused;
              setPaused(next);
              pausedRef.current = next;
            }}
            aria-label="Jeda"
            className="flex h-7 w-7 items-center justify-center rounded border border-red-900/80 bg-black/80 text-zinc-200 hover:border-red-400 cursor-pointer"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Left Combo Counter */}
      {hero && hero.comboHits >= 2 && (
        <div className="pointer-events-none absolute left-4 sm:left-8 top-28 z-10 -skew-x-[12deg]">
          <div className="font-display text-3xl sm:text-5xl font-bold leading-none text-amber-300 drop-shadow-[0_3px_12px_rgba(245,158,11,0.85)] font-mono-num">
            {hero.comboHits} <span className="text-lg sm:text-2xl text-white">HITS</span>
          </div>
          <div className="font-mono-num text-xs font-bold text-red-300">{hero.comboDamage} DMG</div>
        </div>
      )}

      {/* Corner Tactical Radar Mini-Map (Enemy, Orbs, Walls, Hero Orientation across Zones 1-3) */}
      {snapshot && hero && (
        <div className="pointer-events-none absolute right-2 sm:right-5 top-12 sm:top-14 z-15 flex flex-col items-end">
          <div className="w-[82px] sm:w-[98px] rounded-lg border border-amber-500/75 bg-[#070811]/88 p-1 shadow-[0_6px_22px_rgba(0,0,0,0.8)] backdrop-blur-[2px]">
            <div className="mb-1 flex items-center justify-between px-0.5 text-[8px] font-bold uppercase tracking-wider text-amber-300">
              <span>RADAR</span>
              <span className="font-mono-num text-sky-300">Z{snapshot.zoneIndex + 1}/3</span>
            </div>
            <div className="relative h-[132px] sm:h-[154px] w-full overflow-hidden rounded border border-zinc-700/80 bg-[#05070e]">
              {/* 3 Zone Sector Tints (North=Top=Z3, Mid=Z2, South=Bottom=Z1) */}
              {RPG_ZONES.map((zDef) => {
                const totalZ = RPG_MAX_Z - RPG_MIN_Z;
                const topPct = ((zDef.minZ - RPG_MIN_Z) / totalZ) * 100;
                const heightPct = ((zDef.maxZ - zDef.minZ) / totalZ) * 100;
                const isActiveZone = snapshot.zoneIndex === zDef.index;
                const bgClass =
                  zDef.index === 2
                    ? 'bg-red-950/55'
                    : zDef.index === 1
                      ? 'bg-amber-950/45'
                      : 'bg-sky-950/50';
                return (
                  <div
                    key={zDef.index}
                    className={`absolute inset-x-0 ${bgClass} ${
                      isActiveZone ? 'ring-1 ring-inset ring-amber-400/55' : 'opacity-65'
                    }`}
                    style={{
                      top: `${Math.max(0, topPct)}%`,
                      height: `${Math.min(100, heightPct)}%`,
                    }}
                  >
                    <span className="absolute left-1 top-0.5 text-[7px] font-bold text-zinc-400/80">
                      Z{zDef.index + 1}
                    </span>
                  </div>
                );
              })}

              {/* Center Guide Line */}
              <div className="absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-white/10" />

              {/* Destructible Barrier Walls */}
              {snapshot.walls.map((w) => {
                const yPct = ((w.z - RPG_MIN_Z) / (RPG_MAX_Z - RPG_MIN_Z)) * 100;
                return (
                  <div
                    key={w.id}
                    className={`absolute inset-x-0.5 h-[3px] -translate-y-1/2 rounded-full ${
                      w.broken
                        ? 'border-t border-dashed border-zinc-600/70 bg-transparent'
                        : w.vulnerable
                          ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                          : 'bg-orange-500 shadow-[0_0_6px_#f97316]'
                    }`}
                    style={{ top: `${yPct}%` }}
                  />
                );
              })}

              {/* Pickup Orbs */}
              {snapshot.orbs.map((o) => {
                const xPct = ((o.x + RPG_HALF_X) / (RPG_HALF_X * 2)) * 100;
                const yPct = ((o.z - RPG_MIN_Z) / (RPG_MAX_Z - RPG_MIN_Z)) * 100;
                return (
                  <span
                    key={o.id}
                    className={`absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      o.kind === 'heal' ? 'bg-emerald-300' : 'bg-yellow-300'
                    }`}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  />
                );
              })}

              {/* Living Enemies (Color-Coded Dots) */}
              {snapshot.enemies.map((e) => {
                if (e.dead) return null;
                const xPct = Math.max(4, Math.min(96, ((e.x + RPG_HALF_X) / (RPG_HALF_X * 2)) * 100));
                const yPct = Math.max(3, Math.min(97, ((e.z - RPG_MIN_Z) / (RPG_MAX_Z - RPG_MIN_Z)) * 100));
                return (
                  <span
                    key={e.id}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                      e.kind === 'boss'
                        ? 'h-2.5 w-2.5 rotate-45 border border-yellow-200 bg-red-500 shadow-[0_0_8px_#f59e0b]'
                        : e.kind === 'miniboss'
                          ? 'h-2.5 w-2.5 rotate-45 border border-cyan-200 bg-purple-500 shadow-[0_0_7px_#c084fc]'
                          : e.kind === 'tank'
                            ? 'h-2 w-2 rounded-full bg-orange-400'
                            : 'h-1.5 w-1.5 rounded-full bg-rose-500'
                    }`}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  />
                );
              })}

              {/* Hero Marker + Directional Cone */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${Math.max(5, Math.min(95, ((hero.x + RPG_HALF_X) / (RPG_HALF_X * 2)) * 100))}%`,
                  top: `${Math.max(4, Math.min(96, ((hero.z - RPG_MIN_Z) / (RPG_MAX_Z - RPG_MIN_Z)) * 100))}%`,
                  transform: `translate(-50%, -50%) rotate(${(hero.yaw * 180) / Math.PI}deg)`,
                }}
              >
                <div className="mx-auto -mb-0.5 h-0 w-0 border-x-[4px] border-b-[6px] border-x-transparent border-b-sky-300" />
                <div className="h-2.5 w-2.5 rounded-full border border-white bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
              </div>
            </div>
            {/* Compact Radar Legend */}
            <div className="mt-1 flex items-center justify-between px-0.5 text-[7px] font-bold uppercase text-zinc-300">
              <span className="flex items-center gap-0.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" /> ANDA
              </span>
              <span className="flex items-center gap-0.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" /> MUSUH
              </span>
              <span className="flex items-center gap-0.5">
                <span className="inline-block h-1 w-2 bg-orange-500" /> DINDING
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Cinematic Destructible Wall Shatter & Screen Transition Overlay */}
      {snapshot?.wallTransition && (
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
          {/* Blinding Shatter Flash */}
          <div
            className="animate-wall-flash absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, #ffffff 0%, #fef08a 26%, rgba(249,115,22,0.72) 64%, transparent 100%)',
            }}
          />
          {/* Sweeping Fire & Shadow Transition Curtain */}
          <div
            className="animate-wall-curtain absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(12,6,14,0.92) 0%, rgba(154,52,18,0.45) 45%, rgba(12,6,14,0.92) 100%)',
            }}
          />
          {/* Shattered Screen Fissure Lines */}
          <svg
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="animate-wall-crack absolute inset-0 h-full w-full opacity-90"
          >
            <g stroke="#fde047" strokeWidth="3.5" fill="none" strokeLinecap="round">
              <polyline points="500,120 430,210 340,245 210,330 80,360" />
              <polyline points="500,120 580,195 690,220 820,310 950,340" />
              <polyline points="500,120 475,260 520,380 460,540" />
              <polyline points="340,245 310,160 190,110" />
              <polyline points="690,220 740,145 860,95" />
            </g>
          </svg>
          {/* Flying Shatter Shards */}
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="animate-wall-shard absolute h-4 w-28 sm:w-44 bg-gradient-to-r from-amber-300 via-orange-500 to-transparent opacity-90 shadow-[0_0_16px_#f97316]"
              style={{
                top: `${16 + idx * 15}%`,
                left: '-10%',
                animationDelay: `${idx * 45}ms`,
              }}
            />
          ))}
          {/* Slam Banner */}
          <div className="absolute inset-x-0 top-[22%] flex justify-center">
            <div className="animate-wall-banner border-y-2 border-amber-300 bg-black/92 px-10 py-3 text-center shadow-[0_0_45px_rgba(249,115,22,0.8)]">
              <div className="font-display text-2xl sm:text-5xl font-bold uppercase tracking-[0.18em] text-amber-300 drop-shadow-[0_4px_16px_rgba(234,88,12,0.95)]">
                TEMBUS DINDING!
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-white">
                MEREMPUH KE {ARENA_STAGE_MAP[snapshot.wallTransition.toArenaId].shortName.toUpperCase()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wave / Zone Banner */}
      {snapshot?.banner && !snapshot.wallTransition && (
        <div className="pointer-events-none absolute inset-x-0 top-[18%] z-20 flex justify-center">
          <div
            key={snapshot.banner.id}
            className="animate-ritual-scene -skew-x-[10deg] rounded border border-amber-500/60 bg-black/80 px-6 py-1.5 text-center shadow-lg"
          >
            <div
              className="font-display text-base sm:text-2xl font-bold uppercase tracking-wider"
              style={{ color: snapshot.banner.color }}
            >
              {snapshot.banner.title}
            </div>
            <div className="text-[10px] sm:text-xs font-semibold uppercase tracking-widest text-zinc-200">
              {snapshot.banner.subtitle}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls: Left 360° Joystick + Right Simultaneous Multi-Touch Buttons */}
      <div className="safe-pad pointer-events-none absolute inset-x-0 bottom-0 z-15 flex items-end justify-between px-4 pb-4 sm:px-8 sm:pb-6">
        <div className="pointer-events-auto">
          <VirtualJoystick
            onChange={(x, z) => {
              joystickVecRef.current = { x, z };
            }}
          />
          <div className="mt-1 text-center text-[9px] font-bold uppercase tracking-wider text-zinc-400">
            GERAK & ARAH (WASD)
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Row 1: Roh Skills, Rage, 5-Roh */}
          <div className="flex items-center gap-2">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('s1', e.pointerId);
                pendingTapRef.current.special1 = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                activeBtns.s1 ? 'scale-95 bg-purple-600 border-white' : 'border-purple-400 bg-purple-950/90'
              }`}
            >
              <Zap className="h-4 w-4" />
              <span>ROH 1</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('s2', e.pointerId);
                pendingTapRef.current.special2 = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                activeBtns.s2 ? 'scale-95 bg-amber-600 border-white' : 'border-amber-400 bg-amber-950/90'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>ROH 2</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('team', e.pointerId);
                pendingTapRef.current.teamCombo = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                teamReady
                  ? 'border-sky-300 bg-sky-700/95 shadow-[0_0_16px_rgba(56,189,248,0.85)]'
                  : 'border-zinc-700 bg-zinc-900/80 opacity-65'
              }`}
            >
              <Swords className="h-4 w-4" />
              <span>5 ROH</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('rage', e.pointerId);
                pendingTapRef.current.rageArt = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border-2 text-[10px] font-bold text-white cursor-pointer ${
                rageReady
                  ? 'border-yellow-200 bg-gradient-to-br from-red-600 via-orange-500 to-yellow-400 shadow-[0_0_22px_rgba(249,115,22,0.95)]'
                  : 'border-red-900/80 bg-zinc-950/85 opacity-70'
              }`}
            >
              <Flame className="h-5 w-5" />
              <span>RAGE</span>
            </button>
          </div>

          {/* Row 2: Melee, Air Launch, Dash, Block */}
          <div className="flex items-center gap-2">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('block', e.pointerId);
                blockHeldRef.current = true;
              }}
              onPointerUp={(e) => {
                markBtnUp(e.pointerId);
                blockHeldRef.current = false;
              }}
              onPointerCancel={(e) => {
                markBtnUp(e.pointerId);
                blockHeldRef.current = false;
              }}
              className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                activeBtns.block ? 'scale-95 border-cyan-200 bg-cyan-800' : 'border-cyan-500/80 bg-black/85'
              }`}
            >
              <Shield className="h-4 w-4" />
              <span>TANGKIS</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('dash', e.pointerId);
                pendingTapRef.current.dash = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                activeBtns.dash ? 'scale-95 border-amber-200 bg-amber-600' : 'border-amber-500/80 bg-black/85'
              }`}
            >
              <Wind className="h-4 w-4" />
              <span>DASH</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('air', e.pointerId);
                pendingTapRef.current.airCombo = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white cursor-pointer ${
                activeBtns.air ? 'scale-95 border-sky-200 bg-sky-600' : 'border-sky-400 bg-sky-950/90'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>UDARA</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('kick', e.pointerId);
                pendingTapRef.current.kick = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-14 w-14 sm:h-16 sm:w-16 flex-col items-center justify-center rounded-full border-2 text-[10px] font-bold text-white cursor-pointer ${
                activeBtns.kick ? 'scale-95 border-white bg-red-600' : 'border-red-400 bg-red-950/90'
              }`}
            >
              <span className="font-display text-sm">K</span>
              <span>TENDANG</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                markBtnDown('punch', e.pointerId);
                pendingTapRef.current.punch = true;
              }}
              onPointerUp={(e) => markBtnUp(e.pointerId)}
              onPointerCancel={(e) => markBtnUp(e.pointerId)}
              className={`flex h-16 w-16 sm:h-20 sm:w-20 flex-col items-center justify-center rounded-full border-2 text-xs font-bold text-white shadow-[0_0_20px_rgba(245,158,11,0.5)] cursor-pointer ${
                activeBtns.punch
                  ? 'scale-95 border-white bg-amber-500'
                  : 'border-amber-300 bg-gradient-to-br from-amber-600 to-red-700'
              }`}
            >
              <span className="font-display text-lg">P</span>
              <span>TUMBUK</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pause Modal */}
      {paused && !rewards && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/70 bg-[#0e0914] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-amber-300">
              JEDA · MOD RPG
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Zon {(snapshot?.zoneIndex ?? 0) + 1}/3 · Gelombang {snapshot?.wave || 1}/{snapshot?.maxWaves || 6}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => {
                  setPaused(false);
                  pausedRef.current = false;
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-display text-sm font-bold uppercase tracking-wider text-black hover:bg-amber-400 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                Sambung Pertarungan
              </button>
              <button
                onClick={onExit}
                className="flex items-center justify-center gap-2 rounded-xl border border-red-500/70 bg-red-950/60 py-2.5 text-sm font-bold text-red-200 hover:bg-red-900/70 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Keluar ke Menu Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Rewards Modal */}
      {rewards && snapshot && (
        <div className="absolute inset-0 z-45 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-400/80 bg-[#0d0812] p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.45)]">
            <Trophy
              className={`mx-auto h-12 w-12 ${
                snapshot.phase === 'victory' ? 'text-amber-400' : 'text-red-500'
              }`}
            />
            <h2 className="mt-2 font-display text-3xl font-bold uppercase tracking-wider text-white">
              {snapshot.phase === 'victory' ? 'KEMENANGAN DUNIA RPG!' : 'GUGUR DI MEDAN RPG'}
            </h2>
            <p className="mt-1 text-xs uppercase tracking-widest text-zinc-400">
              {snapshot.hero.kills} Musuh Tewas · Kombo Maks {snapshot.hero.maxCombo}x · Zon{' '}
              {snapshot.zoneIndex + 1}/3
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-black/60 p-3">
              <div>
                <div className="text-[10px] uppercase text-zinc-400">Syiling</div>
                <div className="font-mono-num text-lg font-bold text-amber-300">+{rewards.coins}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-zinc-400">Berlian</div>
                <div className="font-mono-num text-lg font-bold text-cyan-300">+{rewards.diamonds}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-zinc-400">Tahap</div>
                <div className="font-mono-num text-lg font-bold text-purple-300">LV.{snapshot.hero.level}</div>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={onExit}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 py-3 font-display text-sm font-bold uppercase tracking-wider text-white hover:brightness-110 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Tamat & Kembali
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
