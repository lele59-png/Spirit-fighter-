import React, { useEffect } from 'react';
import { ArrowRight, Gift, Sparkles, X } from 'lucide-react';
import { getSpiritFaceForm } from '../data/spiritFaces.ts';
import { getSpiritGradeInfo, SPIRITS } from '../data/spirits.ts';
import { SpiritId } from '../types/game.ts';
import { SpiritFacePortrait } from './SpiritFacePortrait.tsx';

export interface FaceRevealEvent {
  spiritId: SpiritId;
  oldLevel: number;
  newLevel: number;
  isFreeAge18: boolean;
}

interface SpiritFaceRevealModalProps {
  event: FaceRevealEvent;
  onClose: () => void;
}

export const SpiritFaceRevealModal: React.FC<SpiritFaceRevealModalProps> = ({
  event,
  onClose,
}) => {
  const spirit = SPIRITS[event.spiritId];
  const oldForm = getSpiritFaceForm(event.spiritId, event.oldLevel);
  const newForm = getSpiritFaceForm(event.spiritId, event.newLevel);
  const oldGrade = getSpiritGradeInfo(event.oldLevel);
  const newGrade = getSpiritGradeInfo(event.newLevel);
  const promotedGrade = oldGrade.grade !== newGrade.grade;

  const hpGain = Math.round(spirit.baseStats.hp * (newGrade.statMultiplier - oldGrade.statMultiplier));
  const atkGain = Math.round(spirit.baseStats.atk * (newGrade.statMultiplier - oldGrade.statMultiplier));
  const defGain = Math.max(1, Math.round(spirit.baseStats.def * (newGrade.statMultiplier - oldGrade.statMultiplier)));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      <div
        className="crimson-panel relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-red-500/80 shadow-2xl shadow-red-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prominent Fixed Crimson X Exit Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup / Keluar"
          title="Keluar"
          className="absolute right-2.5 top-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        {/* Glow Header */}
        <div className="flex items-center justify-between border-b border-red-900/70 bg-gradient-to-r from-[#1a0407] via-[#2c060c] to-[#1a0407] px-5 py-3.5 pr-14">
          <div className="flex items-center gap-2.5">
            {event.isFreeAge18 ? (
              <Gift className="h-5 w-5 text-yellow-300 shrink-0" />
            ) : (
              <Sparkles className="h-5 w-5 text-red-400 shrink-0" />
            )}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-300">
                {newGrade.isSSS
                  ? 'TAHAP TERTINGGI TERCAPAI · TRIPLE SSS (PALING LANGKA & TERKUAT)!'
                  : event.isFreeAge18
                    ? 'BONUS UMUR 18 TAHUN · NAIK TARAF PERCUMA!'
                    : promotedGrade
                      ? `NAIK GRED! ${oldGrade.grade} → ${newGrade.grade}`
                      : 'MUKA BARU TERBUKA!'}
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                {spirit.name} — Gred {newGrade.grade} · Lv.{event.newLevel}
              </h3>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {/* Old Face -> New Face Transformation */}
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
            {/* Old Face */}
            <div className="flex flex-col items-center gap-2 text-center opacity-75">
              <div className="h-28 w-28 overflow-hidden rounded-xl border-2 border-zinc-700 bg-black sm:h-32 sm:w-32">
                <SpiritFacePortrait
                  spiritId={event.spiritId}
                  level={event.oldLevel}
                  showBadge
                  className="h-full w-full"
                />
              </div>
              <div>
                <div className="font-mono-num text-[11px] font-bold text-zinc-400">
                  {oldGrade.grade} · Lv.{event.oldLevel} (Lama)
                </div>
                <div className="text-xs font-semibold text-zinc-300">{oldForm.faceName}</div>
              </div>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-red-500/70 bg-red-950/70 text-red-300">
              <ArrowRight className="h-5 w-5" />
            </div>

            {/* New Face */}
            <div className="flex flex-col items-center gap-2 text-center">
              <div
                className={`h-36 w-36 overflow-hidden rounded-2xl border-2 bg-black shadow-2xl sm:h-40 sm:w-40 ${
                  newGrade.isSSS || newGrade.grade === 'S' || promotedGrade
                    ? 'animate-rare-slowmo'
                    : 'animate-pulse'
                }`}
                style={{
                  borderColor: newForm.frameBorderHex,
                  boxShadow: `0 0 32px ${newForm.glowHex}`,
                  animationDuration: '2.8s',
                }}
              >
                <SpiritFacePortrait
                  spiritId={event.spiritId}
                  level={event.newLevel}
                  showBadge
                  className="h-full w-full"
                />
              </div>
              <div>
                <div className={`font-display text-sm font-bold tracking-wider ${newGrade.textClass}`}>
                  {newGrade.grade} · Lv.{event.newLevel} ({newGrade.rarityLabel})
                </div>
                <div className="font-display text-base font-bold text-white">
                  {newForm.faceName}
                </div>
              </div>
            </div>
          </div>

          {/* Trait & Stat Boosts */}
          <div className="mt-5 rounded-xl border border-red-950/90 bg-[#070405]/90 p-3.5 text-center">
            <p className="text-xs text-zinc-300">{newForm.trait}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-red-950/80 pt-3">
              <div>
                <div className="text-[10px] text-zinc-400">HP Tambahan</div>
                <div className="font-mono-num text-sm font-bold text-emerald-400">+{hpGain}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">ATK Tambahan</div>
                <div className="font-mono-num text-sm font-bold text-red-400">+{atkGain}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">DEF Tambahan</div>
                <div className="font-mono-num text-sm font-bold text-yellow-300">+{defGain}</div>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="mt-5 w-full rounded-xl border border-red-400/60 bg-gradient-to-b from-red-600 to-red-800 py-3 font-display text-base font-bold text-white shadow-lg shadow-red-950 hover:from-red-500 hover:to-red-700 cursor-pointer"
          >
            Teruskan
          </button>
        </div>
      </div>
    </div>
  );
};
