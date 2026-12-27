import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Clock,
  Coins,
  Eye,
  Footprints,
  Gem,
  Lock,
  Play,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { getAgeByYear, getSpiritFaceForm } from '../data/spiritFaces.ts';
import {
  formatCooldownMmSs,
  getDiamondUpgradeCost,
  getSpiritArmorInfo,
  getSpiritCooldownRemainingSec,
  getSpiritGradeInfo,
  getTotalOwnedSpiritCount,
  isSpiritUnlocked,
  SPIRIT_GRADE_TIERS,
  SPIRIT_LIST,
  SPIRIT_UNLOCK_COSTS,
  SPIRITS,
} from '../data/spirits.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import { PlayerProgression, SpiritId } from '../types/game.ts';
import { SimulatorAction, SkinSkillSimulator3D } from './SkinSkillSimulator3D.tsx';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';

interface RosterUpgradeModalProps {
  profile: PlayerProgression;
  t: UITranslations;
  nowMs: number;
  initialFocusSpiritId?: SpiritId | null;
  onClose: () => void;
  onSelectSpirit: (id: SpiritId) => void;
  onBuySpirit: (id: SpiritId) => void;
  onUpgradeSpirit: (id: SpiritId) => void;
  onBuySkin: (spiritId: SpiritId, skinId: string, cost: number) => void;
  onEquipSkin: (spiritId: SpiritId, skinId: string) => void;
  onBuyLatestSkill: (spiritId: SpiritId, skillId: string, cost: number) => void;
  onToggleLatestSkill: (spiritId: SpiritId, useLatest: boolean) => void;
}

