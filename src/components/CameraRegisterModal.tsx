import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  ImagePlus,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { SPIRIT_LORE } from '../data/spiritLore.ts';
import { SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import { generatePlayerFriendId } from '../services/profileService.ts';
import { SpiritDefinition, SpiritId } from '../types/game.ts';

interface CameraRegisterModalProps {
  initialName: string;
  initialHeroAvatar: string | null;
  autoSummon?: boolean;
  t: UITranslations;
  onClose: () => void;
  onConfirmRegistration: (payload: {
    displayName: string;
    friendId: string;
    spiritId: SpiritId;
    avatarDataUrl: string | null;
  }) => void;
}

type SourceMode = 'camera' | 'import';
type ModalPhase = 'source' | 'rolling' | 'story';

const STORY_CHAPTERS = [
  'Kebangkitan Roh',
  'Sumpah & Ikatan',
  'Statistik Kuasa',
  '3 Skill Seruan',
  'Requiem & Skin',
] as const;

const EMBER_SEEDS = [
  { left: '12%', delay: '0s', duration: '3.2s' },
  { left: '28%', delay: '0.7s', duration: '3.6s' },
  { left: '46%', delay: '1.3s', duration: '2.9s' },
  { left: '64%', delay: '0.4s', duration: '3.5s' },
  { left: '80%', delay: '1.1s', duration: '3.1s' },
  { left: '91%', delay: '0.2s', duration: '3.8s' },
];

function useTypewriter(text: string, triggerKey: string, speedMs = 18): string {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    setDisplayed('');
    if (!text) return;
    let idx = 0;
    const timer = window.setInterval(() => {
      idx += 2;
      if (idx >= text.length) {
        setDisplayed(text);
        clearInterval(timer);
      } else {
        setDisplayed(text.slice(0, idx));
      }
    }, speedMs);
    return () => clearInterval(timer);
  }, [text, triggerKey, speedMs]);

  return displayed;
}

function StatBar({
  label,
  value,
  max,
  suffix = '',
  delayMs = 0,
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
  delayMs?: number;
}) {
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setFilled(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs, value]);

  const pct = Math.max(8, Math.min(100, (value / max) * 100));

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-zinc-300">{label}</span>
        <span className="font-mono-num font-bold text-red-300">
          {value}
          {suffix}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-sm bg-black/90 border border-red-950/90">
        <div
          className="h-full bg-gradient-to-r from-red-900 via-red-600 to-red-400 transition-transform duration-700 ease-out origin-left"
          style={{
            transform: `scaleX(${filled ? pct / 100 : 0})`,
          }}
        />
      </div>
    </div>
  );
}

