import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Bot,
  Camera,
  Check,
  Clock,
  Coins,
  Copy,
  Crown,
  Flame,
  Gem,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User as UserIcon,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { ArenaSelectModal } from './components/ArenaSelectModal.tsx';
import { BattleArenaView } from './components/BattleArenaView.tsx';
import { CameraRegisterModal } from './components/CameraRegisterModal.tsx';
import { GameIcon } from './components/GameIcon.tsx';
import {
  clearActiveLocalAccount,
  InAppLoginModal,
  loadActiveLocalAccount,
  LocalAccountSession,
} from './components/InAppLoginModal.tsx';
import { LandscapeStage } from './components/LandscapeLockGuard.tsx';
import { OnlineDuelMatchHandoff, OnlineLobbyModal } from './components/OnlineLobbyModal.tsx';
import { PlayerRegisterGate } from './components/PlayerRegisterGate.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { RosterUpgradeModal } from './components/RosterUpgradeModal.tsx';
import { RpgArenaView } from './components/RpgArenaView.tsx';
import { SimulatorAction, SkinSkillSimulator3D } from './components/SkinSkillSimulator3D.tsx';
import { SpiritFacePortrait } from './components/SpiritFacePortrait.tsx';
import { FaceRevealEvent, SpiritFaceRevealModal } from './components/SpiritFaceRevealModal.tsx';
import {
  ARENA_STAGE_MAP,
  BOT_DIFFICULTIES,
  BOT_DIFFICULTY_MAP,
  loadSavedArenaStage,
  loadSavedBotDifficulty,
  saveArenaStage,
  saveBotDifficulty,
} from './data/arenaConfig.ts';
import { getAgeByYear, getSpiritFaceForm } from './data/spiritFaces.ts';
import {
  formatCooldownMmSs,
  getDiamondUpgradeCost,
  getSpiritCooldownRemainingSec,
  getSpiritGradeInfo,
  getTotalOwnedSpiritCount,
  isSpiritUnlocked,
  SPIRIT_LIST,
  SPIRIT_UNLOCK_COSTS,
  SPIRITS,
} from './data/spirits.ts';
import { auth, testFirestoreConnection } from './firebase.ts';
import { soundSynth } from './game/soundSynth.ts';
import { AppLanguage, LANGUAGE_LABELS, TRANSLATIONS } from './i18n/translations.ts';
import {
  fetchLeaderboard,
  loadLocalProfile,
  persistProfileUpdate,
  recordMatchResult,
  syncOrCreateCloudProfile,
} from './services/profileService.ts';
import {
  ArenaStageId,
  BotDifficulty,
  ConnectionMode,
  GameMode,
  PlayerProgression,
  RankTier,
  SpiritId,
} from './types/game.ts';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Spirit Fighter UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#050507] p-6 text-center text-zinc-100">
          <h1 className="font-display text-2xl font-bold text-red-500">Spirit Fighter</h1>
          <p className="mt-2 max-w-md text-sm text-zinc-300">
            Ralat aplikasi dikesan. Sila muat semula untuk menyambung semula.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-950/80 hover:bg-red-500 cursor-pointer"
          >
            Muat Semula
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const TITLE_BACKDROP_URL = '/src/assets/images/title_crimson_backdrop_1798203783731.jpg';

