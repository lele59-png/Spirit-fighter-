import React, { useEffect } from 'react';
import { Check, Flame, Landmark, Moon, X } from 'lucide-react';
import { ARENA_STAGES } from '../data/arenaConfig.ts';
import { ArenaStageId } from '../types/game.ts';

interface ArenaSelectModalProps {
  selectedArena: ArenaStageId;
  onSelectArena: (arenaId: ArenaStageId) => void;
  onClose: () => void;
}

const ARENA_ICON: Record<ArenaStageId, React.ComponentType<{ className?: string }>> = {
  bandar_malam: Moon,
  kuil_purba: Landmark,
  gunung_berapi: Flame,
};

export const ArenaSelectModal: React.FC<ArenaSelectModalProps> = ({
  selectedArena,
  onSelectArena,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-black/88"
      onClick={onClose}
    >
      <div
        className="crimson-panel relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-red-700/80 shadow-2xl shadow-red-950"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Pemilihan Gelanggang"
          className="absolute right-2.5 top-2.5 z-30 flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        <div className="border-b border-red-950/90 bg-[#070405] px-5 py-3.5 pr-14">
          <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
            Latar Belakang Pertarungan 3D
          </div>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
            Pilih Gelanggang Arena
          </h2>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {ARENA_STAGES.map((stage) => {
              const Icon = ARENA_ICON[stage.id];
              const isSelected = stage.id === selectedArena;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => {
                    onSelectArena(stage.id);
                    onClose();
                  }}
                  className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? stage.glowClass
                      : 'border-zinc-800 bg-[#0b0609] hover:border-red-600/80'
                  }`}
                >
                  {/* Stylized atmospheric stage vignette preview */}
                  <div
                    className="relative h-32 sm:h-36 w-full overflow-hidden"
                    style={{ background: stage.previewGradient }}
                  >
                    {/* Distinct silhouette artwork per arena */}
                    {stage.id === 'bandar_malam' && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute left-1/2 top-4 h-14 w-14 -translate-x-1/2 rounded-full bg-sky-200/80 shadow-[0_0_32px_rgba(56,189,248,0.8)]" />
                        <div className="absolute bottom-0 left-[4%] h-20 w-7 bg-slate-950/90 border-t border-sky-400/50" />
                        <div className="absolute bottom-0 left-[18%] h-28 w-9 bg-slate-950/95 border-t border-pink-500/60" />
                        <div className="absolute bottom-0 left-[38%] h-16 w-11 bg-slate-950/90 border-t border-sky-400/50" />
                        <div className="absolute bottom-0 right-[22%] h-24 w-9 bg-slate-950/95 border-t border-sky-300/60" />
                        <div className="absolute bottom-0 right-[5%] h-18 w-8 bg-slate-950/90 border-t border-pink-400/50" />
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-sky-400 via-fuchsia-400 to-sky-400" />
                      </div>
                    )}
                    {stage.id === 'kuil_purba' && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute left-1/2 top-3 h-16 w-16 -translate-x-1/2 rounded-full bg-amber-100/85 shadow-[0_0_36px_rgba(245,158,11,0.75)]" />
                        {/* Torii Gate silhouette */}
                        <div className="absolute left-1/2 bottom-0 -translate-x-1/2 flex flex-col items-center">
                          <div className="h-2.5 w-32 rounded-sm bg-amber-500/90 shadow-[0_0_12px_rgba(245,158,11,0.5)]" />
                          <div className="h-2 w-24 bg-red-900 mt-2" />
                          <div className="flex w-20 justify-between">
                            <div className="h-16 w-3 bg-red-950 border-x border-amber-500/40" />
                            <div className="h-16 w-3 bg-red-950 border-x border-amber-500/40" />
                          </div>
                        </div>
                        <div className="absolute bottom-3 left-6 h-4 w-3 rounded-sm bg-amber-300/90 shadow-[0_0_12px_rgba(253,224,71,0.85)]" />
                        <div className="absolute bottom-3 right-6 h-4 w-3 rounded-sm bg-amber-300/90 shadow-[0_0_12px_rgba(253,224,71,0.85)]" />
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-amber-600 via-yellow-300 to-amber-600" />
                      </div>
                    )}
                    {stage.id === 'gunung_berapi' && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute left-1/2 top-3 h-16 w-16 -translate-x-1/2 rounded-full border-4 border-red-500 bg-black/90 shadow-[0_0_32px_rgba(239,68,68,0.85)]" />
                        {/* Jagged volcanic peaks */}
                        <div
                          className="absolute bottom-0 left-[-6%] h-24 w-28 bg-zinc-950/95"
                          style={{ clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}
                        />
                        <div
                          className="absolute bottom-0 right-[-6%] h-28 w-32 bg-zinc-950/95"
                          style={{ clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}
                        />
                        <div
                          className="absolute bottom-0 left-1/2 -translate-x-1/2 h-20 w-40 bg-red-950/85"
                          style={{ clipPath: 'polygon(35% 15%, 65% 15%, 100% 100%, 0% 100%)' }}
                        />
                        <div className="absolute inset-x-0 bottom-0 h-2 bg-gradient-to-r from-orange-600 via-yellow-400 to-red-600 shadow-[0_0_16px_rgba(249,115,22,0.9)]" />
                      </div>
                    )}

                    {/* Top badge & active checkmark */}
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-black/75 border-white/20 text-white">
                      <Icon className="h-3 w-3" />
                      <span>{stage.atmosphereTag}</span>
                    </div>
                    {isSelected && (
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded border border-emerald-300 bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                        <Check className="h-3 w-3" />
                        <span>Dipilih</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between bg-[#0d070a] p-3.5">
                    <div>
                      <h3 className="font-display text-base font-bold text-white group-hover:text-amber-200 transition-colors">
                        {stage.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                        {stage.subtitle}
                      </p>
                    </div>
                    <div
                      className={`mt-3 text-center text-[11px] font-bold uppercase tracking-wider py-1.5 rounded border ${
                        isSelected
                          ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200'
                          : 'border-red-900/70 bg-black/60 text-zinc-300 group-hover:border-amber-400 group-hover:text-amber-200'
                      }`}
                    >
                      {isSelected ? 'Gelanggang Aktif' : 'Pilih Gelanggang'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
