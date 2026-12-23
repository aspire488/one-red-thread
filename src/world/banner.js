import * as THREE from "three";
import { sweep, V } from "../core/geo.js";
import { Spring } from "../core/util.js";
import { textile } from "../core/materials.js";
import { KnitSurface } from "../santa/knit.js";

// A 5x7 stitch alphabet, one character per stitch, holding only the letters Santa needs.
const FONT = {
  A: ".xxx.x...xx...xxxxxxx...xx...xx...x", B: "xxxx.x...xx...xxxxx.x...xx...xxxxx.", C: ".xxx.x...xx....x....x....x...x.xxx.", D: "xxxx.x...xx...xx...xx...xx...xxxxx.",
  H: "x...xx...xx...xxxxxxx...xx...xx...x", I: "xxxxx..x....x....x....x....x..xxxxx", L: "x....x....x....x....x....x....xxxxx", M: "x...xxx.xxx.x.xx...xx...xx...xx...x", N: "x...xxx..xxx..xx.x.xx..xxx..xxx...x",
  O: ".xxx.x...xx...xx...xx...xx...x.xxx.", R: "xxxx.x...xx...xxxxx.x.x..x..x.x...x", S: ".xxxxx....x.....xxx.....x....xxxxx.", T: "xxxxx..x....x....x....x....x....x..", Y: "x...xx...x.x.x...x....x....x....x..",
  E: "xxxxxx....x....xxxx.x....x....xxxxx", F: "xxxxxx....x....xxxx.x....x....x....", G: ".xxx.x...xx....x.xxxx...xx...x.xxx.", J: "..xxx...x....x....x....x.x..x..xx..", P: "xxxx.x...xx...xxxxx.x....x....x....", U: "x...xx...xx...xx...xx...xx...x.xxx.", $: "..x...xxxxx.x...xxx...x.xxxxx...x..",
  0: ".xxx.x...xx..xxx.x.xxx..xx...x.xxx.", 4: "...x...xx..x.x.x..x.xxxxx...x....x.", ":": "......xx...xx........xx...xx.......",
  "-": "...............xxxxx...............", ".": "..........................xx...xx..", " ": ".".repeat(35),
};
export const QUOTE = ["NOBODY", "STAYS LOST", "AT CHRISTMAS.", "- SANTA"];
const CREAM = 0xf6ead2, RED = 0xb8121b, SLATE = 0x14213b, BAR = 0x53648a, GREEN = 0x46d27c, DOTS = [0xd8322e, 0xe8a32c, 0x37b464];
export const SEARCH = { lines: ["$ FIND SANTA", "SEARCHING...", "404: NOT FOUND", "$ GIT PULL SANTA"], ink: [GREEN, 0xb9c8ea, 0xff4a3c, GREEN] }; // opens the film
export const OPEN_SOURCE = { lines: ["$ GIT CLONE JOY", "THE BEST GIFTS", "ARE OPEN SOURCE.", "        - SANTA"], ink: [GREEN, CREAM, CREAM, CREAM] }; // comes with the gift

/** Stitches that spell `lines`, in reading order: k is the stitch index, n the character it belongs to. */
export function textCells(lines, nu, top, left = null) {
  const cells = []; let n = 0;
  lines.forEach((line, l) => { const x0 = left ?? Math.round((nu - (line.length * 6 - 1)) / 2); [...line].forEach((ch, c) => { for (let r = 0; r < 7; r++) for (let i = 0; i < 5; i++) if (FONT[ch][r * 5 + i] === "x") cells.push({ k: (top - l * 10 - r) * nu + x0 + c * 6 + i, n, l }); n++; }); });
  return cells;
}

