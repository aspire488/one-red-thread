import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DEPTH = "uniform sampler2D tDepth; uniform float uNear, uFar; float vz(vec2 u){ float d = textureLod(tDepth, u, 0.0).r; return uNear * uFar / (uFar - d * (uFar - uNear)); }";

/** Quality tiers: pixel budget in megapixels (so a dense phone and a large monitor both stay sharp), lens samples, occlusion, MSAA. */
export const TIERS = [{ mp: 1.2, taps: 12, ao: 0, msaa: 2 }, { mp: matchMedia("(pointer: coarse)").matches ? 1.7 : 3.7, taps: 20, ao: 1, msaa: 2 }, { mp: 8.3, taps: 36, ao: 1, msaa: 4 }];

export class Renderer {
  constructor(canvas) {
    const r = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false }));
    this.ao = quad({ tDepth: { value: null }, uNear: { value: 0 }, uFar: { value: 0 }, uTan: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() } }, `varying vec2 vUv; ${DEPTH} uniform vec2 uTan, uRes;
      vec3 P(vec2 u){ float z = vz(u); return vec3((u * 2.0 - 1.0) * uTan * z, -z); }
      void main(){ vec3 p = P(vUv); if (-p.z > 14.0) { gl_FragColor = vec4(1.0); return; } vec2 e = 1.0 / uRes;
        vec3 r = P(vUv + vec2(e.x, 0.0)) - p, l = p - P(vUv - vec2(e.x, 0.0)), t = P(vUv + vec2(0.0, e.y)) - p, b = p - P(vUv - vec2(0.0, e.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float o = 0.0, a0 = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) * 6.283, R = 0.34;
        for (int i = 0; i < 14; i++) { float k = (float(i) + 0.5) / 14.0, a = a0 + float(i) * 2.39996; vec2 u = vUv + vec2(cos(a), sin(a)) * k * R / (-p.z * uTan * 2.0); vec3 d = P(u) - p; float L = length(d);
          o += max(0.0, dot(n, d) / (L + 1e-4) - 0.12) * (1.0 - smoothstep(R * 0.3, R * 1.6, L)); }
        gl_FragColor = vec4(vec3(pow(clamp(1.0 - o / 14.0 * 2.1, 0.0, 1.0), 1.3)), 1.0); }`);
    this.lens = quad({ tC: { value: null }, tAO: { value: null }, tDepth: { value: null }, uNear: { value: 0 }, uFar: { value: 0 }, uRes: { value: new THREE.Vector2() }, uFocus: { value: 6 }, uAp: { value: 1 }, uUseAO: { value: 1 } }, `#define TAPS 36
      varying vec2 vUv; ${DEPTH} uniform sampler2D tC, tAO; uniform vec2 uRes; uniform float uFocus, uAp, uUseAO;
      float coc(float z){ float c = (z - uFocus) / z * uAp; return clamp(sign(c) * max(0.0, abs(c) - 0.045 * uAp), -1.0, 0.75) * min(uRes.x, uRes.y) * 0.0135; }
      vec3 col(vec2 u, float z){ vec3 c = min(textureLod(tC, u, 0.0).rgb, vec3(9.0)); if (uUseAO > 0.5 && z < 14.0) { float s = 0.0, w = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 q = u + vec2(float(x), float(y)) * 1.9 / uRes; float k = exp(-abs(vz(q) - z) * 14.0) + 0.001; s += textureLod(tAO, q, 0.0).r * k; w += k; } float a = s / w; c *= mix(vec3(a), vec3(1.0), clamp(c * 0.35, 0.0, 0.5)); } return c; }
      void main(){ float z = vz(vUv), c0 = coc(z); vec3 s = col(vUv, z); float w = 1.0; float rmax = max(abs(c0), min(uRes.x, uRes.y) * 0.0135 * 0.75 * step(0.3, uAp)); float a0 = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) * 6.283;
        float lod = clamp(log2(rmax * 0.42), 0.0, 2.2); // each tap reads a prefiltered patch, so small lights blur smoothly
        if (rmax > 0.6) for (int i = 0; i < TAPS; i++) { float r = sqrt((float(i) + 0.5) / float(TAPS)) * rmax, a = a0 + float(i) * 2.39996; vec2 u = vUv + vec2(cos(a), sin(a)) * r / uRes; float zz = vz(u), c = coc(zz);
          float reach = zz > z ? min(abs(c), abs(c0)) : abs(c); float k = smoothstep(r - 1.0, r + 1.0, reach); if (k > 0.0) { vec3 q = min(textureLod(tC, u, lod).rgb, vec3(2.0)); float g = k * (1.0 + dot(q, vec3(0.3)) * 0.3); s += q * g; w += g; } }
        gl_FragColor = vec4(s / w, 1.0); }`);
    this.grade = quad({ tC: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uRes: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D tC; uniform float uTime, uFade; uniform vec2 uRes;
      vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main(){ vec3 c = max(texture2D(tC, vUv).rgb, 0.0) * 0.92; vec2 q = vUv - 0.5; c *= 1.0 - 0.62 * smoothstep(0.32, 0.95, length(q * vec2(1.05, 1.0)));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec3 a = film(c), b = c * (film(vec3(l)).x / max(l, 1e-4)); c = mix(a, clamp(b, 0.0, 1.0), 0.35);
        l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.08); c += (1.0 - smoothstep(0.0, 0.35, l)) * vec3(-0.002, 0.001, 0.009);
        c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5) - 0.5) * 0.016; gl_FragColor = vec4(c * uFade, 1.0); }`);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.2, 0.5, 1.05);
    this.tier = -1;
  }
  setTier(i) { if (i === this.tier) return; this.tier = i; const t = TIERS[i]; this.lens.material.fragmentShader = this.lens.material.fragmentShader.replace(/#define TAPS \d+/, `#define TAPS ${t.taps}`); this.lens.material.needsUpdate = true; if (this.w) this.resize(this.w, this.h); }
  resize(w, h) {
    this.w = w; this.h = h; const t = TIERS[this.tier], pr = this.forcePx ?? Math.min(window.devicePixelRatio || 1, Math.sqrt((t.mp * 1e6) / (w * h)));
    this.gl.setPixelRatio(pr); this.gl.setSize(w, h, false); const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr)); this.release();
    const half = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    this.rtScene = new THREE.WebGLRenderTarget(W, H, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, samples: t.msaa }); this.rtScene.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.rtLens = new THREE.WebGLRenderTarget(W, H, { ...half, depthBuffer: false }); this.rtAO = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false });
    this.bloom.setSize(W, H); this.W = W; this.H = H;
  }
  release() { for (const k of ["rtScene", "rtLens", "rtAO"]) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); } }
  render(scene, camera, { focus, aperture, time, fade }) {
    const { gl, ao, lens, grade } = this, t = TIERS[this.tier], th = Math.tan((camera.fov * Math.PI) / 360); gl.info.reset();
    gl.setRenderTarget(this.rtScene); gl.clear(); gl.render(scene, camera);
    for (const q of [ao, lens]) { const u = q.material.uniforms; u.tDepth.value = this.rtScene.depthTexture; u.uNear.value = camera.near; u.uFar.value = camera.far; u.uRes.value.set(this.W, this.H); }
    if (t.ao) { ao.material.uniforms.uTan.value.set(th * camera.aspect, th); gl.setRenderTarget(this.rtAO); ao.render(gl); }
    let u = lens.material.uniforms; u.tC.value = this.rtScene.texture; u.tAO.value = this.rtAO.texture; u.uFocus.value = focus; u.uAp.value = aperture; u.uUseAO.value = t.ao; gl.setRenderTarget(this.rtLens); lens.render(gl);
    this.bloom.render(gl, null, this.rtLens, 0, false);
    u = grade.material.uniforms; u.tC.value = this.rtLens.texture; u.uTime.value = time; u.uFade.value = fade; gl.setRenderTarget(null); grade.render(gl);
  }
  dispose() { this.release(); this.bloom.dispose(); for (const q of [this.ao, this.lens, this.grade]) { q.material.dispose(); q.dispose(); } this.gl.dispose(); }
}
