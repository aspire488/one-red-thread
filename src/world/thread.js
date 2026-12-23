import * as THREE from "three";
import { V } from "../core/geo.js";
import { lerp, smooth, clamp } from "../core/util.js";
import { textile } from "../core/materials.js";
import { BALL, groundY } from "./index.js";
import { bodyR } from "../santa/form.js";

const N = 700, RAD = 9;
const resample = (pts, n = N) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, "centripetal").getSpacedPoints(n);

// Both words are single, uninterrupted strokes.
const four = (o) => [[0.6, -0.14], [0.62, 0.3], [0.62, 0.8], [0.58, 1.14], [0.42, 0.92], [0.2, 0.62], [0.02, 0.42], [0.1, 0.34], [0.5, 0.35], [0.95, 0.36]].map(([x, y]) => [x + o, y]);
const S404 = [[-1.0, -0.12], [-0.8, -0.36], [0.1, -0.4], [0.5, -0.32], ...four(0), [1.2, 0.3], [1.34, 0.06], [1.62, -0.12], [1.92, 0.06], [2.03, 0.5], [1.91, 0.95], [1.63, 1.13], [1.36, 0.93], [1.26, 0.5], [1.36, 0.06], [1.64, -0.14], [2.05, -0.32], [2.5, -0.4], [2.7, -0.3], ...four(2.2)];
const FOUND = [[-0.75, 0.16], [-0.35, 0.02], [0, 0.32], [0.24, 0.98], [0.2, 1.36], [0.03, 1.36], [-0.02, 0.9], [0.0, 0.1], [-0.02, -0.5], [0.12, -0.58], [0.2, -0.25], [0.12, 0.02], [0.34, 0.1], [0.62, 0.42], [0.88, 0.55], [0.66, 0.5], [0.56, 0.24], [0.7, 0.0], [0.95, 0.06], [1.02, 0.34], [0.88, 0.54], [1.1, 0.46], [1.32, 0.55], [1.29, 0.18], [1.42, -0.01], [1.62, 0.12], [1.74, 0.54], [1.73, 0.12], [1.86, 0.0], [2.02, 0.16], [2.12, 0.54], [2.13, 0.02], [2.2, 0.34], [2.4, 0.55], [2.56, 0.42], [2.57, 0.1], [2.7, 0.0], [2.9, 0.16], [3.1, 0.46], [3.35, 0.55], [3.12, 0.52], [2.96, 0.24], [3.1, 0.0], [3.34, 0.1], [3.46, 0.5], [3.5, 1.4], [3.5, 0.3], [3.62, 0.0], [3.9, 0.12]];

