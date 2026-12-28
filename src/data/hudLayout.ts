export type HudControlId =
  | 'joystick'
  | 'punch'
  | 'kick'
  | 'airCombo'
  | 'block'
  | 'dash'
  | 'skill1'
  | 'skill2'
  | 'rage'
  | 'teamCombo'
  | 'finisher';

export interface HudControlPos {
  xPct: number;
  yPct: number;
  scale: number;
}

export type HudLayout = Record<HudControlId, HudControlPos>;

export const HUD_CONTROL_LABELS: Record<HudControlId, string> = {
  joystick: 'Joystick',
  punch: 'Tumbuk (P)',
  kick: 'Tendang (K)',
  airCombo: 'Kombo Udara',
  block: 'Tangkis (BLK)',
  dash: 'Dash',
  skill1: 'Roh 1 (S1)',
  skill2: 'Roh 2 (S2)',
  rage: 'Rage Art',
  teamCombo: 'Kombo 5v5 (5×Roh)',
  finisher: 'Penghabisan (FIN)',
};

export const HUD_STORAGE_KEY = 'spirit_fighter_hud_v7';

export const DEFAULT_HUD_LAYOUT: HudLayout = {
  joystick: { xPct: 16, yPct: 71, scale: 1 },
  dash: { xPct: 57, yPct: 86, scale: 1 },
  block: { xPct: 68, yPct: 84, scale: 1 },
  punch: { xPct: 79, yPct: 82, scale: 1 },
  kick: { xPct: 91, yPct: 78, scale: 1 },
  airCombo: { xPct: 89, yPct: 64, scale: 1 },
  skill1: { xPct: 69, yPct: 64, scale: 1 },
  skill2: { xPct: 79, yPct: 60, scale: 1 },
  rage: { xPct: 92, yPct: 49, scale: 1 },
  teamCombo: { xPct: 58, yPct: 68, scale: 1 },
  finisher: { xPct: 79, yPct: 44, scale: 1 },
};

export function clampHudPos(pos: HudControlPos): HudControlPos {
  return {
    xPct: Math.max(5, Math.min(95, Number.isFinite(pos.xPct) ? pos.xPct : 50)),
    yPct: Math.max(12, Math.min(93, Number.isFinite(pos.yPct) ? pos.yPct : 50)),
    scale: Math.max(0.7, Math.min(1.45, Number.isFinite(pos.scale) ? pos.scale : 1)),
  };
}

export function cloneHudLayout(layout: HudLayout): HudLayout {
  return {
    joystick: { ...layout.joystick },
    punch: { ...layout.punch },
    kick: { ...layout.kick },
    airCombo: { ...layout.airCombo },
    block: { ...layout.block },
    dash: { ...layout.dash },
    skill1: { ...layout.skill1 },
    skill2: { ...layout.skill2 },
    rage: { ...layout.rage },
    teamCombo: { ...layout.teamCombo },
    finisher: { ...layout.finisher },
  };
}

export function loadHudLayout(): HudLayout {
  try {
    const raw = localStorage.getItem(HUD_STORAGE_KEY);
    if (!raw) return cloneHudLayout(DEFAULT_HUD_LAYOUT);
    const parsed = JSON.parse(raw) as Partial<HudLayout>;
    const merged = cloneHudLayout(DEFAULT_HUD_LAYOUT);
    (Object.keys(DEFAULT_HUD_LAYOUT) as HudControlId[]).forEach((id) => {
      if (parsed[id]) {
        merged[id] = clampHudPos({
          xPct: Number(parsed[id]!.xPct),
          yPct: Number(parsed[id]!.yPct),
          scale: Number(parsed[id]!.scale ?? 1),
        });
      }
    });
    return merged;
  } catch {
    return cloneHudLayout(DEFAULT_HUD_LAYOUT);
  }
}

export function saveHudLayout(layout: HudLayout): void {
  try {
    localStorage.setItem(HUD_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage quota errors
  }
}

export function screenToStageDelta(dx: number, dy: number): { dx: number; dy: number } {
  const rotated =
    typeof document !== 'undefined' &&
    document.documentElement.dataset.forceLandscape === 'true';
  if (rotated) {
    return { dx: dy, dy: -dx };
  }
  return { dx, dy };
}
