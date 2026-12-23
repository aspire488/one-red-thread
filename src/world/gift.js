import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { sweep, V } from "../core/geo.js";
import { clamp, lerp, rng, smooth, easeInOut, easeOutBack } from "../core/util.js";
import { textile } from "../core/materials.js";
import { KnitSurface } from "../santa/knit.js";
import { groundY } from "./index.js";

const W = 0.84, H = 0.5, LID = 0.13, JUMP = 0.95, NU = 29, NV = 13, CELL = 0.0235;
const HEART = ["..xxx...xxx..", ".xxxxx.xxxxx.", "xxxxxxxxxxxxx", "xxxxxxxxxxxxx", "xxxxxxxxxxxxx", ".xxxxxxxxxxx.", "..xxxxxxxxx..", "...xxxxxxx...", "....xxxxx....", ".....xxx.....", "......x......"]; // one character per stitch
const LID_REST = V(1.72, 0, 1.42), BOX_REST = V(0.72, 0, 1.5); // where they end up on the snow

const PILE = V(-1.97, 0, 0.36); // on top of the green parcel until the penguin sends it over
/** The present he offers the viewer: hops off the pile into his hands, opens, and what is inside is source code. */
export class Gift {
  constructor({ yarn, backing, hair, tex }) {
    const cloth = (color) => textile(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade }), { fuzz: 0.5 });
    const navy = cloth(0x2b4a94), gold = cloth(0xe0a030);
    const add = (g, m, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    this.group = new THREE.Group(); this.box = new THREE.Group(); this.lid = new THREE.Group(); this.group.add(this.box, this.lid);

    add(new RoundedBoxGeometry(W, H, W, 5, 0.045), navy, this.box, 0, H / 2);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.02, H * 0.96, 0.13), gold, this.box, s * W / 2, H / 2);
    this.label = new KnitSurface({ nu: NU, nv: NV, open: true, yarn, backing, hair, color: (i, j) => (HEART[NV - 2 - j]?.[i - 8] === "x" ? 0xb8121b : 0xf6ead2), point: (u, v, o) => o.set((u - 0.5) * NU * CELL, H / 2 + (v - 0.5) * NV * CELL, W / 2 + 0.018) });
    this.box.add(this.label.group);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.84, W * 0.84), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.05, 0.45) })); this.glow.rotation.x = -Math.PI / 2; this.glow.position.y = H + 0.004; this.box.add(this.glow);

    add(new RoundedBoxGeometry(W + 0.07, LID, W + 0.07, 5, 0.04), navy, this.lid, 0, LID / 2);
    add(new THREE.BoxGeometry(W + 0.085, LID * 0.9, 0.13), gold, this.lid, 0, LID / 2 + 0.008); add(new THREE.BoxGeometry(0.13, LID * 0.9, W + 0.085), gold, this.lid, 0, LID / 2 + 0.008);
    for (const s of [-1, 1]) add(sweep([V(0, 0, 0), V(s * 0.13, 0.16, 0.02), V(s * 0.28, 0.13, 0.03), V(s * 0.24, 0.02, 0.03), V(0, 0, 0.01)], 0.032, 10), gold, this.lid, 0, LID + 0.02);
    add(new THREE.SphereGeometry(0.055, 20, 14), gold, this.lid, 0, LID + 0.035);

    // </> bent from glowing terminal-green yarn
    const green = textile(new THREE.MeshStandardMaterial({ color: 0x1fae62, emissive: 0x18c566, emissiveIntensity: 0.75, roughness: 0.8 }), { fuzz: 0.5 });
    this.code = new THREE.Group(); this.group.add(this.code);
    for (const s of [-1, 1]) add(sweep([V(s * 0.17, 0.14, 0), V(s * 0.255, 0.07, 0), V(s * 0.33, 0, 0), V(s * 0.255, -0.07, 0), V(s * 0.17, -0.14, 0)], 0.03, 12), green, this.code);
    add(sweep([V(-0.065, -0.18, 0), V(-0.02, -0.06, 0), V(0.02, 0.06, 0), V(0.065, 0.18, 0)], 0.03, 12), green, this.code);

    const r = rng(404); this.bits = Array.from({ length: 46 }, () => ({ a: r() * 6.28, out: 0.8 + r() * 1.3, up: 0.9 + r() * 0.75, s: 0.012 + r() * 0.014, d: r() * 0.35 }));
    this.sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.15, 0.5) }), this.bits.length); this.sparks.frustumCulled = false; this.group.add(this.sparks);
    this.m = new THREE.Matrix4();
  }

  /** carry: where his hands hold the box. Everything is a function of time, so replay and seeking need no reset. */
  update(t, cue, carry, beat, D) {
    const f = easeInOut(clamp((t - cue.catch + JUMP) / JUMP)), arc = Math.sin(f * Math.PI), bob = (p, h) => Math.pow(Math.abs(Math.sin((beat + p) * Math.PI)), 1.4) * h * D, size = lerp(0.52, 1, f), down = clamp((t - cue.settle - 0.2) / 0.8), box = this.box.position.copy(carry);
    box.set(lerp(PILE.x, carry.x, f), lerp(groundY(PILE.x, PILE.z) + 0.55 + bob(0, 0.16) + bob(0.25, 0.2), carry.y, f) + arc * 0.85, lerp(PILE.z, carry.z, f) + arc * 0.7);
    this.box.rotation.set(0, 0.3 * (1 - f) + Math.PI * 2 * f + Math.sin(beat * Math.PI + 2) * 0.2 * D, Math.sin(beat * Math.PI + 4) * 0.07 * D - arc * 0.2); this.box.scale.setScalar(size); this.lid.scale.setScalar(size);
    if (down > 0) { const x = lerp(carry.x, BOX_REST.x, down), z = lerp(carry.z, BOX_REST.z, down); box.set(x, lerp(carry.y, groundY(BOX_REST.x, BOX_REST.z), down) + Math.sin(down * Math.PI) * 0.45, z); this.box.rotation.y = -0.25 * down; }

    const u = t - cue.open, k = clamp(u / 0.95), shake = Math.sin(t * 46) * 0.03 * smooth(-0.7, -0.05, u) * (u < 0 ? 1 : 0);
    this.lid.quaternion.copy(this.box.quaternion); this.box.updateMatrixWorld(); this.lid.position.set(0, H + Math.abs(shake), 0).applyMatrix4(this.box.matrixWorld);
    if (u < 0) this.lid.rotateZ(shake);
    else { const y0 = carry.y + H, y1 = groundY(LID_REST.x, LID_REST.z); this.lid.position.set(lerp(carry.x, LID_REST.x, k) + Math.sin(k * Math.PI) * 0.7, lerp(y0, y1, k * k) + Math.sin(k * Math.PI) * 0.7, lerp(carry.z, LID_REST.z, k)); this.lid.rotation.set(0, 0.5 * k, -Math.PI * 2 * smooth(0, 1, k)); }

    const rise = u < 0.25 ? 0 : easeOutBack(clamp((u - 0.25) / 0.8)); this.glow.visible = u > 0; this.code.visible = rise > 0;
    this.code.position.set(box.x, box.y + H + 0.25 * rise + Math.sin(t * 2) * 0.018 * rise, box.z + 0.06); this.code.scale.setScalar(Math.max(0.001, rise * 0.88)); this.code.rotation.y = Math.sin(t * 1.2) * 0.38;
    this.sparks.visible = u > 0 && u < 2.4; if (!this.sparks.visible) return;
    this.bits.forEach((b, i) => { const v = Math.max(0, u - b.d), s = b.s * smooth(0, 0.1, v) * (1 - smooth(1.1, 1.9, v)); this.sparks.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(carry.x + Math.cos(b.a) * b.out * v * 0.75, carry.y + H + b.up * v - 1.25 * v * v, carry.z + Math.sin(b.a) * b.out * v * 0.45)); });
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}
