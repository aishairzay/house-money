// Makes the rank clips: one short video and one still for every move in CLIPS (functions/lib.ts), into public/rank/.
// Each clip is the site's own full-screen rank change (src/rankfx.ts), played frame by frame at the size of a link preview.
//   node scripts/clips.mjs              every move
//   node scripts/clips.mjs iron-1-to-iron-2 bronze-1-to-iron-3     only these
import { mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { chromium } from "playwright";

const ROOT = new URL("../", import.meta.url).pathname, OUT = ROOT + "public/rank/", TMP = ROOT + ".brand/clips/";
const W = 1200, H = 630, FPS = 30, HOLD = 1.7, MOST = 14;

const js = (await build({
  stdin: { contents: `import { playMove, moveOf } from "./src/rankfx.ts"; import { CLIPS, moveSlug } from "./functions/lib.ts";
window.all = CLIPS.map(([a, b]) => moveSlug(a, b));
window.play = (slug) => { const m = moveOf(slug); playMove(m.from, m.to); };`, resolveDir: ROOT, loader: "ts" },
  bundle: true, format: "iife", write: false,
})).outputFiles[0].text;
const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Funnel+Display:wght@300;500;800&family=DM+Mono:wght@400&display=block">
<style>html, body { margin: 0; background: #121015; } .rfx-go { display: none !important; }</style></head><body><script>${js}</script></body></html>`;

const browser = await chromium.launch({ channel: "chrome" }); // the installed Google Chrome, no browser download
mkdirSync(OUT, { recursive: true });

async function clip(slug) {
  const dir = `${TMP}${slug}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  // The same sparks every time, and a clock this script moves: the page's timers and frames only run when it says so.
  await page.addInitScript(() => { let a = 7; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.clock.install({ time: 0 });
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.evaluate(() => Promise.all(["300 40px 'Funnel Display'", "500 40px 'Funnel Display'", "400 12px 'DM Mono'"].map((f) => document.fonts.load(f))));
  await page.clock.pauseAt(60000);
  await page.evaluate((s) => window.play(s), slug);
  let n = 0, landed = -1;
  for (; n < MOST * FPS && (landed < 0 || n < landed + HOLD * FPS); n++) {
    await page.clock.runFor(1000 / FPS);
    // The page's css animations and transitions are stepped by hand too: a new one starts at zero, the rest move one frame.
    const on = await page.evaluate((dt) => {
      const seen = (window.seen ||= new WeakSet());
      for (const a of document.getAnimations()) { if (seen.has(a)) a.currentTime += dt; else { seen.add(a); a.pause(); a.currentTime = 0; } }
      return !!document.querySelector(".rfx-line.on");
    }, 1000 / FPS);
    if (on && landed < 0) landed = n;
    await page.screenshot({ path: `${dir}${String(n).padStart(4, "0")}.png` });
  }
  await page.close();
  const enc = ["-y", "-loglevel", "error"];
  execFileSync("ffmpeg", [...enc, "-framerate", String(FPS), "-i", `${dir}%04d.png`, "-vf", `scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709,format=yuv420p`,
    "-c:v", "libx264", "-preset", "slow", "-crf", "29", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", `${OUT}${slug}.mp4`]);
  execFileSync("ffmpeg", [...enc, "-i", `${dir}${String(n - 1).padStart(4, "0")}.png`, "-vf", `scale=${W}:${H}:flags=lanczos`, "-q:v", "3", `${OUT}${slug}.jpg`]);
  rmSync(dir, { recursive: true, force: true });
  console.log(slug, `${(n / FPS).toFixed(1)}s`);
}

const first = await browser.newPage();
await first.setContent(html);
const todo = process.argv.length > 2 ? process.argv.slice(2) : await first.evaluate(() => window.all);
await first.close();
// Four at a time.
await Promise.all([0, 1, 2, 3].map(async () => { for (let s; (s = todo.shift()); ) await clip(s); }));
await browser.close();
