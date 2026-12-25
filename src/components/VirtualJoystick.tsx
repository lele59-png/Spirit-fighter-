import React, { useRef, useState } from 'react';
import { screenToStageDelta } from '../data/hudLayout.ts';

interface VirtualJoystickProps {
  onChange: (x: number, z: number) => void;
  disabled?: boolean;
}

const MAX_RADIUS = 38;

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

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handleRelease}
      onPointerCancel={handleRelease}
      style={{ touchAction: 'none' }}
      className={`relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 bg-[#090406]/55 backdrop-blur-[2px] select-none transition-colors ${
        knob.active
          ? 'border-red-500 shadow-[0_0_24px_rgba(239,68,68,0.45)]'
          : 'border-red-800/80 shadow-[0_0_16px_rgba(0,0,0,0.7)]'
      }`}
      aria-label="Joystick Pergerakan"
    >
      {/* Subtle Inner Ring */}
      <div className="pointer-events-none absolute inset-3 rounded-full border border-red-900/60" />

      {/* Cardinal Direction Arrows */}
      <span className="pointer-events-none absolute top-1.5 h-0 w-0 border-x-[4px] border-b-[5px] border-x-transparent border-b-red-500/75" />
      <span className="pointer-events-none absolute bottom-1.5 h-0 w-0 border-x-[4px] border-t-[5px] border-x-transparent border-t-red-500/75" />
      <span className="pointer-events-none absolute left-1.5 h-0 w-0 border-y-[4px] border-r-[5px] border-y-transparent border-r-red-500/75" />
      <span className="pointer-events-none absolute right-1.5 h-0 w-0 border-y-[4px] border-l-[5px] border-y-transparent border-l-red-500/75" />

      {/* Draggable Analog Thumb Puck */}
      <div
        className={`pointer-events-none flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 transition-shadow ${
          knob.active
            ? 'border-red-300 bg-gradient-to-b from-red-500 to-red-900 shadow-[0_0_18px_rgba(239,68,68,0.85)]'
            : 'border-red-600/85 bg-gradient-to-b from-zinc-800 to-[#140508] shadow-lg'
        }`}
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      >
        <div
          className={`h-3.5 w-3.5 rounded-full ${
            knob.active ? 'bg-white/90' : 'bg-red-500/75'
          }`}
        />
      </div>
    </div>
  );
};
