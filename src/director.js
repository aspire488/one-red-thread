import * as THREE from "three";
import { V } from "./core/geo.js";
import { smooth, pulse, lerp, clamp, easeInOut } from "./core/util.js";
import { U } from "./core/materials.js";

/** Cue sheet, in seconds. The music runs at 120 bpm, so every half second is a beat; `drop` is where the band comes in. */
export const CUE = { write404: 0.1, unravel: 2.1, knit: 3.0, crown: 8.4, wake: 9.0, raise: 10.0, found: 10.4, laugh: 13.0, drop: 14.0, spin: 18.0, quote: 21.6, present: 24.0, wink: 26.0, finale: 27.5, catch: 32.5, offer: 33.2, open: 34.5, terminal: 36.5, type: 37.5, settle: 44.0 };
export const START = -11, SNAP = -5; // before zero: a search that finds nothing, then from SNAP a delivery
const LOOP = 24, BEAT = 0.5; // after `settle` he idles for a while, then dances again

/** How hard everyone is dancing, 0 to 1. The score uses it too, so the drums follow him. */
export function danceAt(t) { return Math.max(pulse(t, CUE.drop - 0.1, 0.25, 9.6, 0.5), pulse(t, CUE.finale - 0.1, 0.25, 2.9, 0.4), 0.42 * pulse(t, 40.4, 0.3, 3.0, 0.5), t > CUE.settle ? pulse((t - CUE.settle) % LOOP, 11.9, 0.3, 9.4, 0.6) : 0); }

// time, position, target, fov
const SHOTS = [
  [START, [0, 1.95, 8.0], [0, 1.36, 0], 34], [-5.5, [0, 1.9, 7.6], [0, 1.36, 0], 34], [-4.2, [0, 1.6, 8.4], [0, 2.2, 0], 34], [-2.7, [-0.2, 1.25, 8.2], [0, 1.95, 0], 34], [-1.5, [0.2, 1.2, 7.7], [0.25, 1.55, 0], 34], [-0.4, [0.1, 1.6, 7.9], [0.1, 1.95, 0], 34], [0.9, [0, 2.0, 7.3], [0, 1.65, 0], 34], [2.0, [0, 1.85, 6.3], [0, 1.78, 0], 34], [3.3, [0.7, 0.6, 4.3], [0.1, 0.5, 0], 34], [4.9, [1.1, 1.0, 4.2], [0, 1.0, 0], 34], [6.6, [-2.4, 2.0, 4.1], [0, 1.85, 0], 34],
  [8.2, [-0.9, 2.3, 3.3], [0, 2.3, 0], 33], [9.1, [0.25, 2.5, 2.9], [0, 2.42, 0.1], 32], [10.1, [0.42, 2.45, 2.95], [0, 2.4, 0.1], 32], [11.8, [0.5, 1.8, 6.9], [-0.7, 1.9, 0], 34], [13.8, [0, 1.6, 7.9], [-0.3, 1.9, 0], 34],
  [15.0, [0, 1.15, 6.9], [0, 1.85, 0], 34], [17.0, [-2.5, 0.7, 5.9], [0, 1.85, 0], 34], [19.0, [2.3, 0.75, 6.0], [0, 1.85, 0], 34], [20.6, [0.7, 2.3, 5.5], [0, 2.0, 0], 34],
  [22.1, [1.0, 1.75, 8.1], [1.15, 2.1, 0], 34], [24.4, [1.1, 1.85, 7.8], [1.25, 2.15, 0], 34], [26.2, [1.2, 1.95, 7.2], [1.35, 2.2, 0], 34], [28.4, [-0.9, 1.3, 9.1], [0.36, 2.1, 0], 34], [31.2, [1.1, 1.45, 9.1], [0.36, 2.12, 0], 34], [33.6, [0.5, 1.7, 8.9], [0.36, 2.1, 0], 34], [35.9, [-0.2, 1.75, 8.8], [0.36, 2.1, 0], 34],
  [37.5, [-0.6, 1.6, 9.2], [0.36, 2.15, 0], 34], [42.0, [1.3, 1.85, 8.9], [0.36, 2.15, 0], 34], [46, [0.35, 1.65, 9.2], [0.36, 2.15, 0], 34], [999, [0.35, 1.65, 9.2], [0.36, 2.15, 0], 34],
];
/** When each hidden extra was last set off (see surprises.js). */
export const never = () => ({ penguin: -99, elves: [-99, -99], fly: -99, party: -99, flurry: -99, burst: -99 });

