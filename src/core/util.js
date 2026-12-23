// Deterministic randomness, noise and easing. Everything visual is seeded so every run is identical.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
/** Bell pulse: rises over `a`, holds, falls over `b`. */
export const pulse = (t, start, a, hold, b) => smooth(start, start + a, t) * (1 - smooth(start + a + hold, start + a + hold + b, t));

/** Smooth interpolation through [x, y] pairs. */
export function profile(pairs, x) {
  if (x <= pairs[0][0]) return pairs[0][1];
  const last = pairs[pairs.length - 1];
  if (x >= last[0]) return last[1];
  let i = 0;
  while (x > pairs[i + 1][0]) i++;
  const p0 = pairs[Math.max(0, i - 1)], p1 = pairs[i], p2 = pairs[i + 1], p3 = pairs[Math.min(pairs.length - 1, i + 2)];
  const h = p2[0] - p1[0], t = (x - p1[0]) / h;
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h, m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v) * 2 - 1;
}

/** Damped spring; stable for the fixed sub-steps the director uses. */
export class Spring {
  constructor(k = 60, d = 7, x = 0) { Object.assign(this, { k, d, x, v: 0 }); }
  step(target, dt) { this.v += (this.k * (target - this.x) - this.d * this.v) * dt; this.x += this.v * dt; return this.x; }
}
