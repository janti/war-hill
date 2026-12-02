import type { Settings } from '../save.ts';
import { SHOUTS, synthShout } from './voice.ts';

/** All sound is synthesised. Nothing plays before unlock(), which needs a user gesture. */
interface Sfx { noise?: [from: number, to: number, time: number, gain: number]; tone?: [from: number, to: number, time: number, gain: number, type?: OscillatorType][]; gap?: number }
const SFX: Record<string, Sfx> = {
  smg: { noise: [3200, 700, 0.07, 0.35], tone: [[240, 70, 0.05, 0.25, 'square']], gap: 0.035 },
  rifle: { noise: [2600, 400, 0.12, 0.45], tone: [[200, 50, 0.08, 0.35, 'square']], gap: 0.035 },
  shotgun: { noise: [2400, 180, 0.26, 0.8], tone: [[150, 35, 0.16, 0.6, 'square']] },
  lmg: { noise: [1900, 350, 0.09, 0.45], tone: [[150, 55, 0.07, 0.35, 'sawtooth']], gap: 0.035 },
  sniper: { noise: [4200, 160, 0.42, 0.7], tone: [[320, 40, 0.14, 0.5, 'square']] },
  pistol: { noise: [3600, 1000, 0.07, 0.4], tone: [[330, 110, 0.05, 0.3, 'square']] },
  ssmg: { noise: [1300, 500, 0.05, 0.16], gap: 0.035 },
  flame: { noise: [700, 260, 0.16, 0.22], gap: 0.07 },
  rocket: { noise: [500, 2600, 0.45, 0.5], tone: [[110, 320, 0.35, 0.2, 'sawtooth']] },
  gl: { noise: [900, 200, 0.12, 0.35], tone: [[190, 60, 0.13, 0.6, 'sine']] },
  cannon: { noise: [1200, 60, 0.5, 0.9], tone: [[110, 28, 0.35, 0.9, 'square']] },
  throw: { noise: [600, 1800, 0.14, 0.16] }, plant: { tone: [[700, 500, 0.05, 0.2, 'square'], [500, 900, 0.1, 0.15, 'square']] },
  boom: { noise: [1500, 45, 0.85, 1.1], tone: [[120, 24, 0.6, 1.1, 'sine']], gap: 0.05 },
  propHit: { noise: [2600, 1500, 0.04, 0.14], gap: 0.05 }, crash: { noise: [1100, 120, 0.5, 0.6], tone: [[90, 45, 0.2, 0.3, 'square']], gap: 0.08 },
  blood: { noise: [900, 250, 0.08, 0.3], gap: 0.05 }, death: { tone: [[420, 120, 0.28, 0.2, 'triangle']], noise: [700, 200, 0.15, 0.25], gap: 0.06 },
  friendDeath: { tone: [[520, 90, 0.6, 0.35, 'triangle'], [260, 60, 0.7, 0.2, 'sawtooth']] }, hurt: { tone: [[380, 250, 0.11, 0.22, 'triangle']], gap: 0.3 },
  step: { noise: [420, 220, 0.04, 0.07], gap: 0.13 }, splash: { noise: [1800, 500, 0.16, 0.2], gap: 0.2 }, engine: { tone: [[58, 52, 0.2, 0.16, 'sawtooth']], gap: 0.17 },
  reload: { noise: [3000, 2200, 0.03, 0.2], tone: [[900, 600, 0.03, 0.1, 'square']] }, empty: { tone: [[1200, 900, 0.03, 0.14, 'square']], gap: 0.25 },
  pickup: { tone: [[520, 520, 0.07, 0.2, 'square'], [780, 780, 0.14, 0.14, 'square']] }, board: { noise: [500, 900, 0.12, 0.25], tone: [[160, 110, 0.1, 0.25, 'square']] },
  smoke: { noise: [3000, 900, 1.1, 0.25] }, alarm: { tone: [[640, 900, 0.3, 0.16, 'square'], [900, 640, 0.6, 0.12, 'square']], gap: 2 },
  rattle: { tone: [[900, 700, 0.03, 0.12, 'square'], [1300, 1000, 0.03, 0.12, 'square'], [760, 620, 0.04, 0.12, 'square']], gap: 0.1 }, stamp: { noise: [700, 120, 0.12, 0.7], tone: [[130, 60, 0.1, 0.6, 'sine']] }, rip: { noise: [5200, 2400, 0.13, 0.22], gap: 0.1 },
  whistle: { tone: [[880, 900, 0.5, 0.1, 'square'], [1170, 1190, 0.45, 0.08, 'square']], noise: [5000, 3000, 0.5, 0.06], gap: 0.6 }, chuff: { noise: [900, 250, 0.16, 0.22], gap: 0.1 },
  click: { tone: [[620, 480, 0.04, 0.15, 'square']] }, order: { tone: [[440, 560, 0.05, 0.07, 'triangle']], gap: 0.2 }, quack: { tone: [[300, 210, 0.09, 0.13, 'sawtooth']], gap: 0.25 }, shovel: { noise: [1400, 600, 0.12, 0.3], tone: [[140, 80, 0.1, 0.2, 'sine']] },
};

