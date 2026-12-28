import { SkillKind, SpiritId } from '../types/game.ts';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;
  private lastPlayed = new Map<string, number>();
  private _muted = false;
  private bgmRunning = false;
  private bgmPaused = false;
  private bgmTimerId = 0;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private bgmDuckUntil = 0;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.ctx && this.bgmGain) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(val ? 0.0001 : 0.28, t, 0.04);
    }
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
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
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        compressor.knee.setValueAtTime(16, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this._muted ? 0.0001 : 0.85, this.ctx.currentTime);
        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(this._muted ? 0.0001 : 0.28, this.ctx.currentTime);
        this.bgmGain.connect(compressor);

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

        // Pre-compute soft-clipping WaveShaper curve so Ultimate impacts hit hard even on phone speakers
        const curveSamples = 512;
        const curveBuf = new ArrayBuffer(curveSamples * 4);
        this.saturationCurve = new Float32Array(curveBuf);
        const drive = 3.2;
        for (let i = 0; i < curveSamples; i++) {
          const x = (i * 2) / curveSamples - 1;
          this.saturationCurve[i] = Math.tanh(x * drive) / Math.tanh(drive);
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

  /**
   * 3-formant vocal synthesizer generating an anime-style Guardian Spirit war-cry
   * ("Jeritan Seruan Roh") using dual-detuned glottal oscillators, vibrato LFO,
   * sub-harmonic growl, breathy grit noise, and vowel-shifting bandpass formants.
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
    },
  ): void {
    const ctx = this.ctx;
    const out = this.out;
    if (!ctx || !out) return;

    const { duration, volume, delay = 0, pitchMul = 1, isUltimate = false, useEcho = true } = opts;
    const now = ctx.currentTime + delay;

    // Distinct vocal pitch & vowel formant signatures (F1, F2, F3 start -> peak -> end) per Spirit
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
        // Fierce electric high-tenor shout ("ORA!/GURUH!")
        pStart: 215,
        pPeak: 310,
        pEnd: 175,
        f1: [520, 880, 620],
        f2: [1150, 2150, 1420],
        f3: [2650, 3250, 2400],
        vibratoHz: 11.5,
        vibratoDepth: 14,
        grit: 0.24,
        subGrowl: false,
      },
      bayang: {
        // Chilling spectral wraith shriek descending in pitch
        pStart: 365,
        pPeak: 440,
        pEnd: 148,
        f1: [420, 740, 360],
        f2: [1850, 2650, 1120],
        f3: [3100, 3600, 2250],
        vibratoHz: 15,
        vibratoDepth: 22,
        grit: 0.34,
        subGrowl: false,
      },
      bara: {
        // Blazing crimson warrior roar with heavy chest growl
        pStart: 138,
        pPeak: 220,
        pEnd: 118,
        f1: [640, 960, 540],
        f2: [1080, 1580, 920],
        f3: [2350, 2850, 2050],
        vibratoHz: 8.5,
        vibratoDepth: 11,
        grit: 0.32,
        subGrowl: true,
      },
      benteng: {
        // Colossal subterranean titan bellow
        pStart: 88,
        pPeak: 132,
        pEnd: 74,
        f1: [340, 580, 290],
        f2: [720, 1080, 640],
        f3: [1950, 2350, 1700],
        vibratoHz: 6.2,
        vibratoDepth: 9,
        grit: 0.28,
        subGrowl: true,
      },
      panah: {
        // Piercing celestial astral battle call
        pStart: 310,
        pPeak: 495,
        pEnd: 330,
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
    const tPeak = now + duration * 0.26;
    const tEnd = now + duration;

    // Master vocal bus with soft saturation for raw heroic screaming power
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(volume, now + Math.min(0.045, duration * 0.14));
    bus.gain.setValueAtTime(volume * 0.92, now + duration * 0.52);
    bus.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    if (this.saturationCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.saturationCurve;
      shaper.oversample = '2x';
      bus.connect(shaper);
      shaper.connect(out);
      if (useEcho && this.echoSend) shaper.connect(this.echoSend);
    } else {
      bus.connect(out);
      if (useEcho && this.echoSend) bus.connect(this.echoSend);
    }

    // Mix bus into 3 parallel vowel-shaping bandpass formant filters
    const sourceMix = ctx.createGain();
    sourceMix.gain.setValueAtTime(1.0, now);

    const formants: Array<{ values: [number, number, number]; q: number; gain: number }> = [
      { values: p.f1, q: 4.5, gain: 0.95 },
      { values: p.f2, q: 6.2, gain: 0.72 },
      { values: p.f3, q: 7.5, gain: 0.36 },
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

    // Vibrato LFO modulating glottal vocal chords for natural human/spirit scream tremor
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(p.vibratoHz, now);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, now);
    vibGain.gain.linearRampToValueAtTime(p.vibratoDepth * pScale, now + duration * 0.28);
    vibOsc.connect(vibGain);

    // Dual detuned sawtooth glottal source + optional octave sub-growl
    const oscDefs: Array<{ type: OscillatorType; mul: number; detune: number; vol: number }> = [
      { type: 'sawtooth', mul: 1, detune: -11, vol: 0.42 },
      { type: 'sawtooth', mul: 1, detune: 11, vol: 0.42 },
      { type: 'square', mul: isUltimate ? 2 : 1.5, detune: 5, vol: isUltimate ? 0.14 : 0.08 },
    ];
    if (p.subGrowl || isUltimate) {
      oscDefs.push({ type: 'sawtooth', mul: 0.5, detune: -6, vol: 0.3 });
    }

    oscDefs.forEach((d) => {
      const osc = ctx.createOscillator();
      osc.type = d.type;
      osc.detune.setValueAtTime(d.detune, now);
      osc.frequency.setValueAtTime(Math.max(30, p.pStart * pScale * d.mul), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, p.pPeak * pScale * d.mul), tPeak);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, p.pEnd * pScale * d.mul), tEnd);
      vibGain.connect(osc.frequency);

      const og = ctx.createGain();
      og.gain.setValueAtTime(d.vol, now);
      osc.connect(og);
      og.connect(sourceMix);
      osc.start(now);
      osc.stop(tEnd + 0.04);
    });

    // Breathy scream rasp / aspirate roar exciter fed through the formants
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(p.grit * (isUltimate ? 1.3 : 1.0), now);
      noise.connect(ng);
      ng.connect(sourceMix);
      noise.start(now);
      noise.stop(tEnd + 0.04);
    }

    vibOsc.start(now);
    vibOsc.stop(tEnd + 0.04);
  }

  /**
   * Public Spirit Summon War-Cry ("Jeritan Seruan Roh") callable for both the local
   * player and nearby ally/enemy Spirit summons inside 5v5 battles.
   */
  public playSpiritSummonCry(spiritId?: SpiritId, intensity = 1, isEnemy = false): void {
    const key = isEnemy ? 'enemy_cry' : 'local_cry';
    if (!this.canPlay(key, isEnemy ? 420 : 140)) return;
    if (!this.ensureContext()) return;

    const vol = Math.max(0.05, Math.min(0.42, 0.28 * intensity));
    this.playSpiritWarCry(spiritId, {
      duration: isEnemy ? 0.42 : 0.56,
      volume: vol,
      pitchMul: isEnemy ? 0.88 : 1.0,
      isUltimate: false,
      useEcho: true,
    });
    if (!isEnemy && intensity >= 0.7) {
      // Secondary spectral echo whisper harmonic behind the main cry
      this.playSpiritWarCry(spiritId, {
        duration: 0.44,
        volume: vol * 0.42,
        delay: 0.09,
        pitchMul: 1.5,
        isUltimate: false,
        useEcho: true,
      });
    }
  }

  /**
   * Physical chest-thumping Ultimate Battle Impact ("Impak Ultimate Pertempuran"):
   * vacuum implosion -> saturated sub-bass shockwave slam -> bone-snap transient ->
   * spirit-specific elemental aftershock -> optional hit-confirm metallic sting.
   */
  public playUltimateImpact(spiritId?: SpiritId, hitCount = 0, intensity = 1): void {
    if (!this.canPlay('ult_impact', 160)) return;
    const ctx = this.ctx || this.ensureContext();
    const out = this.out;
    if (!ctx || !out) return;

    const now = ctx.currentTime;
    const scale = Math.max(0.25, Math.min(1.15, intensity));

    // Stage 1: Brief vacuum air-suck implosion right before slam
    this.playFilteredNoise('bandpass', 2400, 260, 0.075, 0.22 * scale, 0, 2.4, false);
    this.playTone('sine', 420, 62, 0.08, 0.2 * scale, 0, false);

    // Stage 2: Soft-clipped sub-bass shockwave slam (hits hard on phone speakers)
    const slamOsc = ctx.createOscillator();
    slamOsc.type = 'triangle';
    slamOsc.frequency.setValueAtTime(185, now + 0.045);
    slamOsc.frequency.exponentialRampToValueAtTime(24, now + 0.68);
    const slamGain = ctx.createGain();
    slamGain.gain.setValueAtTime(0.0001, now + 0.045);
    slamGain.gain.linearRampToValueAtTime(0.56 * scale, now + 0.058);
    slamGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    slamOsc.connect(slamGain);
    if (this.saturationCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.saturationCurve;
      shaper.oversample = '2x';
      slamGain.connect(shaper);
      shaper.connect(out);
      if (this.echoSend) shaper.connect(this.echoSend);
    } else {
      slamGain.connect(out);
      if (this.echoSend) slamGain.connect(this.echoSend);
    }
    slamOsc.start(now + 0.045);
    slamOsc.stop(now + 0.76);

    // Stage 2b: Bone-crack high transient + crushing mid-boom
    this.playTone('square', 820, 44, 0.11, 0.12 * scale, 0.045, true);
    this.playFilteredNoise('highpass', 3600, 680, 0.16, 0.3 * scale, 0.045, 1.3, true);
    this.playFilteredNoise('lowpass', 2600, 90, 0.74, 0.38 * scale, 0.05, 0.85, true);

    // Stage 3: Elemental aftermath unique to the Spirit's Ultimate
    switch (spiritId) {
      case 'guruh':
        // Double thunderbolt crackle echoes
        this.playFilteredNoise('highpass', 4800, 1100, 0.22, 0.24 * scale, 0.11, 1.8, true);
        this.playFilteredNoise('highpass', 3800, 820, 0.26, 0.18 * scale, 0.25, 1.5, true);
        this.playTone('sawtooth', 1240, 180, 0.22, 0.09 * scale, 0.09, true);
        break;
      case 'bayang':
        // Razor phantom slash cascade
        for (let i = 0; i < 3; i++) {
          this.playFilteredNoise('bandpass', 4400 - i * 480, 520, 0.16, 0.2 * scale, 0.08 + i * 0.075, 3.8, true);
        }
        this.playTone('sawtooth', 420, 95, 0.42, 0.11 * scale, 0.09, true, -18);
        break;
      case 'bara':
        // Volcanic eruption secondary magma roar
        this.playFilteredNoise('lowpass', 1750, 110, 0.82, 0.34 * scale, 0.09, 0.9, true);
        this.playTone('sine', 120, 32, 0.56, 0.32 * scale, 0.16, true);
        break;
      case 'benteng':
        // Double tectonic earthquake stomp + temple gong ring
        this.playTone('sine', 135, 26, 0.62, 0.42 * scale, 0.19, true);
        this.playTone('triangle', 261.63, 255, 0.9, 0.13 * scale, 0.08, true);
        this.playTone('sine', 392, 384, 0.78, 0.08 * scale, 0.12, true);
        break;
      case 'panah':
        // Celestial astral shattering bell cascade
        [1046.5, 1318.5, 1567.98, 2093].forEach((f, idx) => {
          this.playTone('sine', f, f * 1.01, 0.44, 0.11 * scale, 0.07 + idx * 0.055, true);
        });
        break;
      default:
        this.playFilteredNoise('bandpass', 1800, 320, 0.48, 0.24 * scale, 0.08, 1.3, true);
    }

    // Stage 4: Extra sharp impact confirm chime when the Ultimate hits enemy heroes!
    if (hitCount > 0) {
      const rings = Math.min(3, hitCount);
      for (let i = 0; i < rings; i++) {
        this.playTone('triangle', 980 + i * 240, 1480 + i * 220, 0.18, 0.12 * scale, 0.055 + i * 0.04, true);
      }
    }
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

  /** Thrilling multi-layered Guardian Spirit manifestation audio + vocal war-cry */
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

    // 3. Ferocious formant-synthesized Guardian Spirit war-cry ("Jeritan Seruan Roh")
    this.playSpiritWarCry(spiritId, {
      duration: 0.52,
      volume: slot === 2 ? 0.28 : 0.23,
      delay: 0.03,
      pitchMul: slot === 2 ? 1.05 : 0.98,
      isUltimate: false,
      useEcho: true,
    });

    // 4. Spirit-specific signature timbre & horn chord
    switch (spiritId) {
      case 'guruh':
        this.playFilteredNoise('highpass', 2800, 720, 0.24, 0.24, 0.03, 1.1, true);
        this.playFilteredNoise('highpass', 4200, 1200, 0.14, 0.18, 0.11, 1.4, true);
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.12, 0.04);
        break;
      case 'bayang':
        this.playFilteredNoise('bandpass', 4600, 620, 0.24, 0.22, 0.01, 3.6, true);
        this.playFilteredNoise('bandpass', 3200, 900, 0.18, 0.16, 0.09, 3.0, true);
        this.playSpiritHornChord([146.83, 207.65, 293.66], 0.46, 0.12, 0.05);
        break;
      case 'bara':
        this.playFilteredNoise('lowpass', 1400, 200, 0.46, 0.28, 0.02, 1.1, true);
        this.playSpiritHornChord([146.83, 220.0, 293.66], 0.48, 0.13, 0.04);
        this.playTone('sine', 587.33, 880, 0.32, 0.08, 0.07, true);
        break;
      case 'benteng':
        this.playTone('sine', 150, 30, 0.5, 0.38, 0.02, true);
        this.playFilteredNoise('lowpass', 620, 95, 0.38, 0.28, 0.03, 0.9, true);
        this.playSpiritHornChord([98.0, 146.83, 196.0], 0.55, 0.14, 0.04);
        this.playTone('triangle', 293.66, 286, 0.65, 0.09, 0.06, true);
        break;
      case 'panah':
        this.playTone('triangle', 740, 1480, 0.22, 0.12, 0.02, true);
        this.playTone('sine', 1318.5, 1975.5, 0.34, 0.09, 0.05, true);
        this.playFilteredNoise('highpass', 3600, 1100, 0.16, 0.14, 0.03, 2.2, true);
        this.playSpiritHornChord([164.81, 246.94, 329.63], 0.44, 0.11, 0.04);
        break;
      default:
        this.playSpiritHornChord([130.81, 196.0, 261.63], 0.42, 0.12, 0.04);
    }
  }

  /** Cataclysmic 5-phase Ultimate Skill war-cry, awakening & detonation audio */
  public playUltimateBlast(spiritId?: SpiritId): void {
    if (!this.canPlay('ult', 240)) return;
    if (!this.ensureContext()) return;

    // Phase 1: Heart-pounding rising charge & anticipation whine (0 -> 0.22s)
    this.playTone('sine', 140, 920, 0.22, 0.16, 0, true);
    this.playTone('sawtooth', 92, 480, 0.2, 0.07, 0, false, -8);
    this.playFilteredNoise('bandpass', 480, 5200, 0.22, 0.22, 0, 3.0, true);
    this.playTone('sine', 1760, 2637, 0.09, 0.11, 0.16, true);

    // Phase 2: Ferocious Ultimate Spirit War-Cry ("JERITAN SERUAN ROH ULTIMATE")
    this.playSpiritWarCry(spiritId, {
      duration: 0.78,
      volume: 0.36,
      delay: 0.04,
      pitchMul: 1.0,
      isUltimate: true,
      useEcho: true,
    });
    // Spectral twin harmony roar soaring a fifth above
    this.playSpiritWarCry(spiritId, {
      duration: 0.62,
      volume: 0.17,
      delay: 0.13,
      pitchMul: 1.498,
      isUltimate: true,
      useEcho: true,
    });

    // Phase 3: Time-freeze bass shatter crack (0.21s)
    this.playTone('square', 980, 52, 0.14, 0.12, 0.21, true);
    this.playFilteredNoise('highpass', 4400, 900, 0.18, 0.26, 0.21, 1.3, true);

    // Phase 4: Massive stacked sub-bass detonation & thunderous roar (0.22 -> 1.05s)
    this.playTone('sine', 190, 24, 0.82, 0.44, 0.22, true);
    this.playTone('triangle', 120, 22, 0.72, 0.3, 0.23, true);
    this.playFilteredNoise('lowpass', 3200, 95, 0.92, 0.38, 0.22, 0.75, true);
    this.playFilteredNoise('bandpass', 1800, 380, 0.56, 0.24, 0.24, 1.4, true);

    // Phase 5: Epic full-bodied Guardian Spirit brass/choir chord + astral bell shimmer
    const chords: Record<SpiritId, number[]> = {
      guruh: [130.81, 196.0, 261.63, 392.0, 523.25],
      bayang: [116.54, 174.61, 233.08, 311.13, 466.16],
      bara: [146.83, 220.0, 293.66, 440.0, 587.33],
      benteng: [98.0, 146.83, 196.0, 293.66, 392.0],
      panah: [164.81, 246.94, 329.63, 493.88, 659.25],
    };
    const notes = (spiritId && chords[spiritId]) || chords.guruh;
    this.playSpiritHornChord(notes.slice(0, 4), 0.92, 0.16, 0.24);
    this.playTone('sine', notes[4], notes[4] * 1.01, 0.98, 0.11, 0.27, true);
    this.playTone('triangle', notes[3] * 2, notes[3] * 2, 0.74, 0.06, 0.32, true);
  }

  /**
   * Colossal layered explosion effect for Guardian Spirit Ultimate (Rage Art):
   * vacuum implosion -> saturated tectonic sub-bass cannon -> triple shockwave noise blast ->
   * shrapnel crackle & resonant rumble aftershocks.
   */
  public playUltimateExplosion(spiritId?: SpiritId, intensity = 1): void {
    if (!this.canPlay('ult_explosion', 200)) return;
    const ctx = this.ensureContext();
    const out = this.out;
    if (!ctx || !out) return;

    this.duckBgm(1.5);
    const now = ctx.currentTime;
    const scale = Math.max(0.45, Math.min(1.25, intensity));

    // 1. Brief vacuum suck-in before detonation
    this.playFilteredNoise('bandpass', 3000, 180, 0.085, 0.25 * scale, 0, 2.8, false);
    this.playTone('sine', 520, 48, 0.09, 0.24 * scale, 0, false);

    // 2. Primary tectonic sub-bass detonation cannon (soft-clipped for massive punch)
    const boomOsc = ctx.createOscillator();
    boomOsc.type = 'triangle';
    boomOsc.frequency.setValueAtTime(220, now + 0.05);
    boomOsc.frequency.exponentialRampToValueAtTime(19, now + 0.95);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, now + 0.05);
    boomGain.gain.linearRampToValueAtTime(0.68 * scale, now + 0.062);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.02);
    boomOsc.connect(boomGain);
    if (this.saturationCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.saturationCurve;
      shaper.oversample = '2x';
      boomGain.connect(shaper);
      shaper.connect(out);
      if (this.echoSend) shaper.connect(this.echoSend);
    } else {
      boomGain.connect(out);
      if (this.echoSend) boomGain.connect(this.echoSend);
    }
    boomOsc.start(now + 0.05);
    boomOsc.stop(now + 1.06);

    // 3. Staggered explosive fireball / shockwave roar layers
    this.playFilteredNoise('highpass', 5200, 820, 0.22, 0.36 * scale, 0.05, 1.2, true);
    this.playFilteredNoise('bandpass', 2400, 220, 0.68, 0.42 * scale, 0.055, 0.85, true);
    this.playFilteredNoise('lowpass', 3600, 68, 1.18, 0.48 * scale, 0.06, 0.68, true);

    // 4. Secondary detonation shockwave echoes (creates cinematic stadium boom)
    this.playTone('sine', 140, 22, 0.72, 0.42 * scale, 0.17, true);
    this.playFilteredNoise('lowpass', 2200, 85, 0.88, 0.34 * scale, 0.18, 0.8, true);
    this.playTone('sine', 110, 20, 0.8, 0.28 * scale, 0.34, true);
    this.playFilteredNoise('bandpass', 1500, 120, 0.74, 0.2 * scale, 0.35, 1.1, true);

    // 5. High-voltage plasma crack / spirit elemental shrapnel tail
    this.playTone('square', 1120, 38, 0.13, 0.14 * scale, 0.05, true);
    if (spiritId === 'guruh') {
      this.playFilteredNoise('highpass', 5600, 1200, 0.3, 0.28 * scale, 0.1, 2.0, true);
      this.playFilteredNoise('highpass', 4200, 900, 0.35, 0.2 * scale, 0.28, 1.6, true);
    } else if (spiritId === 'bara') {
      this.playFilteredNoise('lowpass', 1900, 72, 1.25, 0.44 * scale, 0.12, 0.75, true);
    } else if (spiritId === 'bayang') {
      this.playFilteredNoise('bandpass', 4800, 420, 0.26, 0.26 * scale, 0.12, 4.0, true);
      this.playTone('sawtooth', 360, 64, 0.56, 0.14 * scale, 0.1, true, -24);
    } else if (spiritId === 'benteng') {
      this.playTone('triangle', 196, 190, 1.15, 0.18 * scale, 0.08, true);
      this.playTone('sine', 293.66, 286, 1.0, 0.12 * scale, 0.11, true);
    } else if (spiritId === 'panah') {
      [1174.66, 1567.98, 2093, 2637.02].forEach((f, idx) => {
        this.playTone('sine', f, f * 1.015, 0.55, 0.1 * scale, 0.07 + idx * 0.055, true);
      });
    }
  }

  /** Distinct detonation sound for skill visual effect events */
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

  public playGuardBlock(): void {
    if (!this.canPlay('blk', 65)) return;
    if (!this.ensureContext()) return;
    this.playTone('square', 220, 88, 0.08, 0.16);
    this.playFilteredNoise('bandpass', 1800, 620, 0.07, 0.18, 0, 2.2);
  }

  public playParryRing(): void {
    if (!this.canPlay('parry', 120)) return;
    if (!this.ensureContext()) return;
    this.playTone('sine', 1320, 1760, 0.36, 0.22, 0, true);
    this.playTone('triangle', 2637, 2093, 0.44, 0.16, 0.01, true);
    this.playFilteredNoise('highpass', 3800, 1400, 0.18, 0.24, 0, 2.0, true);
  }

  public playWallSplat(): void {
    if (!this.canPlay('wall', 120)) return;
    if (!this.ensureContext()) return;
    this.playTone('sine', 140, 28, 0.38, 0.42, 0, true);
    this.playFilteredNoise('lowpass', 1100, 120, 0.34, 0.36, 0, 0.9, true);
  }

  public playRoundBell(): void {
    if (!this.canPlay('bell', 260)) return;
    if (!this.ensureContext()) return;
    this.playTone('triangle', 659.25, 652, 0.85, 0.22, 0, true);
    this.playTone('sine', 1318.5, 1304, 0.7, 0.14, 0, true);
    this.playTone('sine', 1975.5, 1960, 0.55, 0.08, 0, true);
  }

  public playKoImpact(): void {
    if (!this.canPlay('ko', 400)) return;
    if (!this.ensureContext()) return;
    this.playTone('sine', 190, 20, 1.05, 0.52, 0, true);
    this.playFilteredNoise('lowpass', 2800, 75, 1.1, 0.44, 0, 0.7, true);
    this.playSpiritHornChord([98, 146.83, 196, 293.66], 1.1, 0.18, 0.08);
  }

  /** JoJo/Manga special-ready ominous menacing drop + crisp ink flash chime */
  public playSpecialReadyStinger(spiritId?: SpiritId): void {
    if (!this.canPlay('special_stinger', 180)) return;
    if (!this.ensureContext()) return;
    this.duckBgm(0.55);
    this.playTone('sawtooth', 110, 42, 0.28, 0.22, 0, true, -10);
    this.playTone('sine', 987.77, 1480, 0.2, 0.11, 0.02, true);
    this.playFilteredNoise('bandpass', 1800, 4200, 0.16, 0.16, 0, 3.2, true);
    this.playSpiritSummonCry(spiritId, 0.85, false);
  }

  /**
   * Rapid multi-syllable formant vocal rush generating authentic anime Stand battle cries:
   * 'ora' -> "O-RA! O-RA! O-RA! ORAAA!!"
   * 'muda' -> "MU-DA! MU-DA! MU-DA! MUDAAA!!"
   */
  public playStandRushShout(
    chant: 'ora' | 'muda',
    spiritId?: SpiritId,
    beats = 6,
    delay = 0,
    pitchMul = 1,
  ): void {
    const key = `chant_${chant}`;
    if (!this.canPlay(key, 150)) return;
    const ctx = this.ensureContext();
    const out = this.out;
    if (!ctx || !out) return;

    const basePitch =
      chant === 'ora'
        ? spiritId === 'benteng'
          ? 155
          : spiritId === 'bayang'
            ? 245
            : 205
        : spiritId === 'benteng'
          ? 175
          : 255;

    for (let i = 0; i < beats; i++) {
      const isLast = i === beats - 1;
      const stepDur = isLast ? 0.28 : 0.118;
      const start = ctx.currentTime + delay + i * 0.115;
      const pMul = pitchMul * (1 + i * 0.045 + (isLast ? 0.12 : 0));

      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, start);
      bus.gain.linearRampToValueAtTime(isLast ? 0.42 : 0.3, start + 0.016);
      bus.gain.exponentialRampToValueAtTime(0.0001, start + stepDur);

      if (this.saturationCurve) {
        const shaper = ctx.createWaveShaper();
        shaper.curve = this.saturationCurve;
        shaper.oversample = '2x';
        bus.connect(shaper);
        shaper.connect(out);
        if (this.echoSend) shaper.connect(this.echoSend);
      } else {
        bus.connect(out);
        if (this.echoSend) bus.connect(this.echoSend);
      }

      // Formant 1 & 2 morph smoothly between syllable 1 ("O" / "MU") -> syllable 2 ("RA" / "DA")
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
      } else {
        f1.frequency.setValueAtTime(320, start);
        f1.frequency.exponentialRampToValueAtTime(790, start + stepDur * 0.52);
        f2.frequency.setValueAtTime(790, start);
        f2.frequency.exponentialRampToValueAtTime(1320, start + stepDur * 0.52);
      }

      const f1Gain = ctx.createGain();
      f1Gain.gain.setValueAtTime(1.0, start);
      const f2Gain = ctx.createGain();
      f2Gain.gain.setValueAtTime(0.75, start);
      f1.connect(f1Gain);
      f1Gain.connect(bus);
      f2.connect(f2Gain);
      f2Gain.connect(bus);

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
        osc.stop(start + stepDur + 0.03);
      });

      // Consonant snap burst ('R' roll / 'D' plosive) mid-syllable
      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const nBp = ctx.createBiquadFilter();
        nBp.type = 'bandpass';
        nBp.frequency.setValueAtTime(chant === 'ora' ? 2100 : 2800, start + stepDur * 0.35);
        nBp.Q.setValueAtTime(2.5, start);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.24, start);
        n.connect(nBp);
        nBp.connect(ng);
        ng.connect(bus);
        n.start(start);
        n.stop(start + stepDur + 0.02);
      }

      // Accompanying punch thump on every shout beat
      this.playTone('triangle', 220 + i * 18, 52, 0.08, 0.22, delay + i * 0.115, false);
    }
  }

  /** Synchronized 5-Spirit 5v5 Team Combo ("ORA ORA vs MUDA MUDA · Serangan Koordinasi 5 Roh") */
  public playTeamComboAssault(leadSpiritId?: SpiritId): void {
    if (!this.canPlay('team_combo', 350)) return;
    if (!this.ensureContext()) return;
    this.duckBgm(1.55);

    // 1. JoJo time-stop bass drop & sharp metallic ring
    this.playTone('sine', 340, 28, 0.34, 0.48, 0, true);
    this.playFilteredNoise('bandpass', 3600, 240, 0.26, 0.28, 0, 2.8, true);
    this.playTone('triangle', 1567.98, 2093, 0.22, 0.12, 0.02, true);

    // 2. Heroic "ORA ORA ORA!" leading Stand Rush + Counter "MUDA MUDA MUDA!" clash in 5v5!
    this.playStandRushShout('ora', leadSpiritId || 'guruh', 6, 0.06, 1.0);
    this.playStandRushShout('muda', 'bara', 5, 0.46, 1.08);

    // 3. Five ascending synced Stand Rush stabs matching the 5 Spirits striking in rhythm
    const rushNotes = [261.63, 329.63, 392.0, 493.88, 659.25];
    rushNotes.forEach((f, idx) => {
      const d = 0.26 + idx * 0.19;
      this.playTone('triangle', f, f * 1.03, 0.16, 0.14, d, true);
      this.playTone('sine', 165 + idx * 14, 42, 0.11, 0.26, d, false);
      this.playFilteredNoise('bandpass', 2400 + idx * 250, 520, 0.09, 0.22, d, 1.8, true);
    });

    // 4. Grand combined 5-Spirit brass fanfare at finisher impact
    this.playSpiritHornChord([130.81, 196.0, 261.63, 329.63, 523.25], 0.95, 0.19, 1.12);
  }

  public duckBgm(durationSec = 0.9): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || this._muted) return;
    this.bgmDuckUntil = Math.max(this.bgmDuckUntil, ctx.currentTime + durationSec);
    this.bgmGain.gain.setTargetAtTime(0.09, ctx.currentTime, 0.04);
  }

  public setBgmPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (this.ctx && this.bgmGain && !this._muted) {
      this.bgmGain.gain.setTargetAtTime(paused ? 0.0001 : 0.28, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Epic Procedural JoJo's Bizarre Adventure Style Battle BGM (~142 BPM D-Minor Jazz-Rock / Brass):
   * Driving kick/snare/hi-hat beat + syncopated slap bassline + staccato electric piano +
   * soaring heroic brass lead ostinato. Runs smoothly without external MP3 dependencies.
   */
  public startBattleBgm(): void {
    if (typeof window === 'undefined') return;
    if (this.bgmRunning) return;
    this.bgmRunning = true;
    this.bgmPaused = false;
    this.bgmStep = 0;

    const ctx = this.ensureContext();
    if (ctx) {
      this.bgmNextNoteTime = ctx.currentTime + 0.05;
    }

    const stepSec = 60 / 142 / 4; // 16th note at 142 BPM (~0.1056s)
    // 64-step (4 bars) D-minor heroic anime theme
    // Bass pattern (Hz, 0 = rest)
    const bassSeq = [
      73.42, 0, 73.42, 146.83, 0, 73.42, 87.31, 98.0, 110.0, 0, 110.0, 220.0, 0, 98.0, 87.31, 82.41,
      58.27, 0, 58.27, 116.54, 0, 58.27, 65.41, 73.42, 98.0, 0, 98.0, 196.0, 0, 87.31, 82.41, 73.42,
      73.42, 0, 73.42, 146.83, 0, 87.31, 98.0, 103.83, 110.0, 0, 110.0, 220.0, 130.81, 0, 110.0, 98.0,
      58.27, 0, 65.41, 0, 73.42, 0, 87.31, 98.0, 110.0, 110.0, 0, 130.81, 146.83, 0, 110.0, 82.41,
    ];
    // Iconic heroic JoJo brass lead melody (Hz, 0 = rest)
    const leadSeq = [
      587.33, 0, 0, 659.25, 698.46, 0, 587.33, 0, 523.25, 0, 587.33, 0, 440.0, 0, 0, 0,
      466.16, 0, 0, 523.25, 587.33, 0, 659.25, 0, 698.46, 0, 659.25, 0, 587.33, 0, 523.25, 0,
      587.33, 0, 698.46, 0, 783.99, 0, 830.61, 0, 880.0, 0, 0, 783.99, 698.46, 0, 587.33, 0,
      466.16, 0, 523.25, 0, 587.33, 0, 698.46, 0, 880.0, 0, 783.99, 0, 659.25, 0, 554.37, 0,
    ];
    // Syncopated piano/synth chord stabs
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

    const scheduleStep = (step: number, time: number) => {
      const c = this.ctx;
      const bgm = this.bgmGain;
      if (!c || !bgm) return;

      // Restore BGM volume after ducking expires
      if (!this._muted && !this.bgmPaused && c.currentTime > this.bgmDuckUntil) {
        bgm.gain.setTargetAtTime(0.28, time, 0.08);
      }

      const barStep = step % 16;

      // 1. Kick drum (4-on-the-floor rock-funk drive)
      if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 8 || barStep === 11 || barStep === 14) {
        const ko = c.createOscillator();
        const kg = c.createGain();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(135, time);
        ko.frequency.exponentialRampToValueAtTime(42, time + 0.09);
        kg.gain.setValueAtTime(0.45, time);
        kg.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
        ko.connect(kg);
        kg.connect(bgm);
        ko.start(time);
        ko.stop(time + 0.12);
      }

      // 2. Crisp Backbeat Snare (steps 4 & 12 + fill on 15)
      if ((barStep === 4 || barStep === 12 || (step % 32 === 31)) && this.noiseBuffer) {
        const ns = c.createBufferSource();
        ns.buffer = this.noiseBuffer;
        const bp = c.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.setValueAtTime(1400, time);
        const ng = c.createGain();
        ng.gain.setValueAtTime(barStep === 15 ? 0.16 : 0.28, time);
        ng.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
        ns.connect(bp);
        bp.connect(ng);
        ng.connect(bgm);
        ns.start(time);
        ns.stop(time + 0.13);
      }

      // 3. Driving 16th-note Hi-Hats
      if (step % 2 === 1 && this.noiseBuffer) {
        const hs = c.createBufferSource();
        hs.buffer = this.noiseBuffer;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6800, time);
        const hg = c.createGain();
        hg.gain.setValueAtTime(0.075, time);
        hg.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
        hs.connect(hp);
        hp.connect(hg);
        hg.connect(bgm);
        hs.start(time);
        hs.stop(time + 0.05);
      }

      // 4. Funk-Rock Slap Bass
      const bf = bassSeq[step % bassSeq.length];
      if (bf > 0) {
        const bo = c.createOscillator();
        bo.type = 'sawtooth';
        bo.frequency.setValueAtTime(bf, time);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(920, time);
        lp.frequency.exponentialRampToValueAtTime(240, time + 0.14);
        const bg = c.createGain();
        bg.gain.setValueAtTime(0.26, time);
        bg.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        bo.connect(lp);
        lp.connect(bg);
        bg.connect(bgm);
        bo.start(time);
        bo.stop(time + 0.16);
      }

      // 5. Piano / Brass Harmonic Stabs
      const chord = chordHits[step % 64];
      if (chord) {
        chord.forEach((freq) => {
          const co = c.createOscillator();
          co.type = 'triangle';
          co.frequency.setValueAtTime(freq, time);
          const cg = c.createGain();
          cg.gain.setValueAtTime(0.075, time);
          cg.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
          co.connect(cg);
          cg.connect(bgm);
          co.start(time);
          co.stop(time + 0.18);
        });
      }

      // 6. Soaring Heroic Brass Lead Ostinato
      const lf = leadSeq[step % leadSeq.length];
      if (lf > 0) {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, time);
        lp.frequency.exponentialRampToValueAtTime(3600, time + 0.05);
        lp.frequency.exponentialRampToValueAtTime(1400, time + 0.24);
        const lg = c.createGain();
        lg.gain.setValueAtTime(0.001, time);
        lg.gain.linearRampToValueAtTime(0.14, time + 0.018);
        lg.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
        lp.connect(lg);
        lg.connect(bgm);

        [-6, 6].forEach((det) => {
          const lo = c.createOscillator();
          lo.type = 'sawtooth';
          lo.frequency.setValueAtTime(lf, time);
          lo.detune.setValueAtTime(det, time);
          lo.connect(lp);
          lo.start(time);
          lo.stop(time + 0.27);
        });
      }
    };

    window.clearInterval(this.bgmTimerId);
    this.bgmTimerId = window.setInterval(() => {
      if (!this.bgmRunning || this._muted || this.bgmPaused) return;
      const c = this.ctx;
      if (!c) return;
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
        return;
      }
      if (this.bgmNextNoteTime < c.currentTime - 0.15) {
        this.bgmNextNoteTime = c.currentTime + 0.02;
      }
      while (this.bgmNextNoteTime < c.currentTime + 0.14) {
        scheduleStep(this.bgmStep, this.bgmNextNoteTime);
        this.bgmNextNoteTime += stepSec;
        this.bgmStep = (this.bgmStep + 1) % 64;
      }
    }, 40);
  }

  public stopBattleBgm(): void {
    this.bgmRunning = false;
    this.bgmPaused = false;
    if (this.bgmTimerId) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = 0;
    }
  }
}

export const soundSynth = new SoundSynth();
