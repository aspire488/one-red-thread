// node tools/shoot.mjs outDir t1,t2@x;y;z;tx;ty;tz;fov [WxH] : stills from dist/index.html at any moment, from any camera
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { open } from "./browser.mjs";
const [out, times, size = "1920x1080"] = process.argv.slice(2), [width, height] = size.split("x").map(Number); fs.mkdirSync(out, { recursive: true });
const { browser, p, problems } = await open(`${pathToFileURL("dist/index.html").href}?capture&q=2`, { width, height });
for (const spec of times.split(",")) {
  const [t, cam] = spec.split("@"); await p.evaluate(([t, c]) => { santa.seek(+t); if (c) { const n = c.split(";").map(Number); santa.look(n.slice(0, 3), n.slice(3, 6), n[6]); } }, [t, cam]);
  await p.screenshot({ path: `${out}/${size}_${spec.replace(/[@;]/g, "_")}.jpg`, type: "jpeg", quality: 92 });
}
console.log(JSON.stringify(await p.evaluate(() => ({ ...santa.info(), stitches: santa.stitches }))), problems); await browser.close();
