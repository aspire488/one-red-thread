import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { sweep, curve, merge, paint, V } from "../core/geo.js";
import { rng, noise2, smooth, lerp } from "../core/util.js";
import { U, textile, cloneRep } from "../core/materials.js";

const M = THREE.MeshStandardMaterial;
export const MOON = V(0.12, 2.75, -3.6), MOON_R = 2.45;

/** Quilted snow: soft drifts, with seams following the contours. */
export function groundY(x, z) {
  const d = Math.hypot(x, z), away = smooth(1.6, 7, d);
  let y = -0.12 * smooth(0.6, 2.6, d) + away * (noise2(x * 0.22 + 4, z * 0.22) * 0.55 + noise2(x * 0.5, z * 0.5 + 9) * 0.16);
  y += smooth(-4, -13, z) * (1.0 + 0.9 * noise2(x * 0.16 + 20, z * 0.12)) + smooth(3.5, 9, Math.abs(x)) * smooth(3, -4, z) * 0.55;
  return y - smooth(3, 7, z) * 0.35;
}
function ground(tex) {
  const n = 300, g = new THREE.PlaneGeometry(46, 34, n, n); g.rotateX(-Math.PI / 2); g.translate(0, 0, -8);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.55, p.getZ(i) * 0.55);
  const m = textile(new M({ color: 0xb4c1e2, roughness: 1, normalMap: tex.felt.normal, normalScale: new THREE.Vector2(0.3, 0.3), map: tex.felt.shade }), { fuzz: 0.15 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = "varying vec3 vG;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vG = position;");
    // seams: distance to warped contour lines dents the padding; dashes along them are running stitches
    s.fragmentShader = `varying vec3 vG;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      vec2 seam(vec2 p){ float r = length(p * vec2(1.0, 1.25)) + 0.10 * sin(p.x * 1.7 + 1.0) + 0.09 * sin(p.y * 2.1); float k = r / 0.62; float a = atan(p.x, p.y);
        return vec2((abs(fract(k) - 0.5)) * 0.62, a * floor(k + 0.5) * 3.0); }
      float pad(vec2 p){ vec2 s = seam(p); return 1.0 - exp(-(0.31 - s.x) * 13.0); }\n` + s.fragmentShader
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        float fade = exp(-length(vG.xz) * 0.11);
        vec2 e = vec2(0.012, 0.0); float h0 = pad(vG.xz); vec3 gr = vec3(pad(vG.xz + e.xy) - h0, 0.0, pad(vG.xz + e.yx) - h0) / e.x;
        normal = normalize(normal - (viewMatrix * vec4(gr * 0.085 * fade, 0.0)).xyz);`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 sm = seam(vG.xz); float edge = 0.31 - sm.x; float fd = exp(-length(vG.xz) * 0.11);
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.075, edge), fd);
        float dash = (1.0 - smoothstep(0.009, 0.016, edge)) * (1.0 - smoothstep(0.42, 0.5, abs(fract(sm.y * 1.6) - 0.5) * 1.35));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.05, 0.06), dash * fd);`)
      .replace("#include <opaque_fragment>", `
        vec2 gp = floor(vG.xz * 70.0); float gl = step(0.9965, hs(gp)); vec3 vv = normalize(vViewPosition);
        outgoingLight += gl * pow(0.5 + 0.5 * sin(hs(gp + 3.0) * 40.0 + dot(vv, vec3(31.0, 47.0, 23.0))), 14.0) * vec3(0.8, 0.95, 1.3) * (0.25 + uMagicF) * (1.0 - smoothstep(2.0, 5.0, length(vG.xz)));
        #include <opaque_fragment>`).replace("uniform vec3 uRim", "uniform float uMagic;\n#define uMagicF uMagic\nuniform vec3 uRim");
  };
  m.customProgramCacheKey = () => "quilt";
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

