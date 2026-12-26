import { SkillKind, SpiritId } from '../types/game.ts';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;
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
}

export const soundSynth = new SoundSynth();
