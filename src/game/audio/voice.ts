import { Rng } from '../sim/rng.ts';

/** [time 0..1, value] points, linearly interpolated. */
type Curve = [number, number][];
/** Mouth shape over time: the four formant frequencies in Hz. */
export interface Shout { name: string; time: number; pitch: Curve; mouth: [number, number, number, number, number][]; /** 0..1 torn, hoarse voice */ rough: number; breath: number; loud: Curve }

const at = (c: Curve, t: number): number => {
  for (let i = 1; i < c.length; i++) if (t <= c[i]![0]) { const [a, x] = c[i - 1]!, [b, y] = c[i]!; return x + ((y - x) * (t - a)) / (b - a || 1); }
  return c.at(-1)![1];
};

export const SHOUTS: Record<string, Shout> = {
  argh: { name: 'AAARGH', time: 0.95, pitch: [[0, 260], [0.12, 430], [0.5, 390], [1, 170]], mouth: [[0, 650, 1150, 2500, 3600], [0.1, 930, 1380, 2850, 3800], [0.55, 900, 1350, 2700, 3700], [0.85, 560, 1250, 1750, 3300], [1, 480, 1150, 1650, 3200]], rough: 0.75, breath: 0.2, loud: [[0, 0], [0.05, 1], [0.6, 0.9], [1, 0]] },
  falling: { name: 'WAAAAH (falling)', time: 1.15, pitch: [[0, 300], [0.15, 640], [0.35, 600], [1, 210]], mouth: [[0, 320, 750, 2300, 3400], [0.1, 900, 1400, 2900, 3900], [0.7, 850, 1300, 2800, 3800], [1, 600, 1000, 2500, 3500]], rough: 0.35, breath: 0.14, loud: [[0, 0], [0.06, 1], [0.5, 0.9], [1, 0]] },
  grunt: { name: 'UGH (short)', time: 0.38, pitch: [[0, 210], [0.2, 250], [1, 95]], mouth: [[0, 600, 1050, 2400, 3400], [0.4, 680, 1150, 2450, 3400], [1, 380, 850, 2200, 3200]], rough: 0.6, breath: 0.35, loud: [[0, 0], [0.08, 1], [0.4, 0.8], [1, 0]] },
  no: { name: 'NOOOO', time: 1.05, pitch: [[0, 220], [0.2, 380], [0.6, 340], [1, 150]], mouth: [[0, 280, 1100, 2300, 3300], [0.12, 300, 1150, 2350, 3300], [0.22, 620, 980, 2500, 3400], [0.7, 480, 850, 2400, 3300], [1, 330, 700, 2300, 3200]], rough: 0.5, breath: 0.12, loud: [[0, 0], [0.06, 0.35], [0.2, 1], [0.7, 0.85], [1, 0]] },
  squeal: { name: 'EEEK (silly)', time: 0.6, pitch: [[0, 520], [0.2, 900], [0.6, 840], [1, 480]], mouth: [[0, 400, 2200, 2900, 3800], [0.2, 380, 2500, 3200, 4000], [1, 350, 2100, 2900, 3800]], rough: 0.2, breath: 0.12, loud: [[0, 0], [0.06, 1], [0.7, 0.85], [1, 0]] },
};

/** Source-filter voice: vocal fold pulses with jitter and roughness, breath noise, then four moving mouth resonances. */
export function synthShout(s: Shout, rate: number, seed: number, pitchMul = 1): Float32Array<ArrayBuffer> {
  const n = Math.floor(s.time * rate), out = new Float32Array(n), r = new Rng(seed), y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0], gain = [1, 0.75, 0.5, 0.28], band = [130, 150, 220, 300];
  const curves = [1, 2, 3, 4].map((k): Curve => s.mouth.map((m) => [m[0], m[k as 1]!])), size = 0.97 + (pitchMul - 1) * 0.25;
  let phase = 0, cycle = 0, jitter = 0, amp = 1, last = 0, lp = 0, coef: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n, f0 = at(s.pitch, t) * pitchMul * (1 + jitter + Math.sin((i / rate) * 2 * Math.PI * 6.5) * 0.015);
    phase += f0 / rate;
    if (phase >= 1) { phase -= 1; cycle++; jitter = jitter * 0.6 + (r.next() - 0.5) * 0.05 * (0.4 + s.rough); amp = 1 - s.rough * (0.45 * (cycle % 2) + 0.35 * r.next()); }
    // Folds open slowly and snap shut; the snap is what makes a voice bright.
    const open = phase < 0.62 ? 0.5 * (1 - Math.cos((Math.PI * phase) / 0.42)) * (phase < 0.42 ? 1 : 0) + (phase >= 0.42 ? Math.cos((Math.PI * (phase - 0.42)) / 0.4) : 0) : 0;
    const pulse = (open - last) * (rate / f0) * 0.12, noise = (r.next() - 0.5) * s.breath * (0.4 + open * 1.4);
    last = open;
    const tear = 1 - s.rough * 0.35 * (0.5 + 0.5 * Math.sin((i / rate) * 2 * Math.PI * 74)), src = (pulse * amp + noise) * tear;
    if (i % 32 === 0) coef = curves.map((c, k) => { const f = at(c, t) * size, R = Math.exp((-Math.PI * band[k]!) / rate), b = 2 * R * Math.cos((2 * Math.PI * f) / rate); return [b, -R * R, (1 - R) * Math.sqrt(1 - 2 * R * Math.cos((4 * Math.PI * f) / rate) + R * R)]; });
    let v = 0;
    for (let k = 0; k < 4; k++) { const [b, c, g] = coef[k]!, y = g * src + b * y1[k]! + c * y2[k]!; y2[k] = y1[k]!; y1[k] = y; v += y * gain[k]! * (k % 2 ? -1 : 1); }
    out[i] = v * at(s.loud, t);
  }
  let peak = 1e-6;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  // Overdriven like a shout into a cheap microphone, then rounded off a little.
  for (let i = 0; i < n; i++) { const d = Math.tanh((out[i]! / peak) * (1.6 + s.rough * 1.6)); lp += (d - lp) * 0.75; out[i] = lp * 0.9; }
  return out;
}
