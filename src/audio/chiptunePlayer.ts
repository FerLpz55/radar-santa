// 8-bit Chiptune Web Audio API background player (0 KB network assets)

type StepNote = [leadFreq: number, bassFreq: number, eighthBeats: number];

const N = {
  R: 0,
  // Bass (octave 2-3, triangle wave)
  G2: 98.0,
  A2: 110.0,
  C3: 130.81,
  D3: 146.83,
  // Lead (octave 4-5, 8-bit square wave)
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
} as const;

// Classic 8-bit arrangement (I - vi - ii - V in C major)
const TRACK: StepNote[] = [
  // "Last Christmas, I gave you my heart"
  [N.G5, N.C3, 2], [N.G5, N.C3, 2], [N.F5, N.C3, 3], [N.C5, N.C3, 1],
  [N.G5, N.A2, 1.5], [N.G5, N.A2, 1.5], [N.A5, N.A2, 1], [N.F5, N.A2, 4],

  // "But the very next day, you gave it away"
  [N.F5, N.D3, 1], [N.G5, N.D3, 1], [N.A5, N.D3, 1.5], [N.A5, N.D3, 1], [N.A5, N.D3, 1], [N.G5, N.D3, 2.5],
  [N.D5, N.G2, 1], [N.F5, N.G2, 1], [N.G5, N.G2, 1.5], [N.G5, N.G2, 1.5], [N.E5, N.G2, 3],

  // "This year, to save me from tears"
  [N.E5, N.C3, 2], [N.A5, N.C3, 2], [N.A5, N.C3, 1.5], [N.G5, N.C3, 1.5], [N.E5, N.C3, 1],
  [N.F5, N.A2, 2], [N.D5, N.A2, 4], [N.R, N.A2, 2],

  // "I'll give it to someone special"
  [N.D5, N.D3, 1], [N.E5, N.D3, 1], [N.F5, N.D3, 1.5], [N.F5, N.D3, 1], [N.E5, N.D3, 1], [N.D5, N.D3, 2.5],
  [N.C5, N.G2, 4], [N.R, N.G2, 4],
];

const EIGHTH_MS = 275;

class ChiptunePlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.055;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    durationSec: number,
    volume: number
  ): void {
    if (!this.ctx || !this.master || freq <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const len = Math.max(0.1, durationSec * 0.9);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + len);

    osc.connect(env);
    env.connect(this.master);

    osc.start(now);
    osc.stop(now + len + 0.02);
  }

  private tick = (): void => {
    if (!this.playing) return;
    const [lead, bass, eighths] = TRACK[this.step % TRACK.length];
    this.step = (this.step + 1) % TRACK.length;

    const ms = eighths * EIGHTH_MS;
    const sec = ms / 1000;

    if (lead > 0) this.playTone(lead, 'square', sec, 0.42);
    if (bass > 0) this.playTone(bass, 'triangle', sec, 0.7);

    this.timer = window.setTimeout(this.tick, ms);
  };

  start(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (this.playing) return true;
    this.playing = true;
    this.tick();
    return true;
  }

  stop(): void {
    this.playing = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }
}

export const chiptunePlayer = new ChiptunePlayer();