/** Linen sky dome, painted as a night gradient with a glow that wakes behind the hoop. */
function sky(tex) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uLinen: { value: tex.linen.shade } },
    vertexShader: "varying vec3 vD; varying vec2 vU; void main(){ vD = normalize(position); vU = vec2(atan(position.x, -position.z) * 14.0, position.y * 0.62); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vD; varying vec2 vU; uniform sampler2D uLinen; uniform float uMagic;
      void main(){ float w = texture2D(uLinen, vU).r; float h = clamp(vD.y * 1.5 + 0.08, 0.0, 1.0);
        vec3 c = mix(vec3(0.030, 0.055, 0.135), vec3(0.006, 0.010, 0.038), pow(h, 0.7));
        float halo = exp(-length((vD.xy - vec2(0.0, 0.16)) * vec2(1.0, 1.15)) * 3.1);
        c += vec3(0.07, 0.105, 0.21) * halo * (0.12 + uMagic * 0.88);
        gl_FragColor = vec4(c * mix(0.62, 1.22, smoothstep(0.55, 0.98, w)), 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(24, 48, 32), m); s.renderOrder = -10; return s;
}

/** The moon is an embroidery hoop: linen lit from behind, satin-stitched craters, brass clasp. */
function hoop(mats, tex) {
  const g = new THREE.Group(); g.position.copy(MOON);
  const cloth = new THREE.ShaderMaterial({
    uniforms: { ...U, uLinen: { value: tex.linen.shade }, uFib: { value: tex.roving.shade } },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vP; uniform sampler2D uLinen, uFib; uniform float uMagic;
      float cr(vec2 p, vec2 c, float r){ float a = atan(p.y - c.y, p.x - c.x); return (1.0 - smoothstep(r - 0.035, r, length(p - c) + 0.03 * sin(a * 3.0 + c.x * 9.0))); }
      void main(){ float r = length(vP) / ${MOON_R.toFixed(2)}; float w = texture2D(uLinen, vP * 0.9).r;
        vec3 c = mix(vec3(1.0, 0.86, 0.60), vec3(0.80, 0.46, 0.22), smoothstep(0.1, 1.0, r)) * mix(0.5, 1.12, smoothstep(0.55, 0.98, w));
        float k = 0.0; k = max(k, cr(vP, vec2(-1.35, 0.95), 0.44)); k = max(k, cr(vP, vec2(1.25, 1.3), 0.32)); k = max(k, cr(vP, vec2(1.7, 0.25), 0.25)); k = max(k, cr(vP, vec2(-1.75, -0.1), 0.24)); k = max(k, cr(vP, vec2(-0.55, 1.75), 0.2)); k = max(k, cr(vP, vec2(1.35, -0.75), 0.36));
        float sat = texture2D(uFib, vec2(vP.x * 1.4 + vP.y * 1.4, vP.y * 0.2 - vP.x * 0.2)).r; sat *= 0.82 + 0.18 * sin((vP.x + vP.y) * 95.0);
        c = mix(c, vec3(0.86, 0.60, 0.35) * mix(0.35, 1.1, sat), k * 0.9);
        float an = atan(vP.y, vP.x) / 6.28318, ds = (1.0 - smoothstep(0.012, 0.02, abs(r - 0.93))) * (1.0 - smoothstep(0.42, 0.5, abs(fract(an * 84.0) - 0.5) * 1.45)); c = mix(c, vec3(0.62, 0.07, 0.05), ds * 0.85);
        gl_FragColor = vec4(mix(vec3(0.028, 0.04, 0.085) * (0.6 + 0.6 * w), c * 0.86, smoothstep(0.12, 1.0, uMagic)) * (1.0 - 0.35 * pow(r, 7.0)), 1.0); }`,
  });
  g.add(new THREE.Mesh(new THREE.CircleGeometry(MOON_R, 96), cloth));
  const wood = new M({ color: 0xb98350, roughness: 0.58, map: cloneRep(tex.roving, 0.6, 14).shade, normalMap: cloneRep(tex.roving, 0.6, 14).normal, normalScale: new THREE.Vector2(0.25, 0.25) });
  for (const [r, w, d, z] of [[MOON_R + 0.075, 0.07, 0.16, 0], [MOON_R + 0.175, 0.045, 0.13, 0.02]]) {
    const ring = new THREE.TorusGeometry(r, 1, 14, 160), p = ring.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), o = Math.hypot(x, y) - r, zz = p.getZ(i), q = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5); const rr = r + q(o) * w * 0.8; p.setXYZ(i, Math.cos(a) * rr, Math.sin(a) * rr, q(zz) * d * 0.5 + z); }
    ring.computeVertexNormals(); const m = new THREE.Mesh(ring, wood); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const brass = mats.brassWorld, clasp = new THREE.Group(); clasp.position.set(0, MOON_R + 0.3, 0.03); g.add(clasp);
  const b = (geo, x, y, rz = 0) => { const m = new THREE.Mesh(geo, brass); m.position.set(x, y, 0); m.rotation.z = rz; clasp.add(m); };
  b(new RoundedBoxGeometry(0.09, 0.24, 0.14, 4, 0.02), -0.12, 0); b(new RoundedBoxGeometry(0.09, 0.24, 0.14, 4, 0.02), 0.12, 0); b(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 16), 0.08, 0.04, Math.PI / 2); b(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 20), 0.36, 0.04, Math.PI / 2);
  return g;
}

/** Yarn-wound cone trees with pom-pom snow and bead lights. */
function trees(tex) {
  const list = [ // x, z, height, tone
    [-3.35, -1.5, 2.25, 0], [-4.5, -0.3, 1.8, 1], [-2.75, -2.9, 2.2, 1], [-5.5, -2.6, 2.6, 0], [-7.2, -1.2, 2.9, 1], [-6.6, -5.2, 3.0, 0], [-4.2, -5.6, 2.4, 1], [-8.9, -4.4, 3.7, 0],
    [3.4, -1.9, 2.45, 1], [4.55, -0.9, 3.1, 0], [2.95, -3.3, 1.9, 0], [5.8, -2.7, 2.7, 1], [6.9, -0.9, 2.2, 0], [7.1, -4.6, 3.6, 1], [4.6, -5.7, 2.6, 0], [9.1, -3.4, 3.4, 0],
    [-2.0, -9.0, 1.7, 1], [2.2, -9.4, 1.9, 0], [-10.6, -8, 3.6, 1], [11, -8, 3.8, 1], [-7.5, -9.5, 2.6, 0], [7.8, -9.8, 2.7, 0], [5.0, -9.0, 2.0, 1], [-4.9, -9.6, 2.1, 0],
  ];
  const turns = 21, seg = turns * 22, pts = [], r0 = 0.36;
  for (let i = 0; i <= seg; i++) { const t = i / seg, a = t * turns * Math.PI * 2, r = r0 * Math.pow(1 - t, 0.92) + 0.012 + 0.008 * Math.sin(a * 0.37); pts.push(V(Math.cos(a) * r, t, Math.sin(a) * r)); }
  const cone = sweep(pts, (t) => 0.0285 - 0.012 * t, 7, { uvU: 0.8, uvV: 90, twist: 60, up: V(0, 1, 0) });
  const mat = textile(new M({ roughness: 0.95, normalMap: tex.roving.normal, normalScale: new THREE.Vector2(0.9, 0.9), map: tex.roving.shade }), { fuzz: 0.8 });
  const G = new THREE.Group(), inst = new THREE.InstancedMesh(cone, mat, list.length), tones = [new THREE.Color(0x1f6a4e), new THREE.Color(0x2a7f73)], m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(55);
  inst.castShadow = inst.receiveShadow = true;
  const beads = [], poms = [], home = [];
  list.forEach(([x, z, h, tone], i) => {
    const y = groundY(x, z) - 0.05, w = h * (0.98 + r() * 0.12); q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.09, r() * 6, (r() - 0.5) * 0.09));
    home.push({ p: V(x, y, z), q: q.clone(), s: V(w, h, w), k: r() }); inst.setMatrixAt(i, m.compose(home[i].p, q, home[i].s)); inst.setColorAt(i, tones[tone]);
    poms.push([V(0, 1.03, 0), 0.095 * Math.sqrt(h), i]);
    const n = Math.round(9 * h); for (let k = 0; k < n; k++) { const t = 0.06 + (k / n) * 0.86, a = k * 2.4 + i, rr = r0 * Math.pow(1 - t, 0.92) + 0.045; beads.push([V(Math.cos(a) * rr, t, Math.sin(a) * rr), 0.026 + r() * 0.012, r(), i]); }
  });
  G.add(inst);
  const pg = new THREE.IcosahedronGeometry(1, 4), pp = pg.attributes.position; { const v = V(0, 0, 0); for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i); const k = 0.86 + 0.2 * Math.abs(noise2(v.x * 6 + v.z * 5, v.y * 6 + 3)); pp.setXYZ(i, v.x * k, v.y * k, v.z * k); } pg.computeVertexNormals(); }
  const pom = new THREE.InstancedMesh(pg, textile(new M({ color: 0xf4f1ea, roughness: 1 }), { fuzz: 0.9 }), poms.length); pom.castShadow = true; G.add(pom);
  // bead lights ignite in a ripple travelling outwards from Santa
  const bg = new THREE.SphereGeometry(1, 14, 10); bg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(beads.map((b) => b[2])), 1));
  const bm = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: "attribute float aSeed; varying vec3 vN; varying float vS; varying float vD; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); vS = aSeed; vD = length(w.xz); gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec3 vN; varying float vS; varying float vD; uniform float uMagic, uTime, uBeat; void main(){
      float on = smoothstep(0.0, 0.12, uMagic * 1.25 - vD * 0.085); float tw = 0.72 + 0.28 * sin(uTime * (1.2 + vS * 1.6) + vS * 40.0);
      vec3 c = vS < 0.62 ? vec3(1.0, 0.62, 0.24) : (vS < 0.82 ? vec3(1.0, 0.16, 0.10) : vec3(0.95, 0.85, 0.65)); float f = pow(max(vN.z, 0.0), 1.4);
      gl_FragColor = vec4(c * (0.04 + on * tw * (0.7 + 2.6 * f) * (1.0 + uBeat * 0.9)) + pow(max(dot(vN, normalize(vec3(-0.5, 0.6, 0.6))), 0.0), 40.0) * 0.5, 1.0); }`,
  });
  const bi = new THREE.InstancedMesh(bg, bm, beads.length); bi.frustumCulled = false; G.add(bi); inst.frustumCulled = pom.frustumCulled = false;
  // sway and bounce: each tree leans from its base and carries its own pom-pom and lights
  const lean = home.map(() => new THREE.Matrix4()), e = new THREE.Euler(), sq = new THREE.Quaternion(), sc = V(0, 0, 0), pt = V(0, 0, 0), id = new THREE.Quaternion();
  const dance = (beat, D) => {
    home.forEach((h, i) => { const ph = beat * Math.PI + (i % 2) * Math.PI, hop = Math.abs(Math.sin(beat * Math.PI)); e.set(0, 0, Math.sin(ph) * 0.13 * D); lean[i].compose(h.p, sq.setFromEuler(e).multiply(h.q), sc.set(h.s.x * (1 + (0.5 - hop) * 0.07 * D), h.s.y * (1 + (hop - 0.5) * 0.12 * D), h.s.z * (1 + (0.5 - hop) * 0.07 * D))); inst.setMatrixAt(i, lean[i]); });
    for (const [mesh, items] of [[pom, poms], [bi, beads]]) items.forEach(([p, s, a, b], i) => mesh.setMatrixAt(i, m.compose(pt.copy(p).applyMatrix4(lean[b ?? a]), id, sc.set(s, s, s))));
    inst.instanceMatrix.needsUpdate = pom.instanceMatrix.needsUpdate = bi.instanceMatrix.needsUpdate = true;
  };
  dance(0, 0); return { group: G, dance };
}