const N: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** "c5 e5 - g4": one token per step, '-' rests, '.' holds. */
const notes = (s: string): (number | null | -1)[] => s.trim().split(/\s+/).map((t) => (t === '-' ? null : t === '.' ? -1 : 440 * 2 ** ((N[t[0]!]! + (t.includes('#') ? 1 : 0) + (Number(t.at(-1)) - 4) * 12 - 9) / 12)));
interface Song { bpm: number; lead: ReturnType<typeof notes>; bass: ReturnType<typeof notes>; drum: string; gain: number; wave: OscillatorType }
const SONGS: Record<string, Song> = {
  // A jaunty parade march in G.
  hill: {
    bpm: 112, gain: 0.13, wave: 'square', drum: 'k.h.s.hhk.h.s.sh',
    lead: notes('g4 . b4 d5 . b4 g4 - a4 . c5 e5 . d5 c5 - b4 . d5 g5 . d5 b4 . a4 b4 a4 f#4 d4 . . - g4 . b4 d5 . b4 g4 - c5 . e5 g5 . e5 c5 - d5 . b4 g4 a4 . f#4 . g4 . d4 . g4 . . - e5 . e5 d5 c5 . a4 . d5 . d5 c5 b4 . g4 . c5 . c5 b4 a4 . f#4 . g4 a4 b4 c5 d5 . . - g4 . b4 d5 . b4 g4 - c5 . e5 g5 . e5 c5 - d5 . b4 g4 a4 . f#4 . g4 . d4 . g4 . . -'),
    bass: notes('g2 - d3 - g2 - d3 - a2 - e3 - a2 - e3 - g2 - d3 - g2 - d3 - d2 - a2 - d2 - a2 - g2 - d3 - g2 - d3 - c3 - g2 - c3 - g2 - d3 - d3 - d2 - d2 - g2 - d2 - g2 - - - a2 - e3 - a2 - e3 - g2 - d3 - g2 - d3 - a2 - e3 - d3 - a2 - g2 - d3 - d2 - a2 - g2 - d3 - g2 - d3 - c3 - g2 - c3 - g2 - d3 - d3 - d2 - d2 - g2 - d2 - g2 - - -'),
  },
  battle: {
    bpm: 138, gain: 0.075, wave: 'sawtooth', drum: 'k.hhs.hkk.hhs.ss',
    lead: notes('- - e4 - g4 - a4 . . - g4 - e4 - d4 - - - e4 - g4 - b4 . a4 . g4 . a4 . . - - - c5 - b4 - a4 . . - g4 - a4 - e4 - d4 . e4 . g4 . d4 . e4 . . . . - - -'),
    bass: notes('e2 - e2 e3 - e2 e2 - e2 - e2 e3 - d2 d2 - c2 - c2 c3 - c2 c2 - d2 - d2 d3 - d2 d#2 - e2 - e2 e3 - e2 e2 - a2 - a2 a3 - g2 g2 - c2 - c2 c3 - d2 d2 - e2 - e2 e3 - b2 d3 -'),
  },
};

