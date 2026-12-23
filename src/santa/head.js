import * as THREE from "three";
import { sculpt, smin, smax, ell, sweep, curve, merge, paint, V } from "../core/geo.js";
import { rng, smooth, lerp, clamp } from "../core/util.js";
import { textile, U } from "../core/materials.js";
import { coatZ } from "./form.js";

export const HEAD_Y = 2.4, HEAD_Z = 0.08;
const EYE = V(0.158, 0.095, 0.4);

function faceSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = ell(x, y, z, 0, 0.02, 0, 0.5, 0.54, 0.47);
  d = smin(d, ell(ax, y, z, 0.25, -0.085, 0.335, 0.19, 0.15, 0.175), 0.2);        // cheeks
  d = smin(d, ell(x, y, z, 0, 0.245, 0.39, 0.3, 0.07, 0.07), 0.2);                  // brow ridge
  d = smax(d, -ell(ax, y, z, EYE.x, EYE.y + 0.012, 0.5, 0.115, 0.1, 0.09), 0.07);     // eye sockets
  d = smin(d, ell(x, y, z, 0, 0.06, 0.45, 0.05, 0.12, 0.07), 0.07);                  // nose bridge
  d = smin(d, ell(x, y, z, 0, -0.04, 0.54, 0.118, 0.106, 0.112), 0.045);            // nose
  d = smin(d, ell(ax, y, z, 0.092, -0.075, 0.49, 0.056, 0.046, 0.06), 0.035);         // nostril wings
  d = smin(d, ell(ax, y, z, 0.525, 0.0, -0.02, 0.055, 0.125, 0.085), 0.045);          // ears
  d = smax(d, -ell(ax, y, z, 0.58, 0.0, 0.03, 0.03, 0.075, 0.045), 0.03);
  return d;
}

/** One tapered, softly flattened lock of wool with fibres running along it. */
function lock(points, r, phase, { root = 0.35, flat = 0.72, seg = 16, tone = 1, up = V(0, 0, 1) } = {}) {
  const g = sweep(curve(points, seg), (t) => r * (root + (1 - root) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.55))) * Math.pow(1 - Math.pow(t, 3.2), 0.7) + 0.0025, 9, { flat, up, uvU: 0.3, uvV: 0.3, twist: 0.1 });
  g.attributes.uv.array.forEach((_, i, a) => { a[i] += (i % 2 ? 0.37 : 0.61) * phase * 7; });
  const n = (seg + 1) * 10;
  paint(g, "aSway", 2, (_, i) => [phase, Math.floor(i / 10) / (n / 10)]);
  paint(g, "color", 3, (_, i) => { const t = Math.floor(i / 10) / (n / 10), k = tone * lerp(0.55, 1.05, smooth(0, 0.4, t)); return [k, k * 0.985, k * 0.955]; });
  return g;
}

