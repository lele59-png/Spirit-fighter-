import { SkillKind, SpiritId } from '../types/game.ts';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.75, this.ctx.currentTime);
        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

        // Pre-generate 1.2s white noise buffer for explosions, thunder, fire, and blade slashes
        const length = Math.floor(this.ctx.sampleRate * 1.2);
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private get out(): AudioNode | null {
    return this.masterGain || this.ctx?.destination || null;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playFilteredNoise(
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
    q = 1.2,
  ): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  /** Standard melee/ranged hit with optional critical strike layering */
  public playBasicHit(critical = false): void {
    if (!this.canPlay(critical ? 'crit' : 'hit', critical ? 90 : 75)) return;
    if (!this.ensureContext()) return;

    // Punchy low-mid body thump
    this.playTone('triangle', critical ? 260 : 195, critical ? 48 : 62, critical ? 0.16 : 0.095, critical ? 0.28 : 0.14);
    this.playFilteredNoise('bandpass', critical ? 2200 : 1200, critical ? 600 : 380, critical ? 0.12 : 0.07, critical ? 0.22 : 0.09, 0, critical ? 1.8 : 1.0);

    if (critical) {
      // Sharp crystalline metallic critical ping & harmonic slash!
      this.playTone('sawtooth', 980, 1480, 0.14, 0.09, 0.008);
      this.playTone('sine', 1760, 1320, 0.24, 0.12, 0.012);
      this.playFilteredNoise('highpass', 3200, 1800, 0.11, 0.16, 0.005, 1.5);
    }
  }

  public playCriticalHit(): void {
    this.playBasicHit(true);
  }

  /** Spirit-specific Guardian Stand manifestation audio */
  public playStandSummon(slot: 1 | 2 | 3, spiritId?: SpiritId): void {
    if (!this.canPlay(`summon_${slot}`, 120)) return;
    if (!this.ensureContext()) return;

    if (slot === 3) {
      this.playUltimateBlast(spiritId);
      return;
    }

    // Core JoJo Stand materialization bass drop + aura shimmer
    this.playTone('sine', 180, 44, 0.26, 0.24);
    this.playFilteredNoise('bandpass', 420, 2600, 0.22, 0.14, 0, 2.2);

    switch (spiritId) {
      case 'guruh':
        // Lightning crack & electric hum
        this.playFilteredNoise('highpass', 2400, 900, 0.16, 0.2, 0.02, 1.0);
        this.playTone('sawtooth', 520, 180, 0.14, 0.08, 0.01);
        this.playTone('square', 780, 320, 0.09, 0.04, 0.05);
        break;
      case 'bayang':
        // Razor blade unsheathe swoosh + dark minor shimmer
        this.playFilteredNoise('bandpass', 3800, 720, 0.2, 0.18, 0.0, 3.2);
        this.playTone('sawtooth', 311.13, 392.0, 0.24, 0.06, 0.02);
        this.playTone('triangle', 466.16, 440.0, 0.26, 0.05, 0.05);
        break;
      case 'bara':
        // Solar flame whoosh & warm chord
        this.playFilteredNoise('lowpass', 950, 240, 0.34, 0.24, 0.0, 1.2);
        this.playTone('sawtooth', 196, 392, 0.28, 0.07, 0.02);
        this.playTone('sine', 293.66, 440, 0.3, 0.08, 0.04);
        break;
      case 'benteng':
        // Seismic stone slab slam & low bronze bell
        this.playTone('sine', 135, 36, 0.32, 0.28, 0);
        this.playFilteredNoise('lowpass', 520, 120, 0.28, 0.22, 0.01, 0.9);
        this.playTone('triangle', 220, 196, 0.35, 0.1, 0.03);
        break;
      case 'panah':
        // Taut celestial bowstring twang + high laser chime
        this.playTone('triangle', 660, 1320, 0.18, 0.1, 0.0);
        this.playTone('sine', 1046.5, 1568, 0.24, 0.08, 0.04);
        this.playFilteredNoise('highpass', 3000, 1200, 0.12, 0.09, 0.02, 2.0);
        break;
      default:
        this.playTone('sawtooth', 293.66, 440, 0.24, 0.07, 0.02);
        this.playTone('sawtooth', 440, 659.25, 0.26, 0.06, 0.05);
    }
  }

  /** Dramatic multi-stage Ultimate Skill blast audio */
  public playUltimateBlast(spiritId?: SpiritId): void {
    if (!this.canPlay('ult', 220)) return;
    if (!this.ensureContext()) return;

    // Phase 1: Brief high-energy charge riser
    this.playTone('sine', 190, 640, 0.14, 0.12, 0);
    this.playFilteredNoise('bandpass', 600, 4200, 0.14, 0.14, 0, 2.8);

    // Phase 2: Massive sub-bass boom & detonation roar
    this.playTone('sine', 165, 30, 0.56, 0.36, 0.1);
    this.playTone('triangle', 110, 28, 0.48, 0.24, 0.11);
    this.playFilteredNoise('lowpass', 2400, 140, 0.65, 0.32, 0.11, 0.8);
    this.playFilteredNoise('highpass', 2800, 700, 0.36, 0.18, 0.12, 1.4);

    // Phase 3: Soaring astral harmonic chord tailored by spirit
    const chords: Record<SpiritId, number[]> = {
      guruh: [261.63, 392.0, 523.25, 783.99],
      bayang: [233.08, 349.23, 466.16, 698.46],
      bara: [293.66, 440.0, 587.33, 880.0],
      benteng: [196.0, 293.66, 392.0, 587.33],
      panah: [329.63, 493.88, 659.25, 987.77],
    };
    const notes = (spiritId && chords[spiritId]) || [261.63, 392.0, 523.25, 783.99];
    notes.forEach((freq, i) => {
      this.playTone(i % 2 === 0 ? 'sawtooth' : 'triangle', freq, freq * 1.04, 0.55, 0.055, 0.12 + i * 0.03);
    });
  }

  /** Distinct detonation sound for skill visual effect events */
  public playSkillExplosion(kind: SkillKind | 'basic' | 'tower_shot', spiritId?: SpiritId): void {
    if (!this.canPlay(`fx_${kind}`, 95)) return;
    if (!this.ensureContext()) return;

    switch (kind) {
      case 'aoe_burst':
        this.playTone('sine', 140, 34, 0.42, 0.28);
        this.playFilteredNoise('lowpass', 1800, 150, 0.48, 0.26, 0, 0.9);
        break;
      case 'dash_slam':
        this.playTone('sine', 175, 42, 0.28, 0.25);
        this.playFilteredNoise('bandpass', 900, 180, 0.25, 0.22, 0, 1.1);
        break;
      case 'rush':
        // Rapid ORA-ORA flurry triplet!
        for (let i = 0; i < 3; i++) {
          this.playTone('triangle', 240 + i * 35, 65, 0.08, 0.14, i * 0.065);
          this.playFilteredNoise('bandpass', 1600, 480, 0.07, 0.12, i * 0.065, 1.6);
        }
        break;
      case 'snipe_beam':
        this.playTone('sawtooth', spiritId === 'panah' ? 1480 : 1120, 260, 0.34, 0.12);
        this.playFilteredNoise('highpass', 3400, 900, 0.28, 0.14, 0, 2.0);
        break;
      case 'projectile':
        this.playTone('sine', 620, 180, 0.18, 0.13);
        this.playFilteredNoise('bandpass', 1900, 620, 0.14, 0.11, 0, 1.8);
        break;
      case 'shield_aura':
        this.playTone('sine', 440, 660, 0.26, 0.11);
        this.playTone('triangle', 660, 880, 0.32, 0.08, 0.05);
        break;
      case 'tower_shot':
        this.playTone('triangle', 320, 95, 0.14, 0.09);
        this.playFilteredNoise('lowpass', 1200, 320, 0.1, 0.07, 0, 1.2);
        break;
      case 'basic':
      default:
        this.playBasicHit(false);
    }
  }

  public playKillConfirm(): void {
    if (!this.canPlay('kill', 200)) return;
    if (!this.ensureContext()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone('triangle', f, f * 1.02, 0.24, 0.11, idx * 0.045);
    });
  }

  public playPurchase(): void {
    if (!this.ensureContext()) return;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      this.playTone('sine', freq, freq, 0.14, 0.11, i * 0.055);
    });
  }

  public playVictory(win: boolean): void {
    if (!this.ensureContext()) return;
    const notes = win ? [392, 493.88, 587.33, 783.99] : [311.13, 277.18, 246.94, 196];
    notes.forEach((f, i) => {
      this.playTone('triangle', f, f, 0.34, 0.14, i * 0.11);
    });
  }
}

export const soundSynth = new SoundSynth();
