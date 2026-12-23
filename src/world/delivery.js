import * as THREE from "three";
import { sweep, curve, merge, V } from "../core/geo.js";
import { clamp, lerp, profile, rng, smooth } from "../core/util.js";
import { textile } from "../core/materials.js";
import { BALL, groundY } from "./index.js";

// [time, x, y, z] of the sleigh. `end`: when the whole team pops out of sight.
const ARRIVE = { end: -0.45, size: 1, keys: [[-5.3, 8.4, 5.0, -2.9], [-4.4, 3.9, 4.8, -2.6], [-3.7, 0.5, 4.2, -2.4], [-3.15, -2.5, 3.5, -1.9], [-2.65, -3.2, 2.3, -0.9], [-2.2, -1.7, 0.75, -0.35], [-1.8, 0.2, 0.02, -0.3], [-1.35, 2.0, 0.6, -0.5], [-0.9, 3.3, 1.8, -1.1], [-0.4, 3.3, 3.3, -2.0], [0.2, 1.6, 4.6, -2.6], [0.8, -1.4, 5.2, -2.8]] };
const RETURN = { end: 42, size: 0.72, keys: [[39.9, -8.6, 3.8, -2.7], [41.0, -4.2, 4.3, -2.7], [42.0, -0.2, 4.6, -2.7], [43.0, 3.8, 4.4, -2.7], [44.2, 8.8, 3.8, -2.7], [45, 12, 4, -2.7]] };
const TOSS = -1.75, LAND = -1.25, LIFE = 1.5, SPARKS = 260, SPRAY = 44, SAMPLES = 420;
const TEAM = [[2.55, 0], [1.6, -0.27], [1.6, 0.27]]; // distance ahead of the sleigh, side; the first one leads

