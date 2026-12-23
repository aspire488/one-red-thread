import * as THREE from "three";
import { sweep, curve, merge, V } from "../core/geo.js";
import { easeInOut, easeOutBack, clamp, lerp, pulse, rng, smooth } from "../core/util.js";
import { textile } from "../core/materials.js";
import { BALL, groundY } from "./index.js";

const ELVES = [{ x: -2.08, narrow: -1.82, z: -0.22, turn: 0.3, coat: 0x2f7a4f, hat: 0xb8121b, up: 0.4, at: 0.45 }, { x: 2.5, narrow: 1.78, z: 0.4, turn: -0.3, coat: 0xd79a34, hat: 0x2f7a4f, up: 0.38, at: 0.7, keeper: true }];
const TOP = 6.6;

/** Two elves, one hiding behind the presents and one who comes to pick up what is left of the yarn, and the crocheted snowflakes that close the film. */
export class Outro {
  constructor({ tex }, ball, flakes) { this.ball = ball;
    const cloth = (color, more) => textile(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: tex.felt.normal, map: tex.felt.shade, ...more }), { fuzz: 0.6 }), cream = cloth(0xf6ead2), skin = cloth(0xe9b08c), cheek = cloth(0xd9705c), gold = new THREE.MeshStandardMaterial({ color: 0xe0a23c, metalness: 1, roughness: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: 0x0f0d10, roughness: 0.15 });
    const add = (g, m, parent) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }, blob = (x, y, z, a, b = a, c = a) => { const g = new THREE.SphereGeometry(1, 20, 14); g.scale(a, b, c); g.translate(x, y, z); return g; }, both = (f) => merge([-1, 1].map(f)), tube = (pts, r, n = 10, seg = 16) => sweep(curve(pts, seg), r, n);
    this.group = new THREE.Group();
    const ear = (s) => { const g = new THREE.ConeGeometry(0.042, 0.15, 12); g.scale(1, 1, 0.5); g.rotateZ(-s * 1.25); g.translate(s * 0.185, 0.6, 0); return g; };
    this.elves = ELVES.map((e) => { const g = new THREE.Group(), coat = cloth(e.coat), hat = cloth(e.hat); g.rotation.y = e.turn; this.group.add(g);
      add(tube([[0, -0.38, 0], [0, 0, 0], [0, 0.3, 0], [0, 0.46, 0]], (t) => lerp(0.21, 0.095, Math.sqrt(t)), 18), coat, g); add(tube(Array.from({ length: 25 }, (_, i) => [-Math.sin(i / 24 * 6.2832) * 0.105, 0.43, -Math.cos(i / 24 * 6.2832) * 0.105]), 0.035, 8, 40), cream, g);
      add(both((s) => blob(s * 0.09, -0.35, 0.13, 0.055, 0.035, 0.095)), hat, g); const head = new THREE.Group(); g.add(head); add(merge([blob(0, 0.6, 0, 0.158, 0.15, 0.148), ear(-1), ear(1), blob(0, 0.585, 0.152, 0.027)]), skin, head); add(both((s) => blob(s * 0.082, 0.562, 0.118, 0.032, 0.026, 0.022)), cheek, head); const eyes = add(both((s) => blob(s * 0.056, 0, 0, 0.016, 0.022, 0.012)), dark, head); eyes.position.set(0, 0.625, 0.137); add(tube([[-0.05, 0.545, 0.139], [0, 0.522, 0.146], [0.05, 0.545, 0.139]], 0.0075, 6, 10), dark, head);
      add(tube([[0, 0.66, -0.01], [0, 0.78, -0.02], [0.03, 0.92, -0.02], [0.11, 1.0, 0], [0.19, 0.96, 0.02]], (t) => lerp(0.155, 0.014, Math.pow(t, 0.8)), 18, 20), hat, head); add(tube(Array.from({ length: 25 }, (_, i) => [-Math.sin(i / 24 * 6.2832) * 0.148, 0.685, -Math.cos(i / 24 * 6.2832) * 0.14]), 0.032, 8, 40), cream, head); add(blob(0.2, 0.945, 0.02, 0.03), gold, head);
      const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.1, 0.38, 0.02); g.add(a); add(tube([[0, 0, 0], [s * 0.1, 0.06, 0.02], [s * 0.18, 0.15, 0.03]], 0.04), coat, a); add(blob(s * 0.2, 0.185, 0.035, 0.047), cream, a); return { a, s }; });
      return { ...e, g, head, eyes, arms }; });

    const r = rng(1225), arm = merge([tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], 0.055, 5, 3), ...[0.42, 0.7].flatMap((y) => [-1, 1].map((s) => tube([[0, y, 0], [s * 0.13, y + 0.1, 0], [s * 0.25, y + 0.24, 0]], 0.05, 5, 3))), blob(0, 1, 0, 0.09)]); // one arm, crocheted six times
    const lace = merge([...Array.from({ length: 6 }, (_, i) => arm.clone().rotateZ((i * Math.PI) / 3)), new THREE.TorusGeometry(0.27, 0.05, 5, 18)]); this.flakes = Array.from({ length: flakes }, () => ({ x: (r() - 0.5) * 12, z: -2.6 + r() * 2.2, v: 0.42 + r() * 0.3, s: 0.05 + r() * 0.075, w: r() * 6.28, spin: (r() - 0.5) * 1.6 }));
    this.lace = new THREE.InstancedMesh(lace, cloth(0xffffff, { emissive: 0x9fb8e8, emissiveIntensity: 0.28 }), flakes); this.lace.frustumCulled = false; this.group.add(this.lace); this.d = new THREE.Object3D();
  }
  update(t, cue, beat, D, narrow, tapped, flurry) {
    const t0 = cue.open; this.group.visible = t > t0; if (!this.group.visible) return; const b = beat * Math.PI;
    this.elves.forEach((e, i) => { const u = t - t0 - e.at, pop = easeOutBack(clamp(u / 0.55)), cheer = Math.max(pulse(t - tapped[i], 0.35, 0.2, 0.7, 0.4), pulse(u, 0.3, 0.2, 1.5, 0.5), pulse(t, 41.2, 0.3, 2.2, 0.5), t > cue.settle ? pulse((t - cue.settle + i * 5) % 12, 6, 0.3, 1.6, 0.4) : 0), duck = e.keeper ? 0 : Math.max(pulse(t, 38.6, 0.25, 0.35, 0.3), 1.6 * pulse(t - tapped[i], 0, 0.12, 0.2, 0.2)), walk = e.keeper ? clamp(u / 1.1) : 1, away = 1 - easeInOut(walk); // one shy look down, then back up
      e.g.visible = u > 0; const x = (narrow ? e.narrow : e.x) + 2.2 * away, z = e.z - 1.5 * away; e.g.rotation.y = e.turn - 0.8 * away; e.g.position.set(x, groundY(x, z) + (e.keeper ? e.up + Math.abs(Math.sin(walk * Math.PI * 3)) * 0.2 : lerp(-0.95, e.up, pop)) - duck * 0.35 + Math.abs(Math.sin(b + i)) * 0.12 * D + cheer * Math.abs(Math.sin(t * 7 + i)) * 0.05, z); e.g.rotation.z = Math.sin(b + i * 2) * 0.13 * D;
      e.head.rotation.set(-0.12 * pulse(t, 40.2, 0.6, 2.8, 0.6), Math.sin(t * 0.7 + i * 2) * 0.22, Math.sin(t * 1.1 + i) * 0.08); e.eyes.scale.y = 1 - 0.9 * pulse((t + i * 1.7) % 3.3, 1, 0.06, 0.03, 0.09);
      const take = e.keeper ? smooth(1.0, 1.35, u) : 0; e.arms.forEach(({ a, s }) => a.rotation.set(0, -s * 0.95 * take, s * lerp(-0.55 + 1.15 * cheer + 0.3 * cheer * Math.sin(t * 13 + s) + 0.5 * D * Math.sin(b * 2 + s), -0.6, take)));
      if (take > 0) { const B = this.ball, k = B.scale.x, held = V(0, 0.2, 0.31); e.g.updateMatrixWorld(); e.g.localToWorld(held); held.y += 0.14 * cheer * Math.abs(Math.sin(t * 5)); B.position.addScaledVector(BALL, k).lerp(held, take).addScaledVector(BALL, -k); B.position.y += Math.sin(take * Math.PI) * 0.25; } }); // and tosses it when he is pleased
    const { d } = this, fall = t - t0 - 0.8, N = this.flakes.length; this.flakes.forEach((f, i) => { const u = fall - (i / N) * 5, y = TOP - ((Math.max(0, u) * f.v) % TOP); // each starts at the top, then keeps falling for as long as the page is open
      d.position.set(f.x * (narrow ? 0.55 : 1) + Math.sin(t * 0.6 + f.w) * 0.3, y, f.z); d.rotation.set(Math.sin(t * 0.8 + f.w) * 0.6, Math.sin(t * 0.55 + f.w * 2) * 0.8, f.w + t * f.spin * 0.5); d.scale.setScalar(u <= 0 ? 0.0001 : Math.max(0.0001, f.s * (1 + 1.5 * flurry) * (1 - smooth(TOP - 0.4, TOP, y)) * smooth(0, 0.35, y))); d.updateMatrix(); this.lace.setMatrixAt(i, d.matrix); }); this.lace.instanceMatrix.needsUpdate = true;
  }
}
