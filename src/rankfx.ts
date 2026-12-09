// The rank change: a full-screen moment when a bot moves, from any step of the ladder to any other.
// Each rank has its own stone (iron 3 sides up to diamond 8) and funded is a coin of house money. Three marks around it
// are the step within the rank. It plays over the page, which stays behind it blurred and dimmed. A climb charges each
// stone into light and reforms it as the next; a fall cracks it,
// shatters it and drops the one below into its place. The row under it is the ranks themselves.
import type { Account } from "./types";
import { RANKS, FUNDED, GRAD, MONO, esc } from "./ui";
import { moveSlug } from "../functions/lib";

export type Spot = { order: number; label: string; color: string };
const PEACH = "#F7B79A", BLUE = "#A8CBEC", INK = "#1E1B22", PAPER = "#F3F0EA", RED = "#A8402D";

// Every step a bot can stand on, low to high: iron 1 to diamond 3, then funded I to V. A challenge sits just below
// the funded rank it is for.
const LADDER: Spot[] = [
  ...RANKS.flatMap((r, i) => [0, 1, 2].map((k) => ({ order: i * 3 + k, label: `${r.name} ${k + 1}`, color: r.color }))),
  ...FUNDED.map((f, n) => ({ order: 15 + n, label: f.name, color: n % 2 ? BLUE : PEACH })),
];
const challenge = (n: number): Spot => ({ order: 14.5 + n, label: `${FUNDED[n].name} evaluation`, color: PEACH });
const SPOTS = [...LADDER, ...FUNDED.map((_, n) => challenge(n))];
// The move a rank link names: /rank/iron-1-to-iron-2.
export function moveOf(slug: string): { from: Spot; to: Spot } | null {
  for (const from of SPOTS) for (const to of SPOTS) if (from !== to && moveSlug(from.label, to.label) === slug) return { from, to };
  return null;
}
const fundedN = (dollars: number) => Math.max(0, FUNDED.findIndex((f) => f.stack === dollars));

// Where a bot stands. A challenge, a pass and a funded account are placed by their size.
type Standing = { rank: number; wins: number; stage?: string; funded?: boolean; passed?: boolean; dollars: number };
function spotOf(a: Standing): Spot {
  if (a.funded || a.passed) return LADDER[15 + fundedN(a.dollars)];
  if (a.stage === "challenge") return challenge(fundedN(a.dollars));
  return LADDER[Math.max(0, Math.min(RANKS.length - 1, a.rank || 0)) * 3 + Math.max(0, Math.min(2, a.wins || 0))];
}
export const spotOfAccount = (a: Account) => spotOf({ ...a, funded: a.stage === "funded", dollars: a.seatStack || a.startMicro / 1e6 });

// A move the signed-in owner has not seen in this browser yet. The first visit only remembers where the bot stands.
export function unseenMove(botId: string, a: Account): { from: Spot; to: Spot } | null {
  const key = "hm:seen:" + botId, to = spotOfAccount(a);
  let from: Spot | null = null;
  try { from = JSON.parse(localStorage.getItem(key) || "null"); } catch { /* unreadable: start over */ }
  localStorage.setItem(key, JSON.stringify(to));
  return from?.label && from.label !== to.label ? { from, to } : null;
}

// Each free rank is a cut stone with more sides the higher it is, in its own metal; funded is a coin of house money.
const SIDES = [3, 4, 5, 6, 8];
const METAL = ["#A9B3C1", "#C98552", "#CDD6E2", "#EBC064", "#86D9EA"];
const TRACK = ["iron", "bronze", "silver", "gold", "diamond", "funded"];
const N = 120; // points around every emblem, so any one can turn into any other
type Pt = [number, number];
type Look = { pts: Pt[]; color: string; brand: number; grey: number; numeral: string; dashed: boolean; steps: number };
type Emblem = Look & { scale: number; dy: number; white: number; crack: number; alpha: number; jitter: number; shine: number };

function outline(sides: number): Pt[] {
  const k = sides >= N ? 0.94 : ({ 3: 1.16, 4: 1.1, 5: 1.02 } as Record<number, number>)[sides] || 1;
  const turn = sides === 4 ? Math.PI / 4 : sides === 8 ? Math.PI / 8 : 0;
  const v = (i: number): Pt => { const a = -Math.PI / 2 + turn + (i / sides) * Math.PI * 2; return [Math.cos(a) * k, Math.sin(a) * k]; };
  const per = N / sides;
  return Array.from({ length: N }, (_, i) => { const a = v(Math.floor(i / per)), b = v(Math.floor(i / per) + 1), t = (i % per) / per; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Pt; });
}
function lookOf(s: Spot): Look {
  if (s.order >= 14.5) {
    const ch = s.order % 1 !== 0, n = ch ? Math.round(s.order - 14.5) : s.order - 15;
    return { pts: outline(N), color: PEACH, brand: 1, grey: ch ? 0.3 : 0, numeral: FUNDED[n].short, dashed: ch, steps: 3 };
  }
  const r = Math.floor(s.order / 3);
  return { pts: outline(SIDES[r]), color: METAL[r], brand: 0, grey: 0, numeral: "", dashed: false, steps: (s.order % 3) + 1 };
}
const tone = (E: Look, th: number) => mix(mix(E.color, mix("#F2A07A", "#82B2E4", 0.5 + 0.5 * Math.cos(th + 0.7)), E.brand), "#8A858C", E.grey);
const lightOf = (s: Spot) => (s.order >= 14.5 ? PEACH : METAL[Math.floor(s.order / 3)]);
const trackOf = (s: Spot) => (s.order >= 14.5 ? 5 : Math.floor(s.order / 3));
const keyOf = (s: Spot) => (s.order >= 14.5 ? String(s.order) : "r" + Math.floor(s.order / 3));
const metal = (c: string) => `linear-gradient(176deg, #FFFFFF 8%, ${c} 46%, ${mix(c, INK, 0.45)} 51%, ${c} 62%, ${mix(c, "#FFFFFF", 0.5)} 92%)`;
const SHINE = "linear-gradient(104deg, transparent 42%, rgba(255,255,255,0.95) 50%, transparent 58%)";
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

