// Lightweight public-domain holiday music box synthesizer via Web Audio API (0 KB audio assets)

type NoteTuple = [freq: number, beats: number];

const N = {
  REST: 0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
} as const;

const MELODY: NoteTuple[] = [
  // Jingle Bells (chorus)
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 4],
  [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
  [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
  [N.E5, 1], [N.D5, 1], [N.D5, 1], [N.E5, 1], [N.D5, 2], [N.G5, 2],

  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 4],
  [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
  [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
  [N.G5, 1], [N.G5, 1], [N.F5, 1], [N.D5, 1], [N.C5, 3], [N.REST, 1],

  // We Wish You a Merry Christmas (verse)
  [N.D4, 1], [N.G4, 1], [N.G4, 0.5], [N.A4, 0.5], [N.G4, 0.5], [N.F4, 0.5],
  [N.E4, 1], [N.E4, 1], [N.E4, 1],
  [N.A4, 1], [N.A4, 0.5], [N.B4, 0.5], [N.A4, 0.5], [N.G4, 0.5],
  [N.F4, 1], [N.D4, 1], [N.D4, 1],
  [N.B4, 1], [N.B4, 0.5], [N.C5, 0.5], [N.B4, 0.5], [N.A4, 0.5],
  [N.G4, 1], [N.E4, 1], [N.D4, 0.5], [N.D4, 0.5],
  [N.E4, 1], [N.A4, 1], [N.F4, 1], [N.G4, 3], [N.REST, 2],
];

const BEAT_MS = 460;

class HolidayMusicBox {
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
      this.master.gain.value = 0.085;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playChime(freq: number, durationSec: number): void {
    if (!this.ctx || !this.master || freq <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const overGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    // Subtle celesta-like harmonic shimmer
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);
    overGain.gain.setValueAtTime(0.16, now);

    const decay = Math.max(0.28, durationSec * 0.95);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.9, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + decay + 0.03);
    overtone.stop(now + decay + 0.03);
  }

  private scheduleNext = (): void => {
    if (!this.playing) return;
    const [freq, beats] = MELODY[this.step % MELODY.length];
    this.step = (this.step + 1) % MELODY.length;

    const ms = beats * BEAT_MS;
    if (freq > 0) {
      this.playChime(freq, ms / 1000);
    }
    this.timer = window.setTimeout(this.scheduleNext, ms);
  };

  start(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (this.playing) return true;
    this.playing = true;
    this.scheduleNext();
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

export const holidayMusic = new HolidayMusicBox();