function SpiritFighterApp() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('spirit_fighter_lang') as AppLanguage | null;
      return saved && TRANSLATIONS[saved] ? saved : 'ms';
    } catch {
      return 'ms';
    }
  });
  const t = TRANSLATIONS[lang];

  const [user, setUser] = useState<User | null>(null);
  const [localAccount, setLocalAccount] = useState<LocalAccountSession | null>(() =>
    loadActiveLocalAccount(),
  );
  const [showInAppLogin, setShowInAppLogin] = useState(false);
  const [profile, setProfile] = useState<PlayerProgression>(() => loadLocalProfile());
  const [selectedMode, setSelectedMode] = useState<GameMode>('arcade');
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('offline');
  const [p2SpiritId, setP2SpiritId] = useState<SpiritId>('bayang');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>(() => loadSavedBotDifficulty());
  const [selectedArena, setSelectedArena] = useState<ArenaStageId>(() => loadSavedArenaStage());
  const [showArenaSelect, setShowArenaSelect] = useState(false);
  const [showOnlineLobby, setShowOnlineLobby] = useState(false);
  const [onlineDuel, setOnlineDuel] = useState<OnlineDuelMatchHandoff | null>(null);

  const [showRoster, setShowRoster] = useState(false);
  const [rosterFocusSpiritId, setRosterFocusSpiritId] = useState<SpiritId | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showCameraRegister, setShowCameraRegister] = useState(false);
  const [autoSummonAfterOnboarding, setAutoSummonAfterOnboarding] = useState(false);
  const [showEditProfileGate, setShowEditProfileGate] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [faceRevealEvent, setFaceRevealEvent] = useState<FaceRevealEvent | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [copiedFriendId, setCopiedFriendId] = useState(false);
  const [heroAvatar, setHeroAvatar] = useState<string | null>(() => {
    try {
      return localStorage.getItem('roh_penjaga_hero_avatar_v1');
    } catch {
      return null;
    }
  });
  const [leaderboardRows, setLeaderboardRows] = useState<
    {
      uid: string;
      displayName: string;
      rankTier: RankTier;
      rankStars: number;
      wins: number;
      favoriteSpiritId: SpiritId;
    }[]
  >([]);

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [matchKey, setMatchKey] = useState(1);
  const [lobbyPreviewAction, setLobbyPreviewAction] = useState<SimulatorAction>('idle');
  const [lobbyActionTrigger, setLobbyActionTrigger] = useState(1);

  useEffect(() => {
    try {
      localStorage.setItem('spirit_fighter_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  // Optional Firebase Auth & cloud sync (players can play immediately without signing in)
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          const synced = await syncOrCreateCloudProfile(
            fbUser.uid,
            fbUser.displayName || 'Pemanggil Roh',
          );
          setProfile(synced);
        } catch {
          // Keep local profile if cloud unavailable
        }
      }
    });
    return unsub;
  }, []);

  const updateAndSaveProfile = useCallback((updater: (prev: PlayerProgression) => PlayerProgression) => {
    setProfile((prev) => {
      const next = updater(prev);
      persistProfileUpdate(next).catch(() => {});
      return next;
    });
  }, []);

  // Live 1-second tick when any Spirit is recovering from a 3-round defeat
  const hasActiveCooldown = Boolean(
    profile.spiritCooldowns &&
      Object.values(profile.spiritCooldowns).some((until) => (until || 0) > nowMs),
  );
  useEffect(() => {
    if (!hasActiveCooldown) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasActiveCooldown]);

  const handleSelectSpirit = (id: SpiritId) => {
    const unlocked = isSpiritUnlocked(profile.unlockedSpirits, id);
    const cdSec = getSpiritCooldownRemainingSec(profile.spiritCooldowns, id, nowMs);
    if (!unlocked || cdSec > 0) {
      setRosterFocusSpiritId(id);
      setShowRoster(true);
      return;
    }
    updateAndSaveProfile((prev) => ({ ...prev, selectedSpiritId: id }));
  };

  const handleBuySpirit = (id: SpiritId) => {
    const cost = SPIRIT_UNLOCK_COSTS[id];
    if (profile.coins < cost) return;
    soundSynth.playPurchase();
    updateAndSaveProfile((prev) => {
      const nextUnlocked = new Set<SpiritId>(prev.unlockedSpirits || []);
      nextUnlocked.add(id);
      const nextCounts: Record<SpiritId, number> = {
        guruh: 0,
        bayang: 0,
        bara: 0,
        benteng: 0,
        panah: 0,
        ...(prev.spiritCounts || {}),
      };
      nextCounts[id] = (nextCounts[id] || 0) + 1;
      const unlockedArr = Array.from(nextUnlocked);
      const currentCd = getSpiritCooldownRemainingSec(prev.spiritCooldowns, prev.selectedSpiritId, Date.now());
      const shouldSelect = !prev.hasSpirit || currentCd > 0;
      return {
        ...prev,
        coins: prev.coins - cost,
        unlockedSpirits: unlockedArr,
        spiritCounts: nextCounts,
        hasSpirit: unlockedArr.length > 0,
        selectedSpiritId: shouldSelect ? id : prev.selectedSpiritId,
      };
    });
  };

  const playerAge = getAgeByYear(profile.birthYear);
  const canClaimAge18Free = playerAge === 18 && !profile.age18FreeUpgradeClaimed;

  const handleCompleteRegistration = ({
    displayName,
    friendId,
    birthYear,
    avatarDataUrl,
  }: {
    displayName: string;
    friendId: string;
    birthYear: number;
    age: number;
    avatarDataUrl: string;
  }) => {
    setHeroAvatar(avatarDataUrl);
    try {
      localStorage.setItem('roh_penjaga_hero_avatar_v1', avatarDataUrl);
    } catch {
      // Ignore storage quota errors
    }

    const needsSpiritFirst = !profile.hasSpirit;

    updateAndSaveProfile((prev) => ({
      ...prev,
      displayName,
      friendId: prev.isRegistered ? prev.friendId : friendId,
      birthYear,
      isRegistered: true,
    }));
    setShowEditProfileGate(false);

    if (needsSpiritFirst) {
      soundSynth.playPurchase();
      setAutoSummonAfterOnboarding(true);
      setShowCameraRegister(true);
    } else {
      soundSynth.playPurchase();
    }
  };

  const handleUpgradeSpirit = (id: SpiritId) => {
    const level = profile.spiritLevels[id] || 1;
    if (level >= 10) return;

    const isFree = canClaimAge18Free;
    const cost = isFree ? 0 : getDiamondUpgradeCost(level);
    if (!isFree && profile.diamonds < cost) return;

    const nextLevel = level + 1;
    soundSynth.playUltimateBlast(id);
    updateAndSaveProfile((prev) => ({
      ...prev,
      diamonds: isFree ? prev.diamonds : prev.diamonds - cost,
      age18FreeUpgradeClaimed: isFree ? true : Boolean(prev.age18FreeUpgradeClaimed),
      spiritLevels: {
        ...prev.spiritLevels,
        [id]: nextLevel,
      },
    }));
    setFaceRevealEvent({
      spiritId: id,
      oldLevel: level,
      newLevel: nextLevel,
      isFreeAge18: isFree,
    });
  };

  const handleBuySkin = (spiritId: SpiritId, skinId: string, cost: number) => {
    if (profile.coins < cost || profile.unlockedSkins.includes(skinId)) return;
    soundSynth.playPurchase();
    updateAndSaveProfile((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      unlockedSkins: [...prev.unlockedSkins, skinId],
      equippedSkins: { ...prev.equippedSkins, [spiritId]: skinId },
    }));
  };

  const handleEquipSkin = (spiritId: SpiritId, skinId: string) => {
    soundSynth.playPurchase();
    updateAndSaveProfile((prev) => ({
      ...prev,
      equippedSkins: { ...prev.equippedSkins, [spiritId]: skinId },
    }));
  };

  const handleBuyLatestSkill = (spiritId: SpiritId, skillId: string, cost: number) => {
    if (profile.coins < cost || profile.unlockedSkills.includes(skillId)) return;
    soundSynth.playPurchase();
    updateAndSaveProfile((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      unlockedSkills: [...prev.unlockedSkills, skillId],
      equippedAltSkills: { ...prev.equippedAltSkills, [spiritId]: true },
    }));
  };

  const handleToggleLatestSkill = (spiritId: SpiritId, useLatest: boolean) => {
    updateAndSaveProfile((prev) => ({
      ...prev,
      equippedAltSkills: { ...prev.equippedAltSkills, [spiritId]: useLatest },
    }));
  };

  const handleStartAction = () => {
    if (!profile.hasSpirit) {
      setShowCameraRegister(true);
      return;
    }
    const selUnlocked = isSpiritUnlocked(profile.unlockedSpirits, profile.selectedSpiritId);
    const selCdSec = getSpiritCooldownRemainingSec(
      profile.spiritCooldowns,
      profile.selectedSpiritId,
      Date.now(),
    );
    if (!selUnlocked || selCdSec > 0) {
      setRosterFocusSpiritId(profile.selectedSpiritId);
      setShowRoster(true);
      return;
    }
    if (connectionMode === 'online') {
      setShowOnlineLobby(true);
      return;
    }
    setOnlineDuel(null);
    setMatchKey((k) => k + 1);
    setScreen('playing');
  };

  const handleOpenLeaderboard = async () => {
    setShowLeaderboard(true);
    if (user) {
      try {
        const rows = await fetchLeaderboard();
        setLeaderboardRows(rows);
      } catch {
        setLeaderboardRows([]);
      }
    }
  };

  const handleMatchFinished = useCallback(
    async (res: {
      won: boolean;
      kills: number;
      deaths: number;
      assists: number;
      durationSec: number;
      defeatedSpiritIds: SpiritId[];
      lostThreeRoundMatch: boolean;
      bonusDiamonds?: number;
    }) => {
      const outcome = await recordMatchResult(
        profile,
        selectedMode,
        profile.selectedSpiritId,
        res.won ? 'win' : 'loss',
        res.kills,
        res.deaths,
        res.assists,
        res.durationSec,
        {
          defeatedSpiritIds: res.defeatedSpiritIds,
          lostThreeRoundMatch: res.lostThreeRoundMatch,
          bonusDiamonds: res.bonusDiamonds,
        },
      );
      setNowMs(Date.now());
      setProfile(outcome.updatedProfile);
      return {
        coinsEarned: outcome.coinsEarned,
        diamondsEarned: outcome.diamondsEarned,
        starDelta: outcome.starDelta,
        capturedSpirits: outcome.capturedSpirits,
        lockedSpiritUntilMs: outcome.lockedSpiritUntilMs,
      };
    },
    [profile, selectedMode],
  );

  const selectedSpirit = SPIRITS[profile.selectedSpiritId];
  const selectedCooldownSec = getSpiritCooldownRemainingSec(
    profile.spiritCooldowns,
    profile.selectedSpiritId,
    nowMs,
  );
  const selectedUnlocked = isSpiritUnlocked(profile.unlockedSpirits, profile.selectedSpiritId);
  const totalOwnedSpirits = getTotalOwnedSpiritCount(profile.spiritCounts);

  // Keyboard Enter to start on Title Screen when registered and no modal open
  useEffect(() => {
    if (
      !profile.isRegistered ||
      screen !== 'title' ||
      showRoster ||
      showCameraRegister ||
      showEditProfileGate ||
      showProfile ||
      faceRevealEvent ||
      showLeaderboard ||
      showOnlineLobby ||
      showArenaSelect
    ) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        handleStartAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Mandatory 3-Step Onboarding Gate: 1. Photo (Import/Camera) -> 2. Name -> 3. Type Birth Year
  if (!profile.isRegistered || showEditProfileGate) {
    return (
      <LandscapeStage>
        <PlayerRegisterGate
          initialName={profile.displayName}
          initialBirthYear={profile.birthYear}
          initialHeroAvatar={heroAvatar}
          backdropUrl={TITLE_BACKDROP_URL}
          canClose={Boolean(profile.isRegistered)}
          age18AlreadyClaimed={Boolean(profile.age18FreeUpgradeClaimed)}
          onClose={() => setShowEditProfileGate(false)}
          onSubmit={handleCompleteRegistration}
        />
      </LandscapeStage>
    );
  }

  if (screen === 'playing') {
    if (selectedMode === 'rpg' && !onlineDuel && connectionMode !== 'multiplayer') {
      return (
        <LandscapeStage>
          <RpgArenaView
            key={matchKey}
            profile={profile}
            botDifficulty={botDifficulty}
            onMatchFinished={handleMatchFinished}
            onExit={() => {
              setOnlineDuel(null);
              setScreen('title');
            }}
          />
        </LandscapeStage>
      );
    }
    return (
      <LandscapeStage>
        <BattleArenaView
          key={matchKey}
          profile={profile}
          mode={onlineDuel || connectionMode === 'multiplayer' ? 'classic' : selectedMode}
          connectionMode={onlineDuel ? 'online' : connectionMode}
          botDifficulty={botDifficulty}
          arenaId={onlineDuel ? onlineDuel.room.arenaId : selectedArena}
          p2SpiritOverride={connectionMode === 'multiplayer' ? p2SpiritId : undefined}
          onlineDuel={onlineDuel}
          t={t}
          onMatchFinished={handleMatchFinished}
          onExitToTitle={() => {
            setOnlineDuel(null);
            setScreen('title');
          }}
          onPlayAgainOffline={() => {
            setMatchKey((k) => k + 1);
          }}
        />
      </LandscapeStage>
    );
  }

  return (
    <LandscapeStage>
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#050507]">
      {/* Illustrated Blood-Moon Arena Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={TITLE_BACKDROP_URL}
          alt="Spirit Fighter 5v5 Arena"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/95 via-[#0a0406]/65 to-[#050507]/94" />
        <div className="crimson-vignette absolute inset-0" />
      </div>

      {/* Top Perimeter Status Strip */}
      <div className="safe-pad relative z-10 flex flex-wrap items-center justify-between gap-1.5 sm:gap-3">
        {/* Brand Lockup using Crimson Oni Game Icon */}
        <div className="flex items-center gap-2 sm:gap-3">
          <GameIcon size={38} />
          <div>
            <h1 className="font-display text-lg sm:text-2xl font-bold leading-tight tracking-wide text-white drop-shadow-[0_2px_10px_rgba(220,38,38,0.65)]">
              {t.gameTitle}
            </h1>
            <div className="text-[10px] sm:text-xs font-semibold text-red-400">{t.gameSubtitle}</div>
          </div>
        </div>

        {/* Currencies, Rank, Ping, Language, Auth */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-semibold">
            <span className="flex items-center gap-1.5 text-zinc-100 font-mono-num">
              <Coins className="h-4 w-4 text-red-400" />
              {profile.coins.toLocaleString()}
            </span>
            <span className="text-red-900">·</span>
            <span className="flex items-center gap-1.5 text-red-300 font-mono-num">
              <Gem className="h-4 w-4 text-red-500" />
              {profile.diamonds.toLocaleString()}
            </span>
            <span className="text-red-900">·</span>
            <span className="flex items-center gap-1.5 text-zinc-200 font-mono-num">
              <Crown className="h-4 w-4 text-red-500" />
              {profile.rankTier} ({profile.rankStars}★)
            </span>
          </div>

          {/* Language Switcher */}
          <div className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-[#0d0709]/90 px-2.5 py-1.5">
            <Globe className="h-3.5 w-3.5 text-red-400" />
            <select
              aria-label={t.languageLabel}
              value={lang}
              onChange={(e) => setLang(e.target.value as AppLanguage)}
              className="bg-transparent text-xs font-semibold text-zinc-200 focus:outline-none cursor-pointer"
            >
              {(Object.keys(LANGUAGE_LABELS) as AppLanguage[]).map((code) => (
                <option key={code} value={code} className="bg-[#0d0709] text-zinc-100">
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </div>

          {/* Dedicated Profile Button */}
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="flex items-center gap-1.5 rounded-lg border border-red-600/80 bg-red-950/60 px-3 py-2 text-xs font-bold text-red-100 hover:bg-red-900/70 cursor-pointer whitespace-nowrap"
          >
            <UserIcon className="h-3.5 w-3.5 text-red-400" />
            <span>Profil</span>
          </button>

          {/* 100% In-App Account Login (Never opens external browser / Chrome!) */}
          {user || localAccount ? (
            <button
              onClick={async () => {
                if (user) {
                  await signOut(auth).catch(() => {});
                }
                clearActiveLocalAccount();
                setLocalAccount(null);
                setProfile(loadLocalProfile());
              }}
              className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-[#12090c]/90 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-red-600/80 hover:bg-red-950/60 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 text-red-400" />
              <span>{t.signOut}</span>
            </button>
          ) : (
            <button
              onClick={() => setShowInAppLogin(true)}
              className="flex items-center gap-1.5 rounded-lg border border-red-700/70 bg-[#12090c]/90 px-3 py-2 text-xs font-semibold text-white hover:border-red-500 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5 text-red-500" />
              <span>Log Masuk</span>
            </button>
          )}
        </div>
      </div>

      {/* Tekken 8 Diagonal Halftone & Slash Stage Accents */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -left-24 top-0 h-full w-1/2 -skew-x-[14deg] bg-gradient-to-r from-black/80 via-[#14060a]/60 to-transparent border-r border-red-600/25"
        />
        <div
          className="absolute right-[14%] top-0 h-full w-48 -skew-x-[14deg] bg-gradient-to-b from-amber-500/10 via-red-600/12 to-transparent"
        />
      </div>

      {/* Center Stage: Tekken 8 Left Arcade Menu Stack + Right Fighter & Spirit Showcase */}
      <div className="relative z-10 grid min-h-0 w-full flex-1 grid-cols-12 items-center gap-3 px-3 py-1 sm:gap-5 sm:px-6 overflow-y-auto">
        {/* LEFT COLUMN (Tekken 8 Slanted Menu Command Blades) */}
        <div className="col-span-5 flex flex-col justify-center gap-2 sm:gap-2.5">
          {/* Primary Angled Fight Blade */}
          <button
            onClick={handleStartAction}
            className={`group relative flex w-full -skew-x-[12deg] items-center justify-between gap-2 border-2 px-4 py-3 sm:px-5 sm:py-3.5 text-left shadow-xl active:scale-[0.99] transition-all cursor-pointer ${
              profile.hasSpirit && selectedUnlocked && selectedCooldownSec === 0
                ? 'border-amber-300/85 bg-gradient-to-r from-red-700 via-red-600 to-amber-600 text-white shadow-red-950/90 hover:from-red-600 hover:to-amber-500'
                : 'border-zinc-500/80 bg-gradient-to-r from-zinc-900 via-red-950 to-zinc-900 text-amber-100 shadow-red-950'
            }`}
          >
            <div className="skew-x-[12deg] flex items-center gap-2.5 min-w-0">
              {!profile.hasSpirit ? (
                <Camera className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-amber-200" />
              ) : selectedCooldownSec > 0 ? (
                <Clock className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-red-300" />
              ) : !selectedUnlocked ? (
                <Lock className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-amber-300" />
              ) : (
                <Play className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 fill-current text-amber-200" />
              )}
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-xl font-bold uppercase tracking-wider truncate">
                  {!profile.hasSpirit
                    ? 'Dapatkan Spirit Dahulu'
                    : selectedCooldownSec > 0
                      ? `Spirit Rehat · ${formatCooldownMmSs(selectedCooldownSec)}`
                      : !selectedUnlocked
                        ? 'Tukar / Beli Spirit'
                        : t.startPlay}
                </div>
                <div className="text-[10px] sm:text-xs font-medium text-amber-100/90 truncate">
                  {!profile.hasSpirit
                    ? 'Kamera / Selfie untuk buka 1 Spirit pertama'
                    : selectedCooldownSec > 0
                      ? 'Kalah 3 ronde — pilih Spirit lain atau tunggu'
                      : !selectedUnlocked
                        ? 'Buka Spirit di Koleksi / Kedai'
                        : `${selectedMode === 'arcade' ? t.modeArcade : selectedMode === 'ranked' ? t.modeRanked : selectedMode === 'training' ? t.modeTraining : selectedMode === 'boss_training' ? t.modeBossTraining : selectedMode === 'rpg' ? t.modeRpg : t.modeClassic} · Koleksi ${totalOwnedSpirits} Spirit`}
                </div>
              </div>
            </div>
            <span className="skew-x-[12deg] font-mono-num text-xs font-bold text-amber-200">
              ▶
            </span>
          </button>

          {/* Slanted 2x2 Mode Arcade Selector + Boss Training Mega Card */}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            {(
              [
                { id: 'arcade' as GameMode, label: t.modeArcade, desc: t.modeArcadeDesc, icon: Swords },
                { id: 'classic' as GameMode, label: t.modeClassic, desc: t.modeClassicDesc, icon: Shield },
                { id: 'ranked' as GameMode, label: t.modeRanked, desc: t.modeRankedDesc, icon: Crown },
                { id: 'training' as GameMode, label: t.modeTraining, desc: t.modeTrainingDesc, icon: Sparkles },
              ]
            ).map((m) => {
              const Icon = m.icon;
              const active = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setSelectedMode(m.id);
                    if (m.id === 'arcade') setConnectionMode('offline');
                  }}
                  title={m.desc}
                  className={`flex -skew-x-[10deg] flex-col justify-between border px-2.5 py-1.5 sm:px-3 sm:py-2 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-gradient-to-b from-red-900/85 to-[#17060a]/95 text-white shadow-lg shadow-red-950/70'
                      : 'border-zinc-800/90 bg-[#0b0609]/90 text-zinc-300 hover:border-red-700/80'
                  }`}
                >
                  <div className="skew-x-[10deg] flex items-center justify-between gap-1">
                    <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wide truncate">
                      {m.label}
                    </span>
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-amber-300' : 'text-zinc-500'}`} />
                  </div>
                  <p className="skew-x-[10deg] mt-0.5 text-[9px] sm:text-[10px] leading-tight text-zinc-300 line-clamp-2">
                    {m.desc}
                  </p>
                </button>
              );
            })}
            <button
              onClick={() => {
                setSelectedMode('boss_training');
                setConnectionMode('offline');
              }}
              title={t.modeBossTrainingDesc}
              className={`flex -skew-x-[10deg] flex-col justify-between border px-2.5 py-1.5 sm:px-3 sm:py-2 text-left transition-all cursor-pointer ${
                selectedMode === 'boss_training'
                  ? 'border-amber-300 bg-gradient-to-r from-red-950 via-amber-900/75 to-red-950 text-white shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                  : 'border-red-900/75 bg-gradient-to-r from-[#140508]/95 via-[#1c090d]/95 to-[#140508]/95 text-zinc-200 hover:border-amber-400/80'
              }`}
            >
              <div className="skew-x-[10deg] flex items-center justify-between gap-1">
                <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wide text-amber-200 truncate">
                  {t.modeBossTraining}
                </span>
                <Flame
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selectedMode === 'boss_training' ? 'text-amber-300' : 'text-red-400'
                  }`}
                />
              </div>
              <p className="skew-x-[10deg] mt-0.5 text-[9px] sm:text-[10px] leading-tight text-zinc-300 line-clamp-2">
                {t.modeBossTrainingDesc}
              </p>
            </button>
            <button
              onClick={() => {
                setSelectedMode('rpg');
                setConnectionMode('offline');
              }}
              title={t.modeRpgDesc}
              className={`flex -skew-x-[10deg] flex-col justify-between border px-2.5 py-1.5 sm:px-3 sm:py-2 text-left transition-all cursor-pointer ${
                selectedMode === 'rpg'
                  ? 'border-sky-300 bg-gradient-to-r from-indigo-950 via-sky-900/80 to-indigo-950 text-white shadow-[0_0_20px_rgba(56,189,248,0.4)]'
                  : 'border-sky-900/75 bg-gradient-to-r from-[#070b18]/95 via-[#0f172a]/95 to-[#070b18]/95 text-zinc-200 hover:border-sky-400/80'
              }`}
            >
              <div className="skew-x-[10deg] flex items-center justify-between gap-1">
                <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wide text-sky-200 truncate">
                  {t.modeRpg}
                </span>
                <Globe
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selectedMode === 'rpg' ? 'text-sky-300' : 'text-sky-500'
                  }`}
                />
              </div>
              <p className="skew-x-[10deg] mt-0.5 text-[9px] sm:text-[10px] leading-tight text-zinc-300 line-clamp-2">
                {t.modeRpgDesc}
              </p>
            </button>
          </div>

          {/* 3-Way Mode Switcher: Bot AI | 2P Lokal | Online Connect */}
          <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
            <button
              onClick={() => setConnectionMode('offline')}
              className={`flex -skew-x-[10deg] items-center justify-center gap-1 border py-2 text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                connectionMode === 'offline'
                  ? 'border-red-500 bg-red-950/70 text-amber-200'
                  : 'border-zinc-800 bg-[#0b0609]/88 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Bot className="skew-x-[10deg] h-3.5 w-3.5 shrink-0" />
              <span className="skew-x-[10deg] truncate">Bot AI</span>
            </button>
            <button
              onClick={() => setConnectionMode('multiplayer')}
              className={`flex -skew-x-[10deg] items-center justify-center gap-1 border py-2 text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                connectionMode === 'multiplayer'
                  ? 'border-amber-400 bg-amber-950/65 text-amber-200'
                  : 'border-zinc-800 bg-[#0b0609]/88 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="skew-x-[10deg] h-3.5 w-3.5 shrink-0" />
              <span className="skew-x-[10deg] truncate">2P Lokal</span>
            </button>
            <button
              onClick={() => {
                setConnectionMode('online');
                setShowOnlineLobby(true);
              }}
              className={`flex -skew-x-[10deg] items-center justify-center gap-1 border py-2 text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                connectionMode === 'online'
                  ? 'border-emerald-400 bg-emerald-950/65 text-emerald-200'
                  : 'border-zinc-800 bg-[#0b0609]/88 text-zinc-400 hover:text-emerald-200'
              }`}
            >
              <Wifi className="skew-x-[10deg] h-3.5 w-3.5 shrink-0" />
              <span className="skew-x-[10deg] truncate">Online</span>
            </button>
          </div>

          {/* AI 1v1 Bot Difficulty OR 2P Multiplayer Spirit Picker OR Online Direct Connect Card */}
          <div className="space-y-1.5 rounded-lg border border-red-950/90 bg-[#0b0609]/92 p-2">
            {connectionMode === 'offline' ? (
              <>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Kesukaran Bot (AI 1v1)
                  </span>
                  <span className={`truncate text-[10px] font-bold ${BOT_DIFFICULTY_MAP[botDifficulty].textClass}`}>
                    {BOT_DIFFICULTY_MAP[botDifficulty].shortDesc}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {BOT_DIFFICULTIES.map((diff) => {
                    const active = botDifficulty === diff.id;
                    return (
                      <button
                        key={diff.id}
                        type="button"
                        onClick={() => {
                          setBotDifficulty(diff.id);
                          saveBotDifficulty(diff.id);
                        }}
                        title={diff.shortDesc}
                        className={`-skew-x-[8deg] border py-1 text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer ${
                          active
                            ? diff.activeClass
                            : 'border-zinc-800 bg-black/70 text-zinc-400 hover:border-red-800 hover:text-zinc-200'
                        }`}
                      >
                        <span className="skew-x-[8deg] inline-block">{diff.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : connectionMode === 'online' ? (
              <div className="space-y-1.5 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Multiplayer Online · Direct Connect
                  </span>
                  <span className="text-[9px] font-semibold text-zinc-400">1v1 Masa Nyata</span>
                </div>
                <p className="text-[10px] text-zinc-300 leading-snug">
                  Buka dunia anda sendiri, pilih dari senarai dunia terbuka, atau sambung terus guna Kod Dunia seperti multiplayer klasik.
                </p>
                <button
                  type="button"
                  onClick={() => setShowOnlineLobby(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-emerald-400/80 bg-emerald-700/85 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  <span>Buka Lobi &amp; Sambung Terus</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Mode Multiplayer · Pilih Roh Pemain 2
                  </span>
                  <span className="truncate text-[9px] font-semibold text-zinc-400">
                    {SPIRITS[p2SpiritId].name}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {SPIRIT_LIST.map((sp) => {
                    const active = p2SpiritId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setP2SpiritId(sp.id)}
                        className={`flex flex-col items-center gap-0.5 rounded border p-1 transition cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                            : 'border-zinc-800 bg-black/65 text-zinc-400 hover:border-red-700 hover:text-white'
                        }`}
                      >
                        <SpiritFacePortrait spiritId={sp.id} level={1} compact className="h-7 w-7 rounded" />
                        <span className="truncate text-[8px] font-bold uppercase">
                          {sp.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="rounded border border-zinc-800/80 bg-black/60 px-2 py-1 text-[9px] text-zinc-300">
                  P1: WASD + J/K/L/U/I/R/T · P2: Panah + ;/&apos;//O/P/[/]/Noktah (atau Pad P2 sentuh)
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowArenaSelect(true)}
              className="flex w-full items-center justify-between gap-2 border border-red-900/80 bg-black/70 px-2.5 py-1.5 text-left hover:border-amber-400/80 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                  Latar Belakang Gelanggang Arena
                </div>
                <div className="truncate font-display text-xs font-bold text-white">
                  {ARENA_STAGE_MAP[selectedArena].name}
                </div>
              </div>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ARENA_STAGE_MAP[selectedArena].badgeClass}`}
              >
                Tukar
              </span>
            </button>
          </div>

          {/* Secondary Tekken 8 Utility Stack */}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <button
              onClick={() => setShowRoster(true)}
              className="flex -skew-x-[10deg] items-center justify-center gap-1.5 border border-red-600/75 bg-red-950/55 py-2 text-xs font-bold text-red-100 hover:bg-red-900/65 cursor-pointer"
            >
              <Sparkles className="skew-x-[10deg] h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="skew-x-[10deg] truncate">{t.rosterUpgrade}</span>
            </button>
            <button
              onClick={handleOpenLeaderboard}
              className="flex -skew-x-[10deg] items-center justify-center gap-1.5 border border-zinc-800 bg-[#0d0709]/92 py-2 text-xs font-bold text-zinc-200 hover:border-red-700 cursor-pointer"
            >
              <Trophy className="skew-x-[10deg] h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="skew-x-[10deg] truncate">{t.leaderboard}</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (Tekken 8 Character & Spirit Stage Showcase Plate) */}
        <div className="col-span-7 flex flex-col justify-center">
          <div className="crimson-panel relative overflow-hidden rounded-xl border border-red-700/60 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            {/* Top Player Identity Bar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-red-950/80 bg-[#070405]/95 px-3 py-2">
              <div
                onClick={() => setShowProfile(true)}
                title="Buka Profil Pemain"
                className="flex items-center gap-2.5 cursor-pointer group"
              >
                {heroAvatar ? (
                  <img
                    src={heroAvatar}
                    alt={profile.displayName}
                    className="h-9 w-9 rounded-full border-2 border-amber-400/80 object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-red-900/70 bg-black text-red-400">
                    <Camera className="h-4 w-4" />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white group-hover:text-amber-300">
                    <span>{profile.displayName}</span>
                    {playerAge !== null && (
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                          playerAge === 18
                            ? 'border-yellow-500/60 bg-yellow-500/15 text-yellow-300'
                            : 'border-red-900/70 bg-black/70 text-zinc-300'
                        }`}
                      >
                        {playerAge} Thn
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-red-400">
                    ID: {profile.friendId}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(profile.friendId).catch(() => {});
                    setCopiedFriendId(true);
                    window.setTimeout(() => setCopiedFriendId(false), 1600);
                  }}
                  className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900/90 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:border-red-700 cursor-pointer"
                >
                  {copiedFriendId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedFriendId ? t.copied : t.copyId}</span>
                </button>
                <button
                  onClick={() => setShowCameraRegister(true)}
                  className="flex items-center gap-1 rounded border border-red-600/75 bg-red-950/60 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-red-900/65 cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  <span>{t.cameraRegisterBtn}</span>
                </button>
              </div>
            </div>

            {/* Hero & Guardian Spirit Center Spotlight — Live Interactive 3D Stage */}
            <div className="relative flex flex-col sm:flex-row items-stretch gap-3 p-3 sm:gap-4 sm:p-3.5 bg-gradient-to-br from-[#16070c]/90 via-[#0a0508]/95 to-black/95">
              {profile.hasSpirit ? (
                <>
                  <div className="relative h-36 sm:h-40 w-full sm:w-44 shrink-0 overflow-hidden rounded-xl border-2 border-amber-400/85 bg-[#070408] shadow-[0_0_28px_rgba(220,38,38,0.45)]">
                    {!showRoster &&
                    !showProfile &&
                    !showCameraRegister &&
                    !showEditProfileGate &&
                    !showLeaderboard &&
                    !showArenaSelect &&
                    !showOnlineLobby &&
                    !faceRevealEvent ? (
                      <SkinSkillSimulator3D
                        spiritId={selectedSpirit.id}
                        skinId={profile.equippedSkins[selectedSpirit.id] || selectedSpirit.skins[0].id}
                        spiritLevel={profile.spiritLevels[selectedSpirit.id] || 1}
                        action={lobbyPreviewAction}
                        actionTriggerId={lobbyActionTrigger}
                      />
                    ) : (
                      <SpiritFacePortrait
                        spiritId={selectedSpirit.id}
                        level={profile.spiritLevels[selectedSpirit.id] || 1}
                        showBadge
                        className="h-full w-full"
                      />
                    )}
                    <div className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-amber-300 border border-amber-500/40">
                      3D · SERET PUTAR
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-between space-y-1.5">
                    <div>
                      <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-amber-300">
                        <span>{selectedSpirit.role}</span>
                        <span className="text-red-700">·</span>
                        <span>{selectedSpirit.element}</span>
                        <span className="text-red-700">·</span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-display text-[10px] font-bold tracking-wider ${
                            getSpiritGradeInfo(profile.spiritLevels[selectedSpirit.id] || 1).badgeStyleClass
                          }`}
                        >
                          {getSpiritGradeInfo(profile.spiritLevels[selectedSpirit.id] || 1).grade}
                        </span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide text-white truncate drop-shadow-[0_2px_10px_rgba(220,38,38,0.65)]">
                        {selectedSpirit.name}
                      </h2>
                      <div className="text-[11px] sm:text-xs font-semibold text-amber-200/90 truncate">
                        {getSpiritFaceForm(selectedSpirit.id, profile.spiritLevels[selectedSpirit.id] || 1).faceName} · Penyeru: {profile.displayName}
                      </div>
                    </div>

                    {/* Interactive 3D Action Stance Tester */}
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'idle' as SimulatorAction, label: 'Sedia' },
                          { id: 'attack' as SimulatorAction, label: 'Serang' },
                          { id: 'skill1' as SimulatorAction, label: 'Roh S1' },
                          { id: 'skill3' as SimulatorAction, label: 'Rage Art' },
                        ]
                      ).map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => {
                            setLobbyPreviewAction(act.id);
                            setLobbyActionTrigger((k) => k + 1);
                          }}
                          className={`-skew-x-[10deg] border px-2 py-0.5 text-[10px] font-bold uppercase transition cursor-pointer ${
                            lobbyPreviewAction === act.id
                              ? 'border-amber-400 bg-red-700 text-white'
                              : 'border-red-900/70 bg-black/75 text-zinc-300 hover:border-red-500'
                          }`}
                        >
                          <span className="skew-x-[10deg] inline-block">{act.label}</span>
                        </button>
                      ))}
                    </div>

                    {/* Tekken 8 Fighter Combat Parameter Bars */}
                    <div className="grid grid-cols-3 gap-2 pt-0.5">
                      <div>
                        <div className="flex justify-between text-[9px] font-bold uppercase text-zinc-400">
                          <span>Kuasa</span>
                          <span className="font-mono-num text-amber-300">{selectedSpirit.baseStats.atk}</span>
                        </div>
                        <div className="mt-0.5 h-1.5 -skew-x-[12deg] bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-red-600 to-amber-400"
                            style={{ width: `${Math.min(100, (selectedSpirit.baseStats.atk / 190) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] font-bold uppercase text-zinc-400">
                          <span>Laju</span>
                          <span className="font-mono-num text-sky-300">{selectedSpirit.baseStats.speed}</span>
                        </div>
                        <div className="mt-0.5 h-1.5 -skew-x-[12deg] bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-sky-500 to-cyan-300"
                            style={{ width: `${Math.min(100, (selectedSpirit.baseStats.speed / 15) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] font-bold uppercase text-zinc-400">
                          <span>Tahan</span>
                          <span className="font-mono-num text-emerald-300">{selectedSpirit.baseStats.def}</span>
                        </div>
                        <div className="mt-0.5 h-1.5 -skew-x-[12deg] bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-600 to-lime-400"
                            style={{ width: `${Math.min(100, (selectedSpirit.baseStats.def / 55) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex w-full items-center gap-3.5 py-2">
                  <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-amber-400/80 bg-black text-amber-300">
                    <Camera className="h-8 w-8" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-amber-300">
                      Langkah Wajib Sebelum Bertarung
                    </div>
                    <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
                      Belum Ada Spirit Penjaga
                    </h2>
                    <p className="text-[11px] sm:text-xs text-zinc-300">
                      Tekan butang di kiri untuk tangkap muka atau import gambar dan seru Roh Penjaga anda ke arena 1v1.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom 5-Fighter Quick Select Strip (Locked / Cooldown / Owned ×N) */}
            <div className="grid grid-cols-5 gap-1.5 border-t border-red-950/80 bg-[#070405]/95 p-2 sm:gap-2 sm:p-2.5">
              {SPIRIT_LIST.map((sp) => {
                const spUnlocked = isSpiritUnlocked(profile.unlockedSpirits, sp.id);
                const spCount = profile.spiritCounts?.[sp.id] || 0;
                const spCdSec = getSpiritCooldownRemainingSec(profile.spiritCooldowns, sp.id, nowMs);
                const isSelected = sp.id === profile.selectedSpiritId && spUnlocked;
                return (
                  <button
                    key={sp.id}
                    onClick={() => handleSelectSpirit(sp.id)}
                    title={
                      !spUnlocked
                        ? `${sp.name} (Terkunci · ${SPIRIT_UNLOCK_COSTS[sp.id]} Coins)`
                        : spCdSec > 0
                          ? `${sp.name} (Rehat ${formatCooldownMmSs(spCdSec)})`
                          : `${sp.name} (×${spCount} · Gred ${getSpiritGradeInfo(profile.spiritLevels[sp.id] || 1).grade})`
                    }
                    className={`relative overflow-hidden rounded-lg border transition-all cursor-pointer ${
                      isSelected && spCdSec === 0
                        ? 'border-amber-400 scale-[1.04] shadow-[0_0_12px_rgba(245,158,11,0.5)]'
                        : !spUnlocked || spCdSec > 0
                          ? 'border-zinc-800/90 opacity-75 hover:border-amber-500/70'
                          : 'border-zinc-800 opacity-80 hover:opacity-100 hover:border-red-700'
                    }`}
                  >
                    <SpiritFacePortrait
                      spiritId={sp.id}
                      level={profile.spiritLevels[sp.id] || 1}
                      showBadge
                      compact
                      className={`aspect-square w-full ${!spUnlocked || spCdSec > 0 ? 'grayscale opacity-45' : ''}`}
                    />
                    {!spUnlocked ? (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/58">
                        <Lock className="h-4 w-4 text-amber-300" />
                        <span className="mt-0.5 font-mono-num text-[8px] sm:text-[9px] font-bold text-amber-200">
                          {SPIRIT_UNLOCK_COSTS[sp.id]}
                        </span>
                      </div>
                    ) : spCdSec > 0 ? (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/72 font-mono-num">
                        <Clock className="h-3.5 w-3.5 text-red-400" />
                        <span className="mt-0.5 text-[9px] sm:text-[10px] font-bold text-red-200">
                          {formatCooldownMmSs(spCdSec)}
                        </span>
                      </div>
                    ) : (
                      spCount > 0 && (
                        <div className="pointer-events-none absolute right-0.5 top-0.5 bg-black/85 px-1 font-mono-num text-[8px] sm:text-[9px] font-bold text-amber-300 border border-amber-500/40 rounded">
                          ×{spCount}
                        </div>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Single Control-Hint Line */}
      <div className="relative z-10 px-4 py-1 sm:px-6 sm:py-2 text-center text-[10px] sm:text-xs font-medium text-zinc-400">
        {t.controlsHint}
      </div>

      {/* Modals */}
      {showCameraRegister && (
        <CameraRegisterModal
          initialName={profile.displayName}
          initialHeroAvatar={heroAvatar}
          autoSummon={autoSummonAfterOnboarding}
          t={t}
          onClose={() => {
            setAutoSummonAfterOnboarding(false);
            setShowCameraRegister(false);
          }}
          onConfirmRegistration={({ displayName, friendId, spiritId, avatarDataUrl }) => {
            if (avatarDataUrl) {
              setHeroAvatar(avatarDataUrl);
              try {
                localStorage.setItem('roh_penjaga_hero_avatar_v1', avatarDataUrl);
              } catch {
                // Ignore storage quota errors
              }
            }
            const prevLevel = profile.spiritLevels[spiritId] || 1;
            const grantsFreeAge18 =
              playerAge === 18 && !profile.age18FreeUpgradeClaimed && prevLevel < 10;
            const nextLevel = grantsFreeAge18 ? prevLevel + 1 : prevLevel;

            updateAndSaveProfile((prev) => {
              const prevUnlocked = new Set<SpiritId>(prev.unlockedSpirits || []);
              const isFirstSummon = prevUnlocked.size === 0;
              // Initially all Spirits are locked; only the FIRST Spirit from photo/selfie unlocks!
              prevUnlocked.add(spiritId);
              const nextCounts: Record<SpiritId, number> = {
                guruh: 0,
                bayang: 0,
                bara: 0,
                benteng: 0,
                panah: 0,
                ...(isFirstSummon ? {} : prev.spiritCounts || {}),
              };
              nextCounts[spiritId] = (nextCounts[spiritId] || 0) + 1;
              return {
                ...prev,
                displayName: prev.isRegistered ? prev.displayName : displayName,
                friendId: prev.isRegistered ? prev.friendId : friendId,
                selectedSpiritId: spiritId,
                unlockedSpirits: Array.from(prevUnlocked),
                spiritCounts: nextCounts,
                hasSpirit: true,
                age18FreeUpgradeClaimed: grantsFreeAge18
                  ? true
                  : Boolean(prev.age18FreeUpgradeClaimed),
                spiritLevels: grantsFreeAge18
                  ? {
                      ...prev.spiritLevels,
                      [spiritId]: Math.min(10, (prev.spiritLevels[spiritId] || 1) + 1),
                    }
                  : prev.spiritLevels,
              };
            });
            setAutoSummonAfterOnboarding(false);
            setShowCameraRegister(false);

            if (grantsFreeAge18) {
              soundSynth.playUltimateBlast(spiritId);
              setFaceRevealEvent({
                spiritId,
                oldLevel: prevLevel,
                newLevel: nextLevel,
                isFreeAge18: true,
              });
            }
          }}
        />
      )}

      {showProfile && (
        <ProfileModal
          profile={profile}
          heroAvatar={heroAvatar}
          onClose={() => setShowProfile(false)}
          onEditProfile={() => {
            setShowProfile(false);
            setShowEditProfileGate(true);
          }}
          onOpenSummonSpirit={() => {
            setShowProfile(false);
            setAutoSummonAfterOnboarding(false);
            setShowCameraRegister(true);
          }}
        />
      )}

      {showRoster && (
        <RosterUpgradeModal
          profile={profile}
          t={t}
          nowMs={nowMs}
          initialFocusSpiritId={rosterFocusSpiritId}
          onClose={() => {
            setRosterFocusSpiritId(null);
            setShowRoster(false);
          }}
          onSelectSpirit={handleSelectSpirit}
          onBuySpirit={handleBuySpirit}
          onUpgradeSpirit={handleUpgradeSpirit}
          onBuySkin={handleBuySkin}
          onEquipSkin={handleEquipSkin}
          onBuyLatestSkill={handleBuyLatestSkill}
          onToggleLatestSkill={handleToggleLatestSkill}
        />
      )}

      {showLeaderboard && (
        <div
          className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-black/85"
          onClick={() => setShowLeaderboard(false)}
        >
          <div
            className="crimson-panel relative flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-xl border p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-red-950/80 pb-3 shrink-0">
              <h3 className="font-display text-lg sm:text-xl font-bold text-white">{t.leaderboard}</h3>
              <button
                onClick={() => setShowLeaderboard(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white hover:bg-red-500 cursor-pointer"
              >
                <X className="h-4 w-4 stroke-[2.8]" />
              </button>
            </div>
            <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {!user ? (
                <div className="py-6 text-center text-sm text-zinc-400">
                  Log masuk melalui akaun awan dalam aplikasi untuk menyertai Carta Ranked global.
                </div>
              ) : leaderboardRows.length === 0 ? (
                <div className="py-6 text-center text-sm text-zinc-400">
                  Rekod anda ({profile.rankTier} · {profile.rankStars}★) sedia direkodkan selepas perlawanan Ranked!
                </div>
              ) : (
                leaderboardRows.map((row, idx) => (
                  <div
                    key={row.uid}
                    className="flex items-center justify-between rounded-lg border border-red-950/80 bg-[#070405]/85 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-sm font-bold text-red-500">
                        #{idx + 1}
                      </span>
                      <img
                        src={SPIRITS[row.favoriteSpiritId]?.portraitUrl}
                        alt={row.displayName}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 rounded border border-red-900/70 object-cover"
                      />
                      <div>
                        <div className="text-sm font-semibold text-white">{row.displayName}</div>
                        <div className="text-xs text-zinc-400">
                          {row.rankTier} · {row.wins} Menang
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-red-400">
                      {row.rankStars}★
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {faceRevealEvent && (
        <SpiritFaceRevealModal
          event={faceRevealEvent}
          onClose={() => setFaceRevealEvent(null)}
        />
      )}

      {showArenaSelect && (
        <ArenaSelectModal
          selectedArena={selectedArena}
          onSelectArena={(arena) => {
            setSelectedArena(arena);
            saveArenaStage(arena);
          }}
          onClose={() => setShowArenaSelect(false)}
        />
      )}

      {showOnlineLobby && (
        <OnlineLobbyModal
          profile={profile}
          defaultArenaId={selectedArena}
          onClose={() => setShowOnlineLobby(false)}
          onSwitchToLocal2P={() => {
            setShowOnlineLobby(false);
            setConnectionMode('multiplayer');
          }}
          onMatchStarted={(handoff) => {
            setShowOnlineLobby(false);
            setOnlineDuel(handoff);
            setMatchKey((k) => k + 1);
            setScreen('playing');
          }}
        />
      )}

      {showInAppLogin && (
        <InAppLoginModal
          currentDisplayName={profile.displayName}
          onClose={() => setShowInAppLogin(false)}
          onFirebaseSuccess={(fbUser) => {
            setUser(fbUser);
            setShowInAppLogin(false);
          }}
          onLocalAccountSuccess={async (session) => {
            setLocalAccount(session);
            if (session.displayName) {
              const updated = { ...profile, displayName: session.displayName };
              setProfile(updated);
              await persistProfileUpdate(updated);
            }
            setShowInAppLogin(false);
          }}
        />
      )}
      </div>
    </LandscapeStage>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SpiritFighterApp />
    </AppErrorBoundary>
  );
}
