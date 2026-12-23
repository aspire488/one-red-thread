import * as THREE from "three";
import { Renderer } from "./core/renderer.js";
import { makeTextures } from "./core/textures.js";
import { makeMaterials, U } from "./core/materials.js";
import { Santa } from "./santa/index.js";
import { hairMaterial } from "./santa/knit.js";
import { buildWorld } from "./world/index.js";
import { RedThread } from "./world/thread.js";
import { Banner, OPEN_SOURCE, SEARCH } from "./world/banner.js";
import { Gift } from "./world/gift.js";
import { Laptop } from "./world/laptop.js";
import { Penguin } from "./world/penguin.js";
import { Delivery } from "./world/delivery.js";
import { Outro } from "./world/outro.js";
import { CUE, START, Director, never } from "./director.js";
import { Score } from "./audio.js";
import { Surprises } from "./surprises.js";

const canvas = document.querySelector("canvas"), q = new URLSearchParams(location.search), STEP = 1 / 60;

function studioEnvironment(gl) { // reflections: a small lightbox, also built in code
  const s = new THREE.Scene(), box = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x0b1124); box(0xffd9a8, 9, -4, 3.5, 4, 3, 3); box(0x86a8ff, 5, 4, 2, -4, 4, 4); box(0xffffff, 2, 0, 6, 0, 5, 5); box(0xdfe6ff, 0.7, 0, -4, 0, 12, 12); box(0xffb070, 2, 5, 0.5, 3, 1.4, 3);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, 0.03).texture; p.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

