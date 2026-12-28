import { SkillKind, SpiritId } from '../types/game.ts';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxDriveBus: WaveShaperNode | null = null;
  private bgmGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;
  private lastPlayed = new Map<string, number>();
  private _muted = false;

  // Lag-proof pre-rendered BGM loop buffer + safe lookahead fallback
  private bgmBuffer: AudioBuffer | null = null;
  private bgmBufferRendering = false;
  private bgmLoopSource: AudioBufferSourceNode | null = null;
  private bgmRunning = false;
  private bgmPaused = false;
  private bgmTimerId = 0;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private bgmDuckUntil = 0;
  private bgmDuckTimerId = 0;

  // Polyphony / voice budget to prevent audio thread saturation & crackling during FPS lag
  private activeVoices = 0;
  private readonly MAX_CONCURRENT_VOICES = 24;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.ctx && this.bgmGain) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(t);
      this.bgmGain.gain.setTargetAtTime(val ? 0.0001 : this.bgmPaused ? 0.0001 : 0.28, t, 0.04);
    }
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(val ? 0.0001 : 0.85, t, 0.03);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          // Larger hardware playback buffer prevents underrun crackles when WebGL frames lag
          this.ctx = new AudioCtx({ latencyHint: 'playback' });
        } catch {
          this.ctx = new AudioCtx();
        }

        const t = this.ctx.currentTime;

        // Final brickwall safety limiter to eliminate digital clipping when impacts overlap
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-5, t);
        limiter.knee.setValueAtTime(6, t);
        limiter.ratio.setValueAtTime(14, t);
        limiter.attack.setValueAtTime(0.001, t);
        limiter.release.setValueAtTime(0.08, t);
        limiter.connect(this.ctx.destination);

        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, t);
        compressor.knee.setValueAtTime(14, t);
        compressor.ratio.setValueAtTime(5, t);
        compressor.attack.setValueAtTime(0.004, t);
        compressor.release.setValueAtTime(0.16, t);
        compressor.connect(limiter);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this._muted ? 0.0001 : 0.85, t);
        this.masterGain.connect(compressor);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.setValueAtTime(1.0, t);
        this.sfxBus.connect(this.masterGain);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(this._muted || this.bgmPaused ? 0.0001 : 0.28, t);
        this.bgmGain.connect(compressor);

        // Dramatic short arena echo bus for Spirit summons & Ultimate impacts
        const delay = this.ctx.createDelay(0.6);
        delay.delayTime.setValueAtTime(0.15, t);
        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.setValueAtTime(2100, t);
        const echoFeedback = this.ctx.createGain();
        echoFeedback.gain.setValueAtTime(0.24, t);
        const echoWet = this.ctx.createGain();
        echoWet.gain.setValueAtTime(0.28, t);

        this.echoSend = this.ctx.createGain();
        this.echoSend.gain.setValueAtTime(0.8, t);
        this.echoSend.connect(delay);
        delay.connect(echoFilter);
        echoFilter.connect(echoWet);
        echoWet.connect(this.masterGain);
        echoFilter.connect(echoFeedback);
        echoFeedback.connect(delay);

        // Pre-generate 1.6s white noise buffer for explosions, thunder, fire, and blade slashes
        const length = Math.floor(this.ctx.sampleRate * 1.6);
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // Single shared soft-clipping WaveShaper bus (avoids per-voice 2x oversampling CPU spikes!)
        const curveSamples = 512;
        const curveBuf = new ArrayBuffer(curveSamples * 4);
        this.saturationCurve = new Float32Array(curveBuf);
        const drive = 2.8;
        for (let i = 0; i < curveSamples; i++) {
          const x = (i * 2) / curveSamples - 1;
          this.saturationCurve[i] = Math.tanh(x * drive) / Math.tanh(drive);
        }

        this.sfxDriveBus = this.ctx.createWaveShaper();
        this.sfxDriveBus.curve = this.saturationCurve;
        this.sfxDriveBus.oversample = 'none';
        this.sfxDriveBus.connect(this.sfxBus);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private get out(): AudioNode | null {
    return this.sfxBus || this.masterGain || this.ctx?.destination || null;
  }

  private get driveOut(): AudioNode | null {
    return this.sfxDriveBus || this.out;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private acquireVoice(durationSec: number, priority = false): boolean {
    if (!priority && this.activeVoices >= this.MAX_CONCURRENT_VOICES) {
      return false;
    }
    if (this.activeVoices >= this.MAX_CONCURRENT_VOICES + 8) {
      return false;
    }
    this.activeVoices++;
    window.setTimeout(
      () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      },
      Math.max(40, Math.round((durationSec + 0.06) * 1000)),
    );
    return true;
  }

  private safeStart(ctx: AudioContext, delay: number): number {
    return Math.max(ctx.currentTime + 0.008, ctx.currentTime + Math.max(0, delay));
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
    priority = false,
  ): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out || !this.noiseBuffer) return;
    if (!this.acquireVoice(duration + delay, priority)) return;

    const now = this.safeStart(ctx, delay);
    const dur = Math.max(0.03, duration);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), now + Math.min(0.024, dur * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    src.start(now);
    src.stop(now + dur + 0.03);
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
    priority = false,
    saturated = false,
  ): void {
    const ctx = this.ctx;
    const out = saturated ? this.driveOut : this.out;
    if (!ctx || !out) return;
    if (!this.acquireVoice(duration + delay, priority)) return;

    const now = this.safeStart(ctx, delay);
    const dur = Math.max(0.03, duration);
    const osc = ctx.createOscillator();
    osc.type = type;
    if (detuneCents) {
      osc.detune.setValueAtTime(detuneCents, now);
    }
    osc.frequency.setValueAtTime(Math.max(22, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, endFreq), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), now + Math.min(0.02, dur * 0.18));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(out);
    if (useEcho && this.echoSend) {
      gain.connect(this.echoSend);
    }
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  /** Thrilling detuned brass/choir stab filtered cleanly for epic anime summons */
  private playSpiritHornChord(freqs: number[], duration: number, volume: number, delay = 0): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out) return;
    if (!this.acquireVoice(duration + delay, true)) return;

    const now = this.safeStart(ctx, delay);
    const dur = Math.max(0.08, duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + Math.min(0.16, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(860, now + dur);
    filter.Q.setValueAtTime(2.0, now);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(volume, now + 0.045);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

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
        osc.frequency.exponentialRampToValueAtTime(f * 1.015, now + dur);
        osc.detune.setValueAtTime(detune, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      });
    });
  }

  /**
   * 3-formant vocal synthesizer generating an anime-style Guardian Spirit war-cry
   * ("Jeritan Seruan Roh") using dual-detuned glottal oscillators, vibrato LFO,
   * sub-harmonic growl, breathy grit noise, and shared saturation bus.
   */
  private playSpiritWarCry(
    spiritId: SpiritId | undefined,
    opts: {
      duration: number;
      volume: number;
      delay?: number;
      pitchMul?: number;
      isUltimate?: boolean;
      useEcho?: boolean;
      bendUp?: boolean;
    },
  ): void {
    const ctx = this.ctx;
    const targetOut = this.driveOut;
    if (!ctx || !targetOut) return;

    const { duration, volume, delay = 0, pitchMul = 1, isUltimate = false, useEcho = true, bendUp = false } = opts;
    if (!this.acquireVoice(duration + delay, isUltimate)) return;

    const dur = Math.max(0.12, duration);
    const now = this.safeStart(ctx, delay);
    const tPeak = now + dur * 0.26;
    const tEnd = now + dur;

    const profiles: Record<
      SpiritId,
      {
        pStart: number;
        pPeak: number;
        pEnd: number;
        f1: [number, number, number];
        f2: [number, number, number];
        f3: [number, number, number];
        vibratoHz: number;
        vibratoDepth: number;
        grit: number;
        subGrowl: boolean;
      }
    > = {
      guruh: {
        pStart: 215,
        pPeak: 315,
        pEnd: 180,
        f1: [520, 880, 620],
        f2: [1150, 2150, 1420],
        f3: [2650, 3250, 2400],
        vibratoHz: 11.5,
        vibratoDepth: 14,
        grit: 0.24,
        subGrowl: false,
      },
      bayang: {
        pStart: 365,
        pPeak: 445,
        pEnd: 152,
        f1: [420, 740, 360],
        f2: [1850, 2650, 1120],
        f3: [3100, 3600, 2250],
        vibratoHz: 15,
        vibratoDepth: 22,
        grit: 0.32,
        subGrowl: false,
      },
      bara: {
        pStart: 138,
        pPeak: 225,
        pEnd: 120,
        f1: [640, 960, 540],
        f2: [1080, 1580, 920],
        f3: [2350, 2850, 2050],
        vibratoHz: 8.5,
        vibratoDepth: 11,
        grit: 0.3,
        subGrowl: true,
      },
      benteng: {
        pStart: 88,
        pPeak: 136,
        pEnd: 76,
        f1: [340, 580, 290],
        f2: [720, 1080, 640],
        f3: [1950, 2350, 1700],
        vibratoHz: 6.2,
        vibratoDepth: 9,
        grit: 0.26,
        subGrowl: true,
      },
      panah: {
        pStart: 310,
        pPeak: 495,
        pEnd: 335,
        f1: [580, 820, 520],
        f2: [1650, 2450, 2100],
        f3: [2950, 3550, 3200],
        vibratoHz: 9.8,
        vibratoDepth: 12,
        grit: 0.16,
        subGrowl: false,
      },
    };

    const p = (spiritId && profiles[spiritId]) || profiles.guruh;
    const pScale = pitchMul * (isUltimate ? 1.06 : 1.0);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(volume, now + Math.min(0.045, dur * 0.14));
    bus.gain.setValueAtTime(volume * 0.9, now + dur * 0.52);
    bus.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    bus.connect(targetOut);
    if (useEcho && this.echoSend) {
      bus.connect(this.echoSend);
    }

    const sourceMix = ctx.createGain();
    sourceMix.gain.setValueAtTime(1.0, now);

    const formants: Array<{ values: [number, number, number]; q: number; gain: number }> = [
      { values: p.f1, q: 4.5, gain: 0.92 },
      { values: p.f2, q: 6.2, gain: 0.7 },
      { values: p.f3, q: 7.5, gain: 0.34 },
    ];
    formants.forEach(({ values, q, gain }) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(q, now);
      bp.frequency.setValueAtTime(values[0], now);
      bp.frequency.exponentialRampToValueAtTime(values[1], tPeak);
      bp.frequency.exponentialRampToValueAtTime(values[2], tEnd);

      const fg = ctx.createGain();
      fg.gain.setValueAtTime(gain, now);

      sourceMix.connect(bp);
      bp.connect(fg);
      fg.connect(bus);
    });

    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(p.vibratoHz, now);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, now);
    vibGain.gain.linearRampToValueAtTime(p.vibratoDepth * pScale, now + dur * 0.28);
    vibOsc.connect(vibGain);

    const oscDefs: Array<{ type: OscillatorType; mul: number; detune: number; vol: number }> = [
      { type: 'sawtooth', mul: 1, detune: -11, vol: 0.42 },
      { type: 'sawtooth', mul: 1, detune: 11, vol: 0.42 },
      { type: 'square', mul: isUltimate ? 2 : 1.5, detune: 5, vol: isUltimate ? 0.13 : 0.08 },
    ];
    if (p.subGrowl || isUltimate) {
      oscDefs.push({ type: 'sawtooth', mul: 0.5, detune: -6, vol: 0.28 });
    }

    const endRatio = bendUp ? 1.24 : 1.0;
    oscDefs.forEach((d) => {
      const osc = ctx.createOscillator();
      osc.type = d.type;
      osc.detune.setValueAtTime(d.detune, now);
      osc.frequency.setValueAtTime(Math.max(30, p.pStart * pScale * d.mul), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, p.pPeak * pScale * d.mul), tPeak);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, p.pEnd * pScale * d.mul * endRatio), tEnd);
      vibGain.connect(osc.frequency);

      const og = ctx.createGain();
      og.gain.setValueAtTime(d.vol, now);
      osc.connect(og);
      og.connect(sourceMix);
      osc.start(now);
      osc.stop(tEnd + 0.03);
    });

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(p.grit * (isUltimate ? 1.25 : 1.0), now);
      noise.connect(ng);
      ng.connect(sourceMix);
      noise.start(now);
      noise.stop(tEnd + 0.03);
    }

    vibOsc.start(now);
    vibOsc.stop(tEnd + 0.03);
  }

  public playSpiritSummonCry(spiritId?: SpiritId, intensity = 1, isEnemy = false): void {
    const key = isEnemy ? 'enemy_cry' : 'local_cry';
    if (!this.canPlay(key, isEnemy ? 420 : 140)) return;
    if (!this.ensureContext()) return;

    const vol = Math.max(0.05, Math.min(0.4, 0.27 * intensity));
    this.playSpiritWarCry(spiritId, {
      duration: isEnemy ? 0.42 : 0.56,
      volume: vol,
      pitchMul: isEnemy ? 0.88 : 1.0,
      isUltimate: false,
      useEcho: true,
    });
    if (!isEnemy && intensity >= 0.7) {
      this.playSpiritWarCry(spiritId, {
        duration: 0.44,
        volume: vol * 0.4,
        delay: 0.09,
        pitchMul: 1.5,
        isUltimate: false,
        useEcho: true,
      });
    }
  }

  public playUltimateImpact(spiritId?: SpiritId, hitCount = 0, intensity = 1): void {
    if (!this.canPlay('ult_impact', 160)) return;
    const ctx = this.ctx || this.ensureContext();
    const out = this.out;
    if (!ctx || !out) return;

    const scale = Math.max(0.25, Math.min(1.1, intensity));

    // Stage 1: Brief vacuum air-suck implosion right before slam
    this.playFilteredNoise('bandpass', 2400, 260, 0.075, 0.22 * scale, 0, 2.4, false, true);
    this.playTone('sine', 420, 62, 0.08, 0.2 * scale, 0, false, 0, true);

    // Stage 2: Soft-clipped sub-bass shockwave slam through shared drive bus
    this.playTone('triangle', 185, 24, 0.66, 0.5 * scale, 0.045, true, 0, true, true);
    this.playTone('square', 820, 44, 0.11, 0.11 * scale, 0.045, true, 0, true);
    this.playFilteredNoise('highpass', 3600, 680, 0.16, 0.28 * scale, 0.045, 1.3, true, true);
    this.playFilteredNoise('lowpass', 2600, 90, 0.72, 0.35 * scale, 0.05, 0.85, true, true);

    // Stage 3: Elemental aftermath unique to the Spirit's Ultimate
    switch (spiritId) {
      case 'guruh':
        this.playFilteredNoise('highpass', 4800, 1100, 0.22, 0.22 * scale, 0.11, 1.8, true);
        this.playFilteredNoise('highpass', 3800, 820, 0.26, 0.17 * scale, 0.25, 1.5, true);
        this.playTone('sawtooth', 1240, 180, 0.22, 0.085 * scale, 0.09, true);
        break;
      case 'bayang':
        for (let i = 0; i < 3; i++) {
          this.playFilteredNoise('bandpass', 4400 - i * 480, 520, 0.16, 0.19 * scale, 0.08 + i * 0.075, 3.8, true);
        }
        this.playTone('sawtooth', 420, 95, 0.42, 0.1 * scale, 0.09, true, -18);
        break;
      case 'bara':
        this.playFilteredNoise('lowpass', 1750, 110, 0.78, 0.32 * scale, 0.09, 0.9, true);
        this.playTone('sine', 120, 32, 0.56, 0.3 * scale, 0.16, true);
        break;
      case 'benteng':
        this.playTone('sine', 135, 26, 0.62, 0.38 * scale, 0.19, true);
        this.playTone('triangle', 261.63, 255, 0.85, 0.12 * scale, 0.08, true);
        this.playTone('sine', 392, 384, 0.74, 0.08 * scale, 0.12, true);
        break;
      case 'panah':
        [1046.5, 1318.5, 1567.98, 2093].forEach((f, idx) => {
          this.playTone('sine', f, f * 1.01, 0.44, 0.1 * scale, 0.07 + idx * 0.055, true);
        });
        break;
      default:
        this.playFilteredNoise('bandpass', 1800, 320, 0.48, 0.22 * scale, 0.08, 1.3, true);
    }

    if (hitCount > 0) {
      const rings = Math.min(3, hitCount);
      for (let i = 0; i < rings; i++) {
        this.playTone('triangle', 980 + i * 240, 1480 + i * 220, 0.18, 0.11 * scale, 0.055 + i * 0.04, true);
      }
    }
  }

  /** Standard melee/ranged hit with optional critical strike layering */
  public playBasicHit(critical = false): void {
    this.playVariedHit({
      variant: critical ? 'heavy' : 'light',
      comboStep: Math.floor(Math.random() * 4),
    });
  }

  public playCriticalHit(): void {
    this.playVariedHit({
      variant: 'heavy',
      comboStep: Math.floor(Math.random() * 4),
    });
  }

  /**
   * Seismic earth-shaking rumble & low-frequency ground fracture SFX
   * layered onto heavy aerial slams, wall crashes, Ultimate detonations, and Boss eruptions.
   */
  public playEarthquakeImpact(intensity = 1, delay = 0, spiritId?: SpiritId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scale = Math.max(0.45, Math.min(1.25, intensity));
    const jitter = 0.92 + Math.random() * 0.16;

    // 1. Primary seismic tectonic sub-drop + secondary rolling aftershock
    this.playTone('sine', 135 * jitter, 18, 0.62 * scale, 0.44 * scale, delay, true, 0, true, true);
    this.playTone('triangle', 74 * jitter, 16, 0.68 * scale, 0.34 * scale, delay + 0.045, true, -12, true, true);
    this.playTone('sine', 52 * jitter, 15, 0.72 * scale, 0.24 * scale, delay + 0.12, true, 12, true);

    // 2. Deep rumbling fault-line noise tremor
    this.playFilteredNoise('lowpass', 720, 56, 0.78 * scale, 0.36 * scale, delay, 0.78, true, true);
    this.playFilteredNoise('bandpass', 165 * jitter, 52, 0.66 * scale, 0.28 * scale, delay + 0.03, 1.4, true, true);

    // 3. Staggered stone/earth fracture tremors
    for (let i = 0; i < 3; i++) {
      this.playFilteredNoise(
        'lowpass',
        420 - i * 85,
        80,
        0.22,
        (0.22 - i * 0.045) * scale,
        delay + 0.03 + i * 0.075,
        1.1,
        true,
        i === 0,
      );
    }

    if (spiritId === 'bara') {
      // Fiery magma hiss rumble
      this.playFilteredNoise('bandpass', 980, 210, 0.55 * scale, 0.2 * scale, delay + 0.05, 1.2, true);
    } else if (spiritId === 'benteng') {
      // Heavy fortress monolith resonance
      this.playTone('triangle', 110, 96, 0.58, 0.14 * scale, delay + 0.03, true);
    }
  }

  /**
   * Dynamic procedural hit impact variation across light/heavy/counter/launcher & mid-air combos.
   * Each combo beat shifts harmonic pitch, transient snap, and elemental crackle so strikes never sound flat.
   */
  public playVariedHit(opts: {
    variant: 'light' | 'heavy' | 'launcher' | 'counter';
    spiritId?: SpiritId;
    comboStep?: number;
    isAirborne?: boolean;
    airStep?: number;
  }): void {
    const { variant, spiritId, comboStep = 0, isAirborne = false, airStep = 0 } = opts;
    const key = isAirborne ? 'hit_air' : `hit_${variant}`;
    if (!this.canPlay(key, variant === 'light' ? 62 : 78)) return;
    if (!this.ensureContext()) return;

    const stepPitch = 1 + (comboStep % 5) * 0.065 + (Math.random() - 0.5) * 0.06;
    const airPitch = isAirborne ? 1.14 + Math.min(4, airStep) * 0.075 : 1.0;
    const spiritOffset =
      spiritId === 'benteng'
        ? 0.84
        : spiritId === 'bara'
          ? 0.94
          : spiritId === 'bayang'
            ? 1.1
            : spiritId === 'panah'
              ? 1.16
              : 1.02;
    const mul = stepPitch * airPitch * spiritOffset;

    if (variant === 'light') {
      this.playTone('triangle', 195 * mul, 58 * spiritOffset, 0.095, 0.16);
      this.playFilteredNoise('bandpass', 1250 * mul, 390, 0.07, 0.1, 0, 1.15);
      if (isAirborne) {
        this.playTone('sine', 520 * mul, 920 * mul, 0.085, 0.09, 0.005, true);
      }
    } else if (variant === 'heavy' || variant === 'counter') {
      this.playTone('triangle', 275 * mul, 44 * spiritOffset, 0.18, 0.29, 0, false, 0, true, true);
      this.playFilteredNoise('bandpass', 2400 * mul, 520, 0.13, 0.23, 0, 1.8);
      this.playTone('sawtooth', 920 * mul, 1420 * mul, 0.14, 0.085, 0.008, true);
      this.playTone('sine', variant === 'counter' ? 1980 : 1640, 1240, 0.22, 0.11, 0.012, true);
      if (variant === 'counter') {
        this.playFilteredNoise('highpass', 3600, 1600, 0.13, 0.18, 0.005, 1.7, true);
        this.playEarthquakeImpact(0.68, 0.01, spiritId);
      }
    } else {
      // Launcher / Air Smash
      this.playTone('sine', 160 * spiritOffset, 42, 0.26, 0.3, 0, true, 0, true, true);
      this.playTone('triangle', 320 * mul, 960 * mul, 0.2, 0.16, 0.01, true);
      this.playFilteredNoise('bandpass', 1400, 3400, 0.18, 0.2, 0, 2.0, true);
      if (isAirborne || airStep >= 3) {
        this.playEarthquakeImpact(0.62, 0.02, spiritId);
      }
    }
  }

  /**
   * Varied Roh Penjaga Stand cries & rapid multi-chant barrage shouts tuned specifically for
   * mid-air juggle follow-up chains!
   */
  public playAirComboStandCry(spiritId?: SpiritId, airStep = 1, isEnemy = false): void {
    const key = isEnemy ? 'enemy_air_cry' : 'local_air_cry';
    if (!this.canPlay(key, 110)) return;
    if (!this.ensureContext()) return;

    const allyChants: ('ora' | 'dora' | 'ari')[] =
      spiritId === 'bara'
        ? ['dora', 'ora', 'ari']
        : spiritId === 'bayang'
          ? ['ari', 'ora', 'dora']
          : spiritId === 'benteng'
            ? ['dora', 'ora']
            : ['ora', 'ari', 'dora'];
    const chant: 'ora' | 'muda' | 'dora' | 'ari' = isEnemy
      ? Math.random() > 0.35
        ? 'muda'
        : 'dora'
      : allyChants[Math.floor(Math.random() * allyChants.length)];
    const step = Math.max(1, Math.min(4, Math.round(airStep)));

    if (step === 1) {
      // Stage 1 Sky Launcher: Sharp upward ascending Stand cry + rising air whoosh + launch thud!
      this.playFilteredNoise('bandpass', 620, 3800, 0.24, 0.21, 0, 2.3, true);
      this.playSpiritWarCry(spiritId, {
        duration: 0.46,
        volume: 0.27,
        pitchMul: isEnemy ? 0.96 : 1.08,
        bendUp: true,
        useEcho: true,
      });
      this.playEarthquakeImpact(0.55, 0.02, spiritId);
    } else if (step === 2) {
      // Stage 2 Mid-Air Follow-Up: Dynamic 4-beat aerial Stand Rush ("O-RA! DO-RA! A-RI!")
      this.playStandRushShout(chant, spiritId, 4, 0.01, isEnemy ? 1.08 : 1.16);
      this.playSpiritWarCry(spiritId, {
        duration: 0.36,
        volume: 0.2,
        delay: 0.08,
        pitchMul: isEnemy ? 1.14 : 1.24,
        bendUp: true,
        useEcho: true,
      });
    } else if (step === 3) {
      // Stage 3 Roh Penjaga Mid-Air Barrage: Rapid 6-beat Stand Rush + high-octave Stand Climax scream!
      this.playStandRushShout(chant, spiritId, 6, 0.01, isEnemy ? 1.14 : 1.22);
      this.playSpiritWarCry(spiritId, {
        duration: 0.54,
        volume: 0.28,
        delay: 0.05,
        pitchMul: 1.32,
        isUltimate: false,
        bendUp: true,
        useEcho: true,
      });
      this.playEarthquakeImpact(0.62, 0.14, spiritId);
    } else {
      // Stage 4 Meteor Roh Slam Finisher: Double-tracked Stand finisher roar + full seismic slam!
      this.playStandRushShout(chant, spiritId, 3, 0, isEnemy ? 0.94 : 1.02);
      this.playSpiritWarCry(spiritId, {
        duration: 0.62,
        volume: 0.34,
        delay: 0.09,
        pitchMul: isEnemy ? 0.85 : 0.94,
        isUltimate: true,
        useEcho: true,
      });
      this.playEarthquakeImpact(1.08, 0.07, spiritId);
    }
  }

  /**
   * Earth-shaking wall-crash & stone/arena-shatter SFX paired with a dynamic Roh Penjaga Stand battle cry!
   */
  public playWallCrashVariant(spiritId?: SpiritId, isStageBreak = false, isEnemy = false): void {
    if (!this.canPlay(isStageBreak ? 'wall_break' : 'wall', 110)) return;
    if (!this.ensureContext()) return;

    const jitter = 0.9 + Math.random() * 0.22;
    this.duckBgm(isStageBreak ? 1.25 : 0.55);

    // 1. Seismic earth-shaking rumble + structural barrier shatter
    this.playEarthquakeImpact(isStageBreak ? 1.22 : 0.86, 0, spiritId);
    this.playTone('square', 520 * jitter, 42, 0.16, 0.16, 0.01, true, 0, true);
    this.playTone('triangle', 390 * jitter, 145, 0.24, 0.18, 0.015, true, 14, true);

    // 2. Staggered concrete/stone debris & crystalline wall shatter crackle
    const shardCount = isStageBreak ? 4 : 3;
    for (let i = 0; i < shardCount; i++) {
      this.playFilteredNoise(
        'highpass',
        3600 - i * 420 + Math.random() * 520,
        750,
        0.18 + i * 0.06,
        (isStageBreak ? 0.28 : 0.2) * (1 - i * 0.14),
        0.03 + i * 0.06,
        1.7,
        true,
      );
    }

    // 3. Dynamic Roh Penjaga Stand battle-cry / war-shout on wall crash!
    const allyPool: ('ora' | 'dora' | 'ari')[] = ['ora', 'dora', 'ari'];
    const chant: 'ora' | 'muda' | 'dora' | 'ari' = isEnemy
      ? 'muda'
      : allyPool[Math.floor(Math.random() * allyPool.length)];
    if (isStageBreak) {
      this.playStandRushShout(chant, spiritId, 5, 0.04, 1.06);
      this.playSpiritWarCry(spiritId, {
        duration: 0.68,
        volume: 0.34,
        delay: 0.16,
        pitchMul: 1.16,
        isUltimate: true,
        useEcho: true,
      });
      this.playSpiritHornChord([130.81, 196.0, 261.63, 392.0], 0.78, 0.16, 0.14);
    } else {
      this.playStandRushShout(chant, spiritId, 3, 0.02, 0.98 + Math.random() * 0.12);
      this.playSpiritWarCry(spiritId, {
        duration: 0.48,
        volume: 0.27,
        delay: 0.06,
        pitchMul: 0.98 + Math.random() * 0.16,
        useEcho: true,
      });
    }
  }

  /** Dramatic RPG Mini-Boss / Boss special attack charge omen + seismic tremor + Stand roar */
  public playBossSpecialWarning(spiritId?: SpiritId): void {
    if (!this.canPlay('boss_spec', 320)) return;
    if (!this.ensureContext()) return;
    this.duckBgm(0.8);
    this.playTone('sawtooth', 92, 310, 0.46, 0.22, 0, true, -10, true, true);
    this.playTone('sine', 1320, 620, 0.28, 0.13, 0.04, true);
    this.playEarthquakeImpact(0.75, 0.04, spiritId);
    this.playSpiritWarCry(spiritId, {
      duration: 0.58,
      volume: 0.31,
      delay: 0.06,
      pitchMul: 0.82,
      isUltimate: true,
      useEcho: true,
    });
  }

  /** Thrilling multi-layered Guardian Spirit manifestation audio + vocal war-cry */
  public playStandSummon(slot: 1 | 2 | 3, spiritId?: SpiritId): void {
    if (!this.canPlay(`summon_${slot}`, 120)) return;
    if (!this.ensureContext()) return;

    if (slot === 3) {
      this.playUltimateBlast(spiritId);
      return;
    }

    this.playFilteredNoise('bandpass', 320, 3200, 0.16, 0.19, 0, 2.8, true);
    this.playTone('sine', 220, 36, 0.42, 0.32, 0.04, true);
    this.playTone('triangle', 120, 30, 0.34, 0.19, 0.045);

    this.playTone('sawtooth', 640, 210, 0.16, 0.07, 0.04, true, -12);
    this.playTone('sawtooth', 640, 210, 0.16, 0.07, 0.04, true, 12);

    this.playSpiritWarCry(spiritId, {
      duration: 0.52,
      volume: slot === 2 ? 0.27 : 0.22,
      delay: 0.03,
      pitchMul: slot === 2 ? 1.05 : 0.98,
      isUltimate: false,
      useEcho: true,
    });

    switch (spiritId) {
      case 'guruh':
        this.playFilteredNoise('highpass', 2800, 720, 0.24, 0.22, 0.03, 1.1, true);
        this.playFilteredNoise('highpass', 4200, 1200, 0.14, 0.17, 0.11, 1.4, true);
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.11, 0.04);
        break;
      case 'bayang':
        this.playFilteredNoise('bandpass', 4600, 620, 0.24, 0.21, 0.01, 3.6, true);
        this.playFilteredNoise('bandpass', 3200, 900, 0.18, 0.15, 0.09, 3.0, true);
        this.playSpiritHornChord([146.83, 207.65, 293.66], 0.46, 0.11, 0.05);
        break;
      case 'bara':
        this.playFilteredNoise('lowpass', 1400, 200, 0.46, 0.26, 0.02, 1.1, true);
        this.playSpiritHornChord([146.83, 220.0, 293.66], 0.48, 0.12, 0.04);
        this.playTone('sine', 587.33, 880, 0.32, 0.08, 0.07, true);
        break;
      case 'benteng':
        this.playTone('sine', 150, 30, 0.5, 0.35, 0.02, true);
        this.playFilteredNoise('lowpass', 620, 95, 0.38, 0.26, 0.03, 0.9, true);
        this.playSpiritHornChord([98.0, 146.83, 196.0], 0.55, 0.13, 0.04);
        this.playTone('triangle', 293.66, 286, 0.65, 0.08, 0.06, true);
        break;
      case 'panah':
        this.playTone('triangle', 740, 1480, 0.22, 0.11, 0.02, true);
        this.playTone('sine', 1318.5, 1975.5, 0.34, 0.085, 0.05, true);
        this.playFilteredNoise('highpass', 3600, 1100, 0.16, 0.13, 0.03, 2.2, true);
        this.playSpiritHornChord([164.81, 246.94, 329.63], 0.44, 0.11, 0.04);
        break;
      default:
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.11, 0.04);
    }
  }

  /** Cataclysmic 5-phase Ultimate Skill war-cry, awakening & detonation audio */
  public playUltimateBlast(spiritId?: SpiritId): void {
    if (!this.canPlay('ult', 240)) return;
    if (!this.ensureContext()) return;

    this.playTone('sine', 140, 920, 0.22, 0.15, 0, true, 0, true);
    this.playTone('sawtooth', 92, 480, 0.2, 0.065, 0, false, -8, true);
    this.playFilteredNoise('bandpass', 480, 5200, 0.22, 0.21, 0, 3.0, true, true);
    this.playTone('sine', 1760, 2637, 0.09, 0.1, 0.16, true, 0, true);

    this.playSpiritWarCry(spiritId, {
      duration: 0.78,
      volume: 0.34,
      delay: 0.04,
      pitchMul: 1.0,
      isUltimate: true,
      useEcho: true,
    });
    this.playSpiritWarCry(spiritId, {
      duration: 0.62,
      volume: 0.16,
      delay: 0.13,
      pitchMul: 1.498,
      isUltimate: true,
      useEcho: true,
    });

    this.playTone('square', 980, 52, 0.14, 0.11, 0.21, true, 0, true);
    this.playFilteredNoise('highpass', 4400, 900, 0.18, 0.24, 0.21, 1.3, true, true);

    this.playTone('sine', 190, 24, 0.82, 0.42, 0.22, true, 0, true, true);
    this.playTone('triangle', 120, 22, 0.72, 0.28, 0.23, true, 0, true);
    this.playFilteredNoise('lowpass', 3200, 95, 0.92, 0.35, 0.22, 0.75, true, true);
    this.playFilteredNoise('bandpass', 1800, 380, 0.56, 0.22, 0.24, 1.4, true, true);

    const chords: Record<SpiritId, number[]> = {
      guruh: [130.81, 196.0, 261.63, 392.0, 523.25],
      bayang: [116.54, 174.61, 233.08, 311.13, 466.16],
      bara: [146.83, 220.0, 293.66, 440.0, 587.33],
      benteng: [98.0, 146.83, 196.0, 293.66, 392.0],
      panah: [164.81, 246.94, 329.63, 493.88, 659.25],
    };
    const notes = (spiritId && chords[spiritId]) || chords.guruh;
    this.playSpiritHornChord(notes.slice(0, 4), 0.92, 0.15, 0.24);
    this.playTone('sine', notes[4], notes[4] * 1.01, 0.98, 0.1, 0.27, true);
    this.playTone('triangle', notes[3] * 2, notes[3] * 2, 0.74, 0.055, 0.32, true);
  }

  /** Colossal layered explosion effect for Guardian Spirit Ultimate (Rage Art) */
  public playUltimateExplosion(spiritId?: SpiritId, intensity = 1): void {
    if (!this.canPlay('ult_explosion', 200)) return;
    const ctx = this.ensureContext();
    const out = this.out;
    if (!ctx || !out) return;

    this.duckBgm(1.4);
    const scale = Math.max(0.45, Math.min(1.2, intensity));

    this.playFilteredNoise('bandpass', 3000, 180, 0.085, 0.24 * scale, 0, 2.8, false, true);
    this.playTone('sine', 520, 48, 0.09, 0.22 * scale, 0, false, 0, true);

    // Saturated tectonic sub-bass detonation cannon + earth-shaking seismic shockwave
    this.playTone('triangle', 220, 19, 0.92, 0.58 * scale, 0.05, true, 0, true, true);
    this.playEarthquakeImpact(1.12 * scale, 0.04, spiritId);

    this.playFilteredNoise('highpass', 5200, 820, 0.22, 0.34 * scale, 0.05, 1.2, true, true);
    this.playFilteredNoise('bandpass', 2400, 220, 0.68, 0.38 * scale, 0.055, 0.85, true, true);
    this.playFilteredNoise('lowpass', 3600, 68, 1.1, 0.44 * scale, 0.06, 0.68, true, true);

    this.playTone('sine', 140, 22, 0.72, 0.38 * scale, 0.17, true, 0, true);
    this.playFilteredNoise('lowpass', 2200, 85, 0.85, 0.32 * scale, 0.18, 0.8, true);
    this.playTone('sine', 110, 20, 0.8, 0.26 * scale, 0.34, true);

    this.playTone('square', 1120, 38, 0.13, 0.13 * scale, 0.05, true);
    if (spiritId === 'guruh') {
      this.playFilteredNoise('highpass', 5600, 1200, 0.3, 0.26 * scale, 0.1, 2.0, true);
      this.playFilteredNoise('highpass', 4200, 900, 0.35, 0.18 * scale, 0.28, 1.6, true);
    } else if (spiritId === 'bara') {
      this.playFilteredNoise('lowpass', 1900, 72, 1.15, 0.4 * scale, 0.12, 0.75, true);
    } else if (spiritId === 'bayang') {
      this.playFilteredNoise('bandpass', 4800, 420, 0.26, 0.24 * scale, 0.12, 4.0, true);
      this.playTone('sawtooth', 360, 64, 0.56, 0.13 * scale, 0.1, true, -24);
    } else if (spiritId === 'benteng') {
      this.playTone('triangle', 196, 190, 1.1, 0.16 * scale, 0.08, true);
      this.playTone('sine', 293.66, 286, 0.95, 0.11 * scale, 0.11, true);
    } else if (spiritId === 'panah') {
      [1174.66, 1567.98, 2093, 2637.02].forEach((f, idx) => {
        this.playTone('sine', f, f * 1.015, 0.55, 0.095 * scale, 0.07 + idx * 0.055, true);
      });
    }
  }

  public playSkillExplosion(
    kind: SkillKind | 'basic' | 'tower_shot',
    spiritId?: SpiritId,
    isUltimate = false,
    hitCount = 0,
    intensity = 1,
  ): void {
    if (isUltimate) {
      this.playUltimateImpact(spiritId, hitCount, intensity);
      return;
    }
    if (!this.canPlay(`fx_${kind}`, 95)) return;
    if (!this.ensureContext()) return;

    switch (kind) {
      case 'aoe_burst':
        this.playTone('sine', 150, 30, 0.48, 0.3, 0, true, 0, true, true);
        this.playFilteredNoise('lowpass', 2100, 130, 0.54, 0.26, 0, 0.9, true);
        break;
      case 'dash_slam':
        this.playTone('sine', 180, 38, 0.32, 0.26, 0, true, 0, true, true);
        this.playFilteredNoise('bandpass', 1000, 160, 0.28, 0.22, 0, 1.1);
        break;
      case 'rush':
        for (let i = 0; i < 3; i++) {
          this.playTone('triangle', 240 + i * 35, 65, 0.08, 0.14, i * 0.065);
          this.playFilteredNoise('bandpass', 1600, 480, 0.07, 0.12, i * 0.065, 1.6);
        }
        break;
      case 'snipe_beam':
        this.playTone('sawtooth', spiritId === 'panah' ? 1560 : 1180, 220, 0.38, 0.13, 0, true);
        this.playFilteredNoise('highpass', 3600, 860, 0.32, 0.15, 0, 2.0, true);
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
      this.playTone('triangle', f, f * 1.02, 0.26, 0.11, idx * 0.045, true);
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
      this.playTone('triangle', f, f, 0.38, 0.15, i * 0.11, true, 0, true);
    });
  }

  public playGuardBlock(): void {
    if (!this.canPlay('blk', 65)) return;
    if (!this.ensureContext()) return;
    this.playTone('square', 220, 88, 0.08, 0.15);
    this.playFilteredNoise('bandpass', 1800, 620, 0.07, 0.17, 0, 2.2);
  }

  public playParryRing(): void {
    if (!this.canPlay('parry', 120)) return;
    if (!this.ensureContext()) return;
    this.playTone('sine', 1320, 1760, 0.36, 0.21, 0, true, 0, true);
    this.playTone('triangle', 2637, 2093, 0.44, 0.15, 0.01, true, 0, true);
    this.playFilteredNoise('highpass', 3800, 1400, 0.18, 0.22, 0, 2.0, true, true);
  }

  public playWallSplat(): void {
    this.playWallCrashVariant(undefined, false, false);
  }

  public playRoundBell(): void {
    if (!this.canPlay('bell', 260)) return;
    if (!this.ensureContext()) return;
    this.playTone('triangle', 659.25, 652, 0.85, 0.21, 0, true, 0, true);
    this.playTone('sine', 1318.5, 1304, 0.7, 0.13, 0, true);
    this.playTone('sine', 1975.5, 1960, 0.55, 0.075, 0, true);
  }

  public playKoImpact(): void {
    if (!this.canPlay('ko', 400)) return;
    if (!this.ensureContext()) return;
    this.playTone('sine', 190, 20, 1.05, 0.48, 0, true, 0, true, true);
    this.playFilteredNoise('lowpass', 2800, 75, 1.1, 0.4, 0, 0.7, true, true);
    this.playSpiritHornChord([98, 146.83, 196, 293.66], 1.1, 0.17, 0.08);
  }

  public playSpecialReadyStinger(spiritId?: SpiritId): void {
    if (!this.canPlay('special_stinger', 180)) return;
    if (!this.ensureContext()) return;
    this.duckBgm(0.55);
    this.playTone('sawtooth', 110, 42, 0.28, 0.21, 0, true, -10, true, true);
    this.playTone('sine', 987.77, 1480, 0.2, 0.11, 0.02, true);
    this.playFilteredNoise('bandpass', 1800, 4200, 0.16, 0.15, 0, 3.2, true);
    this.playSpiritSummonCry(spiritId, 0.85, false);
  }

  /**
   * Rapid multi-syllable formant vocal rush generating anime Roh Penjaga battle cries:
  /**
   * Dynamic Stand Rush vocal chant generator:
   * 'ora'  -> "O-RA! O-RA! ORAAA!!"
   * 'muda' -> "MU-DA! MU-DA! MUDAAA!!"
   * 'dora' -> "DO-RA! DO-RA! DORAAA!!"
   * 'ari'  -> "A-RI! A-RI! ARIII!!"
   */
  public playStandRushShout(
    chant: 'ora' | 'muda' | 'dora' | 'ari',
    spiritId?: SpiritId,
    beats = 6,
    delay = 0,
    pitchMul = 1,
  ): void {
    const key = `chant_${chant}`;
    if (!this.canPlay(key, 145)) return;
    const ctx = this.ensureContext();
    const drive = this.driveOut;
    if (!ctx || !drive) return;

    const clampedBeats = Math.max(1, Math.min(6, beats));
    if (!this.acquireVoice(delay + clampedBeats * 0.12 + 0.25, true)) return;

    const basePitch =
      chant === 'ora'
        ? spiritId === 'benteng'
          ? 155
          : spiritId === 'bayang'
            ? 245
            : 205
        : chant === 'dora'
          ? spiritId === 'benteng'
            ? 148
            : 192
          : chant === 'ari'
            ? 238
            : spiritId === 'benteng'
              ? 175
              : 255;

    const baseStart = this.safeStart(ctx, delay);

    // Master shout bus feeds the single shared saturation bus (instead of per-beat WaveShapers!)
    const shoutBus = ctx.createGain();
    shoutBus.gain.setValueAtTime(1.0, baseStart);
    shoutBus.connect(drive);
    if (this.echoSend) shoutBus.connect(this.echoSend);

    for (let i = 0; i < clampedBeats; i++) {
      const isLast = i === clampedBeats - 1;
      const stepDur = isLast ? 0.28 : 0.118;
      const start = baseStart + i * 0.115;
      const pMul = pitchMul * (1 + i * 0.045 + (isLast ? 0.12 : 0));

      const beatGain = ctx.createGain();
      beatGain.gain.setValueAtTime(0.0001, start);
      beatGain.gain.linearRampToValueAtTime(isLast ? 0.36 : 0.26, start + 0.016);
      beatGain.gain.exponentialRampToValueAtTime(0.0001, start + stepDur);
      beatGain.connect(shoutBus);

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.setValueAtTime(4.8, start);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.setValueAtTime(6.0, start);

      if (chant === 'ora') {
        f1.frequency.setValueAtTime(480, start);
        f1.frequency.exponentialRampToValueAtTime(810, start + stepDur * 0.55);
        f2.frequency.setValueAtTime(860, start);
        f2.frequency.exponentialRampToValueAtTime(1380, start + stepDur * 0.55);
      } else if (chant === 'dora') {
        f1.frequency.setValueAtTime(410, start);
        f1.frequency.exponentialRampToValueAtTime(760, start + stepDur * 0.5);
        f2.frequency.setValueAtTime(820, start);
        f2.frequency.exponentialRampToValueAtTime(1290, start + stepDur * 0.5);
      } else if (chant === 'ari') {
        f1.frequency.setValueAtTime(740, start);
        f1.frequency.exponentialRampToValueAtTime(340, start + stepDur * 0.55);
        f2.frequency.setValueAtTime(1220, start);
        f2.frequency.exponentialRampToValueAtTime(2280, start + stepDur * 0.55);
      } else {
        f1.frequency.setValueAtTime(320, start);
        f1.frequency.exponentialRampToValueAtTime(790, start + stepDur * 0.52);
        f2.frequency.setValueAtTime(790, start);
        f2.frequency.exponentialRampToValueAtTime(1320, start + stepDur * 0.52);
      }

      const f1Gain = ctx.createGain();
      f1Gain.gain.setValueAtTime(1.0, start);
      const f2Gain = ctx.createGain();
      f2Gain.gain.setValueAtTime(0.72, start);
      f1.connect(f1Gain);
      f1Gain.connect(beatGain);
      f2.connect(f2Gain);
      f2Gain.connect(beatGain);

      [-9, 9].forEach((det) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.detune.setValueAtTime(det, start);
        osc.frequency.setValueAtTime(basePitch * pMul * 0.92, start);
        osc.frequency.exponentialRampToValueAtTime(basePitch * pMul * (isLast ? 1.24 : 1.1), start + stepDur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(basePitch * pMul * 0.85, start + stepDur);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.55, start);
        osc.connect(og);
        og.connect(f1);
        og.connect(f2);
        osc.start(start);
        osc.stop(start + stepDur + 0.025);
      });

      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const nBp = ctx.createBiquadFilter();
        nBp.type = 'bandpass';
        nBp.frequency.setValueAtTime(chant === 'ora' ? 2100 : 2800, start + stepDur * 0.35);
        nBp.Q.setValueAtTime(2.5, start);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.22, start);
        n.connect(nBp);
        nBp.connect(ng);
        ng.connect(beatGain);
        n.start(start);
        n.stop(start + stepDur + 0.02);
      }

      // Accompanying punch thump
      this.playTone('triangle', 220 + i * 18, 52, 0.08, 0.19, delay + i * 0.115, false, 0, true);
    }
  }

  /** Synchronized 5-Spirit 5v5 Team Combo */
  public playTeamComboAssault(leadSpiritId?: SpiritId): void {
    if (!this.canPlay('team_combo', 350)) return;
    if (!this.ensureContext()) return;
    this.duckBgm(1.55);

    this.playTone('sine', 340, 28, 0.34, 0.44, 0, true, 0, true, true);
    this.playFilteredNoise('bandpass', 3600, 240, 0.26, 0.25, 0, 2.8, true, true);
    this.playTone('triangle', 1567.98, 2093, 0.22, 0.11, 0.02, true);

    this.playStandRushShout('ora', leadSpiritId || 'guruh', 6, 0.06, 1.0);
    this.playStandRushShout('muda', 'bara', 5, 0.46, 1.08);

    const rushNotes = [261.63, 329.63, 392.0, 493.88, 659.25];
    rushNotes.forEach((f, idx) => {
      const d = 0.26 + idx * 0.19;
      this.playTone('triangle', f, f * 1.03, 0.16, 0.13, d, true);
      this.playTone('sine', 165 + idx * 14, 42, 0.11, 0.22, d, false);
      this.playFilteredNoise('bandpass', 2400 + idx * 250, 520, 0.09, 0.2, d, 1.8, true);
    });

    this.playSpiritHornChord([130.81, 196.0, 261.63, 329.63, 523.25], 0.95, 0.18, 1.12);
  }

  public duckBgm(durationSec = 0.9): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || this._muted || this.bgmPaused) return;
    this.bgmDuckUntil = Math.max(this.bgmDuckUntil, ctx.currentTime + durationSec);
    this.bgmGain.gain.cancelScheduledValues(ctx.currentTime);
    this.bgmGain.gain.setTargetAtTime(0.11, ctx.currentTime, 0.04);

    if (this.bgmDuckTimerId) {
      window.clearTimeout(this.bgmDuckTimerId);
    }
    this.bgmDuckTimerId = window.setTimeout(() => {
      this.bgmDuckTimerId = 0;
      const c = this.ctx;
      if (!c || !this.bgmGain || this._muted || this.bgmPaused) return;
      if (c.currentTime >= this.bgmDuckUntil - 0.05) {
        this.bgmGain.gain.setTargetAtTime(0.28, c.currentTime, 0.12);
      }
    }, Math.round(durationSec * 1000) + 60);
  }

  public setBgmPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (this.ctx && this.bgmGain && !this._muted) {
      this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bgmGain.gain.setTargetAtTime(paused ? 0.0001 : 0.28, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Renders the full 64-step (~6.76s @ 142 BPM) D-Minor Anime Battle Theme into a seamless
   * AudioBuffer using OfflineAudioContext so playback runs 100% on the native OS audio thread
   * and NEVER stutters, drops notes, or glitches even during heavy FPS lag spikes!
   */
  private async ensurePreRenderedBgmBuffer(sampleRate: number): Promise<AudioBuffer | null> {
    if (this.bgmBuffer) return this.bgmBuffer;
    if (this.bgmBufferRendering) return null;

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OfflineCtx) return null;

    this.bgmBufferRendering = true;
    try {
      const stepSec = 60 / 142 / 4; // ~0.1056338s
      const loopDur = stepSec * 64;
      // Render with a tiny tail overlap wrapped back to start for a clickless seamless loop
      const offline = new OfflineCtx(1, Math.ceil(sampleRate * loopDur), sampleRate);

      const master = offline.createGain();
      master.gain.setValueAtTime(0.95, 0);
      master.connect(offline.destination);

      const noiseLen = Math.floor(sampleRate * 0.35);
      const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;

      const bassSeq = [
        73.42, 0, 73.42, 146.83, 0, 73.42, 87.31, 98.0, 110.0, 0, 110.0, 220.0, 0, 98.0, 87.31, 82.41,
        58.27, 0, 58.27, 116.54, 0, 58.27, 65.41, 73.42, 98.0, 0, 98.0, 196.0, 0, 87.31, 82.41, 73.42,
        73.42, 0, 73.42, 146.83, 0, 87.31, 98.0, 103.83, 110.0, 0, 110.0, 220.0, 130.81, 0, 110.0, 98.0,
        58.27, 0, 65.41, 0, 73.42, 0, 87.31, 98.0, 110.0, 110.0, 0, 130.81, 146.83, 0, 110.0, 82.41,
      ];
      const leadSeq = [
        587.33, 0, 0, 659.25, 698.46, 0, 587.33, 0, 523.25, 0, 587.33, 0, 440.0, 0, 0, 0,
        466.16, 0, 0, 523.25, 587.33, 0, 659.25, 0, 698.46, 0, 659.25, 0, 587.33, 0, 523.25, 0,
        587.33, 0, 698.46, 0, 783.99, 0, 830.61, 0, 880.0, 0, 0, 783.99, 698.46, 0, 587.33, 0,
        466.16, 0, 523.25, 0, 587.33, 0, 698.46, 0, 880.0, 0, 783.99, 0, 659.25, 0, 554.37, 0,
      ];
      const chordHits: Record<number, number[]> = {
        0: [293.66, 349.23, 440.0],
        6: [293.66, 349.23, 440.0],
        10: [261.63, 329.63, 440.0],
        16: [233.08, 293.66, 349.23],
        22: [233.08, 293.66, 349.23],
        26: [246.94, 293.66, 392.0],
        32: [293.66, 349.23, 440.0],
        38: [293.66, 392.0, 466.16],
        42: [261.63, 329.63, 440.0],
        48: [233.08, 293.66, 349.23],
        54: [261.63, 329.63, 392.0],
        58: [277.18, 329.63, 440.0],
      };

      for (let step = 0; step < 64; step++) {
        const time = step * stepSec;
        const barStep = step % 16;

        if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 8 || barStep === 11 || barStep === 14) {
          const ko = offline.createOscillator();
          const kg = offline.createGain();
          ko.type = 'sine';
          ko.frequency.setValueAtTime(135, time);
          ko.frequency.exponentialRampToValueAtTime(42, time + 0.09);
          kg.gain.setValueAtTime(0.45, time);
          kg.gain.exponentialRampToValueAtTime(0.001, Math.min(loopDur - 0.004, time + 0.1));
          ko.connect(kg);
          kg.connect(master);
          ko.start(time);
          ko.stop(Math.min(loopDur, time + 0.11));
        }

        if (barStep === 4 || barStep === 12 || step % 32 === 31) {
          const ns = offline.createBufferSource();
          ns.buffer = noiseBuf;
          const bp = offline.createBiquadFilter();
          bp.type = 'highpass';
          bp.frequency.setValueAtTime(1400, time);
          const ng = offline.createGain();
          ng.gain.setValueAtTime(barStep === 15 ? 0.16 : 0.27, time);
          ng.gain.exponentialRampToValueAtTime(0.001, Math.min(loopDur - 0.004, time + 0.095));
          ns.connect(bp);
          bp.connect(ng);
          ng.connect(master);
          ns.start(time);
          ns.stop(Math.min(loopDur, time + 0.1));
        }

        if (step % 2 === 1) {
          const hs = offline.createBufferSource();
          hs.buffer = noiseBuf;
          const hp = offline.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(6800, time);
          const hg = offline.createGain();
          hg.gain.setValueAtTime(0.075, time);
          hg.gain.exponentialRampToValueAtTime(0.001, Math.min(loopDur - 0.002, time + 0.04));
          hs.connect(hp);
          hp.connect(hg);
          hg.connect(master);
          hs.start(time);
          hs.stop(Math.min(loopDur, time + 0.045));
        }

        const bf = bassSeq[step];
        if (bf > 0) {
          const bo = offline.createOscillator();
          bo.type = 'sawtooth';
          bo.frequency.setValueAtTime(bf, time);
          const lp = offline.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(920, time);
          lp.frequency.exponentialRampToValueAtTime(240, Math.min(loopDur - 0.004, time + 0.14));
          const bg = offline.createGain();
          bg.gain.setValueAtTime(0.25, time);
          bg.gain.exponentialRampToValueAtTime(0.001, Math.min(loopDur - 0.004, time + 0.14));
          bo.connect(lp);
          lp.connect(bg);
          bg.connect(master);
          bo.start(time);
          bo.stop(Math.min(loopDur, time + 0.15));
        }

        const chord = chordHits[step];
        if (chord) {
          chord.forEach((freq) => {
            const co = offline.createOscillator();
            co.type = 'triangle';
            co.frequency.setValueAtTime(freq, time);
            const cg = offline.createGain();
            cg.gain.setValueAtTime(0.072, time);
            cg.gain.exponentialRampToValueAtTime(0.001, Math.min(loopDur - 0.004, time + 0.16));
            co.connect(cg);
            cg.connect(master);
            co.start(time);
            co.stop(Math.min(loopDur, time + 0.17));
          });
        }

        const lf = leadSeq[step];
        if (lf > 0) {
          const endT = Math.min(loopDur - 0.005, time + 0.24);
          const lp = offline.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1600, time);
          lp.frequency.exponentialRampToValueAtTime(3600, Math.min(endT, time + 0.05));
          lp.frequency.exponentialRampToValueAtTime(1400, endT);
          const lg = offline.createGain();
          lg.gain.setValueAtTime(0.001, time);
          lg.gain.linearRampToValueAtTime(0.135, Math.min(endT, time + 0.018));
          lg.gain.exponentialRampToValueAtTime(0.001, endT);
          lp.connect(lg);
          lg.connect(master);

          [-6, 6].forEach((det) => {
            const lo = offline.createOscillator();
            lo.type = 'sawtooth';
            lo.frequency.setValueAtTime(lf, time);
            lo.detune.setValueAtTime(det, time);
            lo.connect(lp);
            lo.start(time);
            lo.stop(Math.min(loopDur, endT + 0.01));
          });
        }
      }

      const rendered = await offline.startRendering();
      this.bgmBuffer = rendered;
      return rendered;
    } catch {
      return null;
    } finally {
      this.bgmBufferRendering = false;
    }
  }

  /**
   * Starts the Epic D-Minor Battle BGM on a lag-proof looped native AudioBufferSourceNode,
   * automatically falling back to a hardened 450ms-lookahead scheduler during buffer bake.
   */
  public startBattleBgm(): void {
    if (typeof window === 'undefined') return;
    if (this.bgmRunning) return;
    this.bgmRunning = true;
    this.bgmPaused = false;
    this.bgmStep = 0;

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain) return;

    // 1. If pre-rendered AudioBuffer is ready, play it natively on the OS audio thread (zero lag glitch!)
    if (this.bgmBuffer) {
      this.launchBufferedBgmLoop(ctx);
      return;
    }

    // 2. Begin asynchronous OfflineAudioContext render & seamlessly hand off once baked
    this.ensurePreRenderedBgmBuffer(ctx.sampleRate).then((buf) => {
      if (!buf || !this.bgmRunning || !this.ctx || !this.bgmGain) return;
      if (this.bgmTimerId) {
        window.clearInterval(this.bgmTimerId);
        this.bgmTimerId = 0;
      }
      if (!this.bgmLoopSource) {
        this.launchBufferedBgmLoop(this.ctx);
      }
    });

    // 3. Hardened generous-lookahead fallback during the brief ~20ms initial render
    const stepSec = 60 / 142 / 4;
    this.bgmNextNoteTime = ctx.currentTime + 0.05;
    const bassSeq = [
      73.42, 0, 73.42, 146.83, 0, 73.42, 87.31, 98.0, 110.0, 0, 110.0, 220.0, 0, 98.0, 87.31, 82.41,
      58.27, 0, 58.27, 116.54, 0, 58.27, 65.41, 73.42, 98.0, 0, 98.0, 196.0, 0, 87.31, 82.41, 73.42,
      73.42, 0, 73.42, 146.83, 0, 87.31, 98.0, 103.83, 110.0, 0, 110.0, 220.0, 130.81, 0, 110.0, 98.0,
      58.27, 0, 65.41, 0, 73.42, 0, 87.31, 98.0, 110.0, 110.0, 0, 130.81, 146.83, 0, 110.0, 82.41,
    ];
    const leadSeq = [
      587.33, 0, 0, 659.25, 698.46, 0, 587.33, 0, 523.25, 0, 587.33, 0, 440.0, 0, 0, 0,
      466.16, 0, 0, 523.25, 587.33, 0, 659.25, 0, 698.46, 0, 659.25, 0, 587.33, 0, 523.25, 0,
      587.33, 0, 698.46, 0, 783.99, 0, 830.61, 0, 880.0, 0, 0, 783.99, 698.46, 0, 587.33, 0,
      466.16, 0, 523.25, 0, 587.33, 0, 698.46, 0, 880.0, 0, 783.99, 0, 659.25, 0, 554.37, 0,
    ];

    const scheduleStep = (step: number, time: number) => {
      const c = this.ctx;
      const bgm = this.bgmGain;
      if (!c || !bgm) return;
      const barStep = step % 16;

      if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
        const ko = c.createOscillator();
        const kg = c.createGain();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(135, time);
        ko.frequency.exponentialRampToValueAtTime(42, time + 0.09);
        kg.gain.setValueAtTime(0.42, time);
        kg.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
        ko.connect(kg);
        kg.connect(bgm);
        ko.start(time);
        ko.stop(time + 0.12);
      }

      const bf = bassSeq[step % bassSeq.length];
      if (bf > 0) {
        const bo = c.createOscillator();
        bo.type = 'sawtooth';
        bo.frequency.setValueAtTime(bf, time);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(860, time);
        const bg = c.createGain();
        bg.gain.setValueAtTime(0.24, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        bo.connect(lp);
        lp.connect(bg);
        bg.connect(bgm);
        bo.start(time);
        bo.stop(time + 0.16);
      }

      const lf = leadSeq[step % leadSeq.length];
      if (lf > 0) {
        const lo = c.createOscillator();
        lo.type = 'sawtooth';
        lo.frequency.setValueAtTime(lf, time);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2200, time);
        const lg = c.createGain();
        lg.gain.setValueAtTime(0.14, time);
        lg.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
        lo.connect(lp);
        lp.connect(lg);
        lg.connect(bgm);
        lo.start(time);
        lo.stop(time + 0.26);
      }
    };

    window.clearInterval(this.bgmTimerId);
    this.bgmTimerId = window.setInterval(() => {
      if (!this.bgmRunning || this._muted || this.bgmPaused || this.bgmLoopSource) return;
      const c = this.ctx;
      if (!c) return;
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
        return;
      }
      // NEVER schedule in the past — advance cleanly past main-thread lag spikes!
      if (this.bgmNextNoteTime < c.currentTime + 0.03) {
        const missedSteps = Math.floor((c.currentTime + 0.04 - this.bgmNextNoteTime) / stepSec);
        this.bgmStep = (this.bgmStep + Math.max(0, missedSteps)) % 64;
        this.bgmNextNoteTime = c.currentTime + 0.045;
      }
      while (this.bgmNextNoteTime < c.currentTime + 0.42) {
        scheduleStep(this.bgmStep, this.bgmNextNoteTime);
        this.bgmNextNoteTime += stepSec;
        this.bgmStep = (this.bgmStep + 1) % 64;
      }
    }, 75);
  }

  private launchBufferedBgmLoop(ctx: AudioContext): void {
    if (!this.bgmBuffer || !this.bgmGain) return;
    if (this.bgmLoopSource) {
      try {
        this.bgmLoopSource.stop();
        this.bgmLoopSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.bgmLoopSource = null;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.bgmBuffer;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = this.bgmBuffer.duration;
    src.connect(this.bgmGain);
    src.start(ctx.currentTime + 0.02);
    this.bgmLoopSource = src;
  }

  public stopBattleBgm(): void {
    this.bgmRunning = false;
    this.bgmPaused = false;
    if (this.bgmTimerId) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = 0;
    }
    if (this.bgmDuckTimerId) {
      window.clearTimeout(this.bgmDuckTimerId);
      this.bgmDuckTimerId = 0;
    }
    if (this.bgmLoopSource) {
      try {
        this.bgmLoopSource.stop();
        this.bgmLoopSource.disconnect();
      } catch {
        // Ignore stop errors
      }
      this.bgmLoopSource = null;
    }
  }
}

export const soundSynth = new SoundSynth();
