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
  const toPx = (v: number) => ((v + MAP_HALF) / (MAP_HALF * 2)) * size;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    const wx = (nx * 2 - 1) * MAP_HALF;
    const wz = (nz * 2 - 1) * MAP_HALF;
    onPanToWorld(wx, wz);
  };

  return (
    <div className="pointer-events-auto select-none">
      <div
        onClick={handleClick}
        onDoubleClick={onResetPan}
        title="Klik untuk tinjau peta · Dwi-klik untuk kunci kamera"
        className="relative overflow-hidden rounded-lg border border-red-900/80 bg-[#0b0608]/95 shadow-lg shadow-black/80 cursor-crosshair"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0">
          {/* Blood River */}
          <line x1={0} y1={0} x2={size} y2={size} stroke="#991b1b" strokeWidth="10" strokeOpacity="0.72" />
          {/* Top Lane */}
          <polyline
            points={`${toPx(-64)},${toPx(64)} ${toPx(-64)},${toPx(-64)} ${toPx(64)},${toPx(-64)}`}
            fill="none"
            stroke="#2a1a1f"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {/* Mid Lane */}
          <line
            x1={toPx(-64)}
            y1={toPx(64)}
            x2={toPx(64)}
            y2={toPx(-64)}
            stroke="#2a1a1f"
            strokeWidth="8"
          />
          {/* Bot Lane */}
          <polyline
            points={`${toPx(-64)},${toPx(64)} ${toPx(64)},${toPx(64)} ${toPx(64)},${toPx(-64)}`}
            fill="none"
            stroke="#2a1a1f"
            strokeWidth="8"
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
                  r={2.5}
                  fill={c.buffType === 'mana_cdr' ? '#38bdf8' : '#f97316'}
                />
              ),
          )}

          {/* Towers & Crystals */}
          {snapshot?.towers.map(
            (t) =>
              t.alive && (
                <rect
                  key={t.id}
                  x={toPx(t.x) - (t.tier === 4 ? 4 : 2.2)}
                  y={toPx(t.z) - (t.tier === 4 ? 4 : 2.2)}
                  width={t.tier === 4 ? 8 : 4.4}
                  height={t.tier === 4 ? 8 : 4.4}
                  rx={t.tier === 4 ? 2 : 0.8}
                  fill={t.team === 'blue' ? '#38bdf8' : '#ef4444'}
                />
              ),
          )}

          {/* Minions */}
          {snapshot?.minions.map((m) => (
            <circle
              key={m.id}
              cx={toPx(m.x)}
              cy={toPx(m.z)}
              r={1.3}
              fill={m.team === 'blue' ? '#93c5fd' : '#fca5a5'}
            />
          ))}

          {/* Heroes */}
          {snapshot?.heroes.map(
            (h) =>
              h.respawnTimer <= 0 && (
                <g key={h.id}>
                  <circle
                    cx={toPx(h.x)}
                    cy={toPx(h.z)}
                    r={h.isLocalPlayer ? 4.4 : 3.2}
                    fill={h.isLocalPlayer ? '#facc15' : h.team === 'blue' ? '#0ea5e9' : '#dc2626'}
                    stroke="#090d16"
                    strokeWidth="1.2"
                  />
                </g>
              ),
          )}
        </svg>
      </div>
    </div>
  );
};
