/** Hidden extras for the curious. None of them runs unless somebody goes looking, so the film itself never changes. */
import * as THREE from "three";
import { V } from "./core/geo.js";
import { CUE } from "./director.js";
import { MOON, MOON_R } from "./world/index.js";
import { rng, smooth } from "./core/util.js";

const BITS = 54, LIFE = 1.6, TAPS = 5, WORDS = { 404: "party", snow: "flurry" };
const NOTE = "\n  $ find santa\n  santa: found\n\n  You read consoles, so here is a present: he is not the only one who likes to be tapped.\n  Try the penguin, the elves, the box and the moon. Then type 404, or snow.\n";

export class Surprises {
  constructor({ director, score, camera }) {
    Object.assign(this, { director, score, camera }); this.ray = new THREE.Raycaster(); this.ball = new THREE.Sphere(); this.typed = ""; this.taps = []; this.at = V(0, 0, 0); this.m = new THREE.Matrix4();
    const r = rng(2025), tint = [[1.9, 1.3, 0.55], [1.9, 0.4, 0.35], [0.5, 1.7, 0.95]].map((c) => new THREE.Color(...c));
    this.bits = Array.from({ length: BITS }, () => { const a = r() * 6.28; return { x: Math.cos(a) * (0.4 + r()), y: 1.1 + r() * 1.5, z: Math.sin(a) * (0.4 + r()) * 0.7, s: 0.022 + r() * 0.026 }; });
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), BITS); this.mesh.frustumCulled = false; this.mesh.visible = false; this.bits.forEach((_, i) => this.mesh.setColorAt(i, tint[i % 3]));
    if (new Date().getMonth() === 11 && new Date().getDate() === 25) document.title = "Merry Christmas! | 404: Santa Found"; console.info(NOTE);
  }
  /** What is under the pointer, nearest things first. Only Santa answers before the film is over. */
  find(x, y, t) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera); const { penguin, outro, gift, santa } = this.director, over = t > CUE.settle + 1.2, hit = (c, r) => this.ray.ray.intersectsSphere(this.ball.set(c, r)), up = (g, h) => g.position.clone().add(V(0, h, 0));
    if (over && hit(up(penguin.group, 0.42), 0.4)) return "penguin";
    if (over && hit(up(gift.box, 0.25), 0.36)) return "gift";
    const elf = over ? outro.elves.findIndex((e) => e.g.visible && hit(up(e.g, 0.45), 0.42)) : -1; if (elf >= 0) return elf;
    if (t > CUE.wake + 1 && (hit(up(santa.root, 1.15), 0.95) || hit(up(santa.root, 2.45), 0.65))) return "santa";
    return over && hit(MOON, MOON_R) ? "moon" : null;
  }
  /** Returns true when the tap was a surprise, false when Santa should simply chuckle. */
  tap(x, y, t) {
    const what = this.find(x, y, t), { egg, penguin, outro, gift } = this.director;
    if (what === "santa") { this.taps = this.taps.filter((s) => t - s < 3 && s <= t).concat(t); if (this.taps.length >= TAPS) { this.taps = []; return this.#start("party", t); } }
    if (what === null || what === "santa") return false;
    if (what === "moon") return this.#start("fly", t);
    if (what === "penguin") { if (t - egg.penguin < 0.9) return true; egg.penguin = t; this.score.chime([98, 102, 105]); return this.#burst(penguin.group.position, 0.8, t); }
    if (what === "gift") { this.score.chime([74, 78, 81, 86, 90]); return this.#burst(gift.box.position, 0.45, t); }
    if (t - egg.elves[what] < 1.6) return true; egg.elves[what] = t; this.score.chime([95, 98, 95, 98]); return this.#burst(outro.elves[what].g.position, 0.9, t);
  }
  key(k, t) { this.typed = (this.typed + k).slice(-4); for (const [word, what] of Object.entries(WORDS)) if (this.typed.endsWith(word)) { this.typed = ""; this.#start(what, t); } }
  #start(what, t) {
    const { egg } = this.director, long = { fly: 5, party: 9, flurry: 7 }[what]; if (t < CUE.settle + 1.2 || t - egg[what] < long) return false; egg[what] = t;
    if (what === "fly") this.score.chime([98, 93, 98, 93, 98, 93, 98, 93], 0.16); if (what === "party") { this.score.party = t; this.score.chime([74, 78, 81, 86, 90, 93, 98]); } if (what === "flurry") this.score.chime([105, 102, 98, 93, 90, 86], 0.11); return true;
  }
  #burst(p, up, t) { this.at.copy(p); this.at.y += up; this.director.egg.burst = t; return true; }
  update(t) {
    const u = t - this.director.egg.burst; this.mesh.visible = u >= 0 && u < LIFE; if (!this.mesh.visible) return;
    this.bits.forEach((b, i) => { const s = b.s * smooth(0, 0.08, u) * (1 - smooth(LIFE * 0.5, LIFE, u)); this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(this.at.x + b.x * u, this.at.y + b.y * u - 1.7 * u * u, this.at.z + b.z * u)); }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
