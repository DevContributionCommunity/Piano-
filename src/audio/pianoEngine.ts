export type PianoVoiceId = 'grand' | 'felt' | 'rhodes' | 'upright';

export interface VoicePreset {
  id: PianoVoiceId;
  label: string;
  shortLabel: string;
  description: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'grand',
    label: 'Concert Grand',
    shortLabel: 'Concert Grand',
    description: 'Warm, luminous 9ft acoustic grand with natural harmonic decay',
  },
  {
    id: 'felt',
    label: 'Soft Felt',
    shortLabel: 'Soft Felt',
    description: 'Intimate muted felt hammers with gentle cinematic warmth',
  },
  {
    id: 'rhodes',
    label: 'Electric Tine',
    shortLabel: 'Electric EP',
    description: 'Classic bell-tine electric piano with warm stereo tremolo',
  },
  {
    id: 'upright',
    label: 'Studio Upright',
    shortLabel: 'Upright',
    description: 'Woody parlor upright with rich midrange punch',
  },
];

interface ActiveVoice {
  midi: number;
  startTime: number;
  stop: (releaseSeconds?: number) => void;
  forceStop: () => void;
}

class StudioPianoEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private entryBus: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeVoices = new Map<number, ActiveVoice>();
  private sustainedNotes = new Set<number>();
  private heldKeys = new Set<number>();

  private voice: PianoVoiceId = 'grand';
  private sustain = false;
  private reverbAmount = 0.28;
  private masterVolume = 0.9;
  private readonly maxPolyphony = 38;

  public async ensureReady(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.setupMasterChain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  private setupMasterChain(ctx: AudioContext): void {
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    this.compressor.knee.setValueAtTime(16, ctx.currentTime);
    this.compressor.ratio.setValueAtTime(3.8, ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    this.compressor.release.setValueAtTime(0.18, ctx.currentTime);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.masterVolume, ctx.currentTime);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, ctx.currentTime);

    // Gentle acoustic studio EQ (warmth without mud, clarity without harshness)
    const bodyWarmth = ctx.createBiquadFilter();
    bodyWarmth.type = 'lowshelf';
    bodyWarmth.frequency.setValueAtTime(190, ctx.currentTime);
    bodyWarmth.gain.setValueAtTime(2.0, ctx.currentTime);

    const airCut = ctx.createBiquadFilter();
    airCut.type = 'lowpass';
    airCut.frequency.setValueAtTime(11500, ctx.currentTime);
    airCut.Q.setValueAtTime(0.6, ctx.currentTime);

    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.updateReverbGains(ctx.currentTime);

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createHallIR(ctx, 2.2, 2.7);

    bus.connect(bodyWarmth);
    bodyWarmth.connect(airCut);

    airCut.connect(this.dryGain);
    airCut.connect(this.convolver);

    this.convolver.connect(this.wetGain);
    this.dryGain.connect(this.compressor);
    this.wetGain.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.entryBus = bus;
    this.noiseBuffer = this.createHammerNoiseBuffer(ctx);
  }

  private createHammerNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.055);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.14 * white) / 1.14;
      const env = Math.pow(1 - i / length, 2.8);
      data[i] = last * env * 2.1;
    }
    return buffer;
  }

  private createHallIR(ctx: AudioContext, durationSec: number, decayRate: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    const preDelay = Math.floor(sampleRate * 0.015);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = preDelay; i < length; i++) {
        const t = (i - preDelay) / length;
        const env = Math.pow(1 - t, decayRate);
        const early = i - preDelay < sampleRate * 0.07 ? 1.35 : 1.0;
        const white = Math.random() * 2 - 1;
        const damp = 0.2 + 0.5 * (1 - t);
        lp = lp + damp * (white - lp);
        data[i] = lp * env * early * 0.44;
      }
    }
    return impulse;
  }

  private updateReverbGains(time: number): void {
    if (!this.dryGain || !this.wetGain) return;
    const wet = Math.max(0, Math.min(1, this.reverbAmount));
    this.dryGain.gain.setTargetAtTime(1 - wet * 0.22, time, 0.02);
    this.wetGain.gain.setTargetAtTime(wet * 0.72, time, 0.02);
  }

  public setVoice(voice: PianoVoiceId): void {
    this.voice = voice;
  }

  public setReverb(amount: number): void {
    this.reverbAmount = Math.max(0, Math.min(1, amount));
    if (this.ctx) {
      this.updateReverbGains(this.ctx.currentTime);
    }
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setSustain(active: boolean): void {
    this.sustain = active;
    if (!active) {
      const toRelease = Array.from(this.sustainedNotes).filter((m) => !this.heldKeys.has(m));
      for (const midi of toRelease) {
        this.sustainedNotes.delete(midi);
        const v = this.activeVoices.get(midi);
        if (v) {
          v.stop(0.24);
          this.activeVoices.delete(midi);
        }
      }
    }
  }

  public noteOn(midi: number, velocity = 0.8): void {
    const clampedVel = Math.max(0.18, Math.min(1, velocity));
    this.heldKeys.add(midi);
    this.sustainedNotes.delete(midi);

    const trigger = (ctx: AudioContext) => {
      if (!this.entryBus) return;

      const existing = this.activeVoices.get(midi);
      if (existing) {
        existing.stop(0.05);
        this.activeVoices.delete(midi);
      }

      if (this.activeVoices.size >= this.maxPolyphony) {
        let oldestMidi: number | null = null;
        let oldestTime = Infinity;
        for (const [m, v] of this.activeVoices.entries()) {
          if (v.startTime < oldestTime) {
            oldestTime = v.startTime;
            oldestMidi = m;
          }
        }
        if (oldestMidi !== null) {
          this.activeVoices.get(oldestMidi)?.forceStop();
          this.activeVoices.delete(oldestMidi);
          this.sustainedNotes.delete(oldestMidi);
        }
      }

      const v = this.spawnVoice(ctx, midi, clampedVel);
      this.activeVoices.set(midi, v);
    };

    if (this.ctx && this.ctx.state === 'running' && this.entryBus) {
      trigger(this.ctx);
    } else {
      void this.ensureReady().then(trigger);
    }
  }

  public noteOff(midi: number): void {
    this.heldKeys.delete(midi);
    if (this.sustain) {
      if (this.activeVoices.has(midi)) {
        this.sustainedNotes.add(midi);
      }
      return;
    }

    const v = this.activeVoices.get(midi);
    if (v) {
      const releaseTime = this.voice === 'felt' ? 0.38 : this.voice === 'rhodes' ? 0.34 : 0.24;
      v.stop(releaseTime);
      this.activeVoices.delete(midi);
    }
  }

  public panic(): void {
    this.heldKeys.clear();
    this.sustainedNotes.clear();
    for (const v of this.activeVoices.values()) {
      v.forceStop();
    }
    this.activeVoices.clear();
  }

  private midiToStretchedFreq(midi: number): number {
    const rel = (midi - 69) / 39;
    const stretchCents =
      this.voice === 'rhodes' ? 0 : rel < 0 ? -Math.pow(-rel, 1.8) * 9 : Math.pow(rel, 1.9) * 13;
    return 440 * Math.pow(2, (midi - 69 + stretchCents / 100) / 12);
  }

  private spawnVoice(ctx: AudioContext, midi: number, velocity: number): ActiveVoice {
    const now = ctx.currentTime;
    const freq = this.midiToStretchedFreq(midi);
    const registerNorm = Math.max(0, Math.min(1, (midi - 21) / 87));

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(-0.44 + registerNorm * 0.88, now);
    panner.connect(this.entryBus!);

    const masterNoteGain = ctx.createGain();
    const baseLevel = Math.pow(velocity, 1.25) * (0.34 - registerNorm * 0.08);
    masterNoteGain.gain.setValueAtTime(1.0, now);
    masterNoteGain.connect(panner);

    // Base acoustic sustain duration per register
    const baseDecay =
      this.voice === 'felt'
        ? 4.2
        : this.voice === 'upright'
          ? 3.6
          : this.voice === 'rhodes'
            ? 4.8
            : 5.8;
    const fundDecay = baseDecay * Math.pow(0.18, registerNorm);

    const oscNodes: OscillatorNode[] = [];
    const extraNodes: AudioNode[] = [];

    // Helper for clean individual pure-sine harmonic partials with independent decay
    const addPartial = (
      ratio: number,
      amp: number,
      decaySec: number,
      attackSec = 0.004,
      detuneCents = 0
    ) => {
      const pFreq = freq * ratio;
      if (pFreq > 13500 || amp <= 0.002) return;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pFreq, now);
      if (detuneCents !== 0) {
        osc.detune.setValueAtTime(detuneCents, now);
      }

      const g = ctx.createGain();
      const peak = baseLevel * amp;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + attackSec);
      g.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, peak * 0.35),
        now + Math.min(0.35, decaySec * 0.22)
      );
      g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

      osc.connect(g);
      g.connect(masterNoteGain);
      osc.start(now);

      oscNodes.push(osc);
      extraNodes.push(g);
    };

    if (this.voice === 'rhodes') {
      // Pure warm Rhodes fundamental + subtle 2nd + crisp bell tine + stereo tremolo
      addPartial(1.0, 0.95, fundDecay, 0.005);
      addPartial(2.0, 0.22 * velocity, fundDecay * 0.55, 0.004);
      addPartial(3.0, 0.08 * velocity, fundDecay * 0.3, 0.004);
      addPartial(7.01, 0.16 * Math.pow(velocity, 1.4), 0.17, 0.002); // Metallic tine ping

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(4.1, now);
      lfoGain.gain.setValueAtTime(0.14, now);
      lfo.connect(lfoGain);
      lfoGain.connect(masterNoteGain.gain);
      lfo.start(now);
      oscNodes.push(lfo);
      extraNodes.push(lfoGain);
    } else if (this.voice === 'felt') {
      // Intimate Soft Felt: warm fundamental + soft 2nd & subtle 3rd
      const bassBoost = midi < 45 ? (45 - midi) / 24 : 0;
      addPartial(1.0, 0.92 - bassBoost * 0.25, fundDecay, 0.012, -0.9);
      addPartial(1.0, 0.35, fundDecay * 0.95, 0.014, 1.1);
      addPartial(2.0006, 0.32 + bassBoost * 0.35, fundDecay * 0.48, 0.01);
      addPartial(3.002, 0.11 * velocity + bassBoost * 0.14, fundDecay * 0.24, 0.008);
    } else {
      // Concert Grand or Studio Upright: pure multi-partial natural piano physics
      const isUpright = this.voice === 'upright';
      const bassComp = midi < 46 ? (46 - midi) / 25 : 0; // Ensure deep bass speaks clearly on phone speakers
      const velBrightness = 0.55 + 0.55 * velocity;

      // Fundamental (paired unison detune on mid/treble for rich acoustic shimmer)
      addPartial(1.0, (0.88 - bassComp * 0.28), fundDecay, 0.0045, isUpright ? -1.8 : -1.1);
      if (midi >= 30) {
        addPartial(1.0, 0.42, fundDecay * 0.96, 0.005, isUpright ? 2.1 : 1.25);
      }

      // 2nd partial (octave): decays faster, carries bass body
      addPartial(2.0007, (0.44 + bassComp * 0.38) * velBrightness, fundDecay * 0.52, 0.004, 0.8);

      // 3rd partial (twelfth): woody presence
      addPartial(
        3.0025,
        (isUpright ? 0.26 : 0.21) * velBrightness + bassComp * 0.18,
        fundDecay * 0.3,
        0.0035
      );

      // 4th & 5th partials: steel string attack bloom that melts away quickly
      addPartial(4.006, 0.13 * Math.pow(velocity, 1.45), Math.min(0.85, fundDecay * 0.18), 0.003);
      addPartial(5.014, 0.075 * Math.pow(velocity, 1.65), Math.min(0.42, fundDecay * 0.1), 0.0025);

      // Extra 6th partial sparkle in bass/low-mid for realistic piano bite
      if (midi < 64) {
        addPartial(6.025, 0.045 * Math.pow(velocity, 1.7), 0.24, 0.0025);
      }
    }

    // Physical Felt Hammer Transient + Keybed Knock
    if (this.noiseBuffer && this.voice !== 'rhodes') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hammerFilter = ctx.createBiquadFilter();
      hammerFilter.type = 'bandpass';
      const center =
        this.voice === 'felt'
          ? Math.min(1100, 180 + freq * 0.9)
          : Math.min(3200, 280 + freq * 1.85);
      hammerFilter.frequency.setValueAtTime(center, now);
      hammerFilter.Q.setValueAtTime(1.4, now);

      const hammerGain = ctx.createGain();
      const hScale = this.voice === 'felt' ? 0.09 : this.voice === 'upright' ? 0.19 : 0.16;
      hammerGain.gain.setValueAtTime(Math.pow(velocity, 1.5) * hScale, now);
      hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

      noise.connect(hammerFilter);
      hammerFilter.connect(hammerGain);
      hammerGain.connect(panner);
      noise.start(now);
      extraNodes.push(noise, hammerFilter, hammerGain);
    }

    let stopped = false;

    const cleanupNodes = (delaySec: number) => {
      const stopAt = ctx.currentTime + delaySec;
      for (const osc of oscNodes) {
        try {
          osc.stop(stopAt);
        } catch {
          // Ignore
        }
      }
      window.setTimeout(() => {
        try {
          masterNoteGain.disconnect();
          panner.disconnect();
          for (const n of extraNodes) {
            n.disconnect();
          }
        } catch {
          // Ignore
        }
      }, delaySec * 1000 + 80);
    };

    const autoTimer = window.setTimeout(() => {
      if (!stopped) {
        stopped = true;
        cleanupNodes(0.05);
        if (this.activeVoices.get(midi) === voiceObj) {
          this.activeVoices.delete(midi);
          this.sustainedNotes.delete(midi);
        }
      }
    }, fundDecay * 1000 + 120);

    const voiceObj: ActiveVoice = {
      midi,
      startTime: now,
      stop: (releaseSeconds = 0.24) => {
        if (stopped) return;
        stopped = true;
        window.clearTimeout(autoTimer);
        const t = ctx.currentTime;
        masterNoteGain.gain.cancelScheduledValues(t);
        masterNoteGain.gain.setValueAtTime(Math.max(0.0001, masterNoteGain.gain.value), t);
        masterNoteGain.gain.exponentialRampToValueAtTime(0.0001, t + releaseSeconds);
        cleanupNodes(releaseSeconds + 0.04);
      },
      forceStop: () => {
        if (stopped) return;
        stopped = true;
        window.clearTimeout(autoTimer);
        const t = ctx.currentTime;
        masterNoteGain.gain.cancelScheduledValues(t);
        masterNoteGain.gain.setValueAtTime(Math.max(0.0001, masterNoteGain.gain.value), t);
        masterNoteGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
        cleanupNodes(0.05);
      },
    };

    return voiceObj;
  }

  public playMetronomeClick(accent: boolean): void {
    void this.ensureReady().then((ctx) => {
      if (!this.masterGain) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(accent ? 1320 : 920, now);
      osc.frequency.exponentialRampToValueAtTime(accent ? 660 : 480, now + 0.025);

      gain.gain.setValueAtTime(accent ? 0.2 : 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    });
  }
}

export const pianoEngine = new StudioPianoEngine();
