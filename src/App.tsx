import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Bot,
  Camera,
  Check,
  Coins,
  Copy,
  Crown,
  Gem,
  Globe,
  LogIn,
  LogOut,
  Play,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { BattleArenaView } from './components/BattleArenaView.tsx';
import { CameraRegisterModal } from './components/CameraRegisterModal.tsx';
import { GameIcon } from './components/GameIcon.tsx';
import { LandscapeStage } from './components/LandscapeLockGuard.tsx';
import { OnlineLobbyModal } from './components/OnlineLobbyModal.tsx';
import { RosterUpgradeModal } from './components/RosterUpgradeModal.tsx';
import { getDiamondUpgradeCost, SPIRIT_LIST, SPIRITS } from './data/spirits.ts';
import { auth, googleProvider, testFirestoreConnection } from './firebase.ts';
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
  ConnectionMode,
  GameMode,
  OnlineRoomState,
  PlayerProgression,
  RankTier,
  SpiritId,
  WorldMatchSnapshot,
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
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#050507] p-6 text-center text-zinc-100">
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
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProgression>(() => loadLocalProfile());
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('offline');

  const [showRoster, setShowRoster] = useState(false);
  const [showCameraRegister, setShowCameraRegister] = useState(false);
  const [showOnlineLobby, setShowOnlineLobby] = useState(false);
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
  const [onlineSession, setOnlineSession] = useState<{
    ws: WebSocket;
    room: OnlineRoomState;
    initialSnapshot: WorldMatchSnapshot;
    playerId: string;
  } | null>(null);

  const [titlePingMs, setTitlePingMs] = useState(50);

  useEffect(() => {
    try {
      localStorage.setItem('spirit_fighter_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  // Measure real ping when Online mode selected; always 50 ms when Offline
  useEffect(() => {
    if (connectionMode === 'offline' || !navigator.onLine) {
      setTitlePingMs(50);
      return;
    }

    let cancelled = false;
    const measure = async () => {
      if (!navigator.onLine) {
        if (!cancelled) setTitlePingMs(50);
        return;
      }
      const start = performance.now();
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          setTitlePingMs(Math.max(1, Math.round(performance.now() - start)));
        }
      } catch {
        if (!cancelled) setTitlePingMs(50);
      }
    };
    measure();
    const timer = window.setInterval(measure, 3500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [connectionMode]);

  // Firebase Auth & connection test
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        setAuthError(null);
        try {
          const synced = await syncOrCreateCloudProfile(
            fbUser.uid,
            fbUser.displayName || 'Pemanggil Roh',
          );
          setProfile(synced);
        } catch {
          // Keep local profile if cloud unavailable
        }
      } else {
        setScreen('title');
        setShowOnlineLobby(false);
        setShowRoster(false);
        setShowCameraRegister(false);
        setShowLeaderboard(false);
      }
    });
    return unsub;
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError(t.loginErrorPopup);
    } finally {
      setAuthLoading(false);
    }
  }, [t.loginErrorPopup]);

  const updateAndSaveProfile = useCallback((updater: (prev: PlayerProgression) => PlayerProgression) => {
    setProfile((prev) => {
      const next = updater(prev);
      persistProfileUpdate(next).catch(() => {});
      return next;
    });
  }, []);

  const handleSelectSpirit = (id: SpiritId) => {
    updateAndSaveProfile((prev) => ({ ...prev, selectedSpiritId: id }));
  };

  const handleUpgradeSpirit = (id: SpiritId) => {
    const level = profile.spiritLevels[id] || 1;
    if (level >= 10) return;
    const cost = getDiamondUpgradeCost(level);
    if (profile.diamonds < cost) return;
    soundSynth.playPurchase();
    updateAndSaveProfile((prev) => ({
      ...prev,
      diamonds: prev.diamonds - cost,
      spiritLevels: {
        ...prev.spiritLevels,
        [id]: (prev.spiritLevels[id] || 1) + 1,
      },
    }));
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
    if (!user) return;
    if (connectionMode === 'online') {
      setShowOnlineLobby(true);
    } else {
      setOnlineSession(null);
      setMatchKey((k) => k + 1);
      setScreen('playing');
    }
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
      );
      setProfile(outcome.updatedProfile);
      return {
        coinsEarned: outcome.coinsEarned,
        diamondsEarned: outcome.diamondsEarned,
        starDelta: outcome.starDelta,
      };
    },
    [profile, selectedMode],
  );

  const selectedSpirit = SPIRITS[profile.selectedSpiritId];

  // Keyboard Enter/Space to start on Title Screen when authenticated and no modal open
  useEffect(() => {
    if (!user || screen !== 'title' || showRoster || showCameraRegister || showOnlineLobby || showLeaderboard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        handleStartAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!authReady) {
    return (
      <LandscapeStage>
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#050507] p-6 text-center">
          <GameIcon size={64} />
          <h1 className="mt-4 font-display text-2xl font-bold tracking-wider text-white">{t.gameTitle}</h1>
          <p className="mt-2 text-sm text-red-400/90">{t.loginChecking}</p>
        </div>
      </LandscapeStage>
    );
  }

  if (!user) {
    return (
      <LandscapeStage>
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#050507]">
          {/* Illustrated Blood-Moon Arena Backdrop */}
          <div className="pointer-events-none absolute inset-0">
            <img
              src={TITLE_BACKDROP_URL}
              alt="Spirit Fighter 5v5 Arena"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-70"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/95 via-[#090406]/65 to-[#050507]/95" />
            <div className="crimson-vignette absolute inset-0" />
          </div>

          {/* Top Bar: Game Icon + Ping + Language Switcher */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3.5">
            <div className="flex items-center gap-3">
              <GameIcon size={44} />
              <div>
                <h1 className="font-display text-2xl font-bold tracking-wide text-white drop-shadow-[0_2px_10px_rgba(220,38,38,0.65)]">
                  {t.gameTitle}
                </h1>
                <div className="text-xs font-semibold text-red-400">{t.gameSubtitle}</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-sm font-semibold text-emerald-400 font-mono-num">
                <Wifi className="h-4 w-4" />
                {connectionMode === 'offline' || !navigator.onLine ? '50 ms' : `${titlePingMs} ms`}
              </span>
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
            </div>
          </div>

          {/* Central Google Sign-In Gate Card */}
          <div className="relative z-10 mx-auto flex w-full max-w-2xl items-center justify-center px-4">
            <div className="crimson-panel flex w-full items-center gap-4 sm:gap-6 rounded-2xl border p-4 sm:p-6">
              <div className="hidden shrink-0 sm:block">
                <GameIcon size={96} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold tracking-wider text-red-500">
                  {t.gameSubtitle}
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  {t.loginRequiredTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  {t.loginRequiredDesc}
                </p>

                {authError && (
                  <div className="mt-3 rounded-lg border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                    {authError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleGoogleSignIn}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-red-600 px-5 py-3.5 font-display text-base font-bold text-white shadow-xl shadow-red-950/90 hover:bg-red-500 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="h-5 w-5" />
                  <span>{authLoading ? t.loginChecking : t.loginGoogleCta}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="relative z-10 px-6 py-3 text-center text-xs font-medium text-zinc-400">
            {t.controlsHint}
          </div>
        </div>
      </LandscapeStage>
    );
  }

  if (screen === 'playing') {
    return (
      <LandscapeStage>
        <BattleArenaView
          key={matchKey}
          profile={profile}
          mode={selectedMode}
          connectionMode={connectionMode}
          t={t}
          onlineWs={onlineSession?.ws}
          onlinePlayerId={onlineSession?.playerId}
          initialOnlineSnapshot={onlineSession?.initialSnapshot}
          onMatchFinished={handleMatchFinished}
          onExitToTitle={() => {
            if (onlineSession?.ws) {
              try {
                onlineSession.ws.send(JSON.stringify({ type: 'lobby:leave' }));
                onlineSession.ws.close();
              } catch {
                // Ignore
              }
            }
            setOnlineSession(null);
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
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-6 sm:py-3">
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
            <span className="text-red-900">·</span>
            <span className="flex items-center gap-1 text-emerald-400 font-mono-num">
              <Wifi className="h-4 w-4" />
              {connectionMode === 'offline' ? '50 ms' : `${titlePingMs} ms`}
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

          {/* Google Account Cloud Sync */}
          {user ? (
            <button
              onClick={async () => {
                await signOut(auth);
                setProfile(loadLocalProfile());
              }}
              className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-[#12090c]/90 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-red-600/80 hover:bg-red-950/60 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 text-red-400" />
              <span>{t.signOut}</span>
            </button>
          ) : (
            <button
              onClick={() => signInWithPopup(auth, googleProvider).catch(() => {})}
              className="flex items-center gap-1.5 rounded-lg border border-red-700/70 bg-[#12090c]/90 px-3 py-2 text-xs font-semibold text-white hover:border-red-500 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5 text-red-500" />
              <span>{t.signInGoogle}</span>
            </button>
          )}
        </div>
      </div>

      {/* Center Stage: Selected Guardian Spirit Face + 3 Modes + Play CTA */}
      <div className="relative z-10 grid w-full flex-1 grid-cols-12 items-center gap-3 px-3 py-1 sm:gap-5 sm:px-6 overflow-y-auto">
        {/* Left: Registered Hero + Selected Guardian Spirit Face Card */}
        <div className="col-span-5">
          <div className="crimson-panel overflow-hidden rounded-xl border">
            {/* Player Name + Friend ID Row */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-red-950/80 bg-[#070405]/95 px-3 py-2">
              <div className="flex items-center gap-2.5">
                {heroAvatar ? (
                  <img
                    src={heroAvatar}
                    alt={profile.displayName}
                    className="h-9 w-9 rounded-full border border-red-500 object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-red-900/70 bg-black text-red-400">
                    <Camera className="h-4 w-4" />
                  </div>
                )}
                <div>
                  <div className="text-xs font-bold text-white">{profile.displayName}</div>
                  <div className="font-mono-num text-[11px] font-semibold text-red-400">
                    ID: {profile.friendId}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(profile.friendId).catch(() => {});
                    setCopiedFriendId(true);
                    window.setTimeout(() => setCopiedFriendId(false), 1600);
                  }}
                  className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-red-700 cursor-pointer"
                >
                  {copiedFriendId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedFriendId ? t.copied : t.copyId}</span>
                </button>
                <button
                  onClick={() => setShowCameraRegister(true)}
                  className="flex items-center gap-1 rounded-md border border-red-600/70 bg-red-950/50 px-2.5 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-900/60 cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  <span>{t.cameraRegisterBtn}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 p-2.5 sm:gap-4 sm:p-4">
              <div className="h-16 w-16 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-xl border-2 border-red-600 bg-black shadow-lg shadow-red-950/70">
                <img
                  src={selectedSpirit.portraitUrl}
                  alt={selectedSpirit.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] sm:text-xs font-semibold text-red-400 truncate">
                  {selectedSpirit.role} · {selectedSpirit.element} · Lv.
                  {profile.spiritLevels[selectedSpirit.id] || 1}
                </div>
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                  {selectedSpirit.name}
                </h2>
                <div className="text-[11px] sm:text-xs text-zinc-300 truncate">
                  Pemanggil: {profile.displayName} ({selectedSpirit.fighterName})
                </div>
                <div className="mt-1 hidden sm:block text-xs text-zinc-400 line-clamp-2">
                  {selectedSpirit.tagline}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5 border-t border-red-950/80 bg-[#070405]/95 p-2 sm:gap-2 sm:p-3">
              {SPIRIT_LIST.map((sp) => (
                <button
                  key={sp.id}
                  onClick={() => handleSelectSpirit(sp.id)}
                  title={sp.name}
                  className={`overflow-hidden rounded-lg border transition-all cursor-pointer ${
                    sp.id === profile.selectedSpiritId
                      ? 'border-red-500 scale-105 shadow-md shadow-red-950'
                      : 'border-zinc-800 opacity-65 hover:opacity-100 hover:border-red-800'
                  }`}
                >
                  <img
                    src={sp.portraitUrl}
                    alt={sp.name}
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>

            <div className="flex gap-2 border-t border-red-950/80 p-2 sm:p-3">
              <button
                onClick={() => setShowRoster(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-600/70 bg-red-950/55 py-2 text-xs sm:text-sm font-bold text-red-200 hover:bg-red-900/65 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-red-400" />
                <span>{t.rosterUpgrade}</span>
              </button>
              <button
                onClick={handleOpenLeaderboard}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-xs sm:text-sm font-bold text-zinc-200 hover:border-red-800 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-red-500" />
                <span>{t.leaderboard}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: 5v5 Mode Selection + Offline/Online + Primary Launch */}
        <div className="col-span-7 space-y-2.5 sm:space-y-4">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {(
              [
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
                  onClick={() => setSelectedMode(m.id)}
                  className={`flex flex-col justify-between rounded-xl border p-2.5 sm:p-4 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-red-500 bg-red-950/60 shadow-lg shadow-red-950/70'
                      : 'border-zinc-800/90 bg-[#0d0709]/88 hover:border-red-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-sm sm:text-lg font-bold text-white truncate">{m.label}</span>
                    <Icon className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 ${active ? 'text-red-400' : 'text-zinc-500'}`} />
                  </div>
                  <p className="mt-1 sm:mt-2 text-[10px] sm:text-xs leading-snug text-zinc-300 line-clamp-2 sm:line-clamp-none">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Offline vs Online Segmented Switch */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <button
              onClick={() => setConnectionMode('offline')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 sm:py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                connectionMode === 'offline'
                  ? 'border-red-500/80 bg-red-950/55 text-red-100'
                  : 'border-zinc-800 bg-[#0d0709]/88 text-zinc-400 hover:text-zinc-200 hover:border-red-900/60'
              }`}
            >
              <Bot className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.playOffline}</span>
            </button>
            <button
              onClick={() => setConnectionMode('online')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 sm:py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                connectionMode === 'online'
                  ? 'border-red-500/80 bg-red-950/55 text-red-100'
                  : 'border-zinc-800 bg-[#0d0709]/88 text-zinc-400 hover:text-zinc-200 hover:border-red-900/60'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.playOnline}</span>
            </button>
          </div>

          {/* Primary Start CTA */}
          <button
            onClick={handleStartAction}
            className="flex w-full items-center justify-center gap-2 sm:gap-3 rounded-xl border border-red-400/50 bg-gradient-to-b from-red-600 to-red-800 py-3 sm:py-4 font-display text-base sm:text-xl font-bold tracking-wide text-white shadow-xl shadow-red-950/90 hover:from-red-500 hover:to-red-700 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Play className="h-5 w-5 sm:h-6 sm:w-6 fill-current" />
            <span>{t.startPlay}</span>
          </button>
        </div>
      </div>

      {/* Bottom Single Control-Hint Line */}
      <div className="relative z-10 px-4 py-1.5 sm:px-6 sm:py-2.5 text-center text-[10px] sm:text-xs font-medium text-zinc-400">
        {t.controlsHint}
      </div>

      {/* Modals */}
      {showCameraRegister && (
        <CameraRegisterModal
          initialName={profile.displayName}
          initialHeroAvatar={heroAvatar}
          t={t}
          onClose={() => setShowCameraRegister(false)}
          onConfirmRegistration={({ displayName, friendId, spiritId, avatarDataUrl }) => {
            if (avatarDataUrl) {
              setHeroAvatar(avatarDataUrl);
              try {
                localStorage.setItem('roh_penjaga_hero_avatar_v1', avatarDataUrl);
              } catch {
                // Ignore storage quota errors
              }
            }
            updateAndSaveProfile((prev) => ({
              ...prev,
              displayName,
              friendId,
              selectedSpiritId: spiritId,
            }));
            setShowCameraRegister(false);
          }}
        />
      )}

      {showRoster && (
        <RosterUpgradeModal
          profile={profile}
          t={t}
          onClose={() => setShowRoster(false)}
          onSelectSpirit={handleSelectSpirit}
          onUpgradeSpirit={handleUpgradeSpirit}
          onBuySkin={handleBuySkin}
          onEquipSkin={handleEquipSkin}
          onBuyLatestSkill={handleBuyLatestSkill}
          onToggleLatestSkill={handleToggleLatestSkill}
        />
      )}

      {showOnlineLobby && (
        <OnlineLobbyModal
          profile={profile}
          mode={selectedMode}
          t={t}
          onClose={() => setShowOnlineLobby(false)}
          onMatchStarted={(ws, room, initialSnapshot, playerId) => {
            setShowOnlineLobby(false);
            setOnlineSession({ ws, room, initialSnapshot, playerId });
            setMatchKey((k) => k + 1);
            setScreen('playing');
          }}
        />
      )}

      {showLeaderboard && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4">
          <div className="crimson-panel w-full max-w-lg rounded-xl border p-6">
            <div className="flex items-center justify-between border-b border-red-950/80 pb-3">
              <h3 className="font-display text-xl font-bold text-white">{t.leaderboard}</h3>
              <button
                onClick={() => setShowLeaderboard(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-900/60 bg-black/70 text-zinc-200 hover:bg-red-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {!user ? (
                <div className="py-6 text-center text-sm text-zinc-400">
                  Log masuk dengan Google untuk melihat dan menyertai Carta Ranked global.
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