export const CameraRegisterModal: React.FC<CameraRegisterModalProps> = ({
  initialName,
  initialHeroAvatar,
  autoSummon = false,
  t,
  onClose,
  onConfirmRegistration,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rollIntervalRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoSummonedRef = useRef(false);

  const [sourceMode, setSourceMode] = useState<SourceMode>('camera');
  const [phase, setPhase] = useState<ModalPhase>('source');
  const [heroName, setHeroName] = useState(initialName || 'Pemanggil');
  const [cameraError, setCameraError] = useState(false);
  const [capturedAvatar, setCapturedAvatar] = useState<string | null>(initialHeroAvatar);
  const [importedAvatar, setImportedAvatar] = useState<string | null>(null);
  const [selectedSpirit, setSelectedSpirit] = useState<SpiritId | null>(null);
  const [storyChapter, setStoryChapter] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [previewFriendId, setPreviewFriendId] = useState(() =>
    generatePlayerFriendId(initialName || 'Pemanggil'),
  );

  useEffect(() => {
    setPreviewFriendId((prev) => generatePlayerFriendId(heroName, prev));
  }, [heroName]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  // Manage camera stream only while on source phase + camera mode
  useEffect(() => {
    let cancelled = false;
    const startCam = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError(true);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(false);
      } catch {
        if (!cancelled) setCameraError(true);
      }
    };

    if (phase === 'source' && sourceMode === 'camera') {
      startCam();
    } else {
      stopCamera();
    }

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [phase, sourceMode, stopCamera]);

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current) {
        clearInterval(rollIntervalRef.current);
      }
      stopCamera();
    };
  }, [stopCamera]);

  const startSummonAnimation = useCallback(() => {
    if (rollIntervalRef.current) {
      clearInterval(rollIntervalRef.current);
    }
    stopCamera();
    setPhase('rolling');
    setStoryChapter(0);
    setAutoPlay(true);
    soundSynth.playStandSummon(1);

    let ticks = 0;
    const totalTicks = 16;
    rollIntervalRef.current = window.setInterval(() => {
      const rand = SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
      setSelectedSpirit(rand);
      ticks += 1;
      if (ticks === 8) soundSynth.playStandSummon(2, rand);
      if (ticks >= totalTicks) {
        if (rollIntervalRef.current) clearInterval(rollIntervalRef.current);
        rollIntervalRef.current = null;
        const finalPick = SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
        setSelectedSpirit(finalPick);
        setPhase('story');
        setStoryChapter(0);
        soundSynth.playUltimateBlast(finalPick);
      }
    }, 95);
  }, [stopCamera]);

  useEffect(() => {
    if (autoSummon && !autoSummonedRef.current) {
      autoSummonedRef.current = true;
      startSummonAnimation();
    }
  }, [autoSummon, startSummonAnimation]);

  // Auto-advance chapters during animated story
  useEffect(() => {
    if (phase !== 'story' || !autoPlay) return;
    if (storyChapter >= STORY_CHAPTERS.length - 1) return;
    const duration = storyChapter === 3 ? 8500 : 6200;
    const timer = window.setTimeout(() => {
      setStoryChapter((prev) => {
        const next = Math.min(STORY_CHAPTERS.length - 1, prev + 1);
        if (selectedSpirit) {
          soundSynth.playStandSummon(((next % 3) + 1) as 1 | 2 | 3, selectedSpirit);
        }
        return next;
      });
    }, duration);
    return () => clearTimeout(timer);
  }, [phase, autoPlay, storyChapter, selectedSpirit]);

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const minSide = Math.min(video.videoWidth, video.videoHeight);
        const sx = (video.videoWidth - minSide) / 2;
        const sy = (video.videoHeight - minSide) / 2;
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
        setCapturedAvatar(canvas.toDataURL('image/jpeg', 0.84));
      }
    }
    startSummonAnimation();
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          setImportedAvatar(dataUrl);
          setCapturedAvatar(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const spiritObj: SpiritDefinition | null = selectedSpirit ? SPIRITS[selectedSpirit] : null;
  const loreObj = selectedSpirit ? SPIRIT_LORE[selectedSpirit] : null;
  const activeAvatar = sourceMode === 'import' ? importedAvatar || capturedAvatar : capturedAvatar;

  const narrationText =
    spiritObj && loreObj
      ? storyChapter === 0
        ? loreObj.originStory
        : storyChapter === 1
          ? loreObj.bondStory
          : storyChapter === 2
            ? `Statistik kuasa penuh ${spiritObj.name} telah didedahkan. Bersedia untuk menguasai ${spiritObj.lane}.`
            : storyChapter === 3
              ? `Berikut ialah 3 skill seruan asas yang akan memanggil ${spiritObj.name} terus ke medan pertempuran 5v5.`
              : loreObj.prophecy
      : '';

  const typedNarration = useTypewriter(
    narrationText,
    `${selectedSpirit || 'none'}_${storyChapter}`,
    16,
  );

  const goChapter = (idx: number) => {
    const clamped = Math.max(0, Math.min(STORY_CHAPTERS.length - 1, idx));
    setStoryChapter(clamped);
    if (selectedSpirit) {
      soundSynth.playStandSummon(((clamped % 3) + 1) as 1 | 2 | 3, selectedSpirit);
    }
  };

  const handleConfirm = () => {
    const chosenSpirit =
      selectedSpirit || SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
    const cleanName = heroName.trim().slice(0, 24) || 'Pemain';
    onConfirmRegistration({
      displayName: cleanName,
      friendId: generatePlayerFriendId(cleanName, previewFriendId),
      spiritId: chosenSpirit,
      avatarDataUrl: activeAvatar,
    });
  };

  return (
    <div className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-black/92">
      <div className="crimson-panel relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border">
        {/* Ambient Rising Embers during Rolling & Story */}
        {phase !== 'source' && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {EMBER_SEEDS.map((e, i) => (
              <span
                key={i}
                className="animate-ritual-ember absolute bottom-0 h-2 w-2 rounded-full bg-red-500/80 shadow-[0_0_12px_rgba(239,68,68,0.9)]"
                style={{
                  left: e.left,
                  animationDelay: e.delay,
                  animationDuration: e.duration,
                }}
              />
            ))}
          </div>
        )}

        {/* Top Header */}
        <div className="relative z-10 flex items-center justify-between gap-3 border-b border-red-950/80 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-white truncate">
              {phase === 'source'
                ? 'Pilih Spirit — Kamera atau Import Gambar'
                : phase === 'rolling'
                  ? 'Ritual Seruan Roh Penjaga...'
                  : `Kisah Roh · ${spiritObj?.name || ''}`}
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              {phase === 'source'
                ? 'Pilih sama ada guna kamera langsung atau import gambar untuk menyeru Roh Penjaga rawak beserta kisahnya.'
                : phase === 'story'
                  ? `Babak ${storyChapter + 1}/${STORY_CHAPTERS.length} · ${STORY_CHAPTERS[storyChapter]}`
                  : 'Menyelaraskan aura wajahmu dengan Roh Penjaga...'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={t.back}
            className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-red-900/60 bg-black/70 text-zinc-200 hover:bg-red-950/70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* PHASE 1: Choose Between Camera or Import Image */}
        {phase === 'source' && (
          <div className="relative z-10 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {/* Hero Name + Friend ID */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300">
                  {t.heroNameLabel}
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={heroName}
                  onChange={(e) => setHeroName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-red-950 bg-black px-3 py-2 text-sm font-semibold text-white focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-300">{t.yourPlayerId}</div>
                <div className="mt-1 flex h-[38px] items-center rounded-lg border border-red-700/60 bg-red-950/35 px-3 font-mono-num text-sm font-bold text-red-300">
                  {previewFriendId}
                </div>
              </div>
            </div>

            {/* 2 Clear Source Choice Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSourceMode('camera')}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  sourceMode === 'camera'
                    ? 'border-red-500 bg-red-950/60 shadow-lg shadow-red-950/70'
                    : 'border-zinc-800 bg-black/60 hover:border-red-900/70'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                    sourceMode === 'camera' ? 'bg-red-600 text-white' : 'bg-zinc-900 text-red-400'
                  }`}
                >
                  <Camera className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base font-bold text-white">
                    1. Guna Kamera
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Tangkap wajah secara langsung
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSourceMode('import')}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  sourceMode === 'import'
                    ? 'border-red-500 bg-red-950/60 shadow-lg shadow-red-950/70'
                    : 'border-zinc-800 bg-black/60 hover:border-red-900/70'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                    sourceMode === 'import' ? 'bg-red-600 text-white' : 'bg-zinc-900 text-red-400'
                  }`}
                >
                  <ImagePlus className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base font-bold text-white">
                    2. Import Gambar
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Pilih foto dari galeri / fail
                  </div>
                </div>
              </button>
            </div>

            {/* Active Mode Stage */}
            <div className="grid grid-cols-1 items-center gap-4 rounded-xl border border-red-950/90 bg-black/75 p-4 sm:grid-cols-12">
              <div className="flex justify-center sm:col-span-5">
                <div className="relative h-44 w-44 sm:h-48 sm:w-48 overflow-hidden rounded-xl border-2 border-red-600/80 bg-zinc-950 shadow-xl shadow-red-950/70">
                  {sourceMode === 'camera' ? (
                    cameraError ? (
                      <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-zinc-400">
                        <Camera className="mb-2 h-8 w-8 text-red-500/70" />
                        <span>{t.cameraUnavailable}</span>
                      </div>
                    ) : (
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="h-full w-full scale-x-[-1] object-cover"
                      />
                    )
                  ) : importedAvatar ? (
                    <img
                      src={importedAvatar}
                      alt="Gambar diimport"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-zinc-400 hover:bg-red-950/25 cursor-pointer"
                    >
                      <ImagePlus className="h-10 w-10 text-red-500" />
                      <span className="font-semibold text-zinc-200">Klik untuk import gambar</span>
                      <span>JPG, PNG atau WebP</span>
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </div>

              <div className="flex flex-col justify-between gap-3 sm:col-span-7">
                <div>
                  <div className="text-xs font-bold tracking-wider text-red-400">
                    {sourceMode === 'camera' ? 'Mod Kamera Langsung' : 'Mod Import Gambar Galeri'}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-white">
                    {sourceMode === 'camera'
                      ? 'Hadapkan wajah ke kamera dan seru roh pilihanmu'
                      : 'Import potret pilihan untuk membangkitkan Roh Penjaga'}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    Selepas gambar ditangkap atau diimport, animasi ritual seruan akan memilih satu
                    Roh Penjaga secara rawak dan menceritakan semua kisah, statistik kuasa, 3 skill
                    asas, skill terbaru (Requiem), serta koleksi skinnya babak demi babak.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {sourceMode === 'camera' ? (
                    <button
                      type="button"
                      onClick={handleCaptureCamera}
                      className="flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-950/80 hover:bg-red-500 cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Tangkap &amp; Seru Roh</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-2 rounded-lg border border-red-700/80 bg-red-950/50 px-4 py-2.5 text-sm font-bold text-red-100 hover:bg-red-900/60 cursor-pointer"
                      >
                        <ImagePlus className="h-4 w-4" />
                        <span>{importedAvatar ? 'Tukar Gambar' : 'Pilih Gambar'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!importedAvatar}
                        onClick={startSummonAnimation}
                        className="flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-950/80 hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>Import &amp; Seru Roh</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 2: Dramatic Summoning Roulette Animation */}
        {phase === 'rolling' && (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-5 p-6">
            <div className="relative flex h-56 w-56 items-center justify-center">
              <div className="animate-ritual-ring absolute inset-0 rounded-full border-2 border-dashed border-red-500/80 shadow-[0_0_40px_rgba(220,38,38,0.65)]" />
              <div className="animate-ritual-ring absolute inset-3 rounded-full border border-red-400/50" />
              <div className="h-44 w-44 overflow-hidden rounded-full border-2 border-red-500 bg-black shadow-2xl shadow-red-950">
                {spiritObj ? (
                  <img
                    src={spiritObj.portraitUrl}
                    alt={spiritObj.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Dices className="h-12 w-12 text-red-500" />
                  </div>
                )}
              </div>
            </div>

            <div className="text-center">
              <div className="font-display text-2xl font-bold tracking-wide text-white drop-shadow-[0_2px_12px_rgba(239,68,68,0.9)]">
                {spiritObj ? spiritObj.name : 'Menyeru...'}
              </div>
              <div className="mt-1 text-xs font-semibold text-red-400">
                Menentukan ikatan Roh Penjaga untuk {heroName.trim() || 'Pemanggil'}...
              </div>
            </div>
          </div>
        )}

        {/* PHASE 3: 5-Chapter Animated Spirit Story Showcase */}
        {phase === 'story' && spiritObj && loreObj && (
          <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
            {/* Chapter Progress Tabs */}
            <div className="flex items-center gap-1.5 border-b border-red-950/80 bg-[#070405] px-4 py-2 overflow-x-auto">
              {STORY_CHAPTERS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    goChapter(idx);
                  }}
                  className={`flex-1 min-w-[92px] rounded-md px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    idx === storyChapter
                      ? 'bg-red-600 text-white'
                      : idx < storyChapter
                        ? 'bg-red-950/70 text-red-200 hover:bg-red-900/70'
                        : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              ))}
            </div>

            {/* Animated Story Stage */}
            <div
              key={`${spiritObj.id}-${storyChapter}`}
              className="animate-ritual-scene flex-1 overflow-y-auto p-4 sm:p-5"
            >
              {/* Chapter 1: Origin & Identity Reveal */}
              {storyChapter === 0 && (
                <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
                  <div className="relative flex flex-col items-center sm:col-span-5">
                    <div className="relative flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center">
                      <div className="animate-ritual-ring absolute inset-0 rounded-full border-2 border-red-500/75 shadow-[0_0_42px_rgba(220,38,38,0.65)]" />
                      <img
                        src={spiritObj.portraitUrl}
                        alt={spiritObj.name}
                        referrerPolicy="no-referrer"
                        className="h-36 w-36 sm:h-44 sm:w-44 rounded-full border-2 border-red-400 object-cover shadow-2xl"
                      />
                      {activeAvatar && (
                        <img
                          src={activeAvatar}
                          alt={heroName}
                          className="absolute bottom-1 right-2 h-14 w-14 rounded-full border-2 border-white object-cover shadow-lg"
                        />
                      )}
                    </div>
                    <div className="mt-2 font-mono-num text-[11px] font-bold text-red-400">
                      ID: {previewFriendId}
                    </div>
                  </div>

                  <div className="space-y-3 sm:col-span-7">
                    <div className="text-xs font-bold tracking-wider text-red-400">
                      {spiritObj.role} · {spiritObj.element} · {spiritObj.lane}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(220,38,38,0.65)]">
                      {spiritObj.name}
                    </h3>
                    <div className="text-xs font-semibold text-zinc-300">
                      Gelaran: {loreObj.title} · Pemanggil Asal: {spiritObj.fighterName}
                    </div>
                    <p className="rounded-lg border border-red-900/60 bg-black/70 p-3 text-sm leading-relaxed text-zinc-100">
                      {typedNarration}
                    </p>
                    <p className="text-xs text-red-300 italic">{spiritObj.tagline}</p>
                  </div>
                </div>
              )}

              {/* Chapter 2: Cursed Oath, Bond & Combat Style */}
              {storyChapter === 1 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-red-900/60 bg-black/75 p-4 text-center sm:col-span-5">
                    <div className="flex items-center justify-center gap-3">
                      {activeAvatar && (
                        <img
                          src={activeAvatar}
                          alt={heroName}
                          className="h-16 w-16 rounded-full border-2 border-zinc-300 object-cover"
                        />
                      )}
                      <Sparkles className="h-6 w-6 text-red-500" />
                      <img
                        src={spiritObj.portraitUrl}
                        alt={spiritObj.name}
                        referrerPolicy="no-referrer"
                        className="h-20 w-20 rounded-full border-2 border-red-500 object-cover shadow-lg shadow-red-950"
                      />
                    </div>
                    <div className="mt-4 text-[11px] font-bold tracking-wider text-red-400">
                      SUMPAH ROH PENJAGA
                    </div>
                    <blockquote className="mt-1.5 font-display text-base sm:text-lg font-bold text-white">
                      &ldquo;{loreObj.oathQuote}&rdquo;
                    </blockquote>
                  </div>

                  <div className="space-y-3 sm:col-span-7">
                    <div className="rounded-lg border border-red-900/60 bg-black/70 p-3.5">
                      <div className="text-xs font-bold text-red-400">Ikatan Dengan {heroName}</div>
                      <p className="mt-1 text-sm leading-relaxed text-zinc-100">
                        {typedNarration}
                      </p>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#0d0709] p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-red-300">
                        <Swords className="h-4 w-4" />
                        <span>Gaya Pertarungan</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                        {loreObj.combatStyle}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Chapter 3: Full Base Statistics */}
              {storyChapter === 2 && (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-red-900/60 bg-black/70 p-4 sm:col-span-4">
                    <img
                      src={spiritObj.portraitUrl}
                      alt={spiritObj.name}
                      referrerPolicy="no-referrer"
                      className="h-28 w-28 rounded-xl border-2 border-red-500 object-cover shadow-xl shadow-red-950"
                    />
                    <div className="mt-3 font-display text-lg font-bold text-white">
                      {spiritObj.name}
                    </div>
                    <div className="text-xs text-red-400">
                      {spiritObj.role} · {spiritObj.lane}
                    </div>
                    <p className="mt-2 text-center text-[11px] text-zinc-300">{typedNarration}</p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:col-span-8 sm:grid-cols-2">
                    <StatBar label="HP Asas (Nyawa)" value={spiritObj.baseStats.hp} max={3600} delayMs={60} />
                    <StatBar label="MP Asas (Mana)" value={spiritObj.baseStats.mp} max={800} delayMs={130} />
                    <StatBar label="ATK (Kuasa Serang)" value={spiritObj.baseStats.atk} max={185} delayMs={200} />
                    <StatBar label="DEF (Pertahanan)" value={spiritObj.baseStats.def} max={60} delayMs={270} />
                    <StatBar label="Kelajuan Gerak" value={spiritObj.baseStats.speed} max={15} delayMs={340} />
                    <StatBar label="Jarak Serangan" value={spiritObj.baseStats.range} max={14} suffix="m" delayMs={410} />
                  </div>
                </div>
              )}

              {/* Chapter 4: All 3 Basic Summon Skills */}
              {storyChapter === 3 && (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-300">{typedNarration}</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {spiritObj.skills.map((sk, idx) => (
                      <div
                        key={sk.id}
                        className="animate-ritual-scene flex flex-col justify-between rounded-xl border border-red-900/70 bg-black/75 p-3.5"
                        style={{ animationDelay: `${idx * 140}ms` }}
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-mono-num text-red-400">
                            <span className="font-bold">Skill {sk.slot}</span>
                            <span>
                              CD {sk.cooldown}s · MP {sk.manaCost}
                            </span>
                          </div>
                          <h4 className="mt-1 font-display text-base font-bold text-white">
                            {sk.name}
                          </h4>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{sk.desc}</p>
                        </div>

                        <div className="mt-3 space-y-1.5 border-t border-red-950/80 pt-2">
                          <div className="flex items-center justify-between font-mono-num text-[10px] text-zinc-400">
                            <span>Jarak {sk.range}m · Radius {sk.radius}m</span>
                            <span className="font-bold text-red-300">{sk.damageScale}x ATK</span>
                          </div>
                          <div className="text-[11px] font-bold text-red-400">
                            Seruan: &ldquo;{sk.standShout}&rdquo;
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Chapter 5: Latest Awakened Skill (Requiem) + All Skins + Prophecy */}
              {storyChapter === 4 && (
                <div className="space-y-3.5">
                  {/* Latest Awakened Skill */}
                  <div className="rounded-xl border border-red-600/75 bg-red-950/35 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-300">
                      <span className="flex items-center gap-1.5 font-bold">
                        <Sparkles className="h-4 w-4 text-red-400" />
                        Skill Terbaru (Slot 3 Requiem)
                      </span>
                      <span className="font-mono-num font-bold text-white">
                        {spiritObj.latestSkill.coinCost} Coin · CD {spiritObj.latestSkill.cooldown}s · MP{' '}
                        {spiritObj.latestSkill.manaCost}
                      </span>
                    </div>
                    <h4 className="mt-1 font-display text-lg font-bold text-white">
                      {spiritObj.latestSkill.name}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                      {spiritObj.latestSkill.desc}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-num text-zinc-300">
                        Jarak {spiritObj.latestSkill.range}m · Radius {spiritObj.latestSkill.radius}m ·{' '}
                        <strong className="text-red-300">{spiritObj.latestSkill.damageScale}x ATK</strong>
                      </span>
                      <span className="font-bold text-red-300">
                        Seruan: &ldquo;{spiritObj.latestSkill.standShout}&rdquo;
                      </span>
                    </div>
                  </div>

                  {/* All 3 Skins */}
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-200">
                      <Shield className="h-3.5 w-3.5 text-red-400" />
                      <span>Koleksi Skin ({spiritObj.skins.length})</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {spiritObj.skins.map((skin) => (
                        <div
                          key={skin.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-red-950/90 bg-black/75 px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                              style={{ backgroundColor: skin.standEmissive }}
                            />
                            <span className="truncate text-xs font-semibold text-white">
                              {skin.name}
                            </span>
                          </div>
                          <span className="font-mono-num shrink-0 text-[11px] font-bold text-red-400">
                            {skin.coinCost === 0 ? 'PERCUMA' : `${skin.coinCost} Coin`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="rounded-lg border border-red-900/50 bg-black/60 px-3.5 py-2 text-xs font-medium text-red-200">
                    {typedNarration}
                  </p>
                </div>
              )}
            </div>

            {/* Story Controls Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-950/80 bg-[#070405] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setPhase('source');
                  }}
                  className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-red-800 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Tukar Gambar</span>
                </button>
                <button
                  type="button"
                  onClick={startSummonAnimation}
                  className="flex items-center gap-1 rounded-lg border border-red-800/70 bg-red-950/40 px-2.5 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/60 cursor-pointer"
                >
                  <Dices className="h-3.5 w-3.5" />
                  <span>Rawak Semula</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoPlay((p) => !p)}
                  aria-label={autoPlay ? 'Jeda cerita' : 'Main cerita'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-900/60 bg-black text-red-300 hover:bg-red-950/60 cursor-pointer"
                >
                  {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={storyChapter === 0}
                  onClick={() => {
                    setAutoPlay(false);
                    goChapter(storyChapter - 1);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-200 disabled:opacity-35 hover:border-red-700 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={storyChapter === STORY_CHAPTERS.length - 1}
                  onClick={() => {
                    setAutoPlay(false);
                    goChapter(storyChapter + 1);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-200 disabled:opacity-35 hover:border-red-700 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={!heroName.trim()}
                  onClick={handleConfirm}
                  className="ml-1 flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-red-950/80 hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>{t.confirmHero}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
