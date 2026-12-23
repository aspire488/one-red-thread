import * as THREE from "three";
import { curve, frames, sweep, merge, sculpt, smin, ell, V } from "../core/geo.js";
import { Spring, lerp, smooth, profile, clamp } from "../core/util.js";
import { U, textile, revealDepth } from "../core/materials.js";
import { KnitSurface, hairMaterial } from "./knit.js";
import { buildHead, HEAD_Y, HEAD_Z } from "./head.js";
import { fleece, trimSamples, ballSamples } from "./fleece.js";
import { body, HEM, NECK } from "./form.js";

const HAND = new THREE.Quaternion(), RED = 0xc4161c, DEEP = 0xa90f18, CREAM = 0xf6ead2, PINE = 0x1f5a44;

// Fair Isle chart: every character is one stitch. The error code is knitted into his hem.
const CHART = [
  "x..x..x..x..x..x..x..x..x..x..x..x",
  "..................................",
  ".....x...xxx......x........x......",
  "....xx..x...x....xx....x...x...x..",
  "...x.x..x...x...x.x.....x..x..x...",
  "..x..x..x...x..x..x......xxxxx....",
  ".xxxxxx.x...x.xxxxxx....x..x..x...",
  ".....x..x...x.....x....x...x...x..",
  ".....x...xxx......x........x......",
  "..................................",
  "x..x..x..x..x..x..x..x..x..x..x..x",
];
const inChart = (i, j, j0) => { const row = CHART[CHART.length - 1 - (j - j0)]; return row ? row[((i % 34) + 34) % 34] === "x" : false; };

export class Santa {
  constructor(mats) {
    this.root = new THREE.Group(); this.mats = mats; this.carry = V(0, 1.0, 1.42);
    mats.lidDouble = mats.lid; mats.lid.side = THREE.DoubleSide;
    mats.mouth = textile(new THREE.MeshStandardMaterial({ color: 0x3a0a10, roughness: 0.9 }), { fuzz: 0.2, reveal: true, head: true });
    mats.lip = textile(new THREE.MeshStandardMaterial({ color: 0xc9705c, roughness: 0.8 }), { fuzz: 0.4, reveal: true, head: true });
    this.yarn = mats.yarn(); this.redBack = mats.backing(0x4a060b); this.greenBack = mats.backing(0x0a241b); this.hair = hairMaterial(U);
    this.boots = []; this.trunk = new THREE.Group(); this.root.add(this.trunk);
    this.springs = { yaw: new Spring(38, 8), pitch: new Spring(38, 8), roll: new Spring(38, 8), hatX: new Spring(46, 4.2), hatZ: new Spring(46, 4.2), beard: new Spring(55, 5), belly: new Spring(160, 9), armR: new Spring(42, 9.5), armL: new Spring(30, 9), show: new Spring(42, 9) };
    this.#legs(); this.#coat(); this.#belt();
    this.head = buildHead(mats); this.trunk.add(this.head.group);
    this.#hat(); this.arms = [-1, 1].map((s) => this.#arm(s));
    const shadow = revealDepth();
    this.stitchCount = 0; this.root.traverse((o) => { if (o.isMesh && o.castShadow && !o.isInstancedMesh) o.customDepthMaterial = shadow; if (o.isInstancedMesh && o.material === this.yarn) this.stitchCount += o.count; });
  }
  #knit(opts, parent) { const k = new KnitSurface({ yarn: this.yarn, backing: this.redBack, hair: this.hair, ...opts }); parent.add(k.group); return k; }
  #mesh(g, m, parent) { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; parent.add(x); return x; }