class AudioEngine {
  private ctx: AudioContext | null = null; private master!: GainNode; private music!: GainNode; private fx!: GainNode; private noiseBuf!: AudioBuffer; private shoutBuf!: AudioBuffer;
  private last: Record<string, number> = {}; private want = ''; private playing = ''; private step = 0; private nextAt = 0; private s: Settings | null = null;

  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); if (this.trackOn && this.song3?.paused) void this.startTrack(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor();
    this.master = c.createGain(); this.music = c.createGain(); this.fx = c.createGain();
    this.music.connect(this.master); this.fx.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Variant 3c of the listening page (scripts/sound-page.ts), chosen by ear.
    const v = synthShout(SHOUTS.grunt!, 32000, 23, 1.22);
    this.shoutBuf = c.createBuffer(1, v.length, 32000);
    this.shoutBuf.copyToChannel(v, 0);
    if (this.s) this.apply(this.s);
    window.setInterval(() => this.schedule(), 90);
    if (this.trackOn) void this.startTrack();
  }
  get state(): string { return this.ctx?.state ?? 'locked'; }
  get song(): string { return this.playing; }
  apply(s: Settings): void {
    this.s = s;
    if (!this.ctx) return;
    this.master.gain.value = s.mute ? 0 : s.master; this.music.gain.value = s.music; this.fx.gain.value = s.effects;
  }
  /** vol 0..1 and pan -1..1 come from the distance to the camera. */
  play(id: string, vol = 1, pan = 0): void {
    if (id === 'yell') { this.shout(vol, pan); return; }
    const c = this.ctx, d = SFX[id];
    if (!c || !d || vol < 0.04 || c.state !== 'running') return;
    const t = c.currentTime;
    if (t - (this.last[id] ?? -9) < (d.gap ?? 0.02)) return;
    this.last[id] = t;
    const out = c.createStereoPanner();
    out.pan.value = Math.max(-0.8, Math.min(0.8, pan)); out.connect(this.fx);
    const vary = 0.93 + Math.random() * 0.14;
    if (d.noise) {
      const [a, b, time, g] = d.noise, src = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain();
      src.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(a * vary, t); f.frequency.exponentialRampToValueAtTime(b, t + time);
      v.gain.setValueAtTime(g * vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + time);
      src.connect(f).connect(v).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + time);
    }
    (d.tone ?? []).forEach(([a, b, time, g, type], i) => this.tone(a * vary, b * vary, t + i * 0.06, time, g * vol, type ?? 'square', out));
  }
  /** Shouts sent to the speakers so far. */ shouts = 0;
  private shout(vol: number, pan: number): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || vol < 0.05 || c.currentTime - (this.last.yell ?? -9) < 0.08) return;
    this.last.yell = c.currentTime; this.shouts++;
    const out = c.createStereoPanner();
    out.pan.value = Math.max(-0.8, Math.min(0.8, pan)); out.connect(this.fx);
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.shoutBuf; src.playbackRate.value = 0.93 + Math.random() * 0.14; g.gain.value = vol * 0.55;
    src.connect(g).connect(out); src.start();
  }
  private tone(a: number, b: number, t: number, time: number, g: number, type: OscillatorType, out: AudioNode): void {
    const o = this.ctx!.createOscillator(), v = this.ctx!.createGain();
    o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + time);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.001, t + time);
    o.connect(v).connect(out); o.start(t); o.stop(t + time);
  }
  jingle(kind: 'promotion' | 'win' | 'lose'): void {
    if (!this.ctx) return;
    const seq = { promotion: 'g4 g4 c5 e5 g5 - e5 g5', win: 'c5 c5 c5 g4 c5 e5 - g5', lose: 'e4 - d#4 - d4 - c#4 .' }[kind];
    notes(seq).forEach((f, i) => { if (f && f > 0) { this.tone(f, f, this.ctx!.currentTime + i * 0.12, 0.26, 0.16, 'square', this.fx); this.tone(f / 2, f / 2, this.ctx!.currentTime + i * 0.12, 0.26, 0.12, 'triangle', this.fx); } });
  }
  private song3: HTMLAudioElement | null = null; private trackGain: GainNode | null = null; private trackOn = false;
  /** The recorded title song. Loaded on first use as a blob, so it also works over app:// without range requests. */
  track(on: boolean): void {
    this.trackOn = on;
    if (on) void this.startTrack();
    else if (this.ctx && this.trackGain) {
      const t = this.ctx.currentTime, g = this.trackGain.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 1.2);
      window.setTimeout(() => { if (!this.trackOn) this.song3?.pause(); }, 1300);
    }
  }
  private async startTrack(): Promise<void> {
    const c = this.ctx;
    if (!c || !this.trackOn) return; // unlock() calls again
    if (!this.song3) {
      const el = (this.song3 = new Audio());
      el.loop = true;
      this.trackGain = c.createGain();
      c.createMediaElementSource(el).connect(this.trackGain).connect(this.music);
      try { el.src = URL.createObjectURL(await (await fetch('assets/rank-and-file.mp3')).blob()); } catch { this.song3 = null; return; }
    }
    if (!this.trackOn || !this.song3.src) return;
    const g = this.trackGain!.gain, t = c.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(2.2, t); // the recording is quieter than the synthesiser
    try { await this.song3.play(); } catch { /* still waiting for a click; unlock() tries again */ }
  }
  /** Seconds played and whether the title song is running. */
  get trackInfo(): { time: number; playing: boolean } { return { time: this.song3?.currentTime ?? 0, playing: !!this.song3 && !this.song3.paused }; }
  setSong(id: string): void { this.want = id; }
  private schedule(): void {
    const c = this.ctx!;
    if (c.state !== 'running') return;
    if (this.want !== this.playing) { this.playing = this.want; this.step = 0; this.nextAt = c.currentTime + 0.1; }
    const s = SONGS[this.playing];
    if (!s) return;
    const dt = 60 / s.bpm / 2;
    if (this.nextAt < c.currentTime - 0.5) this.nextAt = c.currentTime + 0.05;
    while (this.nextAt < c.currentTime + 0.25) {
      for (const [track, wave, g] of [[s.lead, s.wave, 1], [s.bass, 'triangle', 2.1]] as const) {
        const i = this.step % track.length, f = track[i]!;
        if (!f || f < 0) continue;
        let len = 1;
        while (track[(i + len) % track.length] === -1) len++;
        this.tone(f, f, this.nextAt, dt * len * 0.92, s.gain * g, wave, this.music);
      }
      const k = s.drum[this.step % s.drum.length];
      if (k !== '.') {
        const src = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(), time = k === 'k' ? 0.1 : k === 's' ? 0.12 : 0.03;
        src.buffer = this.noiseBuf; f.type = k === 'k' ? 'lowpass' : 'highpass'; f.frequency.value = k === 'k' ? 160 : k === 's' ? 1500 : 6000;
        v.gain.setValueAtTime(s.gain * (k === 'k' ? 5 : k === 's' ? 1.1 : 0.5), this.nextAt); v.gain.exponentialRampToValueAtTime(0.001, this.nextAt + time);
        src.connect(f).connect(v).connect(this.music); src.start(this.nextAt, Math.random() * 0.4); src.stop(this.nextAt + time);
      }
      this.step++; this.nextAt += dt;
    }
  }
}
export const audio = new AudioEngine();