function beardGeometry() {
  const r = rng(24), locks = [];
  const width = (t) => lerp(0.5, 0.64, smooth(0, 0.35, t)) * (1 - 0.72 * smooth(0.45, 1.05, t));
  const root = (th) => -0.35 + 0.4 * smooth(0.45, 1.35, Math.abs(th));
  const at = (th, t, lift) => {
    const len = 0.76 * (1 - 0.34 * smooth(0.3, 1.4, Math.abs(th))), y = root(th) - t * len, x = width(t) * Math.sin(th);
    const face = 0.12 + 0.36 * Math.cos(th) + 0.1 * smooth(0, 0.3, t), coat = coatZ(x, y + HEAD_Y) - HEAD_Z + 0.13;
    return V(x, y, Math.max(face, t > 0.12 ? coat : 0) + lift);
  };
  const rows = [[0.62, 0.5, 13], [0.46, 0.5, 15], [0.31, 0.48, 17], [0.17, 0.46, 19], [0.05, 0.44, 21], [-0.03, 0.36, 21]];
  rows.forEach(([t0, len, count], row) => {
    for (let i = 0; i < count; i++) {
      const s = (i + 0.5 + (row % 2) * 0.35) / count * 2 - 1, th = s * lerp(0.95, 1.42, row / 5) + (r() - 0.5) * 0.06;
      const L = len * (0.88 + r() * 0.3), wav = (r() - 0.5) * 0.2, side = Math.sign(s + (r() - 0.5) * 0.5) || 1, lift = 0.012 + row * 0.02 + r() * 0.018, pts = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5, t = t0 + u * L, bulge = 0.055 * Math.sin(Math.PI * u);
        pts.push(at(th * (1 - 0.12 * u) + wav * Math.sin(u * 4.6 + row), Math.min(t, 1.1), lift + bulge - (k ? 0 : 0.09))); // roots tuck inside the chin
      }
      const e = pts[5], c = 0.045 + r() * 0.03; // curled tip
      pts.push(V(e.x + side * c, e.y - c * 0.5, e.z + 0.035), V(e.x + side * c * 1.9, e.y + c * 0.35, e.z + 0.05), V(e.x + side * c * 1.3, e.y + c * 1.05, e.z + 0.05));
      locks.push(lock(pts, 0.064 + r() * 0.022, r(), { tone: 0.9 + r() * 0.13, seg: 30 }));
    }
  });
  for (let i = 0; i < 13; i++) { // short tuft under the lip hides where the long locks begin
    const s = i / 6 - 1, x = s * 0.17, z = 0.5 - 0.07 * s * s, y = -0.325 + 0.03 * s * s;
    locks.push(lock([[x * 0.8, y + 0.02, z - 0.1], [x, y - 0.005, z - 0.01], [x * 1.12, y - 0.09, z + 0.03], [x * 1.1, y - 0.2 - r() * 0.05, z + 0.02], [x * 0.95, y - 0.27, z + 0.03]], 0.04 + r() * 0.01, r(), { tone: 1.02, seg: 16 }));
  }
  for (let i = 0; i < 26; i++) { // back of the head, for when he spins
    const a = lerp(1.75, 4.53, i / 25), X = Math.sin(a), Z = Math.cos(a), w = 0.86 + r() * 0.08;
    locks.push(lock([[X * 0.44, 0.36, Z * 0.42], [X * 0.52, 0.12, Z * 0.5], [X * 0.53, -0.12, Z * 0.51], [X * 0.47, -0.36, Z * 0.47], [X * 0.5, -0.46 - r() * 0.06, Z * 0.52]], 0.085 * w, r(), { up: V(X, 0, Z), seg: 14 }));
  }
  // sideburns joining hat to beard
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = i / 8, x = s * lerp(0.4, 0.52, a), z = lerp(0.35, -0.1, a), y = 0.3;
    locks.push(lock([[x * 0.95, y, z], [x * 1.08, 0.14, z + 0.03], [x * 1.13, -0.04, z + 0.03], [x * 1.1 + s * 0.02, -0.2 - r() * 0.06, z + 0.05], [x * 1.18, -0.27, z + 0.08]], 0.058, r(), { up: V(s, 0, 0.3), seg: 14 }));
  }
  return merge(locks);
}
function moustacheGeometry(s) {
  const r = rng(77 + s), locks = [];
  for (let i = 0; i < 15; i++) { // fanned from the philtrum, swelling, then sweeping up into a curl
    const a = i / 14, y0 = lerp(-0.145, -0.225, a), len = lerp(0.4, 0.27, a) + r() * 0.03, z = 0.53 + 0.03 * Math.sin(a * 3.14), up = lerp(0.1, 0.02, a), dip = lerp(0.045, 0.075, a);
    locks.push(lock([
      [s * 0.01, y0 + 0.01, z - 0.02], [s * 0.09, y0 - 0.012, z + 0.05], [s * len * 0.6, y0 - dip, z + 0.035], [s * len * 0.95, y0 - dip * 0.85, z - 0.03],
      [s * (len + 0.07), y0 - dip * 0.3 + up * 0.5, z - 0.065], [s * (len + 0.075), y0 + up, z - 0.07], [s * (len + 0.02), y0 + up * 1.15, z - 0.055]],
      0.044 + r() * 0.012, r(), { root: 0.5, tone: 1.06, seg: 28, up: V(0, 1, 0), flat: 0.9 }));
  }
  return merge(locks);
}
function browGeometry(s) {
  const r = rng(91 + s), locks = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 8, x = lerp(-0.075, 0.1, a), y = 0.02 * Math.sin(a * 3.1);
    locks.push(lock([[s * x, y - 0.012, 0], [s * (x + 0.035), y + 0.022, 0.026], [s * (x + 0.08), y + 0.012 - a * 0.01, 0.018], [s * (x + 0.11), y - 0.02 - a * 0.015, -0.012]], 0.026 + r() * 0.006, r(), { root: 0.55, seg: 10, up: V(0, 0, 1) }));
  }
  return merge(locks);
}

function eyeMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uReveal: U.uHead });
    s.vertexShader = "varying vec3 vP; varying float vWy;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vP = normalize(position); vWy = (modelMatrix * vec4(position,1.0)).y;");
    s.fragmentShader = "varying vec3 vP; varying float vWy; uniform float uReveal;\n" + s.fragmentShader.replace("#include <color_fragment>", `
      if (vWy > uReveal) discard;
      float a = acos(clamp(vP.z, -1.0, 1.0)), th = atan(vP.y, vP.x);
      float fib = 0.5 + 0.5 * sin(th * 31.0 + sin(th * 13.0) * 2.0);
      vec3 iris = mix(vec3(0.045, 0.16, 0.30), vec3(0.22, 0.55, 0.72), (1.0 - smoothstep(0.34, 0.66, a)) * (0.55 + 0.45 * fib));
      iris *= mix(1.0, 0.25, smoothstep(0.55, 0.67, a));
      vec3 c = mix(iris, vec3(0.90, 0.875, 0.84), smoothstep(0.66, 0.70, a));
      c = mix(vec3(0.006), c, smoothstep(0.35, 0.38, a));
      diffuseColor.rgb = c * mix(1.0, 0.62, smoothstep(0.1, 0.85, vP.y));`);
  };
  return m;
}

