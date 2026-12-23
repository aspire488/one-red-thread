import * as THREE from "three";

/** Uniforms shared by every material, so one write per frame drives the whole world. */
export const U = {
  uTime: { value: 0 },
  uReveal: { value: 10 },     // world height the thread has knitted up to
  uHead: { value: 10 },       // same, but runs ahead over the head: he gets a face first, then a hat
  uMagic: { value: 1 },       // 0 = night asleep, 1 = everything lit
  uBeat: { value: 0 },        // flash on each beat while he dances
  uSway: { value: new THREE.Vector3() },
  uRim: { value: new THREE.Color(0.36, 0.5, 0.95) },
};

/**
 * Extends a built-in PBR material with the three things every textile here needs:
 * fibre fuzz at grazing angles, optional knit-up reveal, and optional crevice darkening / hair sway.
 */
export function textile(mat, { fuzz = 0.5, reveal = false, stitch = false, sway = false, head = false, fuzzTint = null } = {}) {
  const tint = { value: fuzzTint ? new THREE.Color(fuzzTint) : new THREE.Color(1, 1, 1) };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uFuzzTint: tint }, head && { uReveal: U.uHead });
    s.vertexShader = `uniform float uReveal, uTime; uniform vec3 uSway; varying float vRev; varying float vCrev;\n${sway ? "attribute vec2 aSway;" : ""}\n` + s.vertexShader
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vCrev = 1.0;
        ${stitch ? `
        vCrev = smoothstep(-0.2, 0.34, position.z) * smoothstep(-0.95, -0.35, position.y);
        vec3 cw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float g = ${reveal ? "clamp((uReveal - cw.y - atan(cw.x, cw.z) * 0.013) * 9.0, 0.0, 1.0)" : "1.0"};
        transformed *= g * (1.0 + 0.55 * sin(g * 3.1416));` : ""}
        ${sway ? `transformed += uSway * aSway.y + vec3(sin(uTime * 1.1 + aSway.x * 6.28), 0.4 * cos(uTime * 0.9 + aSway.x * 9.0), 0.6 * sin(uTime * 0.8 + aSway.x * 5.0)) * 0.006 * aSway.y;` : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 rw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rw = instanceMatrix * rw;
        #endif
        rw = modelMatrix * rw;
        vRev = uReveal - rw.y - atan(rw.x, rw.z) * 0.013;`);
    s.fragmentShader = `uniform vec3 uRim, uFuzzTint; varying float vRev; varying float vCrev;\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        ${reveal && !stitch ? "if (vRev < 0.0) discard;" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${stitch ? "diffuseColor.rgb *= mix(0.2, 1.0, vCrev) * (0.8 + 0.2 * smoothstep(0.0, 0.35, abs(fract(vNormalMapUv.x * 1.0) - 0.5) * 2.0));" : ""}`)
      .replace("#include <opaque_fragment>", `
        float fz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6) * ${fuzz.toFixed(2)};
        outgoingLight += (reflectedLight.directDiffuse * 1.3 + reflectedLight.indirectDiffuse * 1.6 + diffuseColor.rgb * uRim * 0.10) * uFuzzTint * fz * vCrev;
        ${reveal ? "outgoingLight += vec3(1.0, 0.03, 0.03) * (1.0 - smoothstep(0.0, 0.12, vRev)) * 0.3;" : ""}
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `textile${fuzz}|${reveal}|${stitch}|${sway}|${head}`;
  return mat;
}

/** Shadow pass that respects the knit-up, so Santa casts no shadow before he exists. */
export function revealDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uReveal = U.uReveal;
    s.vertexShader = "varying float vWy;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWy = (modelMatrix * vec4(transformed, 1.0)).y;");
    s.fragmentShader = "varying float vWy; uniform float uReveal;\n" + s.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (vWy > uReveal) discard;");
  };
  return m;
}

export function makeMaterials(tex) {
  const M = THREE.MeshStandardMaterial, nrm = (t, k) => ({ normalMap: t.normal, normalScale: new THREE.Vector2(k, k) });
  const shared = {
    yarn: (reveal = true) => textile(new M({ roughness: 0.92, ...nrm(tex.roving, 0.9) }), { fuzz: 0.9, reveal, stitch: true }),
    backing: (color, reveal = true) => textile(new M({ color, roughness: 1, side: THREE.DoubleSide }), { fuzz: 0, reveal }),
    skin: textile(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.72, sheen: 0.5, sheenRoughness: 0.6, sheenColor: 0xff9a7a, ...nrm(cloneRep(tex.felt, 9, 6), 0.3) }), { fuzz: 0.75, reveal: true, head: true, fuzzTint: 0xffc2a8 }),
    lid: textile(new M({ color: 0xe5a184, roughness: 0.8, ...nrm(cloneRep(tex.felt, 1.4, 1), 0.4) }), { fuzz: 0.4, reveal: true, head: true }),
    beard: textile(new M({ color: 0xf6f0e6, vertexColors: true, roughness: 0.82, ...nrm(tex.roving, 0.5) }), { fuzz: 0.75, reveal: true, head: true, sway: true }),
    fleece: textile(new M({ color: 0xfbf6ec, roughness: 0.95, ...nrm(tex.roving, 0.35) }), { fuzz: 0.9, reveal: true, stitch: false }),
    leather: textile(new THREE.MeshPhysicalMaterial({ color: 0x1d1210, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.42, ...nrm(cloneRep(tex.leather, 3, 2), 0.7) }), { fuzz: 0, reveal: true }),
    brass: textile(new M({ color: 0xe0a23c, metalness: 0.92, roughness: 0.3, emissive: 0x3a1f04, ...nrm(cloneRep(tex.felt, 1, 1), 0.06) }), { fuzz: 0, reveal: true, head: true }),
    cream: textile(new M({ color: 0xf2e6cf, roughness: 0.9 }), { fuzz: 0.4, reveal: true }),
  };
  return shared;
}
export function cloneRep(t, x, y) {
  const normal = t.normal.clone(), shade = t.shade.clone();
  normal.repeat.set(x, y); shade.repeat.set(x, y); normal.needsUpdate = shade.needsUpdate = true;
  return { normal, shade };
}
