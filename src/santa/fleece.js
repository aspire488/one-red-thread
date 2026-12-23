import * as THREE from "three";
import { sweep, V } from "../core/geo.js";
import { rng } from "../core/util.js";

// Sherpa curl: a fat strand coiled once on itself.
const CURL = (() => {
  const pts = []; for (let i = 0; i <= 9; i++) { const a = (i / 9) * 6.6, r = 0.62 * (1 - i / 17); pts.push(V(Math.cos(a) * r, Math.sin(a) * r, 0.1 + (i / 9) * 0.75)); }
  return sweep(pts, (t) => 0.46 * (1 - t * 0.5), 5, { uvU: 0.4, uvV: 0.4 });
})();

/** Covers sampled surface points with instanced wool curls. `samples`: [{p, n}] */
export function fleece(samples, size, mats, seed = 1) {
  const r = rng(seed), m = new THREE.InstancedMesh(CURL, mats.fleece, samples.length), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), c = new THREE.Color(), Z = V(0, 0, 1);
  samples.forEach(({ p, n }, i) => {
    q.setFromUnitVectors(Z, n); q2.setFromEuler(new THREE.Euler((r() - 0.5) * 1.1, (r() - 0.5) * 1.1, r() * 6.28)); q.multiply(q2);
    const s = size * (0.75 + r() * 0.6); m.setMatrixAt(i, M.compose(p, q, V(s, s, s)));
    const k = 0.8 + r() * 0.22; m.setColorAt(i, c.setRGB(k, k * 0.985, k * 0.95));
  });
  m.receiveShadow = true; m.frustumCulled = false;
  return m;
}
/** Samples a roll of trim that follows a closed ring; ring(theta) returns {p, out, up}. */
export function trimSamples(ring, count, rad, tall, seed) {
  const r = rng(seed), out = [];
  for (let i = 0; i < count; i++) {
    const th = (i / count) * Math.PI * 2 + (r() - 0.5) * 0.08, a = ((i * 0.618) % 1) * Math.PI * 1.5 - Math.PI * 0.75 + (r() - 0.5) * 0.3, f = ring(th);
    const n = f.out.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.up, Math.sin(a));
    out.push({ p: f.p.clone().addScaledVector(f.out, Math.cos(a) * rad).addScaledVector(f.up, Math.sin(a) * tall), n });
  }
  return out;
}
export function ballSamples(count, rad) {
  return Array.from({ length: count }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / count, q = Math.sqrt(1 - y * y), a = i * 2.39996, n = V(Math.cos(a) * q, y, Math.sin(a) * q); return { p: n.clone().multiplyScalar(rad), n }; });
}
