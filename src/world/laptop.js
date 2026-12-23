import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { V } from "../core/geo.js";
import { clamp, easeInOut, rng, smooth } from "../core/util.js";
import { textile } from "../core/materials.js";
import { groundY } from "./index.js";

const W = 0.5, D = 0.36, T = 0.028, LID = 0.3, HOME = V(-0.68, 0, 1.92), GONE = -5, SPARKS = 26;

/** The penguin's felt laptop, its back to us. He calls the reindeer with it, then it folds and is gone. */
export class Laptop {
  constructor({ tex }) {
    const cloth = (color) => textile(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade }), { fuzz: 0.6 }), shell = cloth(0x33507e), cream = cloth(0xe6d6b6);
    const add = (g, m, parent, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.home = HOME.clone().setY(groundY(HOME.x, HOME.z)); this.body.position.copy(this.home); this.body.rotation.y = Math.PI + 0.72;
    add(new RoundedBoxGeometry(W, T, D, 4, 0.014), shell, this.body, 0, T / 2, 0); add(new RoundedBoxGeometry(W - 0.08, 0.012, D * 0.55, 2, 0.005), cream, this.body, 0, T + 0.004, -0.03);
    this.lid = new THREE.Group(); this.lid.position.set(0, T, -D / 2 + 0.01); this.body.add(this.lid); add(new RoundedBoxGeometry(W, LID, 0.02, 4, 0.009), shell, this.lid, 0, LID / 2, 0); add(new THREE.PlaneGeometry(W - 0.05, LID - 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.1, 0.65) }), this.lid, 0, LID / 2, 0.012).castShadow = false; add(new THREE.SphereGeometry(0.022, 16, 10), cream, this.lid, 0, LID / 2, -0.004);
    const r = rng(64); this.bits = Array.from({ length: SPARKS }, () => ({ a: r() * 6.28, out: 0.25 + r() * 0.6, up: 0.5 + r() * 0.9, s: 0.009 + r() * 0.012 })); this.sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.3, 0.6) }), SPARKS); this.sparks.frustumCulled = false; this.group.add(this.sparks); this.m = new THREE.Matrix4();
  }
  update(t) {
    const u = t - GONE; this.group.visible = u < 1.3; if (!this.group.visible) return;
    const fold = easeInOut(clamp((u + 0.4) / 0.35)), size = 1 - smooth(-0.05, 0.18, u); this.lid.rotation.x = -0.42 + 1.94 * fold; this.body.visible = size > 0.01; this.body.scale.setScalar(Math.max(0.01, size)); this.body.position.y = this.home.y + 0.25 * smooth(-0.1, 0.18, u);
    this.sparks.visible = u > 0; if (u > 0) { this.bits.forEach((b, i) => { const s = b.s * smooth(0, 0.08, u) * (1 - smooth(0.6, 1.25, u)); this.sparks.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(this.home.x + Math.cos(b.a) * b.out * u, this.home.y + 0.25 + b.up * u - 0.9 * u * u, this.home.z + Math.sin(b.a) * b.out * u)); }); this.sparks.instanceMatrix.needsUpdate = true; }
  }
}
