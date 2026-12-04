// Makes the house icons and the link video (og.mp4 + og.jpg) from src/house.ts into public/.
//   node --experimental-strip-types scripts/brand.mjs [icons|video]     (both when no argument)
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { house } from "../src/house.ts";

const OUT = new URL("../public/", import.meta.url).pathname;
const TMP = new URL("../.brand/", import.meta.url).pathname;
const what = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" }); // the installed Google Chrome, no browser download

async function png(svg, size, file) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  const buf = await page.screenshot({ omitBackground: true });
  await page.close();
  if (file) writeFileSync(OUT + file, buf);
  return buf;
}

// An .ico is a directory of PNGs.
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach(([size, buf], i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size % 256, e);
    head.writeUInt8(size % 256, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8);
    head.writeUInt32LE(at, e + 12);
    at += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(([, buf]) => buf)]);
}

async function icons() {
  const fav = house({ look: "dark", tile: "round", small: true });
  writeFileSync(OUT + "favicon.svg", fav);
  const small = [];
  for (const size of [16, 32, 48]) small.push([size, await png(fav, size)]);
  writeFileSync(OUT + "favicon.ico", ico(small));
  const round = house({ look: "dark", tile: "round" });
  const square = house({ look: "dark", tile: "square" });
  await png(square, 180, "apple-touch-icon.png");
  await png(round, 192, "icon-192.png");
  await png(round, 512, "icon-512.png");
  await png(square, 512, "icon-maskable-512.png");
  writeFileSync(OUT + "site.webmanifest", JSON.stringify({
    name: "house money",
    short_name: "house money",
    background_color: "#F3F0EA",
    theme_color: "#F3F0EA",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, null, 2) + "\n");
}

// The link video: the house builds from the ground, paper half first, then house money fills the other half,
// and the mark settles beside the name. Every motion is a CSS animation, stepped frame by frame.
const W = 1200, H = 630, FPS = 30, SECONDS = 7.5;
const BIG = 330, SMALL = 140; // the mark's box: 264 units of the 512 grid around the house
const film = `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Funnel+Display:wght@300;500&family=DM+Mono:wght@400&display=block">
<style>
html, body { margin: 0; background: #F3F0EA; }
.st { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: #F3F0EA; font-family: "Funnel Display", sans-serif; color: #1E1B22; }
.glow { position: absolute; inset: 0; background: radial-gradient(closest-side at 40% 42%, rgba(247, 183, 154, 0.85), transparent), radial-gradient(closest-side at 60% 60%, rgba(168, 203, 236, 0.85), transparent);
  filter: blur(30px); opacity: 0; animation: bloom 1.2s ease-out 2.7s both, settle 1s ease-in-out 4s forwards; }
@keyframes bloom { to { opacity: 0.7; } }
@keyframes settle { from { opacity: 0.7; } to { opacity: 0.5; } }
.ground { position: absolute; left: 100px; right: 100px; height: 1px; background: rgba(30, 27, 34, 0.22); transform-origin: 50% 50%;
  animation: grow 0.7s cubic-bezier(0.65, 0, 0.35, 1) both, out 0.4s ease 3.9s forwards; }
@keyframes grow { from { transform: scaleX(0); } }
@keyframes out { to { opacity: 0; } }
.guide { position: absolute; left: ${W / 2}px; top: 70px; border-left: 1px dashed #B4ADA2; animation: in 0.5s ease 0.2s both, out 0.4s ease 3.9s forwards; }
.lab { position: absolute; font: 18px "DM Mono", monospace; color: #67636B; white-space: nowrap; }
.lab.a { transform: translateX(-100%); animation: in 0.4s ease 1.6s both, out 0.4s ease 3.9s forwards; }
.lab.b { animation: in 0.4s ease 3.1s both, out 0.4s ease 3.9s forwards; }
@keyframes in { from { opacity: 0; } }
.mk { position: absolute; width: ${SMALL}px; height: ${SMALL}px; animation: land 0.85s cubic-bezier(0.65, 0, 0.35, 1) 4s both; }
@keyframes land { from { left: var(--bx); top: var(--by); width: ${BIG}px; height: ${BIG}px; } }
.mk svg { display: block; width: 100%; height: 100%; overflow: visible; }
.hb .d { transform-box: fill-box; transform-origin: center; animation: pop 0.2s cubic-bezier(0.3, 1.6, 0.5, 1) both; animation-delay: calc(0.5s + var(--i) * 0.062s); }
@keyframes pop { from { opacity: 0; transform: scale(0.3); } }
.hb .p { animation: in 0.45s ease 1.5s both; }
.hb .o { stroke-dasharray: 1; animation: draw 1s cubic-bezier(0.65, 0, 0.35, 1) 1.9s both; }
@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.hb .m { transform-box: fill-box; transform-origin: 50% 100%; animation: rise 1s cubic-bezier(0.22, 1, 0.36, 1) 2.6s both; }
@keyframes rise { from { transform: scaleY(0); } }
.wd { position: absolute; font-weight: 500; font-size: 118px; line-height: 1; letter-spacing: -0.035em; white-space: pre; }
.wd span { display: inline-block; animation: up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(4.62s + var(--i) * 0.045s); }
@keyframes up { from { opacity: 0; transform: translateY(36px); } }
.sb { position: absolute; font: 23px "DM Mono", monospace; color: #67636B; animation: rise2 0.6s cubic-bezier(0.22, 1, 0.36, 1) 5.35s both; }
@keyframes rise2 { from { opacity: 0; transform: translateY(12px); } }
</style></head><body><div class="st">
<div class="glow"></div><div class="guide"></div><div class="ground"></div>
<div class="lab a">paper trading</div><div class="lab b">house money</div>
<div class="mk">${house({ look: "light", build: true, id: "v" })}</div>
<div class="wd">${[..."house money"].map((c, i) => `<span style="--i: ${i}">${c}</span>`).join("")}<i class="bl" style="display: inline-block; width: 0; height: 0"></i></div>
<div class="sb">put your ai to work trading.</div>
</div></body></html>`;

// Places everything once the fonts are in: the lockup centred, and the big mark centred above the ground line.
function layout({ W, H, BIG, SMALL }) {
  const u = (n, box) => (n * box) / 264;
  const $ = (s) => document.querySelector(s);
  const wd = $(".wd"), sb = $(".sb"), mk = $(".mk");
  const ww = wd.getBoundingClientRect().width;
  const body = [u(14, SMALL), u(250, SMALL)]; // the house inside its box, left and right edge
  const gap = 34;
  const total = body[1] - body[0] + gap + ww;
  const left = (W - total) / 2 - body[0];
  const textX = left + body[1] + gap;
  // The mark's ground sits on the word's baseline, and the lockup (roof to the line under it) is centred.
  const below = 38 + 30;
  const top = (H - (u(248, SMALL) + below)) / 2 - u(8, SMALL);
  const base = top + u(256, SMALL);
  const baseIn = $(".bl").getBoundingClientRect().top - wd.getBoundingClientRect().top;
  mk.style.left = `${left}px`;
  mk.style.top = `${top}px`;
  wd.style.left = `${textX}px`;
  wd.style.top = `${base - baseIn}px`;
  sb.style.left = `${textX + 4}px`;
  sb.style.top = `${base + 38}px`;
  // The build happens big, centred, before the mark moves into the lockup.
  const bx = (W - BIG) / 2, by = 92;
  mk.style.setProperty("--bx", `${bx}px`);
  mk.style.setProperty("--by", `${by}px`);
  const ground = by + u(256 + 5.5, BIG);
  $(".ground").style.top = `${ground}px`;
  $(".guide").style.top = `${by - 26}px`;
  $(".guide").style.height = `${ground - by + 26}px`;
  const a = $(".lab.a"), b = $(".lab.b");
  a.style.left = `${W / 2 - 14}px`;
  b.style.left = `${W / 2 + 14}px`;
  a.style.top = b.style.top = `${ground + 20}px`;
}

async function video() {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(film, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(layout, { W, H, BIG, SMALL });
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  const frames = Math.round(SECONDS * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => document.getAnimations().forEach((a) => (a.currentTime = t)), (i * 1000) / FPS);
    await page.screenshot({ path: `${TMP}${String(i).padStart(4, "0")}.png` });
  }
  await page.close();
  const enc = ["-y", "-loglevel", "error"];
  execFileSync("ffmpeg", [...enc, "-framerate", String(FPS), "-i", `${TMP}%04d.png`, "-vf", `scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709,format=yuv420p`,
    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", OUT + "og.mp4"]);
  execFileSync("ffmpeg", [...enc, "-i", `${TMP}${String(frames - 1).padStart(4, "0")}.png`, "-vf", `scale=${W}:${H}:flags=lanczos`, "-q:v", "3", OUT + "og.jpg"]);
}

if (what !== "video") await icons();
if (what !== "icons") await video();
await browser.close();