  /** Solid wool roll under the curls, so no knit shows through the pile. */
  #core(ring, rad, tall, parent) {
    const pts = Array.from({ length: 73 }, (_, i) => ring((i / 72) * Math.PI * 2)); this.#mesh(sweep(pts, tall, 10, { flat: rad / tall, up: V(0, 0, 1) }), this.mats.fleece, parent);
  }
  #legs() {
    const boot = sculpt((x, y, z) => {
      let d = ell(x, y, z, 0, -0.05, 0.17, 0.205, 0.16, 0.305);
      d = smin(d, ell(x, y, z, 0, 0.12, -0.03, 0.175, 0.3, 0.18), 0.12);
      return Math.max(d, -0.15 - y);
    }, 96, 72, 0.9);
    const sole = new THREE.LatheGeometry([[0, -0.035], [0.93, -0.035], [1, -0.015], [1, 0.012], [0.94, 0.03], [0, 0.03]].map((p) => new THREE.Vector2(...p)), 64); sole.scale(0.2, 1, 0.3); sole.translate(0, 0, 0.17);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 0.37, 0.18, 0.12); g.rotation.y = s * 0.24; this.root.add(g); this.boots.push(g);
      this.#mesh(boot, this.mats.leather, g);
      const welt = this.#mesh(sole, this.mats.sole ??= textile(new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.8 }), { fuzz: 0.1, reveal: true }), g); welt.position.y = -0.145;
      g.add(fleece(trimSamples((t) => ({ p: V(Math.sin(t) * 0.17, 0.27, Math.cos(t) * 0.175 - 0.03), out: V(Math.sin(t), 0, Math.cos(t)), up: V(0, 1, 0) }), 330, 0.04, 0.055, 5 + s), 0.034, this.mats, 6 + s));
      this.#knit({ nu: 20, nv: 5, color: () => DEEP, point: (u, v, o) => { const a = u * Math.PI * 2; return o.set(s * 0.37 + Math.sin(a) * 0.2, 0.42 + v * 0.22, 0.06 + Math.cos(a) * 0.2); } }, this.root);
    }
  }
  #coat() {
    const nu = 102, nv = 42, front = 10;
    this.coat = this.#knit({
      nu, nv, point: (u, v, o) => body(u * Math.PI * 2, lerp(HEM, NECK, v), o),
      color: (i, j) => (inChart(i + front, j, 3) ? CREAM : RED),
    }, this.trunk);
    const p = V(0, 0, 0), q = V(0, 0, 0);
    this.#core((t) => body(t, HEM + 0.02, V(0, 0, 0), -0.01), 0.058, 0.078, this.trunk);
    this.trunk.add(fleece(trimSamples((t) => { body(t, HEM + 0.02, p); body(t, HEM + 0.02, q, 0.1); return { p: p.clone(), out: q.clone().sub(p).normalize(), up: V(0, 1, 0) }; }, 2500, 0.055, 0.08, 11), 0.037, this.mats, 12));
  }
  #belt() {
    const y = 1.09, h = 0.08, n = 160, pos = [], uv = [], idx = [], sec = [[-h, 0.02], [-h, 0.062], [-h * 0.86, 0.075], [h * 0.86, 0.075], [h, 0.062], [h, 0.02]], p = V(0, 0, 0), stitches = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      sec.forEach(([dy, off], k) => { body(a, y + dy, p, off); pos.push(p.x, p.y, p.z); uv.push((i / n) * 9, k / 5); });
      if (i < n) for (let k = 0; k < 5; k++) { const a0 = i * 6 + k, b0 = a0 + 6; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    }
    let g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.#mesh(g, this.mats.leather, this.trunk);
    for (let i = 0; i < 130; i++) for (const dy of [-0.066, 0.066]) {
      const a = (i / 130) * Math.PI * 2, b = a + 0.026; stitches.push(sweep([body(a, y + dy, V(0, 0, 0), 0.075), body((a + b) / 2, y + dy, V(0, 0, 0), 0.084), body(b, y + dy, V(0, 0, 0), 0.075)], 0.006, 5));
    }
    this.#mesh(merge(stitches), this.mats.cream, this.trunk);
    const rr = (w, hh, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -hh); s.lineTo(w - r, -hh); s.quadraticCurveTo(w, -hh, w, -hh + r); s.lineTo(w, hh - r); s.quadraticCurveTo(w, hh, w - r, hh); s.lineTo(-w + r, hh); s.quadraticCurveTo(-w, hh, -w, hh - r); s.lineTo(-w, -hh + r); s.quadraticCurveTo(-w, -hh, -w + r, -hh); return s; };
    const outer = rr(0.17, 0.13, 0.05); outer.holes.push(rr(0.108, 0.07, 0.026));
    g = new THREE.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.018, bevelSegments: 5, curveSegments: 12 });
    const buckle = new THREE.Group(); buckle.position.copy(body(0, y, V(0, 0, 0), 0.085)); this.trunk.add(buckle);
    this.#mesh(g, this.mats.brass, buckle);
    this.#mesh(sweep(curve([[-0.15, 0, 0.055], [0, 0, 0.045], [0.14, 0, 0.055]], 10), (t) => 0.02 - 0.007 * t, 12), this.mats.brass, buckle);
  }
  #hat() {
    const spine = Array.from({ length: 6 }, () => V(0, 0, 0)); this.hatSpine = spine;
    const RAD = [[0, 1.05], [0.12, 1.0], [0.35, 0.74], [0.55, 0.5], [0.75, 0.3], [1, 0.13]], nv = 34; let P, F;
    const place = (sx, sz) => {
      const rest = [[0, 0.33, -0.04], [0.02, 0.63, -0.07], [0.17, 0.91, -0.07], [0.45, 1.0, -0.01], [0.69, 0.82, 0.08], [0.77, 0.53, 0.15]];
      rest.forEach((r, i) => { const w = [0, 0, 0.1, 0.35, 0.7, 1][i]; spine[i].set(r[0] + sx * w, r[1] - Math.abs(sx) * w * 0.15, r[2] + sz * w); });
      P = curve(spine, nv); F = frames(P, V(0, 0, 1));
    };
    place(0, 0);
    this.hat = this.#knit({
      nu: 56, nv, color: (i, j) => (j === 6 || j === 8 ? CREAM : j === 7 ? (i % 2 ? CREAM : RED) : RED),
      point: (u, v, o) => {
        const k = Math.round(v * nv), a = u * Math.PI * 2, r = profile(RAD, v) * (1 + 0.05 * Math.sin(v * 34) * smooth(0.25, 0.45, v) * (1 - smooth(0.7, 0.95, v)));
        const c = Math.cos(a) * r * 0.5, s = Math.sin(a) * r * 0.525;
        return o.copy(P[k]).addScaledVector(F.N[k], c).addScaledVector(F.B[k], s);
      },
    }, this.head.group);
    this.hatPlace = place;
    this.#core((t) => V(Math.sin(t) * 0.52, 0.4, Math.cos(t) * 0.49 - 0.035), 0.055, 0.076, this.head.group);
    this.head.group.add(fleece(trimSamples((t) => ({ p: V(Math.sin(t) * 0.53, 0.4 - 0.0 * Math.cos(t), Math.cos(t) * 0.5 - 0.035), out: V(Math.sin(t), 0.12, Math.cos(t)).normalize(), up: V(0, 1, 0) }), 1700, 0.055, 0.078, 21), 0.036, this.mats, 22));
    this.pom = new THREE.Group(); this.#mesh(new THREE.SphereGeometry(0.118, 24, 16), this.mats.fleece, this.pom); this.pom.add(fleece(ballSamples(620, 0.118), 0.038, this.mats, 23)); this.head.group.add(this.pom);
  }
  #arm(s) {
    const arm = { s, pts: [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] }, nv = 25; let P, F;
    arm.place = (elbow, wrist) => {
      arm.pts[0].set(s * 0.36, 1.86, 0); arm.pts[1].set(s * 0.66, 1.72, 0.02).lerp(elbow, 0.12); arm.pts[2].copy(elbow); arm.pts[3].copy(wrist);
      P = curve(arm.pts, nv); F = frames(P, V(0, 0, 1)); arm.dir = F.T[nv]; arm.end = P[nv];
    };
    arm.place(V(s * 1.04, 1.45, 0.02), V(s * 1.2, 1.05, 0.25));
    arm.knit = this.#knit({
      nu: 26, nv, color: (i, j) => (j === 19 || j === 21 ? (i % 2 ? CREAM : RED) : j === 20 ? CREAM : RED),
      point: (u, v, o) => { const k = Math.round(v * nv), a = u * Math.PI * 2, r = lerp(0.25, 0.205, smooth(0, 0.7, v)) * (1 + 0.035 * Math.sin(v * 30)) + 0.02 * smooth(0.85, 1, v); return o.copy(P[k]).addScaledVector(F.N[k], Math.cos(a) * r).addScaledVector(F.B[k], Math.sin(a) * r); },
    }, this.trunk);
    // hand frame: +y continues the forearm, thumb towards the body
    const hand = arm.hand = new THREE.Group(); this.trunk.add(hand);
    this.#core((t) => V(Math.sin(t) * 0.2, 0, Math.cos(t) * 0.2), 0.046, 0.072, hand);
    hand.add(fleece(trimSamples((t) => ({ p: V(Math.sin(t) * 0.205, 0.0, Math.cos(t) * 0.205), out: V(Math.sin(t), 0, Math.cos(t)), up: V(0, 1, 0) }), 680, 0.046, 0.075, 31 + s), 0.036, this.mats, 32 + s));
    const cap = (v) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.5) / 0.5), 2.4)));
    this.#knit({ nu: 24, nv: 13, backing: this.greenBack, color: (i, j) => (j === 2 ? CREAM : PINE), point: (u, v, o) => { const a = u * Math.PI * 2, r = lerp(0.14, 0.185, smooth(0, 0.4, v)) * (cap(v) * 0.94 + 0.06); return o.set(Math.sin(a) * r * 1.08, 0.04 + v * 0.42, Math.cos(a) * r * 0.72); } }, hand);
    const thumb = new THREE.Group(); thumb.position.set(-s * 0.11, 0.15, 0.03); thumb.rotation.z = s * 0.85; hand.add(thumb);
    this.#knit({ nu: 13, nv: 7, backing: this.greenBack, color: () => PINE, point: (u, v, o) => { const a = u * Math.PI * 2, r = 0.074 * (cap(v) * 0.92 + 0.08); return o.set(Math.sin(a) * r, v * 0.21, Math.cos(a) * r); } }, thumb);
    arm.grip = new THREE.Object3D(); arm.grip.position.set(-s * 0.06, 0.4, 0.13); hand.add(arm.grip);
    return arm;
  }

  /** pose: {dance, beat, spin, show, wink, raise, belly, wave, yaw, pitch, roll, lookX, lookY, lid, smile, laugh, wind, hold, offer, dip, beam} */
  update(t, dt, pose, last = true) {
    const S = this.springs, h = this.head;
    const yaw = S.yaw.step(pose.yaw, dt), pitch = S.pitch.step(pose.pitch, dt), roll = S.roll.step(pose.roll, dt);
    const laugh = pose.laugh * Math.sin(t * 17), breath = Math.sin(t * 1.55);
    const belly = S.belly.step(laugh * 0.03, dt);
    this.trunk.scale.set(1 + breath * 0.006 + belly, 1 - breath * 0.003 - belly * 0.4, 1 + breath * 0.009 + belly * 1.3);
    this.trunk.rotation.z = Math.sin(t * 0.7) * 0.008; this.trunk.position.y = Math.abs(laugh) * 0.012;
    // dance: two-beat sway, a hop on every beat, feet and arms trading places
    const D = pose.dance, b2 = pose.beat * Math.PI, hop = Math.abs(Math.sin(b2)), side = Math.sin(b2 + 0.35), land = Math.exp(-7 * (pose.beat - Math.floor(pose.beat))) * D;
    this.root.position.set(side * 0.13 * D, hop * 0.15 * D, 0); this.root.rotation.set(0, Math.sin(b2 / 2) * 0.3 * D + pose.spin, -side * 0.085 * D);
    this.trunk.scale.x *= 1 + land * 0.035; this.trunk.scale.z *= 1 + land * 0.045; this.trunk.scale.y *= 1 - land * 0.045 + hop * 0.015 * D;
    this.boots.forEach((g, i) => { const k = Math.max(0, (i ? -1 : 1) * side) * D; g.position.y = 0.18 + k * 0.17; g.rotation.x = -k * 0.45; });
    h.group.rotation.set(pitch + breath * 0.008 - pose.laugh * 0.1 + (hop - 0.5) * 0.14 * D, yaw - Math.sin(b2 / 2) * 0.15 * D, roll + side * 0.11 * D); h.group.position.y = HEAD_Y + breath * 0.007 + laugh * 0.006;
    // hat tip and beard lag behind the head
    this.hatPlace(S.hatX.step(-S.yaw.v * 0.12 - S.roll.v * 0.2 - Math.cos(b2 + 0.35) * 0.2 * D + pose.wind * 0.05 + Math.sin(t * 1.3) * 0.016, dt), S.hatZ.step(-S.pitch.v * 0.16 + Math.sin(t * 0.9) * 0.014 + laugh * 0.03 - (hop - 0.5) * 0.24 * D, dt));
    if (last) this.hat.update(); this.pom.position.copy(this.hatSpine[5]).add(V(0.015, -0.09, 0.01));
    const b = S.beard.step(-S.yaw.v * 0.09 + pose.wind * 0.02 + Math.sin(t * 1.1) * 0.006, dt); U.uSway.value.set(b - Math.cos(b2) * 0.035 * D, laugh * 0.006 + (0.5 - hop) * 0.04 * D, laugh * 0.008);
    // face
    const lid = [clamp(pose.lid), clamp(pose.lid) * (1 - pose.wink)];
    h.upper.forEach((m, i) => (m.rotation.x = lerp(0.62, -0.66, lid[i]) + Math.min(1, pose.smile) * 0.05 - pose.beam * 0.08 - pose.lookY * 0.25)); h.lower.forEach((m, i) => (m.rotation.x = lerp(-0.02, 0.6, lid[i]) - pose.smile * 0.27 - pose.beam * 0.16));
    h.eyes.forEach((e, i) => e.rotation.set(-pose.lookY * 0.4, pose.lookX * 0.45 + (i ? -0.085 : 0.085), 0));
    h.brows.forEach((m, i) => { const s = i ? 1 : -1; m.position.y = 0.275 + pose.smile * 0.012 + (pose.brow - (i ? pose.wink * 1.1 : 0)) * 0.035; m.rotation.z = s * (0.035 - pose.brow * 0.05); });
    h.tache.forEach((m, i) => { const s = i ? 1 : -1; m.rotation.z = s * (0.02 + pose.smile * 0.17 + pose.beam * 0.1 + laugh * 0.03); m.position.y = -0.17 + pose.smile * 0.012 + pose.beam * 0.028; });
    const open = pose.laugh * (0.55 + 0.45 * Math.abs(Math.sin(t * 8.5)));
    h.mouth.scale.x = 0.11 * (1 + pose.beam * 0.55); h.mouth.scale.y = 0.02 + pose.smile * 0.02 + pose.beam * 0.022 + open * 0.05; h.jaw.position.y = -0.262 - open * 0.028 - pose.beam * 0.012; h.lip.position.y = -open * 0.03; h.lip.scale.set(1 + pose.smile * 0.2 + pose.beam * 0.5, 1 + pose.smile * 0.7 + pose.beam * 0.7, 1);
    // arms
    const pump = Math.sin(b2 + 0.2) * D, R = S.armR.step(pose.raise, dt) + pump * 0.22 - 0.12 * D, up = clamp(S.show.step(pose.show, dt) - pump * 0.22 - 0.05 * D, 0, 1.2), L = S.armL.step(pose.belly, dt) * (1 - clamp(up)), wave = pose.wave * Math.sin(t * 5.2);
    const pick = (a, k, c) => a.clone().lerp(c, k), out = Math.sin(clamp(R) * Math.PI) * 0.18;
    this.arms[0].place(pick(V(-1.05, 1.44, 0.02), R, V(-1.17, 1.6, 0.16)), pick(V(-1.2, 1.04, 0.28), R, V(-1.42 + wave * 0.09, 2.13, 0.42)).add(V(-out, 0, out)));
    this.arms[1].place(pick(V(1.05, 1.44, 0.02), L, V(1.27, 1.36, 0.3)).lerp(V(1.2, 1.56, 0.14), up), pick(V(1.2, 1.04, 0.28), L, V(0.9, 1.22, 0.84 + belly)).lerp(V(1.5, 2.02, 0.4), up));
    // both palms under the present: a dip when he catches it, then arms out towards the viewer
    const hold = pose.hold, c = this.carry.set(0, 1.0 + pose.dip, 1.42 + pose.offer * 0.3);
    if (hold > 0) this.arms.forEach((a) => a.place(a.pts[2].clone().lerp(V(a.s * 1.02, 1.28 + pose.dip * 0.5, 0.5), hold), a.pts[3].clone().lerp(V(a.s * 0.4, c.y - 0.15, c.z - 0.34), hold)));
    this.arms.forEach((a, i) => {
      if (last) a.knit.update(); a.hand.position.copy(a.end); a.hand.quaternion.setFromUnitVectors(V(0, 1, 0), i ? a.dir.clone().lerp(V(-0.9, 0.06, 0.3), clamp(L)).normalize() : a.dir);
      if (i === 0) a.hand.rotateZ(-wave * 0.22 - R * 0.1); else a.hand.rotateY(L * 0.35 * (1 - hold)); if (hold > 0) a.hand.quaternion.slerp(HAND.setFromUnitVectors(V(0, 1, 0), V(-a.s * 0.14, 0.04, 1).normalize()), hold);
    });
    if (last) this.root.updateMatrixWorld(true);
  }
}
export { HEAD_Y, HEAD_Z };