class Flight {
  constructor({ end, size, keys }) {
    const axis = [1, 2, 3].map((d) => keys.map((k) => [k[0], k[d]])); this.end = end; this.size = size; this.t0 = keys[0][0]; this.t1 = keys[keys.length - 1][0];
    this.at = (t) => V(...axis.map((a) => profile(a, t))); this.pts = Array.from({ length: SAMPLES + 1 }, (_, i) => this.at(lerp(this.t0, this.t1, i / SAMPLES)));
    this.arc = [0]; for (let i = 1; i <= SAMPLES; i++) this.arc.push(this.arc[i - 1] + this.pts[i].distanceTo(this.pts[i - 1])); this.stop = this.along(end);
    const r = rng(2512), low = [-2.2, -1.5]; // sparks: some kicked up as snow, some shed along the way, the rest where each one vanishes
    this.sparks = Array.from({ length: SPARKS }, (_, i) => { const spray = i < SPRAY && end < 0, pop = !spray && i > 150, who = i % 4, ahead = who < 3 ? TEAM[who][0] * size : 0;
      const born = spray ? lerp(...low, r()) : pop ? end - 0.08 : lerp(this.t0, end, r()), p = this.at(pop ? this.when(this.stop + ahead) : born), a = r() * 6.28, up = r() * 2 - 1, v = pop ? 0.7 + r() * 1.5 : 0.12 + r() * 0.25, h = Math.sqrt(1 - up * up);
      return { born, p: p.add(V((r() - 0.5) * 0.3, r() * 0.3, (r() - 0.5) * 0.3)), v: spray ? V((r() - 0.3) * 1.6, 0.9 + r() * 1.3, r() * 1.3) : V(Math.cos(a) * h * v, up * v, Math.sin(a) * h * v), g: spray ? 3 : 0.35, s: (spray ? 0.02 : 0.011) + r() * 0.017, f: 7 + r() * 9 }; });
  }
  along(t) { const f = clamp((t - this.t0) / (this.t1 - this.t0)) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(f)); return lerp(this.arc[i], this.arc[i + 1], f - i); }
  #index(s) { let i = 0; while (i < SAMPLES - 1 && this.arc[i + 1] < s) i++; return i + clamp((s - this.arc[i]) / (this.arc[i + 1] - this.arc[i] || 1)); }
  when(s) { return lerp(this.t0, this.t1, this.#index(s) / SAMPLES); }
  /** Position and heading at a distance along the path, so the team bends round corners like a train. */
  place(s, p, ahead) { const f = this.#index(s), i = Math.min(SAMPLES - 1, Math.floor(f)); p.lerpVectors(this.pts[i], this.pts[i + 1], f - i); const j = Math.min(SAMPLES, i + 7), k = Math.max(0, i - 7); ahead.subVectors(this.pts[j], this.pts[k]).normalize(); }
}

/** Felt reindeer and a sleigh. They bring a ball of red yarn (Santa, some assembly required) and later cross the moon once more. */
export class Delivery {
  constructor({ tex }, ball) {
    const cloth = (color, more) => textile(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade, ...more }), { fuzz: 0.7 });
    const m = { fur: cloth(0x8f5a36), cream: cloth(0xf0dfbf), red: cloth(0xb8121b), dark: new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.2 }), gold: new THREE.MeshStandardMaterial({ color: 0xe0a23c, metalness: 1, roughness: 0.28 }), led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.2, 0.8) }) };
    const add = (g, mat, parent) => { const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }, blob = (x, y, z, a, b = a, c = a) => { const g = new THREE.SphereGeometry(1, 18, 12); g.scale(a, b, c); g.translate(x, y, z); return g; };
    this.ball = ball; this.group = new THREE.Group(); this.arrive = new Flight(ARRIVE); this.back = new Flight(RETURN);

    // one reindeer, facing +z, feet at zero
    const both = (f) => merge([-1, 1].map(f)), tube = (pts, r, n = 9, seg = 14) => sweep(curve(pts, seg), r, n);
    const fur = merge([tube([[0, 0.45, -0.3], [0, 0.49, -0.24], [0, 0.48, 0], [0, 0.5, 0.2], [0, 0.52, 0.3]], (t) => 0.04 + 0.115 * Math.pow(Math.sin(Math.PI * clamp(t * 0.86 + 0.09)), 0.5), 16), tube([[0, 0.5, 0.2], [0, 0.66, 0.31], [0, 0.82, 0.36]], (t) => lerp(0.1, 0.062, t), 12), blob(0, 0.86, 0.4, 0.082, 0.078, 0.1), blob(0, 0.83, 0.49, 0.055, 0.05, 0.075), both((s) => blob(s * 0.105, 0.9, 0.34, 0.055, 0.022, 0.03))]);
    const antlers = both((s) => merge([tube([[s * 0.035, 0.92, 0.36], [s * 0.1, 1.04, 0.33], [s * 0.17, 1.12, 0.35], [s * 0.18, 1.25, 0.37]], (t) => lerp(0.017, 0.009, t), 7), tube([[s * 0.09, 1.02, 0.33], [s * 0.08, 1.1, 0.4], [s * 0.09, 1.15, 0.42]], 0.011, 7, 8), tube([[s * 0.16, 1.11, 0.35], [s * 0.23, 1.15, 0.35], [s * 0.25, 1.21, 0.36]], 0.01, 7, 8)]));
    const cream = merge([antlers, blob(0, 0.53, -0.33, 0.05, 0.06, 0.05), blob(0, 0.5, 0.29, 0.085, 0.1, 0.07)]), collar = new THREE.TorusGeometry(0.088, 0.026, 8, 24); collar.rotateX(1.15); collar.translate(0, 0.69, 0.32);
    const eyes = both((s) => blob(s * 0.064, 0.885, 0.462, 0.014, 0.018, 0.012)), nose = blob(0, 0.845, 0.565, 0.024), leg = merge([tube([[0, 0, 0], [0, -0.2, 0.01], [0, -0.38, 0]], (t) => lerp(0.043, 0.024, t), 8, 8)]), hoof = blob(0, -0.4, 0.01, 0.032, 0.03, 0.038), bell = blob(0, 0.59, 0.4, 0.028);
    this.team = TEAM.map(([ahead, side], i) => { const g = new THREE.Group(); this.group.add(g); add(fur, m.fur, g); add(cream, m.cream, g); add(collar, m.red, g); add(eyes, m.dark, g); add(bell, m.gold, g); add(nose, i ? m.dark : m.led, g);
      const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const l = new THREE.Group(); l.position.set(s * 0.07, 0.42, f * 0.2); add(leg, m.fur, l); add(hoof, m.dark, l); g.add(l); return { l, f, s }; }); return { g, legs, ahead, side }; });

    // the sleigh: felt sides, cream trim, brass runners
    this.sleigh = new THREE.Group(); this.group.add(this.sleigh); const side = new THREE.Shape(); side.moveTo(-0.5, 0.2); side.quadraticCurveTo(-0.62, 0.62, -0.7, 0.72); side.quadraticCurveTo(-0.45, 0.68, -0.34, 0.5); side.quadraticCurveTo(0.05, 0.36, 0.3, 0.46); side.quadraticCurveTo(0.52, 0.62, 0.62, 0.55); side.quadraticCurveTo(0.6, 0.28, 0.4, 0.18); side.closePath();
    const hull = new THREE.ExtrudeGeometry(side, { depth: 0.5, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 10 }); hull.translate(0, 0, -0.25); hull.rotateY(-Math.PI / 2); add(hull, m.red, this.sleigh);
    add(both((s) => tube([[s * 0.27, 0.73, -0.7], [s * 0.27, 0.51, -0.34], [s * 0.27, 0.4, 0.02], [s * 0.27, 0.47, 0.3], [s * 0.27, 0.56, 0.6]], 0.03, 8, 20)), m.cream, this.sleigh);
    add(both((s) => merge([tube([[s * 0.24, 0.07, -0.66], [s * 0.24, 0.03, -0.3], [s * 0.24, 0.03, 0.4], [s * 0.24, 0.1, 0.72], [s * 0.24, 0.28, 0.82], [s * 0.24, 0.36, 0.72]], 0.02, 8, 26), tube([[s * 0.24, 0.03, -0.3], [s * 0.24, 0.2, -0.3]], 0.016, 6, 2), tube([[s * 0.24, 0.03, 0.3], [s * 0.24, 0.2, 0.3]], 0.016, 6, 2)])), m.gold, this.sleigh);
    const rein = new THREE.CylinderGeometry(0.011, 0.011, 1, 6); this.reins = [0, 1, 2].map(() => add(rein, m.red, this.group));

    this.sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), SPARKS); this.sparks.frustumCulled = false; this.group.add(this.sparks);
    const tint = [[1.9, 1.3, 0.55], [1.5, 1.6, 1.9], [1.9, 0.5, 0.4], [0.5, 1.7, 0.95]].map((c) => new THREE.Color(...c)), snow = new THREE.Color(0.8, 0.88, 1); for (let i = 0; i < SPARKS; i++) this.sparks.setColorAt(i, i < SPRAY ? snow : tint[[0, 0, 1, 2, 0, 1, 3][i % 7]]);
    this.m = new THREE.Matrix4(); this.a = V(0, 0, 0); this.b = V(0, 0, 0); this.up = V(0, 1, 0); this.eye = V(0, 0, 0);
  }

  /** `narrow` squeezes the route to fit a phone held upright. Returns where the sleigh is, for anyone watching. */
  update(t, narrow, yarn) {
    const F = t < 10 ? this.arrive : this.back, fit = narrow ? 0.54 : 1, flying = t > F.t0 && t < F.end, live = t > F.t0 && t < F.end + LIFE; this.group.visible = live; this.#yarn(t, fit, yarn);
    if (!live) return null;
    const s0 = F.along(t), { a, b } = this, put = (g, ahead, side, lift) => {
      const s = s0 + ahead * F.size; F.place(s, a, b); a.x *= fit; b.x *= fit; const flat = Math.hypot(b.x, b.z) * 0.5; b.y = clamp(b.y, -flat, flat); b.normalize(); /* never stands on end */ a.x += b.z * side * F.size; a.z -= b.x * side * F.size; a.y = Math.max(a.y - (narrow && F === this.back ? 0.95 : 0), groundY(a.x, a.z)) + lift; g.position.copy(a); g.lookAt(this.eye.copy(a).add(b)); const size = F.size * (1 - smooth(F.end - 0.16, F.end, t)); g.visible = flying && size > 0.01; g.scale.setScalar(Math.max(0.01, size)); };
    put(this.sleigh, 0, 0, 0); this.team.forEach(({ g, legs, ahead, side }, i) => { const w = t * 13 + i * 1.9; put(g, ahead, side, Math.abs(Math.sin(w * 0.5)) * 0.07); g.rotateX(Math.sin(w) * 0.07); legs.forEach(({ l, f, s }) => (l.rotation.x = Math.sin(w + (f > 0 ? 0 : 2.4) + s * 0.35) * 0.75 - f * 0.12)); });
    const hitch = (o, p, x, y, z) => p.set(x, y, z).applyQuaternion(o.quaternion).multiplyScalar(o.scale.x).add(o.position), link = (r, from, z0, y0, to, x) => { hitch(from, a, x, y0, z0); hitch(to, b, 0, 0.62, 0.2); r.visible = from.visible && from.scale.x > F.size * 0.8; r.position.lerpVectors(a, b, 0.5); r.scale.set(1, a.distanceTo(b), 1); r.quaternion.setFromUnitVectors(this.up, b.sub(a).normalize()); };
    const [lead, l, r] = this.team.map((x) => x.g); link(this.reins[0], this.sleigh, 0.6, 0.5, l, -0.18); link(this.reins[1], this.sleigh, 0.6, 0.5, r, 0.18); link(this.reins[2], this.sleigh, 0.6, 0.5, lead, 0);
    F.sparks.forEach((k, i) => { const u = t - k.born, z = u < 0 || u > LIFE ? 0 : k.s * smooth(0, 0.08, u) * (1 - smooth(LIFE * 0.45, LIFE, u)) * (i < SPRAY && F.end < 0 ? 1 : 0.65 + 0.5 * Math.sin(u * k.f * 3)); this.sparks.setMatrixAt(i, this.m.makeScale(z, z, z).setPosition(k.p.x * fit + k.v.x * u, Math.max(-0.05, k.p.y + 0.15 + k.v.y * u - k.g * u * u), k.p.z + k.v.z * u)); }); this.sparks.instanceMatrix.needsUpdate = true;
    return flying ? this.sleigh.position : null;
  }
  /** The ball rides in the sleigh, is tossed out and bounces; then everything the thread makes is pulled from it, so it spins and shrinks. */
  #yarn(t, fit, { left, spun, x }) {
    const B = this.ball; B.visible = t > ARRIVE.keys[0][0]; B.children[0].rotation.y = -spun; if (t > LAND + 0.9) { B.position.set(B.position.x + x - BALL.x * left, B.position.y + BALL.y - 0.36 * (1 - left) - BALL.y * left, BALL.z * (1 - left)); B.scale.setScalar(left); return; }
    const k = clamp((t - TOSS) / (LAND - TOSS)), s = lerp(0.62, 1, k), p = this.arrive.at(Math.min(t, TOSS)); p.x *= fit; p.y = Math.max(p.y, groundY(p.x, p.z)) + 0.62;
    const u = Math.max(0, t - LAND), hop = u < 0.5 ? 1.1 * u * (0.5 - u) * 4 : u < 0.8 ? 0.8 * (u - 0.5) * (0.8 - u) * 4 : 0; B.scale.setScalar(s); B.position.lerpVectors(p, BALL, k); B.position.x += (x - BALL.x) * k; B.position.y += Math.sin(k * Math.PI) * 0.95 + hop; B.position.addScaledVector(BALL, -s);
  }
}
