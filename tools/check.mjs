// npm run build && npm run check : exercises dist/index.html the way a judge would, straight from disk.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { open } from "./browser.mjs";
const url = pathToFileURL("dist/index.html").href;
const hash = (p, t) => p.evaluate(async (t) => {
  santa.seek(t); const c = document.createElement("canvas"); c.width = 96; c.height = 54; const x = c.getContext("2d", { willReadFrequently: true }); santa.redraw(); x.drawImage(document.querySelector("canvas"), 0, 0, 96, 54);
  const d = x.getImageData(0, 0, 96, 54).data; const px = []; let sum = 0, lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; px.push(d[i], d[i + 1], d[i + 2]); sum += l; lo = Math.min(lo, l); hi = Math.max(hi, l); } return { px, mean: sum / (96 * 54), range: hi - lo };
}, t);
const ok = (m) => console.log("ok  ", m);

// 1. every stage draws a real picture, and two fresh runs agree (a GPU may round a pixel by one shade, even redrawing the same frame)
const T = [-6, -3.4, -1.9, -0.6, 1.8, 4.9, 7.6, 9.9, 12.6, 16.75, 18.6, 25.6, 29, 32.3, 35.6, 38.7, 42, 60], runs = [];
for (let r = 0; r < 2; r++) {
  const { browser, p, problems, requests } = await open(`${url}?capture&q=2`, { width: 1280, height: 720 }), row = []; for (const t of T) row.push(await hash(p, t));
  runs.push(row); assert.deepEqual(problems, []); assert.deepEqual(requests.filter((u) => !u.startsWith("file:") && !u.startsWith("data:")), []); await browser.close();
}
runs[0].forEach((f, i) => { assert.ok(f.mean > 8 && f.mean < 215 && f.range > 60, `t=${T[i]} looks blank: ${f.mean} ${f.range}`); const off = Math.max(...f.px.map((v, k) => Math.abs(v - runs[1][i].px[k]))); assert.ok(off <= 2, `t=${T[i]} differs between runs by ${off}/255`); });
ok(`${T.length} timeline stages draw, the same across two runs, no console problems, no network requests`);

// 2. live: controls, keyboard, resize, context loss, memory, frame rate
const { browser, p, problems } = await open(`${url}?q=2`), info = () => p.evaluate(() => santa.info());
const fps = (s) => p.evaluate((s) => new Promise((done) => { const d = []; let a = performance.now(); const e = a + s * 1000; const f = (n) => { d.push(n - a); a = n; n < e ? requestAnimationFrame(f) : done({ mean: 1000 / (d.reduce((x, y) => x + y) / d.length), p95: d.sort((x, y) => x - y)[Math.floor(d.length * 0.95)] }); }; requestAnimationFrame(f); }), s);
await p.waitForTimeout(25000); const rate = await fps(5); await p.waitForTimeout(24000); const a = await info(); console.log("     live 1080p while dancing:", JSON.stringify(rate), JSON.stringify(a));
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
{ // a quality change or resize must never show an empty canvas
  const s = await open(`${url}?q=1`, { width: 640, height: 360 }); await s.p.waitForTimeout(3000); const lit = await s.p.evaluate(() => { const c = document.querySelector("canvas"), g = new OffscreenCanvas(1, 1).getContext("2d"); return [() => santa.retier(0), () => dispatchEvent(new Event("resize"))].map((f) => { f(); g.clearRect(0, 0, 1, 1); g.drawImage(c, 0, 0, 1, 1); return Math.max(...g.getImageData(0, 0, 1, 1).data.slice(0, 3)); }); }); await s.browser.close();
  assert.ok(lit.every((v) => v > 10), `canvas went black: ${lit}`); ok("no black flash when quality or size changes");
}
{ // hidden extras: each one answers a tap or a word, none during the film, and Replay clears them
  const s = await open(`${url}?q=0`, { width: 1280, height: 720 }), eggs = () => s.p.evaluate(() => santa.eggs()), tap = async (x, y, n = 1) => { for (let i = 0; i < n; i++) await s.p.mouse.click(x, y); };
  await s.p.evaluate(() => santa.seek(20)); await tap(456, 620); await tap(470, 190, 6); await s.p.keyboard.type("404 snow"); assert.ok(Object.values(await eggs()).flat().every((t) => t === -99));
  await s.p.evaluate(() => santa.seek(46.5)); await tap(456, 620); await tap(690, 675); await tap(325, 515); await tap(925, 540); await tap(470, 190); await tap(640, 300, 6); await s.p.keyboard.type("snow"); const on = await eggs();
  for (const [k, v] of Object.entries(on)) assert.ok([v].flat().every((t) => t > 46), `${k} did not answer`); await s.p.click("#replay"); assert.ok(Object.values(await eggs()).flat().every((t) => t === -99)); assert.deepEqual(s.problems, []); await s.browser.close(); ok("hidden extras answer, stay out of the film, and reset on replay");
}
// 4. sharp on dense phones and large monitors: drawn pixels against real screen pixels
for (const [name, width, height, deviceScaleFactor, touch] of [["phone", 390, 844, 3, true], ["4K monitor", 3840, 2160, 1, false]]) {
  const s = await open(`${url}?capture`, { width, height, deviceScaleFactor, hasTouch: touch, isMobile: touch }), share = await s.p.evaluate(() => santa.info().size[0] / (innerWidth * devicePixelRatio)); await s.browser.close();
  assert.ok(share > 0.7, `${name} draws only ${Math.round(share * 100)}% of its pixels`); ok(`${name} draws ${Math.round(share * 100)}% of its real pixels`);
}
console.log("all checks passed");