// A stone: a bevelled rim and a table, each facet lit from the top left, with three marks around it for the step.
type Crack = { pts: Pt[]; at: number };
function drawEmblem(g: CanvasRenderingContext2D, x: number, y: number, r: number, E: Emblem, ring = true, cracks: Crack[] = []) {
  if (E.alpha <= 0) return;
  g.save();
  g.globalAlpha = Math.min(1, E.alpha);
  g.translate(x + (E.jitter ? (Math.random() - 0.5) * E.jitter : 0), y + E.dy * r);
  g.scale(E.scale, E.scale);
  const P = E.pts.map(([a, b]) => [a * r, b * r]), Q = E.pts.map(([a, b]) => [a * r * 0.6, b * r * 0.6]);
  const trace = (pts: number[][]) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); };
  g.lineJoin = "round";
  g.lineWidth = 0.8;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, th = Math.atan2(-(E.pts[j][0] - E.pts[i][0]), E.pts[j][1] - E.pts[i][1]);
    const s = 0.5 + 0.5 * Math.cos(th + 2.356);
    const c = tone(E, th), soft = 1 - 0.45 * E.brand;
    const crown = mix(mix(c, INK, 0.55 * soft), mix(c, "#FFFFFF", 0.5 * soft), s), table = mix(mix(c, INK, 0.3 * soft), mix(c, "#FFFFFF", 0.32 * soft), 1 - s);
    g.fillStyle = g.strokeStyle = crown;
    g.beginPath(); g.moveTo(P[i][0], P[i][1]); g.lineTo(P[j][0], P[j][1]); g.lineTo(Q[j][0], Q[j][1]); g.lineTo(Q[i][0], Q[i][1]); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = g.strokeStyle = table;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Q[i][0], Q[i][1]); g.lineTo(Q[j][0], Q[j][1]); g.closePath(); g.fill(); g.stroke();
  }
  g.lineWidth = Math.max(1, r / 70);
  trace(P); g.strokeStyle = "rgba(255,255,255,0.5)"; g.stroke();
  trace(Q); g.strokeStyle = "rgba(255,255,255,0.18)"; g.stroke();
  if (E.numeral) { g.fillStyle = hexA(INK, 0.8); g.font = `500 ${Math.round(r * 0.5)}px 'Funnel Display', system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(E.numeral, 0, r * 0.03); }
  if (E.shine > 0 && E.shine < 1) {
    g.save(); trace(P); g.clip(); g.globalCompositeOperation = "lighter";
    const at = -1.6 * r + E.shine * 3.2 * r, band = g.createLinearGradient(at - r * 0.4, -r, at + r * 0.4, r);
    band.addColorStop(0, "rgba(255,255,255,0)"); band.addColorStop(0.5, "rgba(255,255,255,0.55)"); band.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = band; g.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); g.restore();
  }
  if (E.crack > 0) {
    g.save(); trace(P); g.clip(); g.lineCap = "round";
    for (const { pts: line, at } of cracks) {
      const upto = Math.max(0, (E.crack - at) / (1 - at)) * (line.length - 1);
      if (upto <= 0) continue;
      g.beginPath(); g.moveTo(line[0][0] * r, line[0][1] * r);
      for (let i = 1; i <= Math.ceil(upto); i++) { const f = Math.min(1, upto - i + 1), a = line[i - 1], b = line[i]; g.lineTo((a[0] + (b[0] - a[0]) * f) * r, (a[1] + (b[1] - a[1]) * f) * r); }
      g.save(); g.shadowColor = "#FF6A3C"; g.shadowBlur = r * 0.16 * E.crack; g.strokeStyle = hexA("#E0623C", 0.5 + 0.5 * E.crack); g.lineWidth = r * 0.045; g.stroke(); g.restore();
      g.strokeStyle = hexA("#120806", 0.95); g.lineWidth = r * 0.022; g.stroke();
      g.strokeStyle = hexA("#FFD9B8", 0.5 * E.crack); g.lineWidth = r * 0.006; g.stroke();
    }
    g.restore();
  }
  if (E.white > 0) { trace(P); g.fillStyle = `rgba(255,255,255,${Math.min(1, E.white)})`; g.fill(); }
  if (ring) {
    const R = r * 1.32, w = Math.max(2.5, r * 0.05), lit = mix(mix(E.color, PEACH, E.brand), "#FFFFFF", 0.35);
    g.lineCap = "round"; g.lineWidth = w;
    if (E.dashed) { g.setLineDash([2, w * 3]); g.strokeStyle = hexA(PAPER, 0.55); g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
    else for (let k = 0; k < 3; k++) {
      const a0 = -Math.PI / 2 + (k * 2 * Math.PI) / 3 + 0.1, span = (2 * Math.PI) / 3 - 0.2, f = Math.max(0, Math.min(1, E.steps - k));
      g.strokeStyle = hexA(PAPER, 0.13); g.beginPath(); g.arc(0, 0, R, a0, a0 + span); g.stroke();
      if (f > 0) { g.save(); g.shadowColor = lit; g.shadowBlur = w * 5; g.strokeStyle = lit; g.beginPath(); g.arc(0, 0, R, a0, a0 + span * f); g.stroke(); g.restore(); }
      if (f > 0.02 && f < 0.98) { const a = a0 + span * f; g.save(); g.shadowColor = "#FFFFFF"; g.shadowBlur = w * 9; g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R, w * 1.5, 0, Math.PI * 2); g.fill(); g.restore(); }
    }
  }
  g.restore();
}

let playing = false;
export function playMove(from: Spot, to: Spot, o: { name?: string; href?: string } = {}) {
  if (playing) return;
  // A page opened in a background tab waits until it is looked at, so the moment is not played to nobody.
  if (document.hidden) { document.addEventListener("visibilitychange", () => playMove(from, to, o), { once: true }); return; }
  playing = true;
  const up = to.order > from.order;
  // Up passes every step between. Down passes each rank on the way, as a fall lands on a rank's first step.
  const path = up ? LADDER.filter((l) => l.order > from.order && l.order < to.order) : LADDER.filter((l) => l.order < Math.min(15, Math.floor(from.order / 3) * 3) && l.order > to.order && l.order % 3 === 0).reverse();
  const steps = [from, ...path, to];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const funded = to.order >= 14.5 && up, paid = up && to.order >= 15 && to.order % 1 === 0 ? FUNDED[to.order - 15].stack : 0;
  const word = funded ? (to.label.endsWith("challenge") ? "earned" : "funded") : up ? "promoted" : "demoted";

  const el = document.createElement("div");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", `${word}: ${from.label} to ${to.label}`);
  el.innerHTML = `<style>
.rfx { position: fixed; inset: 0; z-index: 1000; overflow: hidden; background: radial-gradient(120% 90% at 50% 38%, rgba(42,38,48,0.82) 0%, rgba(30,27,34,0.88) 55%, rgba(18,16,21,0.94) 100%); -webkit-backdrop-filter: blur(10px) saturate(0.7); backdrop-filter: blur(10px) saturate(0.7); color: ${PAPER}; font-family: 'Funnel Display', system-ui, sans-serif; opacity: 0; transition: opacity 0.35s; }
.rfx.on { opacity: 1; }
.rfx-shake, .rfx-shake > * { position: absolute; inset: 0; }
.rfx-shake > :not(.rfx-stage) { pointer-events: none; }
.rfx-shake > canvas { width: 100%; height: 100%; }
.rfx-glow { background: radial-gradient(circle at var(--cx) var(--cy), var(--glow, rgba(243,240,234,0.06)), transparent 42vmax); transition: background 0.45s; }
.rfx-rays { inset: auto; left: var(--cx); top: var(--cy); width: 200vmax; height: 200vmax; margin: -100vmax 0 0 -100vmax; opacity: 0; background: var(--rays); -webkit-mask: radial-gradient(closest-side, #000 6%, transparent 58%); mask: radial-gradient(closest-side, #000 6%, transparent 58%); animation: rfx-spin 50s linear infinite; transition: opacity 1s; }
.rfx-rays.on { opacity: 0.6; }
.rfx-flash { background: var(--fc, #FFF); opacity: 0; }
.rfx-flash.go { animation: rfx-flash 0.6s ease-out both; }
.rfx-ring { inset: auto; left: var(--cx); top: var(--cy); width: 44vmin; height: 44vmin; margin: -22vmin 0 0 -22vmin; border-radius: 50%; border: 1.5px solid var(--c); animation: rfx-ring 1.25s cubic-bezier(0.1, 0.7, 0.2, 1) both; }
.rfx-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 24px; }
.rfx-word { font: 13px ${MONO}; letter-spacing: 0.32em; text-transform: uppercase; color: rgba(243,240,234,0.7); }
.rfx-emb { flex: none; }
.rfx-win { position: relative; display: flex; align-items: center; justify-content: center; max-width: 100%; }
.rfx-name { position: relative; font-weight: 300; line-height: 1.2; padding: 0 0.06em; letter-spacing: -0.035em; white-space: nowrap; }
.rfx-name::before, .rfx-name::after { content: attr(data-t); position: absolute; inset: 0; padding: inherit; opacity: 0; -webkit-text-fill-color: currentColor; background: none; }
.rfx-name.roll { animation: rfx-in var(--d) cubic-bezier(0.2, 0.7, 0.2, 1) both; }
.rfx-name.land { font-weight: 500; background: var(--fill); background-size: 260% 100%, 100% 100%; background-position: 140% 0, 0 0; -webkit-background-clip: text; background-clip: text; color: transparent; animation: rfx-slam 0.75s cubic-bezier(0.2, 0.9, 0.25, 1) both, rfx-shine 1.6s cubic-bezier(0.4, 0, 0.2, 1) 0.55s both; filter: drop-shadow(0 0 24px var(--halo)); }
.rfx-name.land::before { color: ${PEACH}; mix-blend-mode: screen; animation: rfx-ghost-l 0.7s ease-out both; }
.rfx-name.land::after { color: ${BLUE}; mix-blend-mode: screen; animation: rfx-ghost-r 0.7s ease-out both; }
.rfx-name.drop { font-weight: 500; color: ${PAPER}; animation: rfx-fall 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.rfx-name.out { animation: rfx-out 0.45s cubic-bezier(0.5, 0, 0.9, 0.4) both; }
.rfx-sub { font: 15px ${MONO}; letter-spacing: 0.04em; opacity: 0; transform: translateY(6px); transition: opacity 0.5s, transform 0.5s; }
.rfx-sub.on { opacity: 0.9; transform: none; }
.rfx-track { position: relative; display: flex; gap: clamp(8px, 2.6vw, 22px); padding-top: 6px; }
.rfx-t { display: flex; flex-direction: column; align-items: center; gap: 7px; width: clamp(40px, 11vw, 48px); opacity: 0.28; filter: grayscale(1); transition: opacity 0.4s, filter 0.4s, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
.rfx-t span { font: 10px ${MONO}; letter-spacing: 0.06em; }
.rfx-t.past { opacity: 0.7; filter: none; }
.rfx-t.now { opacity: 1; filter: drop-shadow(0 0 10px var(--tl)); transform: translateY(-3px) scale(1.2); }
.rfx-line, .rfx-go { opacity: 0; transform: translateY(8px); transition: opacity 0.5s, transform 0.5s; }
.rfx-line { font: 13px ${MONO}; color: rgba(243,240,234,0.7); text-align: center; }
.rfx-line.on, .rfx-go.on { opacity: 1; transform: none; }
.rfx-go { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
.rfx-go a, .rfx-go button { display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; border: 1px solid ${PAPER}; border-radius: 0; background: transparent; color: ${PAPER}; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; cursor: pointer; }
.rfx-go a { background: ${PAPER}; color: ${INK}; }
@keyframes rfx-spin { to { transform: rotate(360deg); } }
@keyframes rfx-flash { from { opacity: var(--flash, 0.6); } to { opacity: 0; } }
@keyframes rfx-ring { from { transform: scale(0.15); opacity: 0.95; } to { transform: scale(2.8); opacity: 0; } }
@keyframes rfx-in { from { transform: translateY(var(--from)); opacity: 0.1; filter: blur(6px); } to { transform: none; opacity: 1; filter: none; } }
@keyframes rfx-slam { 0% { transform: scale(1.6); opacity: 0; filter: blur(14px) drop-shadow(0 0 0 transparent); } 42% { transform: scale(0.97); opacity: 1; filter: blur(0) drop-shadow(0 0 36px var(--halo)); } 68% { transform: scale(1.012); } 100% { transform: none; filter: drop-shadow(0 0 24px var(--halo)); } }
@keyframes rfx-shine { from { background-position: 140% 0, 0 0; } to { background-position: -40% 0, 0 0; } }
@keyframes rfx-ghost-l { 0% { opacity: 0.9; transform: translateX(-0.09em) scale(1.06); } 100% { opacity: 0; transform: none; } }
@keyframes rfx-ghost-r { 0% { opacity: 0.9; transform: translateX(0.09em) scale(1.06); } 100% { opacity: 0; transform: none; } }
@keyframes rfx-fall { 0% { transform: translateY(-46%) scale(1.04); opacity: 0; filter: blur(10px); text-shadow: 0 0 38px rgba(224,90,60,0.9); } 60% { transform: translateY(3%); opacity: 1; filter: blur(0); } 100% { transform: none; text-shadow: 0 0 22px rgba(224,90,60,0); } }
@keyframes rfx-out { to { transform: translateY(34%) scale(0.96); opacity: 0; filter: blur(9px); letter-spacing: 0.02em; } }
@keyframes rfx-kick { 0%, 100% { transform: none; } 20% { transform: translate(5px, -4px); } 45% { transform: translate(-4px, 3px); } 70% { transform: translate(2px, -1px); } }
@keyframes rfx-quake { 0%, 100% { transform: none; } 10% { transform: translate(-14px, 6px); } 26% { transform: translate(12px, -5px); } 44% { transform: translate(-8px, 4px); } 62% { transform: translate(5px, -2px); } 80% { transform: translate(-2px, 1px); } }
@keyframes rfx-thump { 0%, 100% { transform: none; } 30% { transform: translateY(7px); } 60% { transform: translateY(-2px); } }
</style>
<div class="rfx"><div class="rfx-shake">
<div class="rfx-glow"></div><div class="rfx-rays"></div><canvas></canvas><div class="rfx-flash"></div>
<div class="rfx-stage">
<div class="rfx-word">${word}</div>
<div class="rfx-emb"></div>
<div class="rfx-win"><div class="rfx-name"></div></div>
${paid ? `<div class="rfx-sub">$0 of house money</div>` : ""}
<div class="rfx-track">${TRACK.map((t) => `<div class="rfx-t"><canvas></canvas><span>${t}</span></div>`).join("")}</div>
<div class="rfx-line">${esc(from.label)} → ${esc(to.label)}${o.name ? ` · ${esc(o.name)}` : ""}</div>
<div class="rfx-go">${o.href ? `<a href="${esc(o.href)}" data-rfx="go">see the bot</a>` : ""}<button type="button" data-rfx="close">continue</button></div>
</div></div></div>`;
  document.body.appendChild(el);
  const $ = (s: string) => el.querySelector(s) as HTMLElement;
  const root = $(".rfx"), shake = $(".rfx-shake"), stage = $(".rfx-stage"), name = $(".rfx-name"), win = $(".rfx-win"), glow = $(".rfx-glow"), flash = $(".rfx-flash"), emb = $(".rfx-emb");
  const canvas = $(".rfx-shake > canvas") as unknown as HTMLCanvasElement, g = canvas.getContext("2d")!;
  const cells = [...el.querySelectorAll<HTMLElement>(".rfx-t")];
  let done = false;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const close = () => {
    if (done) return;
    done = true; timers.forEach(clearTimeout); root.classList.remove("on");
    document.removeEventListener("keydown", key); removeEventListener("resize", fit);
    setTimeout(() => { el.remove(); playing = false; }, 350);
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", key);
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest("[data-rfx]") as HTMLElement | null;
    if (t?.dataset.rfx === "go") { close(); return; } // the link itself navigates
    if (t?.dataset.rfx === "close" || root.querySelector(".rfx-go.on")) close();
  });

  // Sizes: the stone fits the screen, the canvas covers it, and the light is centred on the stone.
  const r = Math.round(Math.max(56, Math.min(112, innerWidth * 0.2, (innerHeight - (paid ? 390 : 350)) / 2.9)));
  emb.style.width = emb.style.height = `${Math.round(r * 2.9)}px`;
  let cx = 0, cy = 0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  function fit() {
    const box = root.getBoundingClientRect(), e = emb.getBoundingClientRect();
    canvas.width = box.width * dpr; canvas.height = box.height * dpr;
    cx = e.left + e.width / 2 - box.left; cy = e.top + e.height / 2 - box.top;
    shake.style.setProperty("--cx", `${cx}px`); shake.style.setProperty("--cy", `${cy}px`);
  }
  addEventListener("resize", fit);
  function show(label: string) {
    name.textContent = label;
    name.dataset.t = label;
    const fs = Math.round(Math.min(92, Math.max(34, (innerWidth * 0.84) / (label.length * 0.52))));
    name.style.fontSize = `${fs}px`;
    win.style.height = `${Math.round(fs * 1.3)}px`;
  }
  show(from.label);
  cells.forEach((c, i) => {
    const m = c.querySelector("canvas")!, s = 18;
    m.width = m.height = 48 * dpr; m.style.width = m.style.height = "48px";
    const mg = m.getContext("2d")!; mg.scale(dpr, dpr);
    drawEmblem(mg, 24, 24, s, { ...lookOf(i < 5 ? LADDER[i * 3] : LADDER[15]), numeral: "", scale: 1, dy: 0, white: 0, crack: 0, alpha: 1, jitter: 0, shine: 0 }, false);
  });
  fit();
  const track = (s: Spot) => { const at = trackOf(s); cells.forEach((c, i) => { c.className = "rfx-t " + (i < at ? "past" : i === at ? "now" : ""); c.style.setProperty("--tl", hexA(lightOf(s), 0.8)); }); };
  track(from);
  void root.offsetWidth;
  root.classList.add("on");

  // The stone on screen, what is breaking off it, and the light around it, drawn every frame while it is open.
  const E: Emblem = { ...lookOf(from), scale: 0.85, dy: 0, white: 0, crack: 0, alpha: 0, jitter: 0, shine: 0 };
  const cracks: Crack[] = [];
  for (let k = 0; k < 7; k++) {
    let a = (k / 7) * Math.PI * 2 + Math.random() * 0.6, x = 0.08, y = -0.06;
    const line: Pt[] = [[x, y]], at = (k * 3 % 7) * 0.07;
    for (let i = 0; i < 6; i++) {
      a += (Math.random() - 0.5) * 0.9; x += Math.cos(a) * 0.2; y += Math.sin(a) * 0.2; line.push([x, y]);
      if (i > 0 && i < 4 && Math.random() < 0.45) { const b = a + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.5); cracks.push({ pts: [[x, y], [x + Math.cos(b) * 0.16, y + Math.sin(b) * 0.16], [x + Math.cos(b + 0.4) * 0.3, y + Math.sin(b + 0.4) * 0.3]], at: Math.min(0.85, at + 0.12 * (i + 1)) }); }
    }
    cracks.push({ pts: line, at });
  }
  type Bit = { x: number; y: number; vx: number; vy: number; s: number; c: string; life: number; age: number; fall: number; drag: number; pts?: Pt[]; rot?: number; vr?: number };
  const bits: Bit[] = [];
  const pick = (cs: string[]) => cs[Math.floor(Math.random() * cs.length)];
  const frame = () => {
    if (done || !canvas.isConnected) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    drawEmblem(g, cx, cy, r, E, true, cracks);
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i], px = p.x, py = p.y;
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.fall; p.x += p.vx; p.y += p.vy; p.age++;
      const k = 1 - p.age / p.life;
      if (k <= 0) { bits.splice(i, 1); continue; }
      if (p.age < 0) continue;
      if (p.pts) {
        p.rot! += p.vr!;
        g.save(); g.globalAlpha = Math.min(1, k * 1.6); g.translate(p.x, p.y); g.rotate(p.rot!);
        g.beginPath(); p.pts.forEach(([a, b], j) => (j ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath();
        g.fillStyle = p.c; g.fill(); g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1; g.stroke(); g.restore();
        continue;
      }
      g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = k * k;
      g.strokeStyle = p.c; g.lineWidth = p.s; g.lineCap = "round";
      g.beginPath(); g.moveTo(px - p.vx * 1.5, py - p.vy * 1.5); g.lineTo(p.x, p.y); g.stroke();
      g.globalAlpha = k * k * 0.18; g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s * 4, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const burst = (cs: string[], power: number) => {
    if (still) return;
    for (let i = 0; i < 180 * power; i++) {
      const a = Math.random() * Math.PI * 2, v = (3 + Math.pow(Math.random(), 0.6) * 16) * Math.sqrt(power);
      bits.push({ x: cx + Math.cos(a) * r * 0.3, y: cy + Math.sin(a) * r * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, s: 1 + Math.random() * 2.2, c: pick(cs), life: 50 + Math.random() * 60, age: 0, fall: 0.12, drag: 0.94 });
    }
    if (power >= 1) for (let i = 0; i < 70; i++) {
      bits.push({ x: cx + (Math.random() - 0.5) * innerWidth * 0.7, y: cy + r + Math.random() * innerHeight * 0.4, vx: (Math.random() - 0.5) * 0.3, vy: -0.4 - Math.random() * 0.9, s: 1 + Math.random() * 1.5, c: pick(cs), life: 160 + Math.random() * 220, age: -Math.floor(Math.random() * 60), fall: -0.002, drag: 1 });
    }
  };
  // Sparks off the end of the mark that is moving around the stone.
  const trail = (cs: string[], fall: number) => {
    if (still) return;
    const k = Math.min(2, Math.floor(E.steps)), a = -Math.PI / 2 + (k * 2 * Math.PI) / 3 + 0.1 + ((2 * Math.PI) / 3 - 0.2) * (E.steps - k), R = r * 1.32;
    for (let i = 0; i < 3; i++) { const d = a + (Math.random() - 0.5) * 1.6, v = 0.6 + Math.random() * 2.6; bits.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: Math.cos(d) * v, vy: Math.sin(d) * v, s: 0.8 + Math.random() * 1.6, c: pick(cs), life: 26 + Math.random() * 30, age: 0, fall, drag: 0.95 }); }
  };
  const dust = (power: number) => {
    if (still) return;
    for (let i = 0; i < 80 * power; i++) bits.push({ x: cx + (Math.random() - 0.5) * r * 3, y: cy + (Math.random() - 0.3) * r, vx: (Math.random() - 0.5) * 2.4, vy: Math.random() * 1.5, s: 0.8 + Math.random() * 1.8, c: pick(["#8B857D", "#6E6870", "#A8402D"]), life: 90 + Math.random() * 90, age: 0, fall: 0.05, drag: 0.985 });
  };
  // The stone breaks along its facets: each wedge flies out in two pieces and falls.
  const shatter = () => {
    if (still) return;
    for (let i = 0; i < N; i += 5) {
      const a = E.pts[i], b = E.pts[(i + 5) % N], th = Math.atan2(-(b[0] - a[0]), b[1] - a[1]), s = 0.5 + 0.5 * Math.cos(th + 2.356);
      const c = tone(E, th);
      for (const [p0, p1] of [[0, 0.6], [0.6, 1]]) {
        const pts: Pt[] = p0 ? [[a[0] * p0, a[1] * p0], [a[0], a[1]], [b[0], b[1]], [b[0] * p0, b[1] * p0]] : [[0, 0], [a[0] * p1, a[1] * p1], [b[0] * p1, b[1] * p1]];
        const mx = pts.reduce((t, p) => t + p[0], 0) / pts.length, my = pts.reduce((t, p) => t + p[1], 0) / pts.length, d = Math.hypot(mx, my) || 1, v = 13 + Math.random() * 15;
        bits.push({ x: cx + mx * r, y: cy + my * r, vx: (mx / d) * v, vy: (my / d) * v - 2, s: 0, c: mix(mix(c, INK, 0.5), mix(c, "#FFFFFF", 0.35), p0 ? s : 1 - s), life: 95 + Math.random() * 50, age: 0, fall: 0.16, drag: 0.9, pts: pts.map(([x, y]) => [(x - mx) * r, (y - my) * r] as Pt), rot: 0, vr: (Math.random() - 0.5) * 0.25 });
      }
    }
  };

  const STOP = {};
  const tween = (ms: number, f: (t: number) => void) => new Promise<void>((ok, no) => {
    if (done) return no(STOP);
    if (still || ms <= 0) { f(1); return ok(); }
    const t0 = performance.now();
    const step = (t: number) => { if (done) return no(STOP); const k = Math.min(1, (t - t0) / ms); f(k); if (k < 1) requestAnimationFrame(step); else ok(); };
    requestAnimationFrame(step);
  });
  const wait = (ms: number) => tween(ms, () => {});
  const pop = (strength: number, color = "#FFFFFF") => { if (still) return; flash.style.setProperty("--flash", String(strength)); flash.style.setProperty("--fc", color); flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go"); };
  const jolt = (anim: string) => { if (still) return; shake.style.animation = "none"; void shake.offsetWidth; shake.style.animation = anim; };
  const lightUp = (c: string, a: number) => glow.style.setProperty("--glow", hexA(c, a));
  const roll = (s: Spot, ms: number) => {
    show(s.label);
    name.className = "rfx-name"; void name.offsetWidth; name.className = "rfx-name roll";
    name.style.setProperty("--d", `${Math.max(140, ms)}ms`); name.style.setProperty("--from", up ? "70%" : "-70%");
  };
  const become = (L: Look) => Object.assign(E, L, { crack: 0, white: E.white });
  const morph = (L: Look, t: number, A: Look) => {
    E.pts = A.pts.map((p, i) => [p[0] + (L.pts[i][0] - p[0]) * t, p[1] + (L.pts[i][1] - p[1]) * t] as Pt);
    E.color = mix(A.color, L.color, t); E.brand = A.brand + (L.brand - A.brand) * t; E.grey = A.grey + (L.grey - A.grey) * t;
    if (t >= 0.5) { E.numeral = L.numeral; E.dashed = L.dashed; }
  };

  async function climb() {
    lightUp(lightOf(from), 0.14);
    await tween(550, (t) => { E.alpha = t; E.scale = 0.85 + 0.15 * ease(t); });
    const n = steps.length - 1, pace = Math.min(1, 4 / Math.max(1, n));
    for (let i = 1; i <= n; i++) {
      const a = steps[i - 1], b = steps[i], last = i === n, L = lookOf(b), A: Look = { ...E, pts: E.pts };
      if (up && keyOf(a) === keyOf(b)) {
        // One more mark in the same stone.
        await tween((last ? 900 : 420) * pace + 80, (t) => { E.steps = A.steps + (L.steps - A.steps) * easeIO(t); E.scale = 1 + 0.04 * Math.sin(t * Math.PI); lightUp(lightOf(b), 0.14 + 0.2 * t); if (t < 1) trail([lightOf(b), "#FFFFFF"], 0.03); });
        if (!last) { roll(b, 300 * pace); await tween(160 * pace + 40, (t) => (E.scale = 1 + 0.05 * Math.sin(t * Math.PI))); continue; }
        await tween(240, (t) => { E.white = 0.7 * t * t; E.scale = 1 - 0.06 * t; });
      } else if (up) {
        // The stone fills, charges into light, and comes back as the next one.
        await tween((last ? 420 : 260) * pace + 60, (t) => { E.steps = A.steps + (3 - A.steps) * t; E.white = 0.9 * t * t; E.scale = 1 - 0.07 * t; });
        track(b);
        if (last) { become(L); break; }
        pop(0.18); lightUp(lightOf(b), 0.3); burst([lightOf(b), "#FFFFFF"], 0.35);
        const A2: Look = { ...E, pts: E.pts };
        roll(b, 320 * pace);
        await tween(340 * pace + 80, (t) => { morph(L, ease(t), A2); E.steps = 3 + (L.steps - 3) * t; E.white = 0.9 * (1 - t); E.scale = 0.93 + 0.07 * back(t); });
      } else if (keyOf(a) === keyOf(b)) {
        // A step down inside the rank: one mark goes dark in the same stone.
        // It flickers, the mark burns back to dark, and the stone takes the hit.
        await tween(380, (t) => { E.jitter = r * 0.05 * t; E.crack = 0.35 * t; lightUp(RED, 0.06 + 0.16 * t); });
        await tween(760, (t) => { E.steps = A.steps + (L.steps - A.steps) * easeIO(t); E.grey = 0.5 * Math.sin(t * Math.PI); if (t < 1) trail([RED, "#E08A6A", "#6E6870"], 0.16); });
        E.jitter = 0; pop(0.3, "#3A0E0A"); jolt("rfx-quake 0.45s ease-out"); dust(0.6); lightUp(RED, 0.24);
        tween(900, (t) => (E.crack = 0.35 * (1 - t))).catch(() => {});
        land(); return;
      } else {
        // The marks go dark, the stone cracks and greys, then shatters, and the one below drops into its place.
        // A first crack and a held breath, a second, then they race across it while it swells and lets its light out.
        tween(260 * pace + 60, (t) => (E.steps = A.steps * (1 - t))).catch(() => {});
        const beat = (ms: number, c0: number, c1: number) => tween(ms * pace + 30, (t) => { E.crack = c0 + (c1 - c0) * ease(t); E.grey = Math.max(A.grey, 0.7 * E.crack); lightUp(RED, 0.08 + 0.26 * E.crack); });
        pop(0.1); jolt("rfx-kick 0.2s ease-out"); await beat(110, 0, 0.3); if (last) await wait(240);
        pop(0.12); jolt("rfx-kick 0.2s ease-out"); await beat(110, 0.3, 0.6); if (last) await wait(170);
        await tween((last ? 420 : 240) * pace + 40, (t) => { E.crack = 0.6 + 0.4 * t * t; E.grey = Math.max(A.grey, 0.7 * E.crack); E.scale = 1 + 0.09 * t * t; E.jitter = r * 0.07 * t; E.white = 0.25 * t * t * t; lightUp("#E0623C", 0.3 + 0.2 * t); });
        shatter(); burst(["#E0623C", "#F7B79A", "#8B857D"], last ? 0.5 : 0.25); E.alpha = 0; E.jitter = 0; E.crack = 0; E.white = 0; E.scale = 1;
        if (!still) { const ring = document.createElement("div"); ring.className = "rfx-ring"; ring.style.setProperty("--c", "#E0623C"); shake.insertBefore(ring, stage); }
        pop(last ? 0.55 : 0.25, "#4A120C"); jolt(`rfx-quake ${last ? 0.6 : 0.4}s ease-out`); dust(last ? 1 : 0.5); track(b); lightUp(RED, 0.2);
        if (last) { name.className = "rfx-name"; void name.offsetWidth; name.className = "rfx-name out"; }
        await wait((last ? 520 : 220) * pace);
        become({ ...L, grey: 0.4 });
        E.dy = -1.6; E.scale = 1.04;
        if (!last) roll(b, 280 * pace);
        await tween((last ? 480 : 320) * pace + 60, (t) => { E.alpha = Math.min(1, t * 3); E.dy = -1.6 * (1 - t * t); });
        E.dy = 0; E.scale = 1; jolt("rfx-thump 0.35s ease-out"); dust(0.4);
        if (last) { lightUp(RED, 0.24); land(); return; }
      }
    }
    if (up) land();
  }

  function land() {
    show(to.label);
    const light = lightOf(to);
    if (up) {
      // The landing: a flash, the stone slams in from the light, rings, rays and sparks, and its name in its metal.
      name.className = "rfx-name land";
      name.style.setProperty("--fill", `${SHINE}, ${funded ? GRAD : metal(light)}`);
      name.style.setProperty("--halo", hexA(light, 0.45));
      lightUp(light, funded ? 0.5 : 0.38);
      const rays = $(".rfx-rays");
      rays.style.setProperty("--rays", funded
        ? `repeating-conic-gradient(from 0deg, ${hexA(PEACH, 0.5)} 0deg 3deg, transparent 3deg 15deg, ${hexA(BLUE, 0.5)} 15deg 18deg, transparent 18deg 30deg)`
        : `repeating-conic-gradient(from 0deg, ${hexA(light, 0.42)} 0deg 2.5deg, transparent 2.5deg 14deg)`);
      rays.classList.add("on");
      pop(funded ? 0.55 : 0.42);
      if (!still) for (const [c, delay] of [[light, 0], [funded ? BLUE : PAPER, 150]] as const) {
        const ring = document.createElement("div"); ring.className = "rfx-ring"; ring.style.setProperty("--c", c); ring.style.animationDelay = `${delay}ms`; shake.insertBefore(ring, stage);
      }
      jolt("rfx-kick 0.34s ease-out");
      burst(funded ? [PEACH, BLUE, "#FFFFFF"] : [light, "#FFFFFF", light, PEACH], 1);
      tween(700, (t) => { E.white = 1 - ease(t); E.scale = 1.4 - 0.4 * back(t); }).then(() => tween(1300, (t) => (E.shine = t))).catch(() => {});
      if (!still) tween(60000, (t) => (E.dy = Math.sin(t * 100) * 0.035)).catch(() => {});
      if (paid) later(still ? 0 : 450, () => {
        const sub = $(".rfx-sub"); sub.classList.add("on");
        tween(1200, (t) => (sub.textContent = `$${Math.round(paid * ease(t)).toLocaleString("en-US")} of house money`)).catch(() => {});
      });
    } else {
      name.className = "rfx-name drop";
    }
    later(still ? 0 : up ? 900 : 1100, () => { $(".rfx-line").classList.add("on"); $(".rfx-go").classList.add("on"); });
    later(9000, close);
  }
  climb().catch((e) => { if (e !== STOP) throw e; });
}

const hexA = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const mix = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
