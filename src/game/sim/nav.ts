export const TILE = 32;
export type Pass = (tx: number, ty: number) => boolean;
/** Step cost of a tile, 1 or more. */
export type Cost = (tx: number, ty: number) => number;
export type Pt = [number, number];

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]] as const;

/** Grid A*. Takes and returns tile coordinates; goes to the nearest reachable tile when the goal is blocked. */
export function findTiles(w: number, h: number, pass: Pass, sx: number, sy: number, gx: number, gy: number, toll?: Cost): Pt[] | null {
  const n = w * h, start = sy * w + sx;
  const g = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const heap: number[] = [], f: number[] = [];
  const push = (id: number, cost: number): void => {
    let i = heap.length;
    heap.push(id); f.push(cost);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (f[p]! <= f[i]!) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!]; [f[p], f[i]] = [f[i]!, f[p]!];
      i = p;
    }
  };
  const pop = (): number => {
    const top = heap[0]!, lh = heap.pop()!, lf = f.pop()!;
    if (heap.length) {
      heap[0] = lh; f[0] = lf;
      for (let i = 0; ;) {
        let m = i;
        const l = 2 * i + 1, r = l + 1;
        if (l < f.length && f[l]! < f[m]!) m = l;
        if (r < f.length && f[r]! < f[m]!) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!]; [f[m], f[i]] = [f[i]!, f[m]!];
        i = m;
      }
    }
    return top;
  };
  const hx = (x: number, y: number): number => { const a = Math.abs(x - gx), b = Math.abs(y - gy); return Math.max(a, b) + 0.414 * Math.min(a, b); };
  g[start] = 0;
  push(start, hx(sx, sy));
  let best = start, bestH = hx(sx, sy);
  while (heap.length) {
    const c = pop();
    if (closed[c]) continue;
    closed[c] = 1;
    const x = c % w, y = (c / w) | 0, d = hx(x, y);
    if (d < bestH) { bestH = d; best = c; }
    if (x === gx && y === gy) break;
    for (const [dx, dy, cost] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !pass(nx, ny)) continue;
      if (dx && dy && (!pass(x + dx, y) || !pass(x, y + dy))) continue;
      const id = ny * w + nx, ng = g[c]! + cost * (toll ? toll(nx, ny) : 1);
      if (ng < g[id]! - 1e-4) { g[id] = ng; from[id] = c; push(id, ng + hx(nx, ny)); }
    }
  }
  if (best === start) return sx === gx && sy === gy ? [] : null;
  const out: Pt[] = [];
  for (let c = best; c !== start; c = from[c]!) out.push([c % w, (c / w) | 0]);
  return out.reverse();
}

/** True when a body of radius r can walk the straight line. */
export function clearWalk(pass: Pass, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1) return true;
  const ux = (x1 - x0) / d, uy = (y1 - y0) / d;
  for (let t = 0; t <= d; t += 8) {
    const x = x0 + ux * t, y = y0 + uy * t;
    for (const s of [-r, r]) if (!pass(Math.floor((x - uy * s) / TILE), Math.floor((y + ux * s) / TILE))) return false;
  }
  return true;
}

/** Smoothed world-space path, or null when there is no way at all. */
export function findPath(w: number, h: number, pass: Pass, x0: number, y0: number, x1: number, y1: number, r: number, toll?: Cost): Pt[] | null {
  const cl = (v: number, m: number): number => Math.max(0, Math.min(m - 1, Math.floor(v / TILE)));
  const gx = cl(x1, w), gy = cl(y1, h);
  // A shortcut may not cross anything slower than its own two ends, or it would swim past the bridge.
  const clear = (ax: number, ay: number, bx: number, by: number): boolean => {
    if (!toll) return clearWalk(pass, ax, ay, bx, by, r);
    const max = Math.max(toll(cl(ax, w), cl(ay, h)), toll(cl(bx, w), cl(by, h)));
    return clearWalk((x, y) => pass(x, y) && toll(x, y) <= max, ax, ay, bx, by, r);
  };
  if (pass(gx, gy) && clear(x0, y0, x1, y1)) return [[x1, y1]];
  const tiles = findTiles(w, h, pass, cl(x0, w), cl(y0, h), gx, gy, toll);
  if (!tiles) return null;
  const pts = tiles.map(([x, y]): Pt => [x * TILE + TILE / 2, y * TILE + TILE / 2]);
  const last = tiles.at(-1);
  if (last && last[0] === gx && last[1] === gy) {
    const c = pts.at(-1)!, m = TILE / 2 - r;
    c[0] = Math.max(c[0] - m, Math.min(c[0] + m, x1)); c[1] = Math.max(c[1] - m, Math.min(c[1] + m, y1));
  }
  const out: Pt[] = [];
  let cx = x0, cy = y0, i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 14);
    while (j > i && !clear(cx, cy, pts[j]![0], pts[j]![1])) j--;
    out.push(pts[j]!);
    [cx, cy] = pts[j]!;
    i = j + 1;
  }
  return out;
}
