export type HudControlId =
  | 'joystick'
  | 'attack'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'recall'
  | 'shop';

export interface HudControlPos {
  xPct: number;
  yPct: number;
  scale: number;
}

export type HudLayout = Record<HudControlId, HudControlPos>;

export const HUD_CONTROL_LABELS: Record<HudControlId, string> = {
  joystick: 'Joystick',
  attack: 'Serang',
  skill1: 'Skill 1',
  skill2: 'Skill 2',
  skill3: 'Ultimate',
  recall: 'Recall',
  shop: 'Kedai',
};

export const HUD_STORAGE_KEY = 'spirit_fighter_hud_layout_v1';

export const DEFAULT_HUD_LAYOUT: HudLayout = {
  joystick: { xPct: 14, yPct: 76, scale: 1 },
  shop: { xPct: 30, yPct: 88, scale: 1 },
  recall: { xPct: 62, yPct: 86, scale: 1 },
  skill1: { xPct: 74, yPct: 84, scale: 1 },
  skill2: { xPct: 78, yPct: 64, scale: 1 },
  skill3: { xPct: 89, yPct: 54, scale: 1 },
  attack: { xPct: 89, yPct: 79, scale: 1 },
};

export function clampHudPos(pos: HudControlPos): HudControlPos {
  return {
    xPct: Math.max(5, Math.min(95, Number.isFinite(pos.xPct) ? pos.xPct : 50)),
    yPct: Math.max(8, Math.min(93, Number.isFinite(pos.yPct) ? pos.yPct : 50)),
    scale: Math.max(0.7, Math.min(1.45, Number.isFinite(pos.scale) ? pos.scale : 1)),
  };
}

export function cloneHudLayout(layout: HudLayout): HudLayout {
  return {
    joystick: { ...layout.joystick },
    attack: { ...layout.attack },
    skill1: { ...layout.skill1 },
    skill2: { ...layout.skill2 },
    skill3: { ...layout.skill3 },
    recall: { ...layout.recall },
    shop: { ...layout.shop },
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
    // CSS rotate(90deg) maps stage +X -> screen +Y and stage +Y -> screen -X
    return { dx: dy, dy: -dx };
  }
  return { dx, dy };
}
