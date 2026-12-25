import { SkillKind, SpiritId } from '../types/game.ts';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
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
        compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        compressor.knee.setValueAtTime(16, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.82, this.ctx.currentTime);
        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

        // Dramatic short arena echo bus for Spirit summons & Ultimate impacts
        const delay = this.ctx.createDelay(0.6);
        delay.delayTime.setValueAtTime(0.16, this.ctx.currentTime);
        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.setValueAtTime(2200, this.ctx.currentTime);
        const echoFeedback = this.ctx.createGain();
        echoFeedback.gain.setValueAtTime(0.28, this.ctx.currentTime);
        const echoWet = this.ctx.createGain();
        echoWet.gain.setValueAtTime(0.32, this.ctx.currentTime);

        this.echoSend = this.ctx.createGain();
        this.echoSend.gain.setValueAtTime(0.85, this.ctx.currentTime);
        this.echoSend.connect(delay);
        delay.connect(echoFilter);
        echoFilter.connect(echoWet);
        echoWet.connect(compressor);
        echoFilter.connect(echoFeedback);
        echoFeedback.connect(delay);

        // Pre-generate 1.5s white noise buffer for explosions, thunder, fire, and blade slashes
        const length = Math.floor(this.ctx.sampleRate * 1.5);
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
    useEcho = false,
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
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    src.start(now);
    src.stop(now + duration + 0.04);
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
    useEcho = false,
    detuneCents = 0,
  ): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    if (detuneCents) {
      osc.detune.setValueAtTime(detuneCents, now);
    }
    osc.frequency.setValueAtTime(Math.max(22, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.18));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(out);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  /** Thrilling detuned brass/choir stab filtered cleanly for epic anime summons */
  private playSpiritHornChord(freqs: number[], duration: number, volume: number, delay = 0): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out) return;

    const now = ctx.currentTime + delay;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + Math.min(0.16, duration * 0.35));
    filter.frequency.exponentialRampToValueAtTime(860, now + duration);
    filter.Q.setValueAtTime(2.1, now);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(volume, now + 0.045);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    filter.connect(chordGain);
    chordGain.connect(out);
    if (this.echoSend) {
      chordGain.connect(this.echoSend);
    }

    freqs.forEach((f, idx) => {
      [-9, 9].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.015, now + duration);
        osc.detune.setValueAtTime(detune, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + duration + 0.04);
      });
    });
  }

  /** Standard melee/ranged hit with optional critical strike layering */
  public playBasicHit(critical = false): void {
    if (!this.canPlay(critical ? 'crit' : 'hit', critical ? 90 : 75)) return;
    if (!this.ensureContext()) return;

    this.playTone('triangle', critical ? 260 : 195, critical ? 48 : 62, critical ? 0.16 : 0.095, critical ? 0.28 : 0.14);
    this.playFilteredNoise('bandpass', critical ? 2200 : 1200, critical ? 600 : 380, critical ? 0.12 : 0.07, critical ? 0.22 : 0.09, 0, critical ? 1.8 : 1.0);

    if (critical) {
      this.playTone('sawtooth', 980, 1480, 0.14, 0.09, 0.008, true);
      this.playTone('sine', 1760, 1320, 0.24, 0.12, 0.012, true);
      this.playFilteredNoise('highpass', 3200, 1800, 0.11, 0.16, 0.005, 1.5);
    }
  }

  public playCriticalHit(): void {
    this.playBasicHit(true);
  }

  /** Thrilling multi-layered Guardian Spirit manifestation audio */
  public playStandSummon(slot: 1 | 2 | 3, spiritId?: SpiritId): void {
    if (!this.canPlay(`summon_${slot}`, 120)) return;
    if (!this.ensureContext()) return;

    if (slot === 3) {
      this.playUltimateBlast(spiritId);
      return;
    }

    // 1. Tension surge riser into dramatic Stand drop
    this.playFilteredNoise('bandpass', 320, 3200, 0.16, 0.2, 0, 2.8, true);
    this.playTone('sine', 220, 36, 0.42, 0.34, 0.04, true);
    this.playTone('triangle', 120, 30, 0.34, 0.2, 0.045);

    // 2. Crisp dark manifestation metallic snap
    this.playTone('sawtooth', 640, 210, 0.16, 0.075, 0.04, true, -12);
    this.playTone('sawtooth', 640, 210, 0.16, 0.075, 0.04, true, 12);

    // 3. Spirit-specific signature timbre & horn chord
    switch (spiritId) {
      case 'guruh':
        // Double lightning whip & electric crackle
        this.playFilteredNoise('highpass', 2800, 720, 0.24, 0.24, 0.03, 1.1, true);
        this.playFilteredNoise('highpass', 4200, 1200, 0.14, 0.18, 0.11, 1.4, true);
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.12, 0.04);
        break;
      case 'bayang':
        // Razor dual-blade unsheathe & menacing minor tritone sting
        this.playFilteredNoise('bandpass', 4600, 620, 0.24, 0.22, 0.01, 3.6, true);
        this.playFilteredNoise('bandpass', 3200, 900, 0.18, 0.16, 0.09, 3.0, true);
        this.playSpiritHornChord([146.83, 207.65, 293.66], 0.46, 0.12, 0.05);
        break;
      case 'bara':
        // Solar inferno blast whoosh & triumphant fiery fifth
        this.playFilteredNoise('lowpass', 1400, 200, 0.46, 0.28, 0.02, 1.1, true);
        this.playSpiritHornChord([146.83, 220.0, 293.66], 0.48, 0.13, 0.04);
        this.playTone('sine', 587.33, 880, 0.32, 0.08, 0.07, true);
        break;
      case 'benteng':
        // Seismic stone titan slam & deep bronze temple gong
        this.playTone('sine', 150, 30, 0.5, 0.38, 0.02, true);
        this.playFilteredNoise('lowpass', 620, 95, 0.38, 0.28, 0.03, 0.9, true);
        this.playSpiritHornChord([98.0, 146.83, 196.0], 0.55, 0.14, 0.04);
        this.playTone('triangle', 293.66, 286, 0.65, 0.09, 0.06, true);
        break;
      case 'panah':
        // Taut celestial bowstring twang + shimmering astral arrow lock
        this.playTone('triangle', 740, 1480, 0.22, 0.12, 0.02, true);
        this.playTone('sine', 1318.5, 1975.5, 0.34, 0.09, 0.05, true);
        this.playFilteredNoise('highpass', 3600, 1100, 0.16, 0.14, 0.03, 2.2, true);
        this.playSpiritHornChord([164.81, 246.94, 329.63], 0.44, 0.11, 0.04);
        break;
      default:
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.12, 0.04);
    }
  }

  /** Cataclysmic 4-phase Ultimate Skill awakening & detonation audio */
  public playUltimateBlast(spiritId?: SpiritId): void {
    if (!this.canPlay('ult', 240)) return;
    if (!this.ensureContext()) return;

    // Phase 1: Heart-pounding rising charge & anticipation whine (0 -> 0.22s)
    this.playTone('sine', 140, 920, 0.22, 0.16, 0, true);
    this.playTone('sawtooth', 92, 480, 0.2, 0.07, 0, false, -8);
    this.playFilteredNoise('bandpass', 480, 5200, 0.22, 0.22, 0, 3.0, true);
    // Crisp high chime locking in the Ultimate
    this.playTone('sine', 1760, 2637, 0.09, 0.11, 0.16, true);

    // Phase 2: Time-freeze bass shatter crack (0.21s)
    this.playTone('square', 980, 52, 0.14, 0.1, 0.21, true);
    this.playFilteredNoise('highpass', 4400, 900, 0.18, 0.24, 0.21, 1.3, true);

    // Phase 3: Massive stacked sub-bass detonation & thunderous roar (0.22 -> 1.05s)
    this.playTone('sine', 190, 24, 0.82, 0.44, 0.22, true);
    this.playTone('triangle', 120, 22, 0.72, 0.3, 0.23, true);
    this.playFilteredNoise('lowpass', 3200, 95, 0.92, 0.38, 0.22, 0.75, true);
    this.playFilteredNoise('bandpass', 1800, 380, 0.56, 0.24, 0.24, 1.4, true);

    // Phase 4: Epic full-bodied Guardian Spirit brass/choir chord + bell harmonic
    const chords: Record<SpiritId, number[]> = {
      guruh: [130.81, 196.0, 261.63, 392.0, 523.25],
      bayang: [116.54, 174.61, 233.08, 311.13, 466.16],
      bara: [146.83, 220.0, 293.66, 440.0, 587.33],
      benteng: [98.0, 146.83, 196.0, 293.66, 392.0],
      panah: [164.81, 246.94, 329.63, 493.88, 659.25],
    };
    const notes = (spiritId && chords[spiritId]) || chords.guruh;
    this.playSpiritHornChord(notes.slice(0, 4), 0.92, 0.16, 0.24);
    // Soaring top astral shimmer octave
    this.playTone('sine', notes[4], notes[4] * 1.01, 0.98, 0.11, 0.27, true);
    this.playTone('triangle', notes[3] * 2, notes[3] * 2, 0.74, 0.06, 0.32, true);
  }

  /** Distinct detonation sound for skill visual effect events */
  public playSkillExplosion(kind: SkillKind | 'basic' | 'tower_shot', spiritId?: SpiritId): void {
    if (!this.canPlay(`fx_${kind}`, 95)) return;
    if (!this.ensureContext()) return;

    switch (kind) {
      case 'aoe_burst':
        this.playTone('sine', 150, 30, 0.48, 0.32, 0, true);
        this.playFilteredNoise('lowpass', 2100, 130, 0.54, 0.28, 0, 0.9, true);
        break;
      case 'dash_slam':
        this.playTone('sine', 180, 38, 0.32, 0.28, 0, true);
        this.playFilteredNoise('bandpass', 1000, 160, 0.28, 0.24, 0, 1.1);
        break;
      case 'rush':
        for (let i = 0; i < 3; i++) {
          this.playTone('triangle', 240 + i * 35, 65, 0.08, 0.14, i * 0.065);
          this.playFilteredNoise('bandpass', 1600, 480, 0.07, 0.12, i * 0.065, 1.6);
        }
        break;
      case 'snipe_beam':
        this.playTone('sawtooth', spiritId === 'panah' ? 1560 : 1180, 220, 0.38, 0.14, 0, true);
        this.playFilteredNoise('highpass', 3600, 860, 0.32, 0.16, 0, 2.0, true);
        break;
      case 'projectile':
        this.playTone('sine', 620, 180, 0.18, 0.13);
        this.playFilteredNoise('bandpass', 1900, 620, 0.14, 0.11, 0, 1.8);
        break;
      case 'shield_aura':
        this.playTone('sine', 440, 660, 0.26, 0.11, 0, true);
        this.playTone('triangle', 660, 880, 0.32, 0.08, 0.05, true);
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
      this.playTone('triangle', f, f * 1.02, 0.26, 0.12, idx * 0.045, true);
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
      this.playTone('triangle', f, f, 0.38, 0.15, i * 0.11, true);
    });
  }
}

export const soundSynth = new SoundSynth();
