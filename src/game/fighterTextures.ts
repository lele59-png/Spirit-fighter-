import * as THREE from 'three';
import { SpiritId } from '../types/game.ts';

export interface SuitTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface StandTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const faceCache = new Map<string, THREE.CanvasTexture>();
const suitCache = new Map<string, SuitTextureSet>();
const hairCache = new Map<string, THREE.CanvasTexture>();
const standCache = new Map<string, StandTextureSet>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toColorTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function toLinearTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Painted stylized fighting-game human face mapped to front-planar UVs of createSculptedHeadGeo.
 */
export function getHumanFaceTexture(
  isChallenger: boolean,
  spiritId: SpiritId,
  powerScale: number,
): THREE.CanvasTexture {
  const key = `${isChallenger ? 1 : 0}|${spiritId}|${powerScale >= 1.35 ? 1 : 0}`;
  const existing = faceCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 256);
  const darkSkin = isChallenger && powerScale >= 1.35;
  const base = darkSkin ? '#bd8467' : '#e7b998';
  const shade = darkSkin ? '#8f5940' : '#c68d6c';
  const highlight = darkSkin ? '#d6a084' : '#f4cfb3';

  // Skin gradient base
  const bg = ctx.createRadialGradient(128, 118, 22, 128, 128, 145);
  bg.addColorStop(0, highlight);
  bg.addColorStop(0.58, base);
  bg.addColorStop(1, shade);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheekbone warmth
  ctx.fillStyle = 'rgba(210, 95, 85, 0.14)';
  ctx.beginPath();
  ctx.ellipse(82, 144, 24, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(174, 144, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shinobi headband for Guruh
  if (spiritId === 'guruh') {
    ctx.fillStyle = isChallenger ? '#7f1d1d' : '#1e3a8a';
    ctx.fillRect(0, 50, 256, 24);
    ctx.fillStyle = '#d4d4d8';
    ctx.fillRect(88, 53, 80, 18);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2;
    ctx.strokeRect(88, 53, 80, 18);
  }

  // Expressive eyes (sclera, iris, pupil, catchlight)
  const irisColor = isChallenger
    ? '#ef4444'
    : spiritId === 'guruh'
      ? '#38bdf8'
      : spiritId === 'bara'
        ? '#f97316'
        : spiritId === 'bayang'
          ? '#a855f7'
          : '#22c55e';

  const drawEye = (cx: number, cy: number, flip: number) => {
    // Upper lash shadow
    ctx.fillStyle = 'rgba(20, 12, 14, 0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 24, 13, flip * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Sclera
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 21, cy + 2);
    ctx.quadraticCurveTo(cx, cy - 12, cx + 21, cy + 1);
    ctx.quadraticCurveTo(cx, cy + 12, cx - 21, cy + 2);
    ctx.fill();

    // Iris + pupil
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Specular catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 2.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp upper eyeliner
    ctx.strokeStyle = '#141016';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy + 2);
    ctx.quadraticCurveTo(cx, cy - 13, cx + 22, cy + 1);
    ctx.stroke();

    // Determined angled eyebrow
    ctx.strokeStyle = isChallenger ? '#2a080d' : '#181827';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 22 * flip, cy - 20);
    ctx.lineTo(cx + 18 * flip, cy - 12);
    ctx.stroke();
  };

  drawEye(92, 118, 1);
  drawEye(164, 118, -1);

  // Nose bridge highlight & subtle shadow
  ctx.fillStyle = 'rgba(255, 240, 225, 0.35)';
  ctx.fillRect(124, 120, 8, 28);
  ctx.fillStyle = 'rgba(95, 55, 38, 0.38)';
  ctx.beginPath();
  ctx.ellipse(121, 152, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(135, 152, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shinobi mask for Bayang, otherwise battle-set mouth
  if (spiritId === 'bayang') {
    ctx.fillStyle = '#181824';
    ctx.beginPath();
    ctx.moveTo(0, 158);
    ctx.lineTo(128, 150);
    ctx.lineTo(256, 158);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isChallenger ? '#ef4444' : '#a855f7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 158);
    ctx.lineTo(128, 150);
    ctx.lineTo(256, 158);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#6c3a2c';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(106, 180);
    ctx.quadraticCurveTo(128, isChallenger ? 174 : 182, 150, 179);
    ctx.stroke();
    ctx.fillStyle = 'rgba(95, 48, 36, 0.25)';
    ctx.beginPath();
    ctx.ellipse(128, 188, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Challenger battle scar
  if (isChallenger) {
    ctx.strokeStyle = 'rgba(130, 32, 32, 0.65)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(156, 86);
    ctx.lineTo(176, 152);
    ctx.stroke();
  }

  const tex = toColorTex(c);
  faceCache.set(key, tex);
  return tex;
}

/**
 * Woven martial-arts suit albedo + grayscale bumpMap with V-lapel, seams, & muscle shading.
 */
export function getFighterSuitTextures(
  primaryHex: string,
  trimHex: string,
  isChallenger: boolean,
): SuitTextureSet {
  const key = `${primaryHex}|${trimHex}|${isChallenger ? 1 : 0}`;
  const existing = suitCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Subtle woven fabric cross-hatch
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  bctx.fillStyle = '#8f8f8f';
  for (let y = 0; y < 256; y += 6) {
    ctx.fillRect(0, y, 256, 1);
    bctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 1, 256);
  }

  // Torso muscle contour shading centered at u=0.5 (x=128)
  const pecShade = ctx.createRadialGradient(100, 92, 8, 100, 92, 46);
  pecShade.addColorStop(0, 'rgba(255,255,255,0.12)');
  pecShade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = pecShade;
  ctx.fillRect(50, 50, 156, 95);

  const pecShadeR = ctx.createRadialGradient(156, 92, 8, 156, 92, 46);
  pecShadeR.addColorStop(0, 'rgba(255,255,255,0.12)');
  pecShadeR.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = pecShadeR;
  ctx.fillRect(50, 50, 156, 95);

  // Martial-arts V-lapel & stitched center seam
  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(92, 0);
  ctx.lineTo(128, 128);
  ctx.lineTo(164, 0);
  ctx.stroke();

  bctx.strokeStyle = '#d4d4d4';
  bctx.lineWidth = 8;
  bctx.beginPath();
  bctx.moveTo(92, 0);
  bctx.lineTo(128, 128);
  bctx.lineTo(164, 0);
  bctx.stroke();

  // Inner shirt shadow at V-neck
  ctx.fillStyle = '#0e1018';
  ctx.beginPath();
  ctx.moveTo(99, 0);
  ctx.lineTo(128, 108);
  ctx.lineTo(157, 0);
  ctx.closePath();
  ctx.fill();

  // Belt & waist creases
  ctx.fillStyle = isChallenger ? '#3b0a12' : '#0f172a';
  ctx.fillRect(0, 214, 256, 26);
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 224, 256, 6);
  bctx.fillStyle = '#d9d9d9';
  bctx.fillRect(0, 214, 256, 26);

  // Diagonal cloth tension folds
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#555555';
  bctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const yy = 152 + i * 16;
    ctx.beginPath();
    ctx.moveTo(76, yy);
    ctx.quadraticCurveTo(128, yy + 8, 180, yy);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(76, yy);
    bctx.quadraticCurveTo(128, yy + 8, 180, yy);
    bctx.stroke();
  }

  const out: SuitTextureSet = {
    map: toColorTex(c),
    bumpMap: toLinearTex(bc),
  };
  suitCache.set(key, out);
  return out;
}