/** Embroidered stars: crossed satin strokes that sew themselves in when the sky wakes. */
function stars() {
  const n = 210, r = rng(9), q = new THREE.PlaneGeometry(2, 2), ig = new THREE.InstancedBufferGeometry(); ig.index = q.index; ig.setAttribute("position", q.attributes.position);
  const o = new Float32Array(n * 4), k = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const a = (r() - 0.5) * 2.5, e = 0.1 + Math.pow(r(), 0.8) * 0.72, R = 21; o.set([Math.sin(a) * Math.cos(e) * R, Math.sin(e) * R + 1, -Math.cos(a) * Math.cos(e) * R, 0.1 + Math.pow(r(), 4) * 0.42], i * 4); k.set([r(), r()], i * 2); }
  ig.setAttribute("aO", new THREE.InstancedBufferAttribute(o, 4)); ig.setAttribute("aK", new THREE.InstancedBufferAttribute(k, 2)); ig.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "attribute vec4 aO; attribute vec2 aK; varying vec2 vQ; varying vec2 vK; void main(){ vQ = position.xy; vK = aK; vec4 mv = viewMatrix * vec4(aO.xyz, 1.0); mv.xy += position.xy * aO.w; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `varying vec2 vQ; varying vec2 vK; uniform float uMagic, uTime; void main(){ float g = smoothstep(vK.x * 0.7, vK.x * 0.7 + 0.25, uMagic), a = 0.0;
      for (int i = 0; i < 4; i++) { float t = float(i) * 0.7854 + vK.y * 0.5; vec2 p = vec2(cos(t) * vQ.x + sin(t) * vQ.y, -sin(t) * vQ.x + cos(t) * vQ.y); float L = (i == 0 || i == 2) ? 0.95 : 0.5; L *= g;
        float w = 0.085 * (1.0 - 0.55 * abs(p.x) / max(L, 0.01)); a = max(a, (1.0 - smoothstep(w * 0.45, w, abs(p.y))) * step(abs(p.x), L) * (0.72 + 0.28 * sin((p.x + p.y * 2.0) * 46.0))); }
      gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.62), vec3(0.72, 0.84, 1.0), step(0.5, vK.y)) * a * g * (0.55 + 0.3 * sin(uTime * 0.8 + vK.y * 60.0)), a); }` });
  const s = new THREE.Mesh(ig, m); s.frustumCulled = false; s.renderOrder = -9; return s;
}

/** Aurora: hundreds of loose silk threads hung in folds. */
function aurora() {
  const r = rng(31), n = 1500, seg = 18, base = new THREE.PlaneGeometry(1, 1, 1, seg), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.attributes.position);
  const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const c = i % 3; a.set([((i / n) * 2 - 1) + (r() - 0.5) * 0.02, c, r(), 0.65 + r() * 0.6], i * 4); }
  g.setAttribute("aT", new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aT; uniform float uTime, uMagic; varying float vY; varying float vC; varying float vR; varying float vX;
      void main(){ float s = aT.x * 13.0, c = aT.y, t = uTime * 0.16; float y = position.y + 0.5; vY = y; vC = c; vR = aT.z; vX = aT.x;
        float grow = smoothstep(0.15, 1.0, uMagic * 1.35 - abs(aT.x) * 0.35 - c * 0.06);
        float fold = sin(s * 0.42 + t * 1.7 + c * 2.1) * 1.5 + sin(s * 1.05 - t * 2.3 + c) * 0.55;
        vec3 p = vec3(s + sin(s * 0.8 + t * 2.0 + y * 1.4) * 0.28, 0.0, -14.0 - c * 1.5 + fold);
        float bot = 4.3 + c * 0.75 + sin(s * 0.33 + c * 1.7 + t) * 0.75 + aT.z * 0.35; float len = (3.6 + sin(s * 0.7 + c * 3.0) * 1.0) * aT.w * grow;
        p.y = bot + len * y; p.x += (position.x) * (0.035 + 0.012 * aT.z) + (y * y) * 0.7; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying float vY; varying float vC; varying float vR; varying float vX; uniform float uMagic, uBeat; void main(){
      vec3 lo = mix(vec3(0.10, 0.95, 0.62), vec3(0.08, 0.72, 0.85), vC * 0.5), hi = mix(vec3(0.42, 0.22, 0.95), vec3(0.85, 0.18, 0.55), vC * 0.5);
      float a = smoothstep(0.0, 0.07, vY) * pow(max(1.0 - vY, 0.0), 1.35) * (0.35 + 0.65 * vR) * (1.0 - smoothstep(0.72, 1.0, abs(vX))); gl_FragColor = vec4(mix(lo, hi, smoothstep(0.1, 0.85, vY)) * a * (0.62 + 0.4 * uBeat) * uMagic, a); }` });
  const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = -8; return x;
}

