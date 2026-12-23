// Opens the piece in the installed Chrome with the real GPU and collects anything that goes wrong.
import { chromium } from "playwright-core";
export async function open(url, { width = 1920, height = 1080, ...page } = {}) {
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
  const p = await browser.newPage({ viewport: { width, height }, ...page }), problems = [], requests = [];
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(`${m.type()}: ${m.text().slice(0, 600)}`)); p.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`)); p.on("request", (r) => requests.push(r.url()));
  await p.goto(url); await p.waitForFunction(() => window.santa || !document.querySelector("#error").hidden, null, { timeout: 60000 });
  if (!(await p.evaluate(() => Boolean(window.santa)))) { await browser.close(); throw new Error(`the piece did not start:\n${problems.join("\n")}`); }
  return { browser, p, problems, requests };
}