function quoteStyle() {
  const nu = 94, nv = 49, on = new Set(textCells(QUOTE, nu, nv - 7).map((c) => c.k));
  return { nu, nv, color: (i, j) => { const edge = Math.min(i, nu - 1 - i, j, nv - 1 - j); return on.has(j * nu + i) || edge === 0 || (edge === 2 && (i + j) % 2) ? RED : CREAM; } };
}
/** A terminal window, in wool: title bar, three buttons, and text that types itself. */
function terminalStyle({ lines, ink }) {
  const nu = 102, nv = 56, typed = textCells(lines, nu, nv - 14, 4), on = new Map(typed.map((c) => [c.k, ink[c.l]]));
  return { nu, nv, typed, blank: SLATE, color: (i, j) => { const bar = nv - 1 - j, dot = Math.floor((i - 3) / 6); if (bar < 8) return bar > 1 && bar < 6 && dot >= 0 && dot < 3 && (i - 3) % 6 < 4 ? DOTS[dot] : BAR; return on.get(j * nu + i) ?? (Math.min(i, nu - 1 - i, j) === 0 ? BAR : SLATE); } };
}

/** Text that types itself: keeps both colours of every lettered stitch and swaps them. */
class Typing {
  constructor(knit, { typed, blank, color, nu }) {
    this.colors = knit.stitches.instanceColor; const now = this.colors.array, full = new THREE.Color(), bg = new THREE.Color(blank); this.length = this.shown = typed.at(-1).n + 1;
    this.typed = typed.map(({ k, n }) => { const shade = now[k * 3] / full.set(color(k % nu, Math.floor(k / nu))).r; return { k, n, ink: [...now.slice(k * 3, k * 3 + 3)], off: [bg.r * shade, bg.g * shade, bg.b * shade] }; });
  }
  /** Show the first `chars` characters. */
  type(chars) {
    if (chars === this.shown) return; this.shown = chars;
    for (const s of this.typed) this.colors.array.set(s.n < chars ? s.ink : s.off, s.k * 3); this.colors.needsUpdate = true;
  }
}

/** Santa's words, knitted: drops in on a wooden needle and swings to rest. */
export class Banner {
  constructor({ yarn, backing, hair, tex, terminal = null }) {
    const style = terminal ? terminalStyle(terminal) : quoteStyle(), { nu, nv, color } = style, CELL = terminal ? 0.0277 : 0.03, W = nu * CELL, H = nv * CELL * 0.86;
    this.group = new THREE.Group(); this.bend = 0; this.springs = { drop: new Spring(46, 6.5, 3.4), swing: new Spring(20, 2.2) };
    this.knit = new KnitSurface({ nu, nv, open: true, yarn, backing, hair, color, point: (u, v, o) => { const d = 1 - v; return o.set((u - 0.5) * W, -d * H, this.bend * d * d + 0.03 * Math.sin(u * 9 + 1) * d); } });
    const wood = new THREE.MeshStandardMaterial({ color: 0xc08a52, roughness: 0.5, map: tex.roving.shade }), add = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; this.group.add(x); return x; };
    add(sweep([V(-W / 2 - 0.16, 0.02, 0), V(-0.4, 0.02, 0), V(0.4, 0.02, 0), V(W / 2 + 0.16, 0.02, 0)], 0.032, 14), wood);
    const red = textile(new THREE.MeshStandardMaterial({ color: 0xd8141b, roughness: 0.85 }), { fuzz: 0.7 });
    for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.062, 24, 16), wood).position.set(s * (W / 2 + 0.18), 0.02, 0); add(sweep([V(s * W * 0.42, 0.03, 0), V(s * W * 0.41, 2, 0), V(s * W * 0.4, 4, 0), V(s * W * 0.4, 6, 0)], 0.013, 6), red); }
    this.group.add(this.knit.group); if (terminal) this.typing = new Typing(this.knit, style);
  }
  type(chars) { this.typing.type(chars); }
  update(t, dt, { shown, place, wind }, last) {
    const S = this.springs; if (!shown) { S.drop.x = 3.4; S.drop.v = 0; } const y = S.drop.step(shown ? 0 : 3.4, dt), sw = S.swing.step(-S.drop.v * 0.05 + wind * 0.03, dt);
    this.group.visible = shown; if (!shown || !last) return;
    this.group.position.set(place.x, place.y + y, place.z); this.group.scale.setScalar(place.s); this.group.rotation.set(0, place.ry, Math.sin(t * 0.8) * 0.008 + sw * 0.12); this.bend = sw * 0.9 + Math.sin(t * 1.1) * 0.02; this.knit.update();
  }
}
