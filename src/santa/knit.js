import * as THREE from "three";
import { sweep, merge, curve, V } from "../core/geo.js";
import { rng } from "../core/util.js";

const N = matchMedia("(pointer: coarse)").matches ? 4 : 6; // sides and segments per strand: phones show a stitch only a few pixels wide
/** One stockinette stitch: two leaning plump strands forming a V, in a unit cell. */
function stitchGeometry() {
  const leg = (s) => sweep(
    curve([[0.03 * s, -0.78, -0.16], [0.17 * s, -0.32, 0.17], [0.33 * s, 0.24, 0.2], [0.4 * s, 0.74, -0.14]], N),
    (t) => 0.13 + 0.125 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)), N, { up: V(0, 0, 1), twist: s * 1.1, uvU: 1, uvV: 0.3 });
  return merge([leg(-1), leg(1)]);
}
/** A few stray fibres; per-instance randomised in the vertex shader. */
function hairGeometry() {
  const r = rng(7), pos = [], idx = [], along = [];
  for (let h = 0; h < (N < 6 ? 1 : 3); h++) {
    let p = V(r() - 0.5, r() - 0.5, 0.25), d = V(r() - 0.5, r() - 0.5, 0.8).normalize(); const c = V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9), b = pos.length / 3;
    for (let i = 0; i <= 5; i++) { for (const s of [-1, 1]) { pos.push(p.x + s * 0.022, p.y + s * 0.012, p.z); along.push(i / 5); } if (i < 5) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } d.addScaledVector(c, 0.45).normalize(); p = p.clone().addScaledVector(d, 0.23); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1)); g.setIndex(idx);
  return g;
}
const STITCH = stitchGeometry(), HAIR = hairGeometry();

export function hairMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute float aAlong; uniform float uReveal; varying float vA; varying vec3 vC; varying float vUp;
      float h(float n){ return fract(sin(n * 91.17) * 43758.5); }
      void main(){ float id = float(gl_InstanceID); float a = h(id) * 6.28; mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
        vec3 p = position; p.xy = m * p.xy; p.z *= 0.6 + h(id + 3.0) * 0.9;
        vec4 o = modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0); p *= step(o.y, uReveal - 0.05);
        vA = 1.0 - aAlong; vC = vec3(0.85);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vec3 n = normalize(normalMatrix * normalize(mat3(instanceMatrix)[2])); vUp = pow(max(0.0, 1.0 - abs(n.z)), 1.5);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC; varying float vUp; uniform vec3 uRim; uniform float uMagic;
      void main(){ vec3 c = vC * 0.55 + (vC + 0.12) * uRim * 1.2 * vUp * (0.4 + uMagic); gl_FragColor = vec4(c, vA * (0.16 + 0.5 * vUp)); }`,
  });
}

/**
 * A surface knitted from real stitches. `point(u, v, out)` defines the form (u around, v along; `open` for a flat piece);
 * calling update() re-hangs every stitch on it, so sleeves and hats can move.
 */
export class KnitSurface {
  constructor({ nu, nv, point, yarn, backing, hair, color, inset = 0.012, plump = 1, open = false }) {
    Object.assign(this, { nu, nv, point, inset, plump, open, cols: nu + (open ? 1 : 0) });
    this.group = new THREE.Group();
    this.P = Array.from({ length: (nv + 1) * this.cols }, () => V(0, 0, 0));
    this.stitches = new THREE.InstancedMesh(STITCH, yarn, nu * nv);
    this.stitches.frustumCulled = false; this.stitches.receiveShadow = true;
    this.hairs = new THREE.InstancedMesh(HAIR, hair, nu * nv);
    this.hairs.instanceMatrix = this.stitches.instanceMatrix; this.hairs.frustumCulled = false; this.hairs.renderOrder = 5;
    const r = rng(nu * 131 + nv), c = new THREE.Color();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      c.set(color(i, j)); const k = 0.9 + r() * 0.2; c.multiplyScalar(k); this.stitches.setColorAt(j * nu + i, c);
    }
    this.hairs.instanceColor = this.stitches.instanceColor;
    const g = new THREE.BufferGeometry(), n = (nv + 1) * (nu + 1), idx = [];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(idx);
    this.back = new THREE.Mesh(g, backing); this.back.castShadow = true; this.back.frustumCulled = false;
    this.group.add(this.back, this.stitches, this.hairs);
    this.update();
  }
  update() {
    const { nu, nv, P, cols, open } = this, at = (i, j) => P[j * cols + (open ? Math.min(nu, Math.max(0, i)) : (i + nu) % nu)], m = this.stitches.instanceMatrix.array;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) this.point(i / nu, j / nv, at(i, j));
    const bp = this.back.geometry.attributes.position.array, bn = this.back.geometry.attributes.normal.array;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j), l = at(i - 1, j), r = at(i + 1, j), d = at(i, Math.max(0, j - 1)), t = at(i, Math.min(nv, j + 1));
      const span = open && (i === 0 || i === nu) ? 1 : 2, ux = (r.x - l.x) / span, uy = (r.y - l.y) / span, uz = (r.z - l.z) / span, vx = t.x - d.x, vy = t.y - d.y, vz = t.z - d.z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      const o = (j * (nu + 1) + i) * 3;
      bp[o] = p.x - nx * this.inset; bp[o + 1] = p.y - ny * this.inset; bp[o + 2] = p.z - nz * this.inset; bn[o] = nx; bn[o + 1] = ny; bn[o + 2] = nz;
      if (j < nv && i < nu) {
        const w = (Math.hypot(ux, uy, uz) * 0.6 + Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) * 0.5) * this.plump, k = (j * nu + i) * 16;
        m[k] = ux; m[k + 1] = uy; m[k + 2] = uz; m[k + 3] = 0;
        m[k + 4] = t.x - p.x; m[k + 5] = t.y - p.y; m[k + 6] = t.z - p.z; m[k + 7] = 0;
        m[k + 8] = nx * w; m[k + 9] = ny * w; m[k + 10] = nz * w; m[k + 11] = 0;
        m[k + 12] = (p.x + t.x) / 2; m[k + 13] = (p.y + t.y) / 2; m[k + 14] = (p.z + t.z) / 2; m[k + 15] = 1;
      }
    }
    this.stitches.instanceMatrix.needsUpdate = true;
    this.back.geometry.attributes.position.needsUpdate = this.back.geometry.attributes.normal.needsUpdate = true;
  }
}