/**
 * Subtle anisotropic hair-strand texture.
 */
export function getHairTexture(hairHex: string): THREE.CanvasTexture {
  const existing = hairCache.get(hairHex);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = hairHex;
  ctx.fillRect(0, 0, 128, 128);

  for (let x = 0; x < 128; x += 4) {
    ctx.strokeStyle = x % 8 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (x % 3) - 1, 128);
    ctx.stroke();
  }

  const tex = toColorTex(c);
  hairCache.set(hairHex, tex);
  return tex;
}

/**
 * Brushed-metal armored Spirit texture set with escalating level runes (Lv.1 -> Lv.10 SSS filigree).
 */
export function getStandArmorTextures(
  primaryHex: string,
  emissiveHex: string,
  level: number,
): StandTextureSet {
  const lvl = Math.max(1, Math.min(10, Math.floor(level || 1)));
  const key = `${primaryHex}|${emissiveHex}|${lvl}`;
  const existing = standCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);
  const [ec, ectx] = makeCanvas(256, 256);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  // Brushed metallic grain
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 256, 1);
    bctx.fillStyle = y % 6 === 0 ? '#969696' : '#686868';
    bctx.fillRect(0, y, 256, 1);
  }

  // Sculpted armor chest plates
  ctx.strokeStyle = lvl >= 7 ? '#facc15' : 'rgba(0,0,0,0.45)';
  ctx.lineWidth = lvl >= 7 ? 5 : 4;
  ctx.strokeRect(46, 36, 164, 96);
  ctx.strokeRect(72, 138, 112, 82);

  bctx.strokeStyle = '#dcdcdc';
  bctx.lineWidth = 6;
  bctx.strokeRect(46, 36, 164, 96);
  bctx.strokeRect(72, 138, 112, 82);

  // Glowing energy rune veins escalating with Spirit upgrade level
  const runeColor = lvl >= 10 ? '#fde047' : emissiveHex;
  ectx.strokeStyle = runeColor;
  ectx.lineWidth = 2.5 + Math.min(4, lvl * 0.35);
  ectx.beginPath();
  ectx.moveTo(128, 18);
  ectx.lineTo(128, 232);
  ectx.stroke();

  if (lvl >= 2) {
    ectx.beginPath();
    ectx.moveTo(64, 72);
    ectx.lineTo(128, 108);
    ectx.lineTo(192, 72);
    ectx.stroke();
  }
  if (lvl >= 4) {
    ectx.beginPath();
    ectx.arc(128, 92, 26, 0, Math.PI * 2);
    ectx.stroke();
  }
  if (lvl >= 6) {
    ectx.beginPath();
    ectx.moveTo(46, 152);
    ectx.lineTo(128, 186);
    ectx.lineTo(210, 152);
    ectx.stroke();
  }
  if (lvl >= 8) {
    ectx.strokeStyle = '#fde047';
    ectx.lineWidth = 3.5;
    ectx.strokeRect(32, 24, 192, 208);
  }
  if (lvl >= 10) {
    // Triple SSS golden filigree diamond emblem
    ectx.fillStyle = '#fde047';
    ectx.beginPath();
    ectx.moveTo(128, 58);
    ectx.lineTo(154, 92);
    ectx.lineTo(128, 126);
    ectx.lineTo(102, 92);
    ectx.closePath();
    ectx.fill();
  }

  const out: StandTextureSet = {
    map: toColorTex(c),
    bumpMap: toLinearTex(bc),
    emissiveMap: toColorTex(ec),
  };
  standCache.set(key, out);
  return out;
}
