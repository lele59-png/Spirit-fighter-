import React, { useEffect, useState } from 'react';
import { getSpiritFaceForm } from '../data/spiritFaces.ts';
import { getSpiritGradeInfo, SPIRITS } from '../data/spirits.ts';
import { SpiritId } from '../types/game.ts';

interface SpiritFacePortraitProps {
  spiritId: SpiritId;
  level?: number;
  className?: string;
  showBadge?: boolean;
  compact?: boolean;
  alt?: string;
}

export const SpiritFacePortrait: React.FC<SpiritFacePortraitProps> = ({
  spiritId,
  level = 1,
  className = '',
  showBadge = false,
  compact = false,
  alt,
}) => {
  const spirit = SPIRITS[spiritId];
  const form = getSpiritFaceForm(spiritId, level);
  const gradeInfo = getSpiritGradeInfo(level);
  // 0 = evolved portraitUrl, 1 = original base portraitUrl, 2 = initials fallback
  const [fallbackStage, setFallbackStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setFallbackStage(0);
  }, [form.portraitUrl, spiritId]);

  const activeSrc = fallbackStage === 0 ? form.portraitUrl : spirit.portraitUrl;

  return (
    <div
      className={`relative overflow-hidden bg-black select-none ${className}`}
      style={{
        boxShadow: gradeInfo.isSSS
          ? `inset 0 0 0 2px #fde047, inset 0 0 20px rgba(244, 63, 94, 0.55)`
          : form.level >= 2
            ? `inset 0 0 0 1px ${gradeInfo.borderHex}, inset 0 0 18px ${form.glowHex}`
            : undefined,
      }}
    >
      {fallbackStage < 2 ? (
        <img
          key={activeSrc}
          src={activeSrc}
          alt={alt || `${spirit.name} — ${form.faceName}`}
          referrerPolicy="no-referrer"
          onError={() => setFallbackStage((prev) => (prev === 0 && activeSrc !== spirit.portraitUrl ? 1 : 2))}
          className="h-full w-full object-cover object-top transition-transform duration-300"
          style={{
            filter: form.filterCss,
          }}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-zinc-950 font-display text-lg font-bold text-red-500">
          {spirit.name.slice(0, 2)}
        </div>
      )}

      {/* Subtle element-matched edge rim glow so the real inked face stays 100% uncovered */}
      {form.level >= 2 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 44%, transparent 56%, ${form.glowHex} 100%)`,
          }}
        />
      )}

      {/* Delicate corner crest frame accents on S / SSS tier (Lv.7-10) outside the portrait center */}
      {form.level >= 7 && (
        <div className="pointer-events-none absolute inset-0">
          <span
            className="absolute left-0 top-0 h-2.5 w-2.5 border-l-2 border-t-2"
            style={{ borderColor: gradeInfo.isSSS ? '#fde047' : form.accentHex }}
          />
          <span
            className="absolute right-0 top-0 h-2.5 w-2.5 border-r-2 border-t-2"
            style={{ borderColor: gradeInfo.isSSS ? '#fde047' : form.accentHex }}
          />
          <span
            className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2"
            style={{ borderColor: gradeInfo.isSSS ? '#fde047' : form.accentHex }}
          />
          <span
            className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b-2 border-r-2"
            style={{ borderColor: gradeInfo.isSSS ? '#fde047' : form.accentHex }}
          />
        </div>
      )}

      {/* Clean corner Spirit grade tier indicator (C, B, A, S, SSS) */}
      {showBadge && (
        <div
          className={`pointer-events-none absolute right-1 top-1 rounded border font-display font-bold leading-none tracking-wider ${
            compact
              ? gradeInfo.isSSS
                ? 'px-1 py-0.5 text-[8px]'
                : 'px-1 py-0.5 text-[9px]'
              : gradeInfo.isSSS
                ? 'px-1.5 py-0.5 text-[10px]'
                : 'px-1.5 py-0.5 text-[10px]'
          } ${gradeInfo.badgeStyleClass}`}
        >
          {gradeInfo.grade}
        </div>
      )}
    </div>
  );
};