function shot(t) {
  let i = 0; while (i < SHOTS.length - 2 && t >= SHOTS[i + 1][0]) i++;
  const K = (n) => SHOTS[clamp(n, 0, SHOTS.length - 1)], a = K(i), b = K(i + 1), dt = b[0] - a[0], u = clamp((t - a[0]) / dt);
  if (i === SHOTS.length - 2) return { p: V(...a[1]), g: V(...a[2]), f: a[3] };
  // cubic Hermite with finite-difference velocities so moves join without a pop
  const vel = (n, k, d) => { if (n <= 0 || n >= SHOTS.length - 2) return 0; const x = K(n - 1), y = K(n + 1); return k === 3 ? (y[3] - x[3]) / (y[0] - x[0]) : (y[k][d] - x[k][d]) / (y[0] - x[0]); };
  const h = (p0, p1, v0, v1) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * v0 * dt + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * v1 * dt; };
  const v = (k) => V(...[0, 1, 2].map((d) => h(a[k][d], b[k][d], vel(i, k, d), vel(i + 1, k, d))));
  return { p: v(1), g: v(2), f: h(a[3], b[3], vel(i, 3), vel(i + 1, 3)) };
}

export class Director {
  constructor({ santa, thread, banner, search, terminal, gift, laptop, penguin, delivery, outro, world, lights, camera }) { Object.assign(this, { santa, thread, banner, search, terminal, gift, laptop, penguin, delivery, outro, world, lights, camera }); this.pointer = new THREE.Vector2(); this.eased = new THREE.Vector2(); this.poke = -99; this.egg = never(); this.focus = 7; }
  /** Advance the whole performance to time t by dt. */
  update(t, dt, last = true) {
    const L = t < CUE.settle ? 0 : (t - CUE.settle) % LOOP, idle = t > CUE.settle ? 1 : 0;
    const knitted = t < CUE.knit ? -0.4 : lerp(-0.1, 3.35, (() => { const k = clamp((t - CUE.knit) / (CUE.crown - CUE.knit)); return lerp(k, easeInOut(k), 0.35); })()), reveal = knitted + 0.45 * smooth(1.95, 2.3, knitted); // skips past his face, so the hat starts as soon as he has a head
    const magic = smooth(CUE.drop - 0.15, CUE.drop + 0.9, t), night = smooth(CUE.knit + 1, CUE.crown, t), egg = this.egg, D = Math.max(danceAt(t), pulse(t, egg.party, 0.3, 7.6, 0.6)), beat = t / BEAT; U.uBeat.value = D * Math.exp(-5 * (beat - Math.floor(beat)));
    U.uTime.value = t; U.uReveal.value = t > CUE.crown + 0.2 ? 20 : reveal; U.uHead.value = U.uReveal.value + 1.1 * smooth(1.92, 2.3, knitted); U.uMagic.value = Math.max(night * 0.24, magic);
    this.eased.lerp(this.pointer, 1 - Math.exp(-dt * 3));
    const poke = t - this.poke, laugh = Math.max(pulse(poke, 0, 0.25, 1.2, 0.7), pulse(t, CUE.laugh, 0.25, 0.8, 0.4), 0.55 * pulse(t, 19.4, 0.3, 1.2, 0.5), 0.8 * pulse(t, 28.2, 0.3, 1.4, 0.5), 0.35 * pulse(t, CUE.open + 0.35, 0.3, 1.1, 0.5), 0.3 * pulse(t, 40.9, 0.3, 1.4, 0.5), idle * pulse(L, 8.2, 0.3, 1.3, 0.8));
    const wave = idle * pulse(L, 2.5, 0.4, 2, 0.6), cycle = idle * (CUE.settle + Math.floor((t - CUE.settle) / LOOP) * LOOP);
    const blink = [9.4, 9.7, 11.7, 23.4, 25.2, 38.2].concat(idle ? [1.5, 4.4, 4.75, 8.0, 10.6, 14.2, 19, 22.5].map((x) => cycle + x) : []).reduce((m, b) => Math.max(m, pulse(t, b, 0.07, 0.02, 0.11)), 0);
    const up = pulse(t, 10.6, 0.6, 1.7, 0.6), show = Math.max(smooth(CUE.drop, CUE.drop + 0.4, t) * (1 - smooth(31, 31.8, t)), D), curious = idle * (pulse(L, 5.2, 0.6, 0.9, 0.6) - pulse(L, 9.8, 0.6, 0.8, 0.6));
    const sky = pulse(t, 31.05, 0.35, 0.9, 0.3), peek = 0.7 * pulse(t, CUE.catch, 0.15, 0.2, 0.3) + 0.7 * pulse(t, CUE.open - 0.1, 0.15, 0.25, 0.3), hold = smooth(31.4, 32.15, t) * (1 - smooth(CUE.settle + 0.15, CUE.settle + 0.8, t)), landed = Math.max(0, t - CUE.catch), dip = -0.2 * Math.exp(-5 * landed) * Math.sin(landed * 11);
    const beam = Math.max(pulse(t, 32.9, 0.4, 2.8, 0.6), 0.8 * pulse(t, 39.8, 0.4, 3.4, 0.6)); // the big smile: cheeks, eyes and brows together
    const awake = smooth(CUE.wake, CUE.wake + 0.4, t), reading = pulse(t, 23.2, 0.4, 1.7, 0.4), wink = Math.max(pulse(t, CUE.wink, 0.1, 0.35, 0.16), pulse(t, 33.75, 0.1, 0.35, 0.16), pulse(t, 40.5, 0.12, 0.75, 0.18), idle * pulse(L, 11.2, 0.1, 0.3, 0.16));
    const pose = {
      dance: D, beat, hold, dip, beam, offer: smooth(CUE.offer, CUE.offer + 0.9, t), spin: Math.PI * 2 * easeInOut(clamp((t - CUE.spin) / 1.1)), show, wink,
      raise: smooth(CUE.raise, CUE.raise + 0.8, t) * (1 - 0.95 * pulse(t, CUE.present - 0.2, 0.6, 2.5, 0.5)), belly: smooth(CUE.settle + 0.3, CUE.settle + 1.2, t), wave,
      yaw: -0.12 * pulse(t, 9.7, 0.3, 0.3, 0.3) - 0.3 * up - 0.3 * sky + 0.34 * reading + curious * 0.28 + this.eased.x * 0.16 * awake, pitch: 0.12 * (1 - awake) - 0.12 * up + 0.04 * sky + 0.13 * peek + 0.1 * pulse(t, 40.55, 0.25, 0.2, 0.35) - this.eased.y * 0.06 * awake + 0.02, roll: 0.07 * pulse(t, 33.0, 0.5, 2.4, 0.6) + 0.12 * pulse(t, 40.4, 0.25, 0.85, 0.4) + 0.09 * pulse(t, CUE.wink - 0.1, 0.25, 0.5, 0.4) + curious * 0.05 + idle * 0.035 * Math.sin(t * 0.45),
      lookX: -0.75 * up - 0.8 * sky + curious * 0.7 + 0.6 * reading + 0.5 * pulse(t, 9.75, 0.1, 0.16, 0.1) - 0.5 * pulse(t, 10.15, 0.1, 0.16, 0.1) + this.eased.x * 0.7 * awake, lookY: 0.7 * up - 0.2 * sky - 0.8 * peek + this.eased.y * 0.4 * awake,
      lid: awake * (1 - blink) * (1 - laugh * 0.28), smile: Math.max(0.55 * smooth(10.0, 10.6, t), 0.95 * magic, laugh, 1.1 * beam), brow: Math.max(0.9 * up, 0.9 * sky, 0.6 * peek, 0.6 * beam, pulse(t, 9.1, 0.12, 0.45, 0.4), 0.45 * D, curious ** 2 * 0.6, wave * 0.5), laugh, wind: Math.sin(t * 0.5) * 0.7 + pulse(t, CUE.drop, 0.3, 0.5, 1.4) * 1.5 + pulse(poke, 0, 0.2, 0.3, 1.2),
    };
    this.santa.update(t, dt, pose, last); if (last) this.world.dance(beat, D, smooth(CUE.knit, CUE.knit + 0.4, t) * (1 - smooth(CUE.crown - 0.4, CUE.crown, t)));
    this.world.snow.material.uniforms.uGust.value = pulse(t, CUE.drop, 0.5, 0.2, 2.2) + pulse(poke, 0, 0.35, 0.1, 1.6) + 1.6 * pulse(t, egg.flurry, 0.8, 3.6, 2.4);

    const portrait = this.camera.aspect < 1, drawn = smooth(CUE.write404, 1.8, t), used = smooth(CUE.knit, CUE.crown, t), ball = { left: 1 - 0.08 * drawn - 0.42 * used, spun: 7 * drawn + 34 * used, x: portrait ? 1.6 : 1.98 }; // the yarn ball turns into Santa
    const grip = this.santa.arms[0].grip.getWorldPosition(V(0, 0, 0));
    const place = portrait ? { x: -0.95, y: 4.35, z: 0.2, s: 0.5, behind: 1.05 } : { x: -4.0, y: 2.98, z: 0.1, s: 0.55, behind: 0 }; // on phones the thread passes behind his hat
    const write = t < CUE.found ? 0 : Math.max(0.005, easeInOut(clamp((t - CUE.found) / 2.9))), let_go = smooth(CUE.drop, CUE.drop + 0.35, t); // he drops the end to dance
    grip.lerp(portrait ? V(1.25, 3.7, -0.3) : V(-1.72, 2.35, 0.1), let_go); if (portrait) place.behind *= 1 - let_go;
    const aside = 5 * smooth(CUE.terminal - 1, CUE.terminal, t) * (1 - smooth(CUE.settle + 0.5, CUE.settle + 1.7, t)), done = 5 * smooth(CUE.settle, CUE.settle + 1, t); // one message at a time: his quote makes way for the terminal, then has the last word
    this.banner.update(t, dt, { shown: t > CUE.quote, wind: pose.wind, place: portrait ? { x: 0.1, y: 6.55 + aside, z: 0.1, s: 0.98, ry: 0 } : { x: 3.2, y: 3.45 + aside, z: 0.35, s: 1, ry: -0.13 } }, last);
    const snap = Math.max(0, t - SNAP); // the terminal is hauled up out of sight, and bells answer
    this.search.update(t, dt, { shown: t > START + 0.1 && t < SNAP + 1, wind: 0, place: { x: 0, y: (portrait ? 3.0 : 2.54) - 0.9 * snap + 13 * snap * snap, z: 2.2, s: portrait ? 1.12 : Math.min(1, this.camera.aspect / 1.2), ry: 0 } }, last);
    this.terminal.update(t, dt, { shown: t > CUE.terminal && t < CUE.settle + 1.2, wind: pose.wind, place: portrait ? { x: 0.1, y: 6.55 + done, z: -0.05, s: 0.98, ry: 0 } : { x: 3.2, y: 3.45 + done, z: 0.3, s: 1, ry: -0.13 } }, last);
    if (last) { this.terminal.type(Math.round(clamp((t - CUE.type) / 2.5) * this.terminal.typing.length)); this.search.type(Math.round(12 * (clamp(t - SNAP + 5.25) + clamp((t - SNAP + 4) / 0.9)) + 14 * clamp((t - SNAP + 2.75) / 0.3) + 16 * clamp((t - SNAP + 1.75) / 0.9))); this.gift.update(t, CUE, this.santa.trunk.localToWorld(this.santa.carry.clone()), beat, D); const again = t - egg.fly, sleigh = this.delivery.update(again < 5 ? 39.9 + again : t, portrait, ball); /* tap the moon and they pass over once more */ this.penguin.update(t, CUE, beat, D, sleigh, t - egg.penguin); this.outro.update(t, CUE, beat, D, portrait, egg.elves, pulse(t, egg.flurry, 0.8, 3.6, 2.4)); this.laptop.update(t); }
    if (last) this.thread.update(t, { draw: drawn, ball, unravel: clamp((t - CUE.unravel) / 1.3), reveal: Math.max(0.1, reveal), write, ribbon: pulse(t, CUE.drop + 0.1, 0.9, 12.4, 1.5), dance: D, grip, place, hidden: t > CUE.crown + 0.9 && t < CUE.found });
    this.thread.mat.emissiveIntensity = lerp(0.5, 0.16, smooth(3, 6, t)) + (write > 0 ? 0.25 : 0);

    const { key, rim, fill, warm } = this.lights;
    key.intensity = lerp(0.9, 2.7, Math.max(night, 0.75 * (1 - smooth(-0.2, 0.8, t)))); rim.intensity = lerp(0.5, 3.0, U.uMagic.value); fill.intensity = lerp(0.3, 0.55, night); warm.intensity = (2.2 + U.uBeat.value * 2) * magic * (0.92 + 0.08 * Math.sin(t * 2.3));
    const lit = smooth(CUE.open, CUE.open + 0.3, t) * (1 - smooth(CUE.settle, CUE.settle + 1, t)); warm.position.set(1.9, 1.3, 2.1).lerp(V(0, 1.85, 1.75), lit); warm.intensity += lit * 0.5; // light spills out of the box
    // camera: choreographed move + breathing drift + pointer parallax, pulled back on narrow screens
    const s = shot(t), wide = smooth(11, 13.8, t), a = this.camera.aspect, need = portrait ? lerp(1.35, 1.32, wide) + Math.max(0, 0.62 - a) * 1.3 : lerp(1, Math.max(1, 1.76 / a), wide);
    if (portrait) s.p.z *= lerp(1.3, 1, smooth(2.0, 3.6, t)) - 0.2 * pulse(t, SNAP - 0.6, 1.2, 3.8, 1); const dir = s.p.clone().sub(s.g).multiplyScalar(need); s.p.copy(s.g).add(dir); if (portrait) { const sign = smooth(CUE.quote - 0.6, CUE.quote + 1, t); s.p.x *= 1 - wide * 0.8; s.g.x *= 1 - wide; s.g.y += lerp(0.28, 1.3, sign) * wide; s.p.y += lerp(0.2, 0.7, sign) * wide; s.p.z += 1.5 * sign; }
    s.p.x += Math.sin(t * 0.21) * 0.07 * wide + this.eased.x * 0.42; s.p.y += Math.sin(t * 0.27) * 0.035 * wide + this.eased.y * 0.2; s.p.y = Math.max(s.p.y, 0.45);
    this.camera.position.copy(s.p); this.camera.fov = s.f - U.uBeat.value * 0.45; this.camera.updateProjectionMatrix(); this.camera.lookAt(s.g);
    const want = t < SNAP + 0.4 ? s.p.z - 2.2 : t < -0.6 ? s.p.z + 0.6 : t < 2.8 ? s.p.z - 1.9 : s.p.distanceTo(V(0, s.g.y, 0.55 + 0.85 * pose.hold)); this.focus = t < START + 0.1 ? want : lerp(this.focus, want, 1 - Math.exp(-dt * 5));
    return { focus: this.focus, aperture: lerp(1, 0.72, wide), time: t, fade: smooth(START, START + 0.6, t) };
  }
}
