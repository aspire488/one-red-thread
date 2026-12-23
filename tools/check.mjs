// npm run build && npm run check : exercises dist/index.html the way a judge would, straight from disk.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { open } from "./browser.mjs";
const url = pathToFileURL("dist/index.html").href;
const hash = (p, t) => p.evaluate(async (t) => {
  santa.seek(t); const c = document.createElement("canvas"); c.width = 96; c.height = 54; const x = c.getContext("2d", { willReadFrequently: true }); santa.redraw(); x.drawImage(document.querySelector("canvas"), 0, 0, 96, 54);
  const d = x.getImageData(0, 0, 96, 54).data; let h = 0, sum = 0, lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; h = (h * 31 + (d[i] << 16) + (d[i + 1] << 8) + d[i + 2]) | 0; sum += l; lo = Math.min(lo, l); hi = Math.max(hi, l); } return { h, mean: sum / (96 * 54), range: hi - lo };
}, t);
const ok = (m) => console.log("ok  ", m);

// 1. every stage draws a real picture, and two fresh runs agree pixel for pixel
const T = [-1, 1.8, 4.9, 7.6, 9.9, 12.6, 16.75, 18.6, 25.6, 29, 32.3, 35.6, 38.7, 42, 60], runs = [];
for (let r = 0; r < 2; r++) {
  const { browser, p, problems, requests } = await open(`${url}?capture&q=2`, { width: 1280, height: 720 }), row = []; for (const t of T) row.push(await hash(p, t));
  runs.push(row); assert.deepEqual(problems, []); assert.deepEqual(requests.filter((u) => !u.startsWith("file:") && !u.startsWith("data:")), []); await browser.close();
}
runs[0].forEach((f, i) => { assert.ok(f.mean > 8 && f.mean < 215 && f.range > 60, `t=${T[i]} looks blank: ${JSON.stringify(f)}`); assert.equal(f.h, runs[1][i].h, `t=${T[i]} differs between runs`); });
ok(`${T.length} timeline stages draw, identical across two runs, no console problems, no network requests`);

// 2. live: controls, keyboard, resize, context loss, memory, frame rate
const { browser, p, problems } = await open(`${url}?q=2`), info = () => p.evaluate(() => santa.info());
const fps = (s) => p.evaluate((s) => new Promise((done) => { const d = []; let a = performance.now(); const e = a + s * 1000; const f = (n) => { d.push(n - a); a = n; n < e ? requestAnimationFrame(f) : done({ mean: 1000 / (d.reduce((x, y) => x + y) / d.length), p95: d.sort((x, y) => x - y)[Math.floor(d.length * 0.95)] }); }; requestAnimationFrame(f); }), s);
await p.waitForTimeout(20000); const rate = await fps(5); await p.waitForTimeout(24000); const a = await info(); console.log("     live 1080p while dancing:", JSON.stringify(rate), JSON.stringify(a));
await p.click("#sound"); await p.waitForTimeout(400); assert.equal(await p.getAttribute("#sound", "aria-pressed"), "true"); await p.mouse.click(900, 500); await p.click("#sound"); await p.waitForTimeout(200); assert.equal(await p.getAttribute("#sound", "aria-pressed"), "false"); ok("sound toggles, click makes him chuckle");
await p.keyboard.press("h"); assert.equal(await p.isHidden("nav"), true); await p.keyboard.press("h"); await p.keyboard.press("r"); for (let i = 0; i < 5; i++) await p.click("#replay"); await p.waitForTimeout(1500); ok("keyboard and repeated replay");
for (const [w, h] of [[1366, 768], [390, 844], [820, 1180], [1920, 1080]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); }
const b = await info(); assert.equal(b.geometries, a.geometries); assert.ok(b.textures <= a.textures + 1, `textures grew ${a.textures} -> ${b.textures}`); ok("resizing leaks no geometry or textures");
await p.evaluate(() => { const e = santa.gl.getContext().getExtension("WEBGL_lose_context"); e.loseContext(); setTimeout(() => e.restoreContext(), 300); }); await p.waitForTimeout(2500);
assert.ok((await info()).calls > 50); assert.deepEqual(problems.filter((x) => !/context (lost|restored)/i.test(x)), []); ok("survives losing the graphics context");
await browser.close();
// 3. reduced motion: a still page that survives a resize
const calm = await open(url, { width: 1280, height: 720, reducedMotion: "reduce" }); await calm.p.setViewportSize({ width: 900, height: 700 }); await calm.p.waitForTimeout(500);
const size = (await calm.p.screenshot()).length; assert.ok(size > 200000, `reduced-motion page blank after resize (${size} bytes)`); await calm.browser.close(); ok("reduced motion holds a still that survives resizing");
console.log("all checks passed");
