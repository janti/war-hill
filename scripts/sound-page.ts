// node scripts/sound-page.ts - writes sound-test.html (not in git): listen to every shout and pick the good ones.
import { writeFileSync } from 'node:fs';
import { SHOUTS, synthShout } from '../src/game/audio/voice.ts';

const RATE = 32000;
function wav(d: Float32Array): string {
  const b = Buffer.alloc(44 + d.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40);
  d.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2));
  return `data:audio/wav;base64,${b.toString('base64')}`;
}
/** Strongest repetition between 70 and 1100 Hz in the loud middle part. */
function pitch(d: Float32Array): number {
  const a = Math.floor(d.length * 0.3), n = 2048;
  let best = 0, lag = 1;
  for (let l = Math.floor(RATE / 1100); l < RATE / 70; l++) { let s = 0; for (let i = 0; i < n; i++) s += d[a + i]! * (d[a + i + l] ?? 0); if (s > best * 1.08) { best = s; lag = l; } }
  return Math.round(RATE / lag);
}
let html = '<!doctype html><html lang="fi"><meta charset="utf-8"><title>War Hill: karjaisut</title><style>body{font:17px "Trebuchet MS",sans-serif;background:#24303c;color:#f4e8cc;max-width:720px;margin:32px auto;padding:0 16px}section{border-top:2px solid #5c6874;padding:12px 0}button{font:inherit;font-weight:700;padding:8px 16px;margin:4px 6px 4px 0;background:#e9dcbe;border:2px solid #4a3424;cursor:pointer}h2{margin:0 0 6px}</style><h1>Karjaisut</h1><p>Kuuntele ja kerro numerot, jotka kelpaavat. Jokaisesta on matala, keskitaso ja korkea versio.</p>';
Object.entries(SHOUTS).forEach(([id, s], n) => {
  html += `<section><h2>${n + 1}. ${s.name}</h2>`;
  [0.8, 1, 1.22].forEach((m, k) => {
    const d = synthShout(s, RATE, n * 10 + k + 1, m);
    html += `<button onclick="new Audio(this.dataset.s).play()" data-s="${wav(d)}">${n + 1}${'abc'[k]} ${['matala', 'keski', 'korkea'][k]}</button>`;
    if (k === 1) console.log(id.padEnd(8), `${s.time}s`, `rms ${Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length).toFixed(3)}`, `pitch ~${pitch(d)} Hz`, `finite ${d.every(Number.isFinite)}`);
  });
  html += '</section>';
});
writeFileSync('sound-test.html', `${html}</html>`);
