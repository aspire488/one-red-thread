import * as THREE from "three";
import { sweep, V } from "../core/geo.js";
import { clamp, lerp, profile, pulse, smooth, easeInOut } from "../core/util.js";
import { textile } from "../core/materials.js";
import { KnitSurface } from "../santa/knit.js";
import { groundY } from "./index.js";

const HOME = V(-0.82, 0, 1.42), H = 0.6, RED = 0xb8121b, CREAM = 0xf6ead2, COAT = 0x27324e;
const SHAPE = [[0, 0.1], [0.06, 0.17], [0.28, 0.215], [0.52, 0.18], [0.64, 0.145], [0.78, 0.158], [0.92, 0.12], [1, 0.03]];

/** Santa's helper: a knitted penguin who runs the search, watches the knitting, dances, and sends the present over. */
export class Penguin {
  constructor({ yarn, backing, hair, tex }) {
    const cloth = (color) => textile(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade }), { fuzz: 0.6 }), coat = cloth(COAT), orange = cloth(0xe58a2a), red = cloth(RED), white = cloth(CREAM), blush = cloth(0xe88a78), eye = new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.15 });
    this.group = new THREE.Group(); this.group.scale.setScalar(1.2); this.body = new THREE.Group(); this.group.add(this.body);
    const add = (g, m, x, y, z, parent = this.body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }, ball = new THREE.SphereGeometry(1, 20, 14);
    const nu = 40, nv = 32, color = (i, j) => { const u = i / nu, d = Math.min(u, 1 - u) * 2, v = j / nv; return (v > 0.04 && v < 0.6 && d < 0.4 * Math.sqrt(1 - ((v - 0.3) / 0.32) ** 2 || 0)) || (v > 0.67 && v < 0.86 && d > 0.03 && d < 0.36) ? CREAM : COAT; };
    this.knit = new KnitSurface({ nu, nv, yarn, backing, hair, color, point: (u, v, o) => { const a = u * Math.PI * 2, r = profile(SHAPE, v); return o.set(Math.sin(a) * r, 0.03 + v * H, Math.cos(a) * r * 0.94); } }); this.body.add(this.knit.group);
    this.eyes = [-1, 1].map((s) => { const e = add(ball, eye, s * 0.062, 0.503, 0.15); e.scale.set(0.024, 0.03, 0.016); add(ball, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.35, 0.4, 0.8, e).scale.setScalar(0.28); return e; });
    for (const s of [-1, 1]) add(ball, blush, s * 0.098, 0.462, 0.132).scale.set(0.022, 0.016, 0.01);
    const beak = add(new THREE.ConeGeometry(0.036, 0.09, 14), orange, 0, 0.455, 0.175); beak.rotation.x = Math.PI / 2 + 0.12; beak.scale.x = 1.25;
    this.feet = [-1, 1].map((s) => { const f = add(ball, orange, s * 0.085, 0.022, 0.09, this.group); f.scale.set(0.068, 0.024, 0.1); return f; });
    this.wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(s * 0.165, 0.375, 0.01); this.body.add(w); add(ball, coat, s * 0.012, -0.115, 0, w).scale.set(0.032, 0.14, 0.075); return w; });
    // Christmas hat: a cone of wool that flops to one side, fleece brim, pompom
    this.hat = new THREE.Group(); this.hat.position.set(0, 0.565, 0); this.hat.rotation.z = -0.1; this.body.add(this.hat);
    add(sweep([V(0, -0.02, 0), V(0.005, 0.06, 0), V(0.03, 0.13, 0), V(0.09, 0.175, 0.01), V(0.155, 0.15, 0.02)], (t) => lerp(0.142, 0.022, Math.pow(t, 0.8)), 22), red, 0, 0, 0, this.hat);
    const ring = Array.from({ length: 41 }, (_, i) => V(-Math.sin(i / 40 * Math.PI * 2) * 0.142, 0, -Math.cos(i / 40 * Math.PI * 2) * 0.136)); add(sweep(ring, 0.034, 12), white, 0, -0.012, 0, this.hat); add(ball, white, 0.17, 0.135, 0.02, this.hat).scale.setScalar(0.042);
    // a scarf from the same red thread
    add(sweep(Array.from({ length: 41 }, (_, i) => V(-Math.sin(i / 40 * Math.PI * 2) * 0.165, 0, -Math.cos(i / 40 * Math.PI * 2) * 0.157)), 0.026, 10), red, 0, 0.405, 0); const tail = add(sweep([V(0.07, 0.4, 0.15), V(0.085, 0.34, 0.19), V(0.09, 0.26, 0.205)], 0.024, 8), red, 0, 0, 0); tail.scale.z = 1.02;
    this.ground = groundY(HOME.x, HOME.z); this.stitchCount = nu * nv;
  }

  /** A function of time and the shared beat, so replay and seeking need no reset. */
  update(t, cue, beat, D, sleigh, tapped) {
    const p = t + 5; // the search he runs, on its own clock
    const b = beat * Math.PI, typing = Math.max(pulse(p, -5.5, 0.2, 1.0, 0.2), pulse(p, -1.9, 0.12, 0.95, 0.12)), idle = Math.max(0, t - cue.settle) % 24;
    const cheer = Math.max(pulse(tapped, 0, 0.12, 0.7, 0.4), pulse(t, cue.wake + 0.2, 0.2, 0.8, 0.3), pulse(t, 13.1, 0.2, 0.7, 0.3), pulse(t, cue.open + 0.2, 0.2, 1.3, 0.4), t > cue.settle ? pulse(idle, 2.6, 0.2, 1.6, 0.4) : 0), hop = (at, h) => { const k = clamp((t - at) / 0.42); return 4 * k * (1 - k) * h; };
    const twirl = clamp(tapped / 0.75), jump = 0.34 * 4 * twirl * (1 - twirl) + hop(-5.75, 0.1) + hop(-1.2, 0.14) + hop(cue.catch - 1.25, 0.2) + cheer * Math.abs(Math.sin(t * 8)) * 0.07 + Math.abs(Math.sin(b + 0.5)) * 0.15 * D;
    const look = easeInOut(clamp((t - 0.3) / 0.8)), front = smooth(cue.drop - 0.4, cue.drop, t), sad = pulse(p, -2.75, 0.2, 0.45, 0.2), gift = pulse(t, cue.catch - 1.7, 0.3, 0.7, 0.4);
    const yaw = lerp(lerp(0.3, 0.95, look), 0.12, front) + Math.sin(b / 2) * 0.5 * D - 0.9 * gift + 0.45 * pulse(t, cue.catch - 0.3, 0.3, 3.2, 0.6) + (twirl < 1 ? Math.PI * 2 * easeInOut(twirl) : 0);
    this.group.position.set(HOME.x + Math.sin(b) * 0.05 * D, this.ground + jump, HOME.z); this.group.rotation.set(-0.13 * look * (1 - front) + 0.16 * sad + 0.1 * typing, yaw, Math.sin(b + 0.35) * 0.12 * D + Math.sin(t * 1.4) * 0.02);
    const watch = sleigh ? pulse(t, -4.9, 0.4, 3.4, 0.6) : 0; if (watch) { this.group.rotation.y = lerp(yaw, clamp(Math.atan2(sleigh.x - HOME.x, sleigh.z - HOME.z + 5), -1.1, 1.1), watch); this.group.rotation.x -= 0.14 * watch; } // follows the sleigh without turning his back on us
    const squash = 1 + 0.02 * Math.sin(t * 2.1) - 0.05 * D * Math.exp(-6 * (beat - Math.floor(beat))); this.body.scale.set(2 - squash, squash, 2 - squash);
    this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(-typing * (0.95 + 0.25 * Math.sin(t * 26 + i * 2)), 0, s * (0.16 + cheer * (1.7 + 0.35 * Math.sin(t * 18)) + 0.75 * D * (1 + Math.sin(b * 2 + i * Math.PI)) + 0.9 * gift * (i ? 0 : 1))); });
    this.hat.rotation.x = -jump * 0.5; this.feet.forEach((f, i) => (f.rotation.x = jump * 2 * (i ? 1 : 0.6)));
    const blink = pulse((t + 11) % 3.7, 1.2, 0.06, 0.03, 0.09); this.eyes.forEach((e) => (e.scale.y = 0.03 * (1 - 0.9 * Math.max(blink, cheer > 0.6 ? 0.55 : 0))));
  }
}