function start() {
  const R = new Renderer(canvas), mobile = matchMedia("(pointer: coarse)").matches; R.forcePx = +q.get("px") || null; R.setTier(q.has("q") ? Math.min(2, Math.max(0, +q.get("q") || 0)) : mobile ? 1 : 2);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.3, 60), tex = makeTextures(), mats = makeMaterials(tex);
  scene.fog = new THREE.FogExp2(0x0d1834, 0.028); scene.environment = studioEnvironment(R.gl); scene.environmentIntensity = 0.3;
  const key = new THREE.DirectionalLight(0xffe2bd, 3); key.position.set(-4.6, 6.4, 6.2); key.target.position.set(0, 1.4, 0); key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.radius = 3.5; key.shadow.normalBias = 0.022; key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4.6, bottom: -3.4, near: 2, far: 18 });
  const rim = new THREE.DirectionalLight(0x8fb2ff, 3); rim.position.set(2.6, 5.2, -6); const fill = new THREE.HemisphereLight(0x6d86d8, 0x39303f, 0.8), warm = new THREE.PointLight(0xff9a4a, 0, 7); warm.position.set(1.9, 1.3, 2.1);
  scene.add(key, key.target, rim, fill, warm);
  const world = buildWorld(mats, tex, mobile ? 380 : 800), santa = new Santa(mats), thread = new RedThread(tex), wool = { yarn: santa.yarn, backing: mats.backing(0x8a7a60), hair: santa.hair, tex }, banner = new Banner(wool), terminal = new Banner({ ...wool, backing: mats.backing(0x0b1424), terminal: OPEN_SOURCE }), gift = new Gift(wool);
  const early = { yarn: mats.yarn(false), backing: mats.backing(0x0b1424, false), hair: hairMaterial({ ...U, uReveal: { value: 20 } }), tex }; // wool that exists before the knitting starts
  const search = new Banner({ ...early, terminal: SEARCH }), laptop = new Laptop(early), penguin = new Penguin(early), delivery = new Delivery(wool, world.ball), outro = new Outro(wool, world.ball, mobile ? 28 : 54);
  search.group.traverse((o) => { o.castShadow = false; }); scene.add(search.group);
  scene.add(world.group, santa.root, thread.mesh, banner.group, terminal.group, gift.group, laptop.group, penguin.group, delivery.group, outro.group);
  const director = new Director({ santa, thread, banner, search, terminal, gift, laptop, penguin, delivery, outro, world, lights: { key, rim, fill, warm }, camera }), score = new Score(), surprises = new Surprises({ director, score, camera }); scene.add(surprises.mesh);

  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; camera.aspect = w / h || 1; camera.updateProjectionMatrix(); R.resize(w, h); world.snow.material.uniforms.uPx.value = R.H / (2 * Math.tan((34 * Math.PI) / 360)); };
  resize();
  let playing = false, clock = START, last = 0, acc = 0, view = null; const step = (n) => { for (let i = 0; i < n; i++) { clock += STEP; if (clock >= CUE.laugh && clock - STEP < CUE.laugh) score.chuckle(); view = director.update(clock, STEP, i === n - 1); } surprises.update(clock); }, draw = () => R.render(scene, camera, view); step(1);
  R.gl.setRenderTarget(R.rtScene); R.gl.compile(scene, camera); R.gl.setRenderTarget(null); // build the shaders of props that only appear later, so none of them stutters in
  addEventListener("resize", () => { resize(); if (!playing) { clock -= STEP; step(1); } draw(); }); // resizing wipes the canvas, so repaint at once or it flashes black
  document.addEventListener("visibilitychange", () => score.hold(document.hidden, clock));
  const restart = () => { clock = START; director.poke = -99; director.egg = never(); score.party = undefined; step(1); score.sync(START); };

  // adaptive quality: step down when frames stay slow; if that bought nothing the display is capped, so step back and stop
  const retier = (n) => { R.setTier(n); resize(); draw(); };
  let slow = 0, seen = 0, before = 0, locked = false;
  const loop = (now) => { const dt = Math.min(0.1, (now - last) / 1000 || STEP); last = now; acc += dt; const heard = score.position(); if (heard !== null) acc = Math.max(0, heard - clock); // with sound on, the music leads and the picture catches up, so a slow frame never cuts the tune
    const most = heard === null ? 4 : 24, n = Math.min(most, Math.floor(acc / STEP)); acc = n === most ? 0 : acc - n * STEP; if (!n) return; step(n); draw();
    if (q.has("q") || locked || (seen += dt) < 1) return; slow = slow ? slow * 0.96 + dt * 0.04 : dt; if (seen < 2.8) return;
    if (!mobile && before && slow > before * 0.88) { retier(R.tier + 1); locked = true; return; } if (slow < (mobile ? 0.034 : 0.024) || R.tier === 0) { // good for now: keep watching, the dance is heavier than the opening
      before = 0; seen = 0; return; }
    before = slow; retier(R.tier - 1); seen = 0; slow = 0; };
  const play = () => { playing = true; R.gl.setAnimationLoop(loop); };

  addEventListener("pointermove", (e) => director.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)); document.addEventListener("pointerleave", () => director.pointer.set(0, 0));
  const poke = () => { if (clock > CUE.wake + 1 && clock - director.poke > 2) { director.poke = clock; score.chuckle(); } }; const aim = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, clock]; canvas.addEventListener("pointerdown", (e) => { if (!playing || !surprises.tap(...aim(e))) poke(); }); canvas.addEventListener("pointermove", (e) => { canvas.style.cursor = playing && surprises.find(...aim(e)) !== null ? "pointer" : ""; });
  const ui = document.querySelector("nav"), sound = document.querySelector("#sound"); const replay = document.querySelector("#replay"); replay.onclick = () => { replay.textContent = "Replay"; document.body.classList.remove("still"); restart(); play(); };
  sound.onclick = async () => { const on = await score.toggle(clock); sound.setAttribute("aria-pressed", on); sound.textContent = on ? "Sound on" : "Sound off"; };
  addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.target.closest?.("button") && (e.key === " " || e.key === "Enter")) return; const k = e.key.toLowerCase(); if (k === "r") replay.click(); if (k === "h") ui.hidden = !ui.hidden; if (k === "m") sound.click(); if (k === " ") poke(); if (playing && k.length === 1) surprises.key(k, clock); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); R.gl.setAnimationLoop(null); score.pause(); }); canvas.addEventListener("webglcontextrestored", () => { scene.environment.dispose(); scene.environment = studioEnvironment(R.gl); if (playing) { play(); score.sync(clock); } else draw(); });

  // deterministic stepping for captures: ?capture freezes the clock until seek() is called
  window.santa = { seek: (t) => { if (t < clock) clock = START; step(Math.max(1, Math.round((t - clock) / STEP))); draw(); return clock; }, look: (p, g, f) => { camera.position.set(...p); camera.fov = f; camera.updateProjectionMatrix(); camera.lookAt(...g); view.focus = camera.position.distanceTo(new THREE.Vector3(...g)); draw(); }, stitches: [banner.knit, search.knit, terminal.knit, gift.label].reduce((n, k) => n + k.stitches.count, santa.stitchCount + penguin.stitchCount), info: () => ({ tier: R.tier, size: [R.W, R.H], calls: R.gl.info.render.calls, tris: R.gl.info.render.triangles, ...R.gl.info.memory }), music: (s) => Score.wav(s, CUE.laugh), retier, eggs: () => director.egg, clock: () => clock, frame: () => { step(1); draw(); }, redraw: draw, gl: R.gl };
  document.body.classList.add("ready"); if (q.has("capture")) { ui.hidden = true; draw(); } else if (matchMedia("(prefers-reduced-motion: reduce)").matches) { step((42 - START) * 60); draw(); replay.textContent = "Play the film"; document.body.classList.add("still"); } else play(); // reduced motion (also set by phone battery savers): finished tableau, a clear button opts in
  import.meta.hot?.dispose(() => { R.gl.setAnimationLoop(null); R.dispose(); });
}

try { start(); } catch (err) { console.error(err); document.querySelector("#error").hidden = false; }