/** One continuous red thread that is, in turn: a lost error code, the yarn that knits Santa, and the word "found". */
export class RedThread {
  constructor(tex) {
    const g = (this.geo = new THREE.BufferGeometry()), idx = [], uv = [];
    this.pos = new Float32Array((N + 1) * (RAD + 1) * 3); this.nor = new Float32Array(this.pos.length);
    for (let i = 0; i <= N; i++) for (let j = 0; j <= RAD; j++) { uv.push(j / RAD + i * 0.09, i * 0.06); if (i < N && j < RAD) { const a = i * (RAD + 1) + j, b = a + RAD + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mat = textile(new THREE.MeshStandardMaterial({ color: 0xd8141b, emissive: 0xc00a10, emissiveIntensity: 0.15, roughness: 0.85, map: tex.roving.shade, normalMap: tex.roving.normal, normalScale: new THREE.Vector2(1, 1) }), { fuzz: 0.8 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.lost = resample([[BALL.x, BALL.y + 0.3, BALL.z], [2.12, 0.95, 1.1], [2.16, 1.4, 1.55], [1.95, 1.74, 1.85], ...S404.map(([x, y]) => [(x - 1.63) * 0.92, y * 0.92 + 1.5, 1.9]).reverse()]); /* pulled out of the ball; 404 reads the same drawn backwards */ this.word = resample(FOUND);
    this.pts = this.lost.map((p) => p.clone()); this.tmp = V(0, 0, 0);
  }
  /** Loose yarn from the ball, winding up around Santa to the row being knitted. */
  #knitting(k, reveal, t, out, ball) {
    const top = Math.min(reveal, 3.35), a0 = 0.35;
    if (k < a0) { const u = k / a0, s = u * u * (3 - 2 * u); out.set(lerp(ball.x, 1.35, s), 0, lerp(BALL.z, 0.55, s)); const x = out.x + Math.sin(u * 9) * 0.12 * Math.sin(u * 3.14); out.x = x; out.z += Math.sin(u * 7 + 1) * 0.2 * Math.sin(u * 3.14); out.y = Math.max(groundY(out.x, out.z) + 0.035, lerp(0.66 * ball.left, 0.05, smooth(0, 0.18, u))) + smooth(0.55, 1, u) * Math.max(0.1, top - 0.5) * 0.6; return; }
    const u = (k - a0) / (1 - a0), a = 1.2 + u * (2 + t * 2.4), /* anchored on the ball side, so the loose end never crosses his face */ y = lerp(Math.max(0.12, top - 0.2), top, u), r = lerp(1.5, Math.max(y > 2.05 ? 0.62 : bodyR(Math.max(0.45, y)) + 0.1, 0.12), smooth(0, 0.9, u));
    out.set(Math.sin(a) * r, y + Math.sin(a * 2 + t * 3) * 0.02, Math.cos(a) * r); if (u < 0.12) out.lerp(V(1.35, Math.max(0.1, top - 0.5) * 0.6 + 0.05, 0.55), 1 - u / 0.12);
  }
  /** Drifts in over the trees, writes the word, and its loose end comes to rest in his mitten. */
  #written(k, grip, place, t, out) {
    const a = 0.13, b = 0.86, c = 0.955, w0 = this.word[0], w1 = this.word[N], ex = place.x + w1.x * place.s, ey = place.y + w1.y * place.s;
    if (k < a) { const u = k / a; out.set(place.x + w0.x * place.s - (1 - u) * 2.6, place.y + w0.y * place.s - Math.sin(u * Math.PI) * 0.22 + (1 - u) * 0.25, place.z - (1 - u) * 0.8); }
    else if (k < b) { const p = this.word[Math.round(((k - a) / (b - a)) * N)]; out.set(place.x + p.x * place.s, place.y + p.y * place.s, place.z); }
    else if (k < c) { const u = (k - b) / (c - b), s = u * u * (3 - 2 * u); out.set(lerp(ex, grip.x, u), lerp(ey, grip.y, s) - Math.sin(u * Math.PI) * 0.16 * (1 - u * 0.4), lerp(place.z, grip.z, s) - Math.sin(u * Math.PI) * place.behind); }
    else { const u = (k - c) / (1 - c); out.set(grip.x + Math.sin(u * 5) * 0.05 + Math.sin(t * 1.3 - u * 2) * 0.02 * u, grip.y - u * 0.42, grip.z + 0.03 * Math.sin(u * 3)); return; }
    out.y += Math.sin(t * 0.9 + out.x * 2) * 0.012; out.z += Math.sin(t * 0.7 + out.x * 2.4) * 0.02;
  }
  /** A dance ribbon: loops round his waist, dipping and rising on the beat, and settles on the snow when he stops. */
  #ribbon(k, t, D, out) {
    const a = k * Math.PI * 6 - t * 3.4, r = 1.5 + 0.35 * Math.sin(k * 9 + t), lift = 0.15 + 0.85 * D; out.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    out.y = Math.max(groundY(out.x, out.z) + 0.04, 0.06 + lift * (k * 1.15 + 0.16 * Math.sin(a * 2 + t * Math.PI * 2)) - (1 - D) * 0.2);
  }
  update(t, s) {
    // s: {draw, ball, unravel, reveal, write, grip, place, ribbon, dance, hidden}
    const P = this.pts, q = this.tmp;
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      if (s.write > 0) { this.#written(k, s.grip, s.place, t, P[i]); if (s.ribbon > 0) { const m = smooth(0, 1, clamp(s.ribbon * 1.6 - k * 0.6)); this.#ribbon(k, t, s.dance, q); P[i].lerp(q, m); P[i].z += Math.sin(m * Math.PI) * 0.7; } continue; }
      P[i].copy(this.lost[i]); P[i].x += (s.ball.x - BALL.x) * (1 - smooth(0, 0.1, k)); P[i].y += Math.sin(t * 1.4 + k * 14) * 0.008;
      const m = smooth(0, 1, clamp(s.unravel * 2.1 - (1 - k) * 1.1));
      if (m > 0) { this.#knitting(k, s.reveal, t, q, s.ball); P[i].lerp(q, m); const w = Math.sin(m * Math.PI); P[i].x += Math.sin(k * 23 + t * 3) * 0.22 * w; P[i].y += Math.cos(k * 19 + t * 2.4) * 0.26 * w; P[i].z += Math.sin(k * 15) * 0.4 * w; }
    }
    const shown = s.write > 0 ? s.write : s.draw; this.geo.setDrawRange(0, Math.floor(N * clamp(shown)) * RAD * 6); this.mesh.visible = shown > 0.004 && !s.hidden;
    this.#skin(s.write > 0 ? 0.021 : 0.026);
  }
  #skin(r) {
    const P = this.pts, T = V(0, 0, 0), L = V(0, 0, 0), n = V(0, 0, 1), b = V(0, 0, 0); T.subVectors(P[1], P[0]).normalize(); n.addScaledVector(T, -n.dot(T)).normalize(); L.copy(T); const q = new THREE.Quaternion();
    for (let i = 0; i <= N; i++) {
      T.subVectors(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)]); if (T.lengthSq() < 1e-12) T.copy(L); T.normalize();
      n.applyQuaternion(q.setFromUnitVectors(L, T)); n.addScaledVector(T, -n.dot(T)).normalize(); b.crossVectors(T, n); L.copy(T);
      for (let j = 0; j <= RAD; j++) { const a = (j / RAD) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = (i * (RAD + 1) + j) * 3; const rr = r * (0.8 + 0.3 * Math.abs(Math.cos(1.5 * a + i * 0.21))); // three plies, twisted
        for (let d = 0; d < 3; d++) { const v = n.getComponent(d) * c + b.getComponent(d) * s; this.nor[o + d] = v; this.pos[o + d] = P[i].getComponent(d) + v * rr; } }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}
