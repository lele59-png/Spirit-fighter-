import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  Copy,
  Edit3,
  Lock,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { getAgeByYear, getSpiritFaceForm } from '../data/spiritFaces.ts';
import { getSpiritGradeInfo, SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { PlayerProgression, SpiritId } from '../types/game.ts';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';

interface ProfileModalProps {
  profile: PlayerProgression;
  heroAvatar: string | null;
  onClose: () => void;
  onEditProfile: () => void;
  onOpenSummonSpirit: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  heroAvatar,
  onClose,
  onEditProfile,
  onOpenSummonSpirit,
}) => {
  const [inspectSpiritId, setInspectSpiritId] = useState<SpiritId>(profile.selectedSpiritId);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const age = getAgeByYear(profile.birthYear);
  const spirit = SPIRITS[inspectSpiritId];
  const currentLevel = Math.max(1, Math.min(10, profile.spiritLevels[inspectSpiritId] || 1));
  const originGrade = getSpiritGradeInfo(1);
  const currentGrade = getSpiritGradeInfo(currentLevel);
  const originFace = getSpiritFaceForm(inspectSpiritId, 1);
  const latestFace = getSpiritFaceForm(inspectSpiritId, currentLevel);
  const unlockedLevels = Array.from({ length: currentLevel }, (_, i) => i + 1);
  const lockedLevels = Array.from({ length: Math.max(0, 10 - currentLevel) }, (_, i) => currentLevel + 1 + i);

  const handleCopyId = () => {
    navigator.clipboard?.writeText(profile.friendId).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1600);
  };

  return (
    <div
      className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-black/88"
      onClick={onClose}
    >
      <div
        className="crimson-panel relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-red-800/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prominent Fixed Crimson X Exit Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup / Keluar Profil"
          title="Keluar"
          className="absolute right-2.5 top-2.5 z-30 flex h-10 w-10 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950/90 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 border-b border-red-950/90 bg-[#070405]/95 px-4 py-3 pr-16 sm:px-6 sm:py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-600/70 bg-red-950/60 text-red-300">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
              Profil Pemain
            </h2>
            <p className="text-[11px] sm:text-xs text-red-300/85">
              Nama, umur, ID Player, serta sejarah nama &amp; gambar Spirit dari asal hingga terbaru.
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
          {/* Player Identity Summary Card */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-red-900/70 bg-[#070405]/95 p-4 md:grid-cols-12 md:items-center">
            <div className="flex items-center gap-4 md:col-span-6">
              {heroAvatar ? (
                <img
                  src={heroAvatar}
                  alt={profile.displayName}
                  className="h-20 w-20 shrink-0 rounded-2xl border-2 border-red-500 object-cover shadow-lg shadow-red-950"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 border-red-900/70 bg-black text-red-400">
                  <Camera className="h-8 w-8" />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                  Nama Pemain
                </div>
                <div className="truncate font-display text-xl sm:text-2xl font-bold text-white">
                  {profile.displayName}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                  <span className="inline-flex items-center gap-1 rounded border border-red-900/80 bg-red-950/50 px-2 py-0.5 font-semibold text-red-200">
                    <Calendar className="h-3.5 w-3.5 text-red-400" />
                    {age !== null ? `${age} Tahun` : '—'}
                    {profile.birthYear ? ` (Lahir ${profile.birthYear})` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 md:col-span-6 md:items-end">
              <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-black/80 px-3 py-2 md:max-w-sm">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    ID Player
                  </div>
                  <div className="truncate font-mono-num text-sm font-bold text-red-300">
                    {profile.friendId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-red-700/70 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-bold text-red-100 hover:bg-red-900/70 cursor-pointer"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin ID</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-red-600 cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 text-red-400" />
                  <span>Tukar Gambar / Nama / Tahun</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSummonSpirit}
                  className="flex items-center gap-1.5 rounded-lg border border-red-600/70 bg-red-950/60 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/70 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-red-400" />
                  <span>Seru / Tukar Roh</span>
                </button>
              </div>
            </div>
          </div>

          {/* Spirit Switcher Strip */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-300">
                <Sparkles className="h-4 w-4" />
                <span>Nama &amp; Gambar Spirit (Asal hingga Terbaru)</span>
              </div>
              <span className="text-[11px] font-semibold text-zinc-400">
                {spirit.name} ·{' '}
                <span className={`font-bold ${currentGrade.textClass}`}>{currentGrade.grade}</span>{' '}
                <span className="font-mono-num">({currentLevel}/10)</span>
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {SPIRIT_LIST.map((sp) => {
                const lv = profile.spiritLevels[sp.id] || 1;
                const active = sp.id === inspectSpiritId;
                const isMain = sp.id === profile.selectedSpiritId;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setInspectSpiritId(sp.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-red-500 bg-red-950/60 shadow-lg shadow-red-950/80'
                        : 'border-zinc-800 bg-[#070405] hover:border-red-900/70'
                    }`}
                  >
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-red-900/70">
                      <SpiritFacePortrait
                        spiritId={sp.id}
                        level={lv}
                        showBadge
                        compact
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 hidden sm:block">
                      <div className="truncate text-xs font-bold text-white">
                        {sp.name}
                      </div>
                      <div className="truncate text-[10px] text-zinc-300">
                        {isMain ? 'Aktif · ' : ''}
                        <span className={`font-bold ${getSpiritGradeInfo(lv).textClass}`}>
                          {getSpiritGradeInfo(lv).grade}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Asal vs Terbaru Hero Showcase */}
          <div className="rounded-xl border border-red-900/70 bg-gradient-to-r from-[#0d0507] via-[#140508] to-[#0d0507] p-4">
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8">
              <div className="flex items-center gap-3">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-zinc-600 bg-black">
                  <SpiritFacePortrait
                    spiritId={inspectSpiritId}
                    level={1}
                    showBadge
                    className="h-full w-full"
                  />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Spirit Asal ({originGrade.grade} · Lv.1)
                  </div>
                  <div className="font-display text-base font-bold text-white">
                    {spirit.name}
                  </div>
                  <div className="text-xs font-semibold text-zinc-300">
                    {originFace.faceName}
                  </div>
                </div>
              </div>

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-500/70 bg-red-950/70 text-red-300">
                <ArrowRight className="h-4 w-4" />
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 bg-black shadow-lg"
                  style={{
                    borderColor: latestFace.frameBorderHex,
                    boxShadow: `0 0 22px ${latestFace.glowHex}`,
                  }}
                >
                  <SpiritFacePortrait
                    spiritId={inspectSpiritId}
                    level={currentLevel}
                    showBadge
                    className="h-full w-full"
                  />
                </div>
                <div>
                  <div className={`text-[10px] font-bold uppercase tracking-wider ${currentGrade.textClass}`}>
                    Spirit Terbaru ({currentGrade.grade} · Lv.{currentLevel})
                  </div>
                  <div className="font-display text-base font-bold text-white">
                    {spirit.name}
                  </div>
                  <div className="text-xs font-bold text-yellow-300">
                    {latestFace.faceName}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Complete Unlocked History Grid (Asal Lv.1 -> Terbaru Lv.X) */}
          <div>
            <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              Sejarah Evolusi Terbuka ({unlockedLevels.length}/10)
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
              {unlockedLevels.map((lv) => {
                const face = getSpiritFaceForm(inspectSpiritId, lv);
                const isLatest = lv === currentLevel;
                return (
                  <div
                    key={lv}
                    className={`overflow-hidden rounded-xl border bg-[#070405] ${
                      isLatest ? 'border-yellow-400 shadow-md shadow-red-950' : 'border-red-900/70'
                    }`}
                  >
                    <SpiritFacePortrait
                      spiritId={inspectSpiritId}
                      level={lv}
                      showBadge
                      compact
                      className="aspect-square w-full"
                    />
                    <div className="p-2">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                        <span className={isLatest ? 'text-yellow-300' : 'text-red-400'}>
                          {lv === 1 ? 'ASAL' : isLatest ? 'TERBARU' : `Lv.${lv}`}
                        </span>
                        <span className={`font-display ${getSpiritGradeInfo(lv).textClass}`}>
                          {getSpiritGradeInfo(lv).grade}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-bold text-white">
                        {face.faceName}
                      </div>
                    </div>
                  </div>
                );
              })}

              {lockedLevels.map((lv) => {
                const face = getSpiritFaceForm(inspectSpiritId, lv);
                return (
                  <div
                    key={lv}
                    className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#070405] opacity-50"
                  >
                    <div className="relative">
                      <SpiritFacePortrait
                        spiritId={inspectSpiritId}
                        level={lv}
                        showBadge
                        compact
                        className="aspect-square w-full grayscale"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <Lock className="h-5 w-5 text-zinc-300" />
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="text-[10px] font-bold text-zinc-500">
                        Terkunci · {getSpiritGradeInfo(lv).grade} (Lv.{lv})
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-semibold text-zinc-400">
                        {face.faceName}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
