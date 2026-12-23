import { profile, smooth } from "../core/util.js";
// Santa's body as pure functions: other parts (belt, beard, trim) query these so everything sits on the same form.
const R = [[0.4, 1.03], [0.55, 1.0], [0.8, 0.965], [1.0, 0.95], [1.2, 0.945], [1.42, 0.875], [1.66, 0.735], [1.86, 0.56], [2.02, 0.39], [2.14, 0.27]];
export const HEM = 0.42, NECK = 2.12;
export function bodyR(y) { return profile(R, y); }
export function body(theta, y, out, offset = 0) {
  const hem = 1 - smooth(0.42, 0.95, y), r = bodyR(y) * (1 + hem * 0.028 * Math.sin(theta * 9 + 0.7) + 0.008 * Math.sin(theta * 5 + y * 9)) + offset;
  const belly = Math.max(0, Math.cos(theta)) ** 2 * 0.07 * smooth(0.5, 1.05, y) * (1 - smooth(1.15, 1.75, y));
  return out.set(Math.sin(theta) * r, y, Math.cos(theta) * (r * 0.93 + belly));
}
/** Front surface depth of the coat at a given x, y (0 when beside the body). */
export function coatZ(x, y) {
  const r = bodyR(y), s = x / r; if (Math.abs(s) >= 1) return 0;
  return Math.sqrt(1 - s * s) * (r * 0.93 + 0.07 * (1 - s * s) * smooth(0.5, 1.05, y) * (1 - smooth(1.15, 1.75, y)));
}