export function buildHead(mats) {
  const group = new THREE.Group(); group.position.set(0, HEAD_Y, HEAD_Z);
  const parts = { group };
  const add = (g, m, parent = group) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; parent.add(x); return x; };

  const face = sculpt(faceSdf, 220, 170, 1.1), base = new THREE.Color(0xf0b496), blush = new THREE.Color(0xd9513f), warm = new THREE.Color(0xe98f73);
  paint(face, "color", 3, (p) => {
    const ax = Math.abs(p.x), c = base.clone();
    const nose = 1 - smooth(0.06, 0.17, Math.hypot(p.x, p.y + 0.045, (p.z - 0.58) * 0.8)), cheek = 1 - smooth(0.03, 0.2, Math.hypot(ax - 0.27, p.y + 0.11, (p.z - 0.45) * 0.7)), ear = smooth(0.49, 0.56, ax);
    c.lerp(blush, clamp(nose * 0.7 + cheek * 0.75 + ear * 0.45)); c.lerp(warm, 0.55 * (1 - smooth(0.06, 0.15, Math.hypot(ax - EYE.x, p.y - EYE.y))));
    return [c.r, c.g, c.b];
  });
  add(face, mats.skin);

  // eyes with rolling felt lids
  const eyeMat = eyeMaterial(); parts.eyes = []; parts.upper = []; parts.lower = [];
  for (const s of [-1, 1]) {
    const socket = new THREE.Group(); socket.position.set(EYE.x * s, EYE.y, EYE.z - 0.018); socket.rotation.y = s * 0.03; group.add(socket);
    parts.eyes.push(add(new THREE.SphereGeometry(0.1, 48, 32), eyeMat, socket));
    parts.upper.push(add(new THREE.SphereGeometry(0.109, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.lidDouble, socket));
    const lo = new THREE.Group(); lo.add(add(new THREE.SphereGeometry(0.107, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lidDouble, lo)); socket.add(lo); parts.lower.push(lo);
  }
  parts.brows = [-1, 1].map((s) => { const b = add(browGeometry(s), mats.beard); b.position.set(s * 0.17, 0.25, 0.478); b.rotation.y = s * 0.3; b.scale.setScalar(1.2); return b; });

  // mouth: dark felt opening and a soft lower lip; both ride on the jaw
  const jaw = new THREE.Group(); jaw.position.set(0, -0.275, 0.455); group.add(jaw); parts.jaw = jaw;
  parts.mouth = add(new THREE.SphereGeometry(1, 32, 20), mats.mouth, jaw); parts.mouth.scale.set(0.11, 0.035, 0.075);
  parts.lip = add(sweep(curve([[-0.115, 0.045, 0.02], [-0.07, 0.0, 0.066], [0, -0.022, 0.082], [0.07, 0.0, 0.066], [0.115, 0.045, 0.02]], 18), (t) => 0.006 + 0.017 * Math.sin(Math.PI * t), 10), mats.lip, jaw);

  const chin = add(new THREE.SphereGeometry(1, 40, 28), mats.fleece); chin.scale.set(0.43, 0.25, 0.42); chin.position.set(0, -0.565, 0.06);
  parts.beard = add(beardGeometry(), mats.beard);
  parts.tache = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(0, -0.17, 0.5); group.add(p); const m = add(moustacheGeometry(s), mats.beard, p); m.position.set(0, 0.17, -0.5); return p; });

  // brass half-moon spectacles
  const wire = [];
  for (const s of [-1, 1]) {
    const ring = new THREE.TorusGeometry(0.122, 0.0085, 12, 56); ring.scale(1.08, 0.8, 1); ring.rotateX(-0.16); ring.rotateY(s * 0.2); ring.translate(s * 0.186, 0.045, 0.612); wire.push(ring);
    wire.push(sweep(curve([[s * 0.314, 0.06, 0.582], [s * 0.42, 0.055, 0.44], [s * 0.53, 0.07, 0.12], [s * 0.55, 0.05, -0.05]], 24), 0.0085, 10));
  }
  wire.push(sweep(curve([[-0.066, 0.075, 0.628], [-0.03, 0.1, 0.645], [0.03, 0.1, 0.645], [0.066, 0.075, 0.628]], 14), 0.0095, 10));
  wire.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); });
  add(merge(wire), mats.brass).castShadow = false;
  return parts;
}
