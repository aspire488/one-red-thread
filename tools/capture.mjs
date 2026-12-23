// npm run build && npm run capture : renders the video and stills in submission/ from dist/index.html, frame by frame. Needs Chrome and ffmpeg.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { open } from "./browser.mjs";

const FPS = 60, SECONDS = +(process.argv[2] ?? 59), START = -11, page = pathToFileURL("dist/index.html").href, out = "submission";
fs.mkdirSync(out, { recursive: true });

const stills = await open(`${page}?capture&q=2&px=2`);
for (const [name, t, look] of [["santa-4k", 42.4], ["intro-4k", -5.3], ["delivery-4k", -2.0], ["gift-4k", 35], ["face-4k", 33.4, [[0.1, 2.45, 5.0], [0, 2.42, 0], 32]], ["knitting-4k", 5.8], ["dance-4k", 14.6], ["quote-4k", 46.5]]) {
  await stills.p.evaluate(([t, look]) => { santa.seek(t); if (look) santa.look(...look); }, [t, look]);
  await stills.p.evaluate(() => new Promise(requestAnimationFrame)); const data = await stills.p.evaluate(() => { const c = document.querySelector("canvas"); santa.redraw(); return c.toDataURL("image/jpeg", 0.95); });
  fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(data.split(",")[1], "base64"));
}
await stills.browser.close();

const { browser, p, problems } = await open(`${page}?capture&q=2`);
await p.evaluate(() => santa.seek(42.4)); await p.screenshot({ path: `${out}/santa-1920x1080.png` });
const wav = `${out}/.score.wav`; fs.writeFileSync(wav, Buffer.from(await p.evaluate((s) => santa.music(s), SECONDS), "base64"));
const loud = +spawnSync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "ebur128=framelog=quiet", "-f", "null", "-"]).stderr.toString().match(/I:\s+(-[\d.]+) LUFS/)[1], gain = (-16 - loud).toFixed(2); // one fixed gain: automatic levelling makes music pump
const gpu = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=s=640x360:d=0.1", "-c:v", "h264_nvenc", "-f", "null", "-"]).status === 0; // NVIDIA encoder if there is one
const codec = (mbps) => gpu ? ["-c:v", "h264_nvenc", "-preset", "p7", "-tune", "hq", "-rc", "vbr", "-b:v", `${mbps}M`, "-maxrate", `${mbps * 1.6}M`, "-bufsize", `${mbps * 2}M`, "-spatial-aq", "1"] : ["-c:v", "libx264", "-preset", "medium", "-b:v", `${mbps}M`];
const sound = ["-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart"]; console.log(gpu ? "encoding on the GPU" : "encoding on the CPU");
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", `${FPS}`, "-c:v", "mjpeg", "-i", "-", "-i", wav, "-filter_complex", `[0:v]fade=t=out:st=${SECONDS - 1}:d=1,format=yuv420p,split[v1][v2];[1:a]afade=t=out:st=${SECONDS - 1.5}:d=1.5,volume=${gain}dB,alimiter=limit=0.84:level=0,asplit[a1][a2]`,
  "-map", "[v1]", "-map", "[a1]", ...codec(20), ...sound, `${out}/one-red-thread.mp4`, "-map", "[v2]", "-map", "[a2]", ...codec(5), ...sound, `${out}/one-red-thread-small.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
await p.evaluate((s) => santa.seek(s), START);
for (let i = 0; i < FPS * SECONDS; i++) {
  const jpg = await p.evaluate(() => { santa.frame(); return document.querySelector("canvas").toDataURL("image/jpeg", 0.96); });
  if (!ff.stdin.write(Buffer.from(jpg.split(",")[1], "base64"))) await once(ff.stdin, "drain");
  if (i % 300 === 0) console.log(`frame ${i}/${FPS * SECONDS}`);
}
ff.stdin.end(); const [code] = await once(ff, "close"); fs.unlinkSync(wav); await browser.close();
if (code || problems.length) { console.error(code, problems); process.exit(1); }
console.log("done");
