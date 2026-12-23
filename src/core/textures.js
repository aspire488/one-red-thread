import * as THREE from "three";
import { rng } from "./util.js";

// Every texture starts as code: thousands of strokes laid down as a height field, then differentiated into a normal map.
const SIZE = 512;

function heightCanvas(draw, base = 90) {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, SIZE, SIZE);
  draw(g);
  const d = g.getImageData(0, 0, SIZE, SIZE).data, h = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255;
  return h;
}
/** Draws a stroke repeated across tile borders so the result wraps. */
function wrapStroke(g, pts, width, style) {
  g.lineWidth = width; g.strokeStyle = style; g.lineCap = "round";
  for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) {
    const xs = pts.map((p) => p[0] + ox), ys = pts.map((p) => p[1] + oy);
    if (Math.max(...xs) < -4 || Math.min(...xs) > SIZE + 4 || Math.max(...ys) < -4 || Math.min(...ys) > SIZE + 4) continue;
    g.beginPath(); g.moveTo(xs[0], ys[0]); for (let i = 1; i < pts.length; i++) g.lineTo(xs[i], ys[i]); g.stroke();
  }
}
function toTextures(h, strength) {
  const n = new Uint8Array(SIZE * SIZE * 4), a = new Uint8Array(SIZE * SIZE * 4), at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * SIZE + x) * 4;
    n[i] = (-dx / l * 0.5 + 0.5) * 255; n[i + 1] = (-dy / l * 0.5 + 0.5) * 255; n[i + 2] = (1 / l * 0.5 + 0.5) * 255; n[i + 3] = 255;
    const v = Math.min(255, 150 + h[y * SIZE + x] * 150); a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255;
  }
  const mk = (data) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  return { normal: mk(n), shade: mk(a) };
}

export function makeTextures() {
  const r = rng(404), grey = (a) => `rgba(${r() > 0.45 ? "255,255,255" : "0,0,0"},${a})`;
  const felt = toTextures(heightCanvas((g) => {
    for (let i = 0; i < 5200; i++) {
      let x = r() * SIZE, y = r() * SIZE, a = r() * 6.28; const k = (r() - 0.5) * 0.5, pts = [[x, y]];
      for (let s = 0; s < 9; s++) { a += k + (r() - 0.5) * 0.35; x += Math.cos(a) * 4.5; y += Math.sin(a) * 4.5; pts.push([x, y]); }
      wrapStroke(g, pts, 0.8 + r() * 1.3, grey(0.1 + r() * 0.22));
    }
  }), 3.2);
  const roving = toTextures(heightCanvas((g) => {
    for (let i = 0; i < 2600; i++) {
      let x = r() * SIZE, y = r() * SIZE; const drift = (r() - 0.5) * 0.7, pts = [[x, y]];
      for (let s = 0; s < 12; s++) { x += drift + (r() - 0.5) * 2.2; y += 16; pts.push([x, y]); }
      wrapStroke(g, pts, 1 + r() * 3.2, grey(0.08 + r() * 0.26));
    }
  }), 3.4);
  const linen = toTextures(heightCanvas((g) => {
    const n = 64, w = SIZE / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const over = (i + j) % 2, v = 0.35 + r() * 0.3;
      g.fillStyle = `rgba(255,255,255,${v})`;
      if (over) g.fillRect(i * w - 1, j * w + 1.4, w + 2, w - 2.8 + r()); else g.fillRect(i * w + 1.4, j * w - 1, w - 2.8 + r(), w + 2);
    }
  }, 40), 2.2);
  const leather = toTextures(heightCanvas((g) => {
    for (let i = 0; i < 2600; i++) {
      const x = r() * SIZE, y = r() * SIZE, s = 4 + r() * 8, pts = [];
      for (let k = 0; k <= 7; k++) pts.push([x + Math.cos(k * 0.9) * s * (0.7 + r() * 0.5), y + Math.sin(k * 0.9) * s * (0.7 + r() * 0.5)]);
      wrapStroke(g, pts, 1.1, `rgba(0,0,0,${0.12 + r() * 0.2})`);
    }
  }, 170), 2.0);
  return { felt, roving, linen, leather };
}
