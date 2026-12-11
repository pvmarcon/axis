export type AmbientSoundKind = 'off' | 'rain' | 'room' | 'warm';

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private currentKind: AmbientSoundKind = 'off';

  private ensureContext(): AudioContext | null {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, kind: Exclude<AmbientSoundKind, 'off'>): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const seconds = 4;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let lastOut = 0;

      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (kind === 'rain') {
          // Pink-ish noise with subtle rain texture
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
          data[i] = pink;
        } else if (kind === 'room') {
          // Soft brownian room tone (quiet library / classroom hum)
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 1.65;
        } else {
          // Warm low-passed murmur with tiny gentle crackle
          lastOut = (lastOut + 0.014 * white) / 1.014;
          const crackle = Math.random() > 0.9992 ? (Math.random() * 2 - 1) * 0.18 : 0;
          data[i] = lastOut * 1.45 + crackle;
        }
      }
    }
    return buffer;
  }

  public setSound(kind: AmbientSoundKind) {
    if (kind === this.currentKind) return;
    this.stop();
    this.currentKind = kind;
    if (kind === 'off') return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const source = ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer(ctx, kind);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (kind === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.45;
      } else if (kind === 'room') {
        filter.type = 'lowpass';
        filter.frequency.value = 340;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 520;
      }

      const gain = ctx.createGain();
      const targetVol = kind === 'rain' ? 0.16 : kind === 'room' ? 0.24 : 0.2;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(targetVol, ctx.currentTime + 0.8);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.sourceNode = source;
      this.masterGain = gain;
    } catch {
      this.currentKind = 'off';
    }
  }

  public stop() {
    this.currentKind = 'off';
    try {
      if (this.masterGain && this.ctx) {
        const g = this.masterGain;
        const s = this.sourceNode;
        g.gain.cancelScheduledValues(this.ctx.currentTime);
        g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
        setTimeout(() => {
          try {
            s?.stop();
            s?.disconnect();
          } catch {
            // ignore
          }
        }, 250);
      } else {
        this.sourceNode?.stop();
        this.sourceNode?.disconnect();
      }
    } catch {
      // ignore
    }
    this.sourceNode = null;
    this.masterGain = null;
  }

  public getKind(): AmbientSoundKind {
    return this.currentKind;
  }
}

export const ambientAudio = new AmbientAudioEngine();
