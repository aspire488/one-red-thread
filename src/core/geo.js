import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const merge = (list) => mergeGeometries(list, false);

/** Catmull-Rom resample of control points given as [x,y,z] arrays or Vector3s. */
export function curve(points, n) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : V(...p))), false, "centripetal");
  return Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n));
}

/** Rotation-minimising frames along a polyline. */
export function frames(pts, up) {
  const T = pts.map((_, i) => pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize());
  let n = (up ? up.clone() : Math.abs(T[0].y) < 0.9 ? V(0, 1, 0) : V(0, 0, 1));
  n.addScaledVector(T[0], -n.dot(T[0])).normalize();
  const N = [n.clone()], B = [T[0].clone().cross(n)], q = new THREE.Quaternion();
  for (let i = 1; i < pts.length; i++) {
    n = n.clone().applyQuaternion(q.setFromUnitVectors(T[i - 1], T[i]));
    n.addScaledVector(T[i], -n.dot(T[i])).normalize();
    N.push(n.clone()); B.push(T[i].clone().cross(n));
  }
  return { T, N, B };
}

/**
 * Parallel-transport sweep of a round (optionally flattened) section.
 * uv.x winds around the strand (plus twist), uv.y runs along it, so aligned-fibre textures follow the form.
 */
export function sweep(pts, radius, radial = 6, { flat = 1, up = null, twist = 0, uvU = 1, uvV = 1 } = {}) {
  const { N, B } = frames(pts, up), n = pts.length - 1;
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = typeof radius === "function" ? radius(t) : radius;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), rr = r;
      const nx = N[i].x * c * flat + B[i].x * s, ny = N[i].y * c * flat + B[i].y * s, nz = N[i].z * c * flat + B[i].z * s;
      pos.push(pts[i].x + nx * rr, pts[i].y + ny * rr, pts[i].z + nz * rr);
      const mx = (N[i].x * c) / flat + B[i].x * s, my = (N[i].y * c) / flat + B[i].y * s, mz = (N[i].z * c) / flat + B[i].z * s, l = Math.hypot(mx, my, mz);
      nor.push(mx / l, my / l, mz / l);
      uv.push((j / radial) * uvU + t * twist, t * uvV);
      if (i < n && j < radial) { const a0 = i * (radial + 1) + j, b0 = a0 + radial + 1; idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Fill a per-vertex attribute with a constant or callback(positionVector, index). */
export function paint(g, name, size, fn) {
  const p = g.attributes.position, out = new Float32Array(p.count * size), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = fn(v, i); for (let k = 0; k < size; k++) out[i * size + k] = size === 1 ? r : r[k]; }
  g.setAttribute(name, new THREE.BufferAttribute(out, size));
  return g;
}

/** Sculpt: shrink-wraps a sphere grid onto the outermost surface of a signed distance field. */
export function sculpt(sdf, segU = 160, segV = 120, start = 1.6) {
  const pos = [], nor = [], uv = [], idx = [], d = V(0, 0, 0), p = V(0, 0, 0), e = 0.004;
  for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
    const th = (i / segU) * Math.PI * 2 - Math.PI, ph = (j / segV) * Math.PI;
    d.set(Math.sin(th) * Math.sin(ph), Math.cos(ph), Math.cos(th) * Math.sin(ph));
    let t = start;
    for (let k = 0; k < 90; k++) { const s = sdf(d.x * t, d.y * t, d.z * t); if (s < 0.0004) break; t -= s * 0.6; }
    p.copy(d).multiplyScalar(t);
    pos.push(p.x, p.y, p.z);
    const nx = sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z), ny = sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z), nz = sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e), l = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / l, ny / l, nz / l); uv.push(i / segU, 1 - j / segV);
    if (i < segU && j < segV) { const a = j * (segU + 1) + i, b = a + segU + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