export const RosterUpgradeModal: React.FC<RosterUpgradeModalProps> = ({
  profile,
  t,
  nowMs,
  initialFocusSpiritId,
  onClose,
  onSelectSpirit,
  onBuySpirit,
  onUpgradeSpirit,
  onBuySkin,
  onEquipSkin,
  onBuyLatestSkill,
  onToggleLatestSkill,
}) => {
  const [activeId, setActiveId] = useState<SpiritId>(
    initialFocusSpiritId || profile.selectedSpiritId,
  );
  const spirit = SPIRITS[activeId];
  const level = profile.spiritLevels[activeId] || 1;
  const activeUnlocked = isSpiritUnlocked(profile.unlockedSpirits, activeId);
  const activeCount = profile.spiritCounts?.[activeId] || 0;
  const activeCooldownSec = getSpiritCooldownRemainingSec(profile.spiritCooldowns, activeId, nowMs);
  const activeUnlockCost = SPIRIT_UNLOCK_COSTS[activeId];
  const totalOwnedCount = getTotalOwnedSpiritCount(profile.spiritCounts);
  const currentFace = getSpiritFaceForm(activeId, level);
  const nextFace = level < 10 ? getSpiritFaceForm(activeId, level + 1) : null;
  const currentGrade = getSpiritGradeInfo(level);
  const nextGrade = level < 10 ? getSpiritGradeInfo(level + 1) : null;
  const currentArmor = getSpiritArmorInfo(level);
  const nextArmor = level < 10 ? getSpiritArmorInfo(level + 1) : null;
  const playerAge = getAgeByYear(profile.birthYear);
  const canClaimAge18Free = playerAge === 18 && !profile.age18FreeUpgradeClaimed;
  const upgradeCost = canClaimAge18Free ? 0 : getDiamondUpgradeCost(level);
  const isMaxLevel = level >= 10;
  const equippedSkinId = profile.equippedSkins[activeId] || spirit.skins[0].id;
  const [previewSkinId, setPreviewSkinId] = useState<string>(equippedSkinId);
  const [simAction, setSimAction] = useState<SimulatorAction>('idle');
  const [simTriggerId, setSimTriggerId] = useState(1);

  useEffect(() => {
    setPreviewSkinId(profile.equippedSkins[activeId] || SPIRITS[activeId].skins[0].id);
    setSimAction('idle');
    setSimTriggerId((c) => c + 1);
  }, [activeId, profile.equippedSkins]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const previewSkin = spirit.skins.find((s) => s.id === previewSkinId) || spirit.skins[0];
  const latestSkillUnlocked = profile.unlockedSkills.includes(spirit.latestSkill.id);
  const latestSkillEquipped = Boolean(profile.equippedAltSkills[activeId]);
  const gradeMultiplier = currentGrade.statMultiplier;

  const triggerSim = (nextAction: SimulatorAction) => {
    setSimAction(nextAction);
    setSimTriggerId((c) => c + 1);
    if (nextAction === 'skill1') soundSynth.playStandSummon(1, activeId);
    else if (nextAction === 'skill2') soundSynth.playStandSummon(2, activeId);
    else if (nextAction === 'skill3') soundSynth.playStandSummon(3, activeId);
    else if (nextAction === 'latest') soundSynth.playUltimateBlast(activeId);
    else if (nextAction === 'attack') soundSynth.playBasicHit(true);
  };

  const simShout =
    simAction === 'skill1'
      ? spirit.skills[0].standShout
      : simAction === 'skill2'
        ? spirit.skills[1].standShout
        : simAction === 'skill3'
          ? spirit.skills[2].standShout
          : simAction === 'latest'
            ? spirit.latestSkill.standShout
            : null;

  return (
    <div
      className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-black/85"
      onClick={onClose}
    >
      <div
        className="crimson-panel relative flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prominent Fixed Crimson X Exit Button (always visible on every screen size) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup / Keluar"
          title="Keluar"
          className="absolute right-2.5 top-2.5 z-30 flex h-10 w-10 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950/90 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/80 px-4 py-3 pr-16 sm:px-5 sm:py-3.5 sm:pr-16">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white truncate">
              {t.spiritRosterTitle}
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-sm text-zinc-400 truncate">
              {t.spiritHelperNote}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold shrink-0">
            <span className="text-amber-300 font-mono-num">
              Koleksi: {totalOwnedCount}
            </span>
            <span className="text-red-900">·</span>
            <span className="flex items-center gap-1.5 text-zinc-100 font-mono-num">
              <Coins className="h-4 w-4 text-red-400" />
              {profile.coins.toLocaleString()} {t.coinsLabel}
            </span>
            <span className="text-red-900">·</span>
            <span className="flex items-center gap-1.5 text-red-300 font-mono-num">
              <Gem className="h-4 w-4 text-red-500" />
              {profile.diamonds.toLocaleString()} {t.diamondsLabel}
            </span>
          </div>
        </div>

        {/* Spirit Grade Tier Scale (C -> B -> A -> S -> SSS) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/70 bg-[#0b0507] px-5 py-1.5 text-[10px]">
          <span className="font-bold uppercase tracking-wider text-zinc-400">
            Skala Gred Spirit:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {SPIRIT_GRADE_TIERS.map((tier, idx) => (
              <React.Fragment key={tier.grade}>
                <span
                  className={`rounded border px-1.5 py-0.5 font-display font-bold tracking-wider ${tier.badgeStyleClass}`}
                >
                  {tier.grade}{' '}
                  <span className="font-sans text-[9px] font-medium opacity-85">
                    {tier.grade === 'SSS' ? '· Terkuat & Paling Langka' : `· ${tier.rarityLabel}`}
                  </span>
                </span>
                {idx < SPIRIT_GRADE_TIERS.length - 1 && (
                  <span className="text-zinc-600">→</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Spirit Face Portrait Selector Strip */}
        <div className="grid grid-cols-5 gap-2.5 border-b border-red-950/80 bg-[#070405] px-5 py-3">
          {SPIRIT_LIST.map((sp) => {
            const isViewing = sp.id === activeId;
            const isSelected = sp.id === profile.selectedSpiritId;
            const spLevel = profile.spiritLevels[sp.id] || 1;
            const spUnlocked = isSpiritUnlocked(profile.unlockedSpirits, sp.id);
            const spCount = profile.spiritCounts?.[sp.id] || 0;
            const spCdSec = getSpiritCooldownRemainingSec(profile.spiritCooldowns, sp.id, nowMs);
            return (
              <button
                key={sp.id}
                onClick={() => {
                  setActiveId(sp.id);
                  if (spUnlocked && spCdSec === 0) {
                    onSelectSpirit(sp.id);
                  }
                }}
                className={`group relative flex items-center gap-2.5 rounded-lg border p-2 text-left transition-all cursor-pointer ${
                  isViewing
                    ? 'border-red-500 bg-red-950/55 shadow-md shadow-red-950/80'
                    : spUnlocked && spCdSec === 0
                      ? 'border-zinc-800 bg-[#0d0709] hover:border-red-900/70'
                      : 'border-zinc-900 bg-[#090608] opacity-80 hover:border-amber-600/60'
                }`}
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-red-900/60 bg-black">
                  <SpiritFacePortrait
                    spiritId={sp.id}
                    level={spLevel}
                    showBadge
                    compact
                    className={`h-full w-full transition-transform duration-200 group-hover:scale-105 ${
                      !spUnlocked || spCdSec > 0 ? 'grayscale opacity-50' : ''
                    }`}
                  />
                  {!spUnlocked ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                      <Lock className="h-4 w-4 text-amber-300" />
                    </div>
                  ) : spCdSec > 0 ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/72 font-mono-num text-[9px] font-bold text-red-300">
                      <Clock className="h-3 w-3 mb-0.5 text-red-400" />
                      <span>{formatCooldownMmSs(spCdSec)}</span>
                    </div>
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-display text-xs sm:text-sm font-bold text-white">
                      {sp.name}
                    </span>
                    {isSelected && spUnlocked && spCdSec === 0 && (
                      <Check className="h-4 w-4 shrink-0 text-red-400" />
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-mono-num text-zinc-400">
                    {!spUnlocked
                      ? `Terkunci · ${SPIRIT_UNLOCK_COSTS[sp.id]} Coin`
                      : spCdSec > 0
                        ? `Rehat ${formatCooldownMmSs(spCdSec)}`
                        : (
                          <span>
                            ×{spCount} ·{' '}
                            <span className={`font-display font-bold ${getSpiritGradeInfo(spLevel).textClass}`}>
                              {getSpiritGradeInfo(spLevel).grade}
                            </span>{' '}
                            (Lv.{spLevel})
                          </span>
                        )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detail Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-5 lg:grid-cols-12">
          {/* Left Column: Face Portrait + Stats + Diamond Upgrade */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-red-950/90 bg-[#0d0709]">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
                <SpiritFacePortrait
                  spiritId={spirit.id}
                  level={level}
                  showBadge
                  className="h-full w-full"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent p-3.5">
                  <div className="text-[11px] font-medium text-red-400">
                    {spirit.element} · {spirit.lane}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{spirit.name}</h3>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <span className={`rounded border px-1.5 py-0.5 font-display text-[10px] font-bold tracking-wider ${currentGrade.badgeStyleClass}`}>
                      GRED {currentGrade.grade}
                    </span>
                    <span className={currentGrade.textClass}>
                      {currentGrade.rarityLabel} · {currentFace.faceName}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 p-4">
                <p className="text-xs leading-relaxed text-zinc-300">{currentFace.trait}</p>

                <div className="grid grid-cols-3 gap-2 border-t border-red-950/80 pt-3 text-center">
                  <div>
                    <div className="text-[11px] text-zinc-400">HP Asas</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400">
                      {Math.round(spirit.baseStats.hp * gradeMultiplier)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">ATK Roh</div>
                    <div className="font-mono-num text-sm font-bold text-red-400">
                      {Math.round(spirit.baseStats.atk * gradeMultiplier)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">Gred / Kuasa</div>
                    <div className={`font-display text-sm font-bold tracking-wider ${currentGrade.textClass}`}>
                      {currentGrade.grade}{' '}
                      <span className="font-mono-num text-[11px] text-zinc-300">
                        ×{gradeMultiplier.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Current Spirit Armor Badge */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Shield className="h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Armor Aktif · Lv.{level}
                      </div>
                      <div className="truncate font-bold text-white">
                        {currentArmor.name}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-[11px] font-bold text-emerald-300">
                    +{currentArmor.bonusDef} DEF
                  </span>
                </div>

                {/* Next Face & Armor Unlock Preview */}
                {nextFace && nextGrade && (
                  <div className="flex items-center gap-3 rounded-lg border border-red-900/70 bg-[#070405] p-2.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-yellow-500/50">
                      <SpiritFacePortrait
                        spiritId={activeId}
                        level={level + 1}
                        showBadge
                        compact
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${nextGrade.textClass}`}>
                        {nextGrade.grade !== currentGrade.grade
                          ? `Naik Gred → ${nextGrade.grade} (${nextGrade.rarityLabel})`
                          : `Seterusnya: ${nextGrade.grade} · Lv.${level + 1}`}
                      </div>
                      <div className="truncate text-xs font-bold text-white">
                        {nextFace.faceName}
                      </div>
                      {nextArmor && (
                        <div className="truncate text-[10px] font-semibold text-amber-300">
                          + Armor: {nextArmor.name} (+{nextArmor.bonusDef} DEF)
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Spirit Unlock / Active / Multi-Copy Purchase Controls */}
                <div className="space-y-2 border-t border-red-950/80 pt-3">
                  {!activeUnlocked ? (
                    <>
                      <div className="rounded-lg border border-amber-500/50 bg-amber-950/25 p-2.5 text-[11px] text-amber-200">
                        <div className="flex items-center gap-1.5 font-bold">
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span>Spirit Terkunci</span>
                        </div>
                        <p className="mt-1 text-zinc-300">
                          Beli dengan Coins atau tewaskan lawan yang memakai <strong>{spirit.name}</strong> di arena untuk mendapatkannya!
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={profile.coins < activeUnlockCost}
                        onClick={() => onBuySpirit(activeId)}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Coins className="h-4 w-4" />
                        <span className="font-mono-num">
                          Beli Spirit ({activeUnlockCost} {t.coinsLabel})
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      {activeCooldownSec > 0 && (
                        <div className="rounded-lg border border-red-500/70 bg-red-950/40 p-2.5 text-[11px] text-red-200">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Rehat Selepas Kalah 3 Ronde</span>
                          </div>
                          <div className="mt-0.5 font-mono-num text-amber-300">
                            Boleh digunakan semula dalam {formatCooldownMmSs(activeCooldownSec)}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs text-zinc-300">
                        <span>Dimiliki dalam Koleksi</span>
                        <span className="font-mono-num font-bold text-amber-300">×{activeCount} Spirit</span>
                      </div>
                      {activeCooldownSec === 0 && profile.selectedSpiritId !== activeId && (
                        <button
                          type="button"
                          onClick={() => onSelectSpirit(activeId)}
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-600/25 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                          <span>Pilih Untuk Bertarung</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={profile.coins < activeUnlockCost}
                        onClick={() => onBuySpirit(activeId)}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/60 bg-amber-950/35 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/45 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:bg-zinc-900 disabled:text-zinc-500 cursor-pointer"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span className="font-mono-num">
                          Beli Tambahan +1 ({activeUnlockCost} {t.coinsLabel})
                        </span>
                      </button>
                    </>
                  )}
                </div>

                {/* Upgrade Button (Free at Age 18 or Diamond) */}
                <button
                  disabled={!activeUnlocked || isMaxLevel || (!canClaimAge18Free && profile.diamonds < upgradeCost)}
                  onClick={() => onUpgradeSpirit(activeId)}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 transition-colors cursor-pointer whitespace-nowrap ${
                    canClaimAge18Free && !isMaxLevel && activeUnlocked
                      ? 'bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 shadow-lg shadow-red-950'
                      : 'bg-red-600 hover:bg-red-500'
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  {!activeUnlocked ? (
                    <span>Buka Spirit Dahulu</span>
                  ) : isMaxLevel ? (
                    <span>{t.maxLevel}</span>
                  ) : canClaimAge18Free ? (
                    <span>PERCUMA (Umur 18) · Muka Baru!</span>
                  ) : (
                    <span className="font-mono-num">
                      {t.upgradeWithDiamond} ({upgradeCost} {t.diamondsLabel})
                    </span>
                  )}
                </button>

                {/* All 10 Evolved Face Slots */}
                <div className="border-t border-red-950/80 pt-3">
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Koleksi 10 Muka Evolusi ({level}/10 Terbuka)
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const lv = idx + 1;
                      const unlockedFace = lv <= level;
                      const fInfo = getSpiritFaceForm(activeId, lv);
                      const fGrade = getSpiritGradeInfo(lv);
                      return (
                        <div
                          key={lv}
                          title={`Gred ${fGrade.grade} (Lv.${lv}): ${fInfo.faceName}${unlockedFace ? ' (Terbuka)' : ' (Terkunci)'}`}
                          className={`relative overflow-hidden rounded-md border ${
                            lv === level
                              ? 'border-yellow-400'
                              : unlockedFace
                                ? 'border-red-700/80'
                                : 'border-zinc-800 opacity-40 grayscale'
                          }`}
                        >
                          <SpiritFacePortrait
                            spiritId={activeId}
                            level={lv}
                            showBadge
                            compact
                            className="aspect-square w-full"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive 3D Skin & Skill Simulator Studio + Skins (Owned Labels) + Skills */}
          <div className="flex flex-col gap-5 lg:col-span-8">
            {/* Interactive 3D Skin Viewer & Free All-Skill Simulator */}
            <div className="overflow-hidden rounded-xl border border-red-800/70 bg-[#070405]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-red-400" />
                  <h4 className="font-display text-sm sm:text-base font-bold text-white">
                    {t.skinStudioTitle}
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    {t.simFreeBadge}
                  </span>
                  <span className="text-[11px] text-zinc-400">{t.dragRotateHint}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12">
                {/* 3D Canvas Stage */}
                <div className="relative h-60 md:col-span-7 bg-[#070405]">
                  <SkinSkillSimulator3D
                    spiritId={activeId}
                    skinId={previewSkin.id}
                    spiritLevel={level}
                    action={simAction}
                    actionTriggerId={simTriggerId}
                  />
                  {/* Current Skin & Status Overlay Badge */}
                  <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-red-900/70 bg-black/90 px-2.5 py-1 text-[11px] font-bold text-white">
                      {previewSkin.name}
                    </span>
                    {profile.unlockedSkins.includes(previewSkin.id) ? (
                      <span className="rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300">
                        {t.ownedLabel}
                      </span>
                    ) : (
                      <span className="rounded-md border border-red-500/50 bg-red-950/70 px-2 py-1 text-[10px] font-bold text-red-200">
                        {t.notOwnedLabel} · {previewSkin.coinCost} {t.coinsLabel}
                      </span>
                    )}
                  </div>
                  {simShout && (
                    <div className="pointer-events-none absolute inset-x-3 bottom-3 text-center">
                      <span className="inline-block rounded-lg border border-red-500/80 bg-[#120407]/95 px-3 py-1 font-display text-xs font-bold tracking-wider text-red-300">
                        {simShout}
                      </span>
                    </div>
                  )}
                </div>

                {/* Movement & Skill Simulator Controls (All Free to Test!) */}
                <div className="flex flex-col justify-between gap-2 border-t border-red-950/80 bg-[#0d0709] p-3.5 md:col-span-5 md:border-l md:border-t-0">
                  <div className="text-[11px] font-bold tracking-wider text-zinc-400">
                    Simulator Pergerakan &amp; Semua Skill
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'idle', label: t.simIdle, icon: Shield },
                        { id: 'walk', label: t.simWalk, icon: Footprints },
                        { id: 'attack', label: t.simAttack, icon: Swords },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = simAction === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => triggerSim(item.id)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2 px-1.5 text-[11px] font-bold transition-all cursor-pointer ${
                            active
                              ? 'border-red-500 bg-red-950/70 text-red-200'
                              : 'border-zinc-800 bg-black/60 text-zinc-300 hover:border-red-800'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerSim('skill1')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-xs font-bold cursor-pointer ${
                        simAction === 'skill1'
                          ? 'border-red-500 bg-red-950/75 text-red-200'
                          : 'border-zinc-800 bg-black/60 text-zinc-200 hover:border-red-700'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Skill 1</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSim('skill2')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-xs font-bold cursor-pointer ${
                        simAction === 'skill2'
                          ? 'border-red-500 bg-red-950/75 text-red-200'
                          : 'border-zinc-800 bg-black/60 text-zinc-200 hover:border-red-700'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Skill 2</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSim('skill3')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-xs font-bold cursor-pointer ${
                        simAction === 'skill3'
                          ? 'border-red-400 bg-red-900/75 text-white'
                          : 'border-zinc-800 bg-black/60 text-zinc-200 hover:border-red-600'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Skill 3 (Ult)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSim('latest')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-xs font-bold cursor-pointer ${
                        simAction === 'latest'
                          ? 'border-red-400 bg-red-600 text-white'
                          : 'border-red-700/70 bg-red-950/45 text-red-200 hover:border-red-500'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Skill Terbaru</span>
                    </button>
                  </div>

                  <div className="text-[11px] text-zinc-400">
                    Klik mana-mana skin di bawah untuk lihat &amp; uji semua skill tanpa beli dahulu.
                  </div>
                </div>
              </div>
            </div>

            {/* Skins Section (View Any Skin + Clear SUDAH DIBELI Labels!) */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-red-400" />
                  <h4 className="font-display text-lg font-bold text-white">
                    Skin Pemanggil &amp; Roh Penjaga
                  </h4>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {spirit.skins.map((skin) => {
                  const unlocked = profile.unlockedSkins.includes(skin.id);
                  const equipped = equippedSkinId === skin.id;
                  const isPreviewing = previewSkin.id === skin.id;
                  return (
                    <div
                      key={skin.id}
                      onClick={() => setPreviewSkinId(skin.id)}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 transition-all cursor-pointer ${
                        isPreviewing
                          ? 'border-red-500 bg-red-950/45 shadow-lg shadow-red-950/60'
                          : 'border-zinc-800 bg-[#0d0709] hover:border-red-900/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: skin.standEmissive }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: skin.fighterTrim }}
                            />
                            <span className="font-display text-sm font-bold text-white">
                              {skin.name}
                            </span>
                          </div>
                        </div>

                        {/* Clear Owned vs Unowned Status Label */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {unlocked ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              <Check className="h-3 w-3" />
                              {t.ownedLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                              {t.notOwnedLabel}
                            </span>
                          )}
                          {equipped && (
                            <span className="inline-flex items-center rounded border border-red-500/60 bg-red-950/70 px-2 py-0.5 text-[10px] font-bold text-red-200">
                              {t.equipped}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setPreviewSkinId(skin.id)}
                          className={`flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            isPreviewing
                              ? 'border-red-500 bg-red-950/60 text-red-200'
                              : 'border-zinc-800 bg-black/60 text-zinc-300 hover:text-white'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t.previewSkinBtn}</span>
                        </button>

                        {equipped ? (
                          <div className="w-full rounded-md bg-red-950/70 py-1.5 text-center text-xs font-bold text-red-200">
                            {t.equipped}
                          </div>
                        ) : unlocked ? (
                          <button
                            onClick={() => {
                              setPreviewSkinId(skin.id);
                              onEquipSkin(activeId, skin.id);
                            }}
                            className="w-full rounded-md border border-emerald-500/50 bg-emerald-600/25 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-600/40 transition-colors cursor-pointer"
                          >
                            {t.equipSkin}
                          </button>
                        ) : (
                          <button
                            disabled={profile.coins < skin.coinCost}
                            onClick={() => onBuySkin(activeId, skin.id, skin.coinCost)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-red-600 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 transition-colors cursor-pointer"
                          >
                            <Coins className="h-3.5 w-3.5" />
                            <span className="font-mono-num">
                              {t.buySkinWithCoin} ({skin.coinCost})
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3 Basic Skills + Free Simulator Button per Skill */}
            <div>
              <div className="mb-3 flex items-center gap-2">
                <Swords className="h-4 w-4 text-red-400" />
                <h4 className="font-display text-lg font-bold text-white">
                  {t.threeBasicSkills}
                </h4>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {spirit.skills.map((sk) => {
                  const simKey: SimulatorAction =
                    sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
                  const isSimulating = simAction === simKey;
                  return (
                    <div
                      key={sk.id}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        isSimulating
                          ? 'border-red-500 bg-red-950/45'
                          : 'border-zinc-800 bg-[#0d0709]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-red-400 font-mono-num">
                          <span>Skill {sk.slot}</span>
                          <span>CD {sk.cooldown}s · MP {sk.manaCost}</span>
                        </div>
                        <div className="mt-1 font-display text-base font-bold text-white">
                          {sk.name}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{sk.desc}</p>
                      </div>
                      <div className="mt-3 flex flex-col gap-2">
                        <div className="text-[11px] font-semibold text-red-300">
                          Seruan: &ldquo;{sk.standShout}&rdquo;
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerSim(simKey)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-red-700/70 bg-red-950/50 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/60 cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>{t.simTestSkill}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Latest Awakened Skill (Free Simulator + SUDAH DIBELI Label + Coin Purchase) */}
            <div className="rounded-xl border border-red-800/70 bg-red-950/25 p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-red-400">
                    <Sparkles className="h-4 w-4" />
                    <span>{t.latestSkillTitle} · Slot 3</span>
                    {latestSkillUnlocked ? (
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <Check className="h-3 w-3" />
                        {t.ownedLabel}
                      </span>
                    ) : (
                      <span className="rounded border border-red-500/40 bg-red-950/60 px-2 py-0.5 text-[10px] font-bold text-red-200">
                        {t.notOwnedLabel}
                      </span>
                    )}
                  </div>
                  <h4 className="mt-1 font-display text-lg font-bold text-white">
                    {spirit.latestSkill.name}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {spirit.latestSkill.desc}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerSim('latest')}
                    className="flex items-center gap-1.5 rounded-lg border border-red-600/70 bg-black/60 px-3.5 py-2.5 text-xs font-bold text-red-200 hover:bg-red-950/60 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{t.simTestSkill}</span>
                  </button>

                  {!latestSkillUnlocked ? (
                    <button
                      disabled={profile.coins < spirit.latestSkill.coinCost}
                      onClick={() =>
                        onBuyLatestSkill(activeId, spirit.latestSkill.id, spirit.latestSkill.coinCost)
                      }
                      className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Coins className="h-4 w-4" />
                      <span className="font-mono-num">
                        {t.buySkillWithCoin} ({spirit.latestSkill.coinCost})
                      </span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onToggleLatestSkill(activeId, !latestSkillEquipped)}
                      className={`rounded-lg px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        latestSkillEquipped
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'border border-red-500 text-red-300 hover:bg-red-950/50'
                      }`}
                    >
                      {latestSkillEquipped ? t.usingDefaultUlt : t.useLatestSkill}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
