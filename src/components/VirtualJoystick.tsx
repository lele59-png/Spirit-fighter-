import React, { useRef, useState } from 'react';
import { screenToStageDelta } from '../data/hudLayout.ts';

interface VirtualJoystickProps {
  onChange: (x: number, z: number) => void;
  disabled?: boolean;
}

const MAX_RADIUS = 50;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onChange,
  disabled = false,
}) => {
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    originRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setKnob({ x: 0, y: 0, active: true });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const rawDx = e.clientX - originRef.current.x;
    const rawDy = e.clientY - originRef.current.y;
    const { dx, dy } = screenToStageDelta(rawDx, rawDy);

    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.001 ? Math.sin(angle) * clamped : 0;

    setKnob({ x: kx, y: ky, active: true });
    onChange(kx / MAX_RADIUS, ky / MAX_RADIUS);
  };

  const handleRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  const aimDist = Math.hypot(knob.x, knob.y);
  const aimAngleDeg = (Math.atan2(knob.y, knob.x) * 180) / Math.PI;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handleRelease}
      onPointerCancel={handleRelease}
      style={{ touchAction: 'none' }}
      className={`relative flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 bg-[#090406]/58 backdrop-blur-[2px] select-none transition-colors ${
        knob.active
          ? 'border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.48)]'
          : 'border-red-700/85 shadow-[0_0_18px_rgba(0,0,0,0.75)]'
      }`}
      aria-label="Joystick Pergerakan dan Arah Serangan"
    >
      {/* Subtle Inner Ring */}
      <div className="pointer-events-none absolute inset-4 rounded-full border border-red-900/65" />

      {/* Live Directional Aim Arc Indicator */}
      {knob.active && aimDist > 8 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ transform: `rotate(${aimAngleDeg}deg)` }}
        >
          <span className="absolute right-0.5 top-1/2 h-0 w-0 -translate-y-1/2 border-y-[7px] border-l-[10px] border-y-transparent border-l-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.95)]" />
        </div>
      )}

      {/* Cardinal Direction Arrows */}
      <span className="pointer-events-none absolute top-2 h-0 w-0 border-x-[5px] border-b-[6px] border-x-transparent border-b-red-500/75" />
      <span className="pointer-events-none absolute bottom-2 h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-red-500/75" />
      <span className="pointer-events-none absolute left-2 h-0 w-0 border-y-[5px] border-r-[6px] border-y-transparent border-r-red-500/75" />
      <span className="pointer-events-none absolute right-2 h-0 w-0 border-y-[5px] border-l-[6px] border-y-transparent border-l-red-500/75" />

      {/* Draggable Analog Thumb Puck */}
      <div
        className={`pointer-events-none flex h-14 w-14 sm:h-[60px] sm:w-[60px] items-center justify-center rounded-full border-2 transition-shadow ${
          knob.active
            ? 'border-amber-200 bg-gradient-to-b from-amber-500 to-red-800 shadow-[0_0_22px_rgba(251,191,36,0.9)]'
            : 'border-red-500/90 bg-gradient-to-b from-zinc-800 to-[#140508] shadow-lg'
        }`}
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      >
        <div
          className={`h-4 w-4 rounded-full ${
            knob.active ? 'bg-white/95' : 'bg-red-500/80'
          }`}
        />
      </div>
    </div>
  );
};
