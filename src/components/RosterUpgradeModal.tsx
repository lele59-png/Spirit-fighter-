import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Eye,
  Footprints,
  Gem,
  Play,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { getDiamondUpgradeCost, SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import { PlayerProgression, SpiritId } from '../types/game.ts';
import { SimulatorAction, SkinSkillSimulator3D } from './SkinSkillSimulator3D.tsx';

interface RosterUpgradeModalProps {
  profile: PlayerProgression;
  t: UITranslations;
  onClose: () => void;
  onSelectSpirit: (id: SpiritId) => void;
  onUpgradeSpirit: (id: SpiritId) => void;
  onBuySkin: (spiritId: SpiritId, skinId: string, cost: number) => void;
  onEquipSkin: (spiritId: SpiritId, skinId: string) => void;
  onBuyLatestSkill: (spiritId: SpiritId, skillId: string, cost: number) => void;
  onToggleLatestSkill: (spiritId: SpiritId, useLatest: boolean) => void;
}

export const RosterUpgradeModal: React.FC<RosterUpgradeModalProps> = ({
  profile,
  t,
  onClose,
  onSelectSpirit,
  onUpgradeSpirit,
  onBuySkin,
  onEquipSkin,
  onBuyLatestSkill,
  onToggleLatestSkill,
}) => {
  const [activeId, setActiveId] = useState<SpiritId>(profile.selectedSpiritId);
  const [failedPortraits, setFailedPortraits] = useState<Record<string, boolean>>({});
  const spirit = SPIRITS[activeId];
  const level = profile.spiritLevels[activeId] || 1;
  const upgradeCost = getDiamondUpgradeCost(level);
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

  const previewSkin = spirit.skins.find((s) => s.id === previewSkinId) || spirit.skins[0];
  const latestSkillUnlocked = profile.unlockedSkills.includes(spirit.latestSkill.id);
  const latestSkillEquipped = Boolean(profile.equippedAltSkills[activeId]);
  const upgradeBonusPct = (level - 1) * 5.5;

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-3 sm:p-4">
      <div className="crimson-panel relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-red-950/80 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              {t.spiritRosterTitle}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-zinc-400">{t.spiritHelperNote}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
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
            <button
              onClick={onClose}
              aria-label={t.back}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-900/60 bg-black/70 text-zinc-200 hover:bg-red-950/70 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Spirit Face Portrait Selector Strip */}
        <div className="grid grid-cols-5 gap-2.5 border-b border-red-950/80 bg-[#070405] px-5 py-3">
          {SPIRIT_LIST.map((sp) => {
            const isViewing = sp.id === activeId;
            const isSelected = sp.id === profile.selectedSpiritId;
            const spLevel = profile.spiritLevels[sp.id] || 1;
            return (
              <button
                key={sp.id}
                onClick={() => {
                  setActiveId(sp.id);
                  onSelectSpirit(sp.id);
                }}
                className={`group relative flex items-center gap-2.5 rounded-lg border p-2 text-left transition-all cursor-pointer ${
                  isViewing
                    ? 'border-red-500 bg-red-950/55 shadow-md shadow-red-950/80'
                    : 'border-zinc-800 bg-[#0d0709] hover:border-red-900/70'
                }`}
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-red-900/60 bg-black">
                  {!failedPortraits[sp.id] ? (
                    <img
                      src={sp.portraitUrl}
                      alt={sp.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPortraits((p) => ({ ...p, [sp.id]: true }))}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-red-400 font-display font-bold">
                      {sp.name.slice(0, 2)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-display text-xs sm:text-sm font-bold text-white">
                      {sp.name}
                    </span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-red-400" />}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-400">
                    {sp.role} · Lv.{spLevel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detail Content */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left Column: Face Portrait + Stats + Diamond Upgrade */}
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-red-950/90 bg-[#0d0709]">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
                {!failedPortraits[spirit.id] ? (
                  <img
                    src={spirit.portraitUrl}
                    alt={spirit.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-zinc-950 font-display text-3xl text-red-500">
                    {spirit.name}
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-3.5">
                  <div className="text-[11px] font-medium text-red-400">
                    {spirit.element} · {spirit.lane}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{spirit.name}</h3>
                  <div className="text-xs text-zinc-300">Pemanggil: {spirit.fighterName}</div>
                </div>
              </div>

              <div className="space-y-3 p-4">
                <p className="text-xs leading-relaxed text-zinc-300">{spirit.tagline}</p>

                <div className="grid grid-cols-3 gap-2 border-t border-red-950/80 pt-3 text-center">
                  <div>
                    <div className="text-[11px] text-zinc-400">HP Asas</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400">
                      {Math.round(spirit.baseStats.hp * (1 + upgradeBonusPct / 100))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">ATK Roh</div>
                    <div className="font-mono-num text-sm font-bold text-red-400">
                      {Math.round(spirit.baseStats.atk * (1 + upgradeBonusPct / 100))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-400">Tahap</div>
                    <div className="font-mono-num text-sm font-bold text-zinc-100">
                      Lv.{level}/10
                    </div>
                  </div>
                </div>

                {/* Upgrade with Diamond Button */}
                <button
                  disabled={isMaxLevel || profile.diamonds < upgradeCost}
                  onClick={() => onUpgradeSpirit(activeId)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  {isMaxLevel ? (
                    <span>{t.maxLevel}</span>
                  ) : (
                    <span className="font-mono-num">
                      {t.upgradeWithDiamond} ({upgradeCost} {t.diamondsLabel})
                    </span>
                  )}
                </button>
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
