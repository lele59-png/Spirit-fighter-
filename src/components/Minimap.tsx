import React from 'react';
import { MAP_HALF } from '../game/mobaSim.ts';
import { WorldMatchSnapshot } from '../types/game.ts';

interface MinimapProps {
  snapshot: WorldMatchSnapshot | null;
  onPanToWorld: (x: number, z: number) => void;
  onResetPan: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({ snapshot, onPanToWorld, onResetPan }) => {
  const size = 152;
  const half = size / 2;
  const toPx = (v: number) => ((v + MAP_HALF) / (MAP_HALF * 2)) * size;

  const blueAlive = snapshot ? snapshot.heroes.filter((h) => h.team === 'blue' && h.respawnTimer <= 0).length : 5;
  const redAlive = snapshot ? snapshot.heroes.filter((h) => h.team === 'red' && h.respawnTimer <= 0).length : 5;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    const wx = (nx * 2 - 1) * MAP_HALF;
    const wz = (nz * 2 - 1) * MAP_HALF;
    onPanToWorld(wx, wz);
  };

  return (
    <div className="pointer-events-auto select-none flex flex-col gap-1">
      {/* Compact Radar Header with 5v5 Alive Tracker */}
      <div className="flex items-center justify-between rounded border border-red-900/75 bg-[#090406]/92 px-1.5 py-0.5 text-[9px] font-mono-num font-bold leading-none shadow">
        <span className="flex items-center gap-1 text-red-400 tracking-wider">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
          RADAR
        </span>
        <span className="flex items-center gap-1">
          <span className="text-sky-400">{blueAlive}</span>
          <span className="text-zinc-600">:</span>
          <span className="text-red-500">{redAlive}</span>
        </span>
      </div>

      <div
        onClick={handleClick}
        onDoubleClick={onResetPan}
        title="Radar 5v5 · Klik untuk tinjau peta · Dwi-klik untuk kunci kamera"
        className="relative h-20 w-20 sm:h-24 sm:w-24 md:h-[124px] md:w-[124px] overflow-hidden rounded-lg border border-red-800/85 bg-[#070305]/95 shadow-lg shadow-black/85 cursor-crosshair"
      >
        {/* Live Rotating Radar Sweep Overlay */}
        <div
          className="pointer-events-none absolute -inset-[40%] animate-[spin_4.5s_linear_infinite] opacity-40"
          style={{
            background:
              'conic-gradient(from 0deg, rgba(239,68,68,0.48) 0deg, rgba(239,68,68,0.08) 42deg, transparent 70deg, transparent 360deg)',
          }}
        />

        <svg viewBox={`0 0 ${size} ${size}`} className="relative z-10 h-full w-full">
          {/* Concentric Radar Range Rings & Tactical Crosshair */}
          <circle cx={half} cy={half} r={28} fill="none" stroke="#dc2626" strokeWidth="0.6" strokeOpacity="0.28" />
          <circle cx={half} cy={half} r={54} fill="none" stroke="#dc2626" strokeWidth="0.6" strokeOpacity="0.22" />
          <circle cx={half} cy={half} r={74} fill="none" stroke="#dc2626" strokeWidth="0.6" strokeOpacity="0.18" strokeDasharray="3 4" />
          <line x1={half} y1={0} x2={half} y2={size} stroke="#dc2626" strokeWidth="0.5" strokeOpacity="0.22" />
          <line x1={0} y1={half} x2={size} y2={half} stroke="#dc2626" strokeWidth="0.5" strokeOpacity="0.22" />

          {/* Blood River */}
          <line x1={0} y1={0} x2={size} y2={size} stroke="#991b1b" strokeWidth="9" strokeOpacity="0.58" />
          {/* Top Lane */}
          <polyline
            points={`${toPx(-64)},${toPx(64)} ${toPx(-64)},${toPx(-64)} ${toPx(64)},${toPx(-64)}`}
            fill="none"
            stroke="#2a1a1f"
            strokeWidth="7.5"
            strokeLinejoin="round"
          />
          {/* Mid Lane */}
          <line
            x1={toPx(-64)}
            y1={toPx(64)}
            x2={toPx(64)}
            y2={toPx(-64)}
            stroke="#2a1a1f"
            strokeWidth="7.5"
          />
          {/* Bot Lane */}
          <polyline
            points={`${toPx(-64)},${toPx(64)} ${toPx(64)},${toPx(64)} ${toPx(64)},${toPx(-64)}`}
            fill="none"
            stroke="#2a1a1f"
            strokeWidth="7.5"
            strokeLinejoin="round"
          />

          {/* Jungle Camps */}
          {snapshot?.camps.map(
            (c) =>
              c.alive && (
                <circle
                  key={c.id}
                  cx={toPx(c.x)}
                  cy={toPx(c.z)}
                  r={2.2}
                  fill={c.buffType === 'mana_cdr' ? '#38bdf8' : '#f97316'}
                  opacity="0.85"
                />
              ),
          )}

          {/* Towers & Crystals */}
          {snapshot?.towers.map(
            (t) =>
              t.alive && (
                <rect
                  key={t.id}
                  x={toPx(t.x) - (t.tier === 4 ? 4 : 2.1)}
                  y={toPx(t.z) - (t.tier === 4 ? 4 : 2.1)}
                  width={t.tier === 4 ? 8 : 4.2}
                  height={t.tier === 4 ? 8 : 4.2}
                  rx={t.tier === 4 ? 2 : 0.8}
                  fill={t.team === 'blue' ? '#38bdf8' : '#ef4444'}
                  opacity="0.92"
                />
              ),
          )}

          {/* Minions */}
          {snapshot?.minions.map((m) => (
            <circle
              key={m.id}
              cx={toPx(m.x)}
              cy={toPx(m.z)}
              r={1.15}
              fill={m.team === 'blue' ? '#93c5fd' : '#fca5a5'}
              opacity="0.72"
            />
          ))}

          {/* 5v5 Heroes with Pulsing Alert Ring When Summoning Spirit/Ultimate */}
          {snapshot?.heroes.map((h) => {
            if (h.respawnTimer > 0) return null;
            const cx = toPx(h.x);
            const cy = toPx(h.z);
            const isCastingStand = h.standActiveTimer > 0;
            const color = h.isLocalPlayer ? '#fde047' : h.team === 'blue' ? '#38bdf8' : '#ef4444';
            return (
              <g key={h.id}>
                {(h.isLocalPlayer || isCastingStand) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={h.standSkillSlot === 3 && isCastingStand ? 9.5 : 7}
                    fill="none"
                    stroke={color}
                    strokeWidth="1.2"
                    strokeOpacity={isCastingStand ? 0.92 : 0.65}
                  />
                )}
                {h.isLocalPlayer ? (
                  <polygon
                    points={`${cx},${cy - 5.2} ${cx + 4.4},${cy} ${cx},${cy + 5.2} ${cx - 4.4},${cy}`}
                    fill="#fde047"
                    stroke="#090406"
                    strokeWidth="1.2"
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={3.8}
                    fill={color}
                    stroke="#090406"
                    strokeWidth="1.3"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Crisp Corner Radar Reticle Ticks */}
        <span className="pointer-events-none absolute left-1 top-1 h-2 w-2 border-l border-t border-red-400/75" />
        <span className="pointer-events-none absolute right-1 top-1 h-2 w-2 border-r border-t border-red-400/75" />
        <span className="pointer-events-none absolute bottom-1 left-1 h-2 w-2 border-b border-l border-red-400/75" />
        <span className="pointer-events-none absolute bottom-1 right-1 h-2 w-2 border-b border-r border-red-400/75" />
      </div>
    </div>
  );
};