/** Falling snow: tufts of wool, drawn as fibrous sprites and wrapped inside a box around the camera's stage. */
function snow(count) {
  const r = rng(12), g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), s = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { p.set([(r() - 0.5) * 15, r() * 8, lerp(-9, 6, r())], i * 3); s.set([0.018 + Math.pow(r(), 3) * 0.045, r()], i * 2); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 2));
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 1000 }, uGust: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aS; uniform float uTime, uPx, uGust; varying float vK; varying float vF; void main(){ float t = uTime; vec3 p = position; float sp = 0.22 + aS.y * 0.25;
      p.y = mod(p.y - t * sp, 8.0) - 0.4; p.x += sin(t * (0.4 + aS.y * 0.5) + aS.y * 30.0) * 0.28; p.z += cos(t * 0.45 + aS.y * 17.0) * 0.2;
      float d = length(p.xz) + 0.3; p.xz += normalize(p.xz + 0.001) * uGust * 1.4 / d; p.y += uGust * 0.7 / d;
      vec4 mv = viewMatrix * vec4(p, 1.0); vK = aS.y; vF = smoothstep(0.7, 2.0, -mv.z) * smoothstep(0.0, 1.2, p.y + 0.4); gl_PointSize = clamp(aS.x * uPx / -mv.z, 1.5, 90.0); gl_Position = projectionMatrix * mv;
      vec2 sp2 = gl_Position.xy / gl_Position.w; vF *= 1.0 - smoothstep(21.0, 22.0, t) * smoothstep(0.24, 0.32, sp2.x) * smoothstep(-0.5, -0.4, sp2.y) * step(-0.6, p.z); } // no flakes in front of the quotes`,
    fragmentShader: `varying float vK; varying float vF; uniform float uMagic; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float a = atan(q.y, q.x), r = length(q);
      float f = 0.74 + 0.05 * sin(a * 5.0 + vK * 40.0) + 0.06 * sin(a * 11.0 - vK * 70.0) + 0.05 * sin(a * 23.0 + vK * 9.0); float k = (1.0 - smoothstep(f * 0.25, f, r));
      vec3 c = mix(vec3(0.45, 0.55, 0.85), vec3(1.0, 0.97, 0.92), 0.45 + 0.4 * k - q.y * 0.15); gl_FragColor = vec4(c * (0.22 + 0.68 * uMagic), k * 0.85 * vF); }` });
  const x = new THREE.Points(g, m); x.frustumCulled = false; x.renderOrder = 6; return x;
}

export const BALL = V(1.98, 0.36, 0.85);
function props(mats, tex) {
  const G = new THREE.Group(), r = rng(88), wool = (c) => textile(new M({ color: c, roughness: 0.93, map: tex.roving.shade, normalMap: tex.roving.normal, normalScale: new THREE.Vector2(0.9, 0.9) }), { fuzz: 0.8 });
  const add = (g, m, p = G) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; p.add(x); return x; };
  const ball = new THREE.Group(), hops = [], needles = []; G.add(ball); const loops = [];
  for (let b = 0; b < 15; b++) { // yarn ball: bands of parallel great circles
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3)), R = 0.355 + b * 0.0045;
    for (let k = -4; k <= 4; k++) { const off = k * 0.037, rad = Math.sqrt(R * R - off * off), pts = []; for (let i = 0; i <= 44; i++) { const a = (i / 44) * Math.PI * 2; pts.push(V(Math.cos(a) * rad, off, Math.sin(a) * rad).applyQuaternion(q)); } loops.push(sweep(pts, 0.0215, 6, { uvU: 0.8, uvV: 6, twist: 5 })); }
  }
  add(merge(loops), wool(0xc4161c), ball).position.copy(BALL);
  const wood = new M({ color: 0xc08a52, roughness: 0.5, map: cloneRep(tex.roving, 0.5, 1).shade });
  for (const [a, b, c] of [[-0.62, 0.35, -0.1], [0.5, 0.15, 0.18]]) {
    const n = new THREE.Group(); n.position.copy(BALL).add(V(0, 0.05, 0)); n.rotation.set(b, 0, a); n.translateZ(c); ball.add(n); needles.push({ n, home: n.position.clone(), axis: V(0, -0.46, 0).applyEuler(n.rotation) });
    const s = add(sweep([V(0, -0.5, 0), V(0, -0.3, 0), V(0, 0.4, 0), V(0, 0.98, 0)], (t) => (t === 0 ? 0.004 : 0.024), 14), wood, n); s.position.y = 0.05;
    add(new THREE.SphereGeometry(0.052, 24, 16), wood, n).position.y = 1.05;
  }
  // felt parcels
  const felt = (c) => textile(new M({ color: c, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade, normalScale: new THREE.Vector2(0.8, 0.8) }), { fuzz: 0.7 }), rib = felt(0xf3e3c4), brassy = felt(0xd79a34);
  const gift = (x, z, w, h, d, ry, c, rc, dy = 0) => {
    const g = new THREE.Group(); g.position.set(x, groundY(x, z) + h / 2 - 0.02 + dy, z); g.rotation.y = ry; G.add(g); add(new RoundedBoxGeometry(w, h, d, 5, 0.045), felt(c), g);
    add(new RoundedBoxGeometry(w + 0.018, h + 0.018, 0.1, 4, 0.02), rc, g); add(new RoundedBoxGeometry(0.1, h + 0.018, d + 0.018, 4, 0.02), rc, g);
    for (const s of [-1, 1]) { const l = add(sweep(curve([[0, 0, 0], [s * 0.12, 0.12, 0.02], [s * 0.23, 0.1, 0], [s * 0.2, 0.02, -0.02], [0, 0, 0]], 22), 0.045, 8, { flat: 0.3, up: V(0, 0, 1) }), rc, g); l.position.y = h / 2 + 0.02; }
    add(new THREE.SphereGeometry(0.045, 16, 12), rc, g).position.y = h / 2 + 0.04; hops.push({ g, y: g.position.y, ry, on: dy > 0 ? 0 : -1 });
  };
  gift(-1.95, 0.35, 0.74, 0.56, 0.62, 0.35, 0x1f5a4c, rib); gift(-1.72, 1.12, 0.44, 0.34, 0.44, -0.3, 0xa3151d, brassy); gift(-2.02, 0.38, 0.42, 0.34, 0.4, -0.2, 0x27406f, brassy, 0.56);
  const dance = (beat, D, tuck = 0) => { // tuck pushes the needles into the ball, clear of the terminal
    for (const { n, home, axis } of needles) n.position.copy(home).addScaledVector(axis, tuck);
    const at = hops.map((h, i) => Math.pow(Math.abs(Math.sin((beat + (h.on < 0 ? i * 0.5 : 0.25)) * Math.PI)), 1.4) * (h.on < 0 ? 0.16 : 0.2) * D);
    hops.forEach((h, i) => { h.g.position.y = h.y + at[i] + (h.on >= 0 ? at[h.on] : 0); h.g.rotation.set(0, h.ry + Math.sin(beat * Math.PI + i) * 0.22 * D, Math.sin(beat * Math.PI + i * 2) * 0.07 * D); h.g.scale.y = 1 + (at[i] - 0.08 * D) * 0.5; });
    ball.position.y = Math.abs(Math.sin((beat + 0.5) * Math.PI)) * 0.2 * D; ball.position.x = Math.sin(beat * Math.PI) * 0.07 * D;
  };
  return { group: G, dance };
}

export function buildWorld(mats, tex, snowCount) {
  mats.brassWorld = new M({ color: 0xe0a23c, metalness: 1, roughness: 0.25 });
  const g = new THREE.Group(), s = snow(snowCount), wood = trees(tex), toys = props(mats, tex); g.add(sky(tex), stars(), aurora(), hoop(mats, tex), ground(tex), wood.group, toys.group, s);
  return { group: g, snow: s, dance: (beat, D, tuck) => { wood.dance(beat, D); toys.dance(beat, D, tuck); } };
}
