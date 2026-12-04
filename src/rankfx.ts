// The rank change: a full-screen moment when a bot moves, from any step of the ladder to any other.
// It rolls through every step in between (gold 1 to diamond 3 passes gold 2, gold 3, diamond 1, diamond 2), lights the
// ladder's bars like the landing's climb, then lands the new step. Up lands with a burst, down drops in.
import type { Account, Profile, Session } from "./types";
import { RANKS, FUNDED, GRAD, MONO, esc } from "./ui";

export type Spot = { order: number; label: string; color: string };
const PEACH = "#F7B79A", BLUE = "#A8CBEC", INK = "#1E1B22", PAPER = "#F3F0EA", RED = "#A8402D";

// Every step a bot can stand on, low to high: iron 1 to diamond 3, then funded I to V. A challenge sits just below
// the funded rank it is for.
const LADDER: Spot[] = [
  ...RANKS.flatMap((r, i) => [0, 1, 2].map((k) => ({ order: i * 3 + k, label: `${r.name} ${k + 1}`, color: r.color }))),
  ...FUNDED.map((f, n) => ({ order: 15 + n, label: f.name, color: n % 2 ? BLUE : PEACH })),
];
const challenge = (n: number): Spot => ({ order: 14.5 + n, label: `${FUNDED[n].name} challenge`, color: PEACH });
const fundedN = (dollars: number) => Math.max(0, FUNDED.findIndex((f) => f.stack === dollars));

// Where a bot stands. A challenge, a pass and a funded account are placed by their size.
type Standing = { rank: number; wins: number; stage?: string; funded?: boolean; passed?: boolean; dollars: number };
function spotOf(a: Standing): Spot {
  if (a.funded || a.passed) return LADDER[15 + fundedN(a.dollars)];
  if (a.stage === "challenge") return challenge(fundedN(a.dollars));
  return LADDER[Math.max(0, Math.min(RANKS.length - 1, a.rank || 0)) * 3 + Math.max(0, Math.min(2, a.wins || 0))];
}
export const spotOfAccount = (a: Account) => spotOf({ ...a, funded: a.stage === "funded", dollars: a.seatStack || a.startMicro / 1e6 });
const spotOfProfile = (b: Profile["bot"]) => spotOf({ rank: b.rankIndex, wins: b.wins, stage: b.stage, funded: b.funded, passed: b.passed, dollars: b.seatStack || b.accountMicro / 1e6 });

// The bot's latest move, from its latest session: a win is one step up, a third loss drops it to the rank below,
// and a challenge or funded account ends somewhere else. A loss that moved nothing is no move.
export function lastMove(p: Profile): { from: Spot; to: Spot } | null {
  const x: Session | undefined = p.sessions[0], to = spotOfProfile(p.bot);
  if (!x) return null;
  let from: Spot | undefined;
  if (x.kind === "funded") from = LADDER[15 + fundedN(x.startMicro / 1e6)];
  else if (x.kind === "challenge") from = challenge(fundedN(x.startMicro / 1e6));
  else if (x.result === "won" && (to.order < 15 ? Math.floor(to.order / 3) === x.rankAfter : x.rank === RANKS.length - 1)) from = [...LADDER].reverse().find((l) => l.order < to.order);
  else if (x.result === "lost" && x.rankAfter < x.rank) from = { order: x.rank * 3, label: RANKS[x.rank].name, color: RANKS[x.rank].color };
  return from && from.label !== to.label ? { from, to } : null;
}

// A move the signed-in owner has not seen in this browser yet. The first visit only remembers where the bot stands.
export function unseenMove(botId: string, a: Account): { from: Spot; to: Spot } | null {
  const key = "hm:seen:" + botId, to = spotOfAccount(a);
  let from: Spot | null = null;
  try { from = JSON.parse(localStorage.getItem(key) || "null"); } catch { /* unreadable: start over */ }
  localStorage.setItem(key, JSON.stringify(to));
  return from && from.label !== to.label ? { from, to } : null;
}

let playing = false;
export function playMove(from: Spot, to: Spot, o: { name?: string; href?: string } = {}) {
  if (playing) return;
  // A page opened in a background tab waits until it is looked at, so the moment is not played to nobody.
  if (document.hidden) { document.addEventListener("visibilitychange", () => playMove(from, to, o), { once: true }); return; }
  playing = true;
  const up = to.order > from.order;
  const path = LADDER.filter((l) => (up ? l.order > from.order && l.order < to.order : l.order < from.order && l.order > to.order));
  if (!up) path.reverse();
  const steps = [from, ...path, to];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const funded = to.order >= 14.5 && up;
  const word = funded ? (to.label.endsWith("challenge") ? "earned" : "funded") : up ? "rank up" : "rank down";

  const bars = LADDER.map((l) => `<i data-o="${l.order}" style="flex: 1 1 0; height: ${18 + l.order * 4}px; background: ${l.order >= 15 ? "transparent" : "rgba(243,240,234,0.12)"}; ${l.order >= 15 ? "border: 1px solid rgba(243,240,234,0.22); box-sizing: border-box;" : ""} transition: background 0.25s, opacity 0.25s"></i>`).join("");
  const el = document.createElement("div");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", `${word}: ${from.label} to ${to.label}`);
  el.innerHTML = `<style>
.rfx { position: fixed; inset: 0; z-index: 1000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px; padding: 24px; background: ${INK}; color: ${PAPER}; font-family: 'Funnel Display', system-ui, sans-serif; overflow: hidden; opacity: 0; transition: opacity 0.35s; }
.rfx.on { opacity: 1; }
.rfx-glow { position: absolute; inset: -20%; background: radial-gradient(closest-side, var(--glow, rgba(243,240,234,0.10)), transparent 70%); transition: background 0.5s; pointer-events: none; }
.rfx-word { position: relative; font: 12px ${MONO}; letter-spacing: 0.2em; text-transform: uppercase; color: rgba(243,240,234,0.7); }
.rfx-win { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; min-width: 0; max-width: 100%; }
.rfx-name { font-weight: 300; line-height: 1.2; padding: 0 0.04em; letter-spacing: -0.04em; white-space: nowrap; }
.rfx-name.roll { animation: rfx-in var(--d) cubic-bezier(0.2, 0.7, 0.2, 1) both; }
.rfx-name.land { background: var(--fill); -webkit-background-clip: text; background-clip: text; color: transparent; animation: rfx-land 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.rfx-name.drop { color: ${PAPER}; animation: rfx-drop 0.8s cubic-bezier(0.5, 0, 0.3, 1) both; }
@keyframes rfx-in { from { transform: translateY(var(--from)); opacity: 0.2; filter: blur(3px); } to { transform: none; opacity: 1; filter: none; } }
@keyframes rfx-land { 0% { transform: scale(0.82); opacity: 0; letter-spacing: 0.02em; } 60% { opacity: 1; } 100% { transform: none; letter-spacing: -0.04em; } }
@keyframes rfx-drop { 0% { transform: translateY(-60%); opacity: 0; } 55% { transform: translateY(6%); opacity: 1; } 75% { transform: translateY(-2%); } 100% { transform: none; } }
@keyframes rfx-shake { 0%, 100% { transform: none; } 25% { transform: translateX(-6px); } 50% { transform: translateX(5px); } 75% { transform: translateX(-3px); } }
@keyframes rfx-ring { from { transform: scale(0.2); opacity: 0.9; } to { transform: scale(2.6); opacity: 0; } }
.rfx-ring { position: absolute; left: 50%; top: 50%; width: 46vmin; height: 46vmin; margin: -23vmin 0 0 -23vmin; border-radius: 50%; border: 2px solid ${PEACH}; animation: rfx-ring 1.1s cubic-bezier(0.2, 0.7, 0.2, 1) both; pointer-events: none; }
.rfx-bars { position: relative; display: flex; align-items: flex-end; gap: 4px; width: min(560px, 86vw); height: 104px; }
.rfx-line { position: relative; font: 13px ${MONO}; color: rgba(243,240,234,0.7); text-align: center; opacity: 0; transition: opacity 0.4s; }
.rfx-line.on { opacity: 1; }
.rfx-go { position: relative; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; opacity: 0; transition: opacity 0.4s; }
.rfx-go.on { opacity: 1; }
.rfx-go a, .rfx-go button { display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; border: 1px solid ${PAPER}; border-radius: 0; background: transparent; color: ${PAPER}; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; cursor: pointer; }
.rfx-go a { background: ${PAPER}; color: ${INK}; }
.rfx canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
<div class="rfx"><div class="rfx-glow"></div><canvas></canvas>
<div class="rfx-word">${word}</div>
<div class="rfx-win"><div class="rfx-name">${esc(from.label)}</div></div>
<div class="rfx-bars">${bars}</div>
<div class="rfx-line">${esc(from.label)} → ${esc(to.label)}${o.name ? ` · ${esc(o.name)}` : ""}</div>
<div class="rfx-go">${o.href ? `<a href="${esc(o.href)}" data-rfx="go">see the bot</a>` : ""}<button type="button" data-rfx="close">continue</button></div>
</div>`;
  document.body.appendChild(el);
  const root = el.querySelector(".rfx") as HTMLElement, name = el.querySelector(".rfx-name") as HTMLElement;
  const glow = el.querySelector(".rfx-glow") as HTMLElement, win = el.querySelector(".rfx-win") as HTMLElement;
  const lit = (order: number) => el.querySelectorAll<HTMLElement>(".rfx-bars i").forEach((b) => {
    const o = Number(b.dataset.o);
    b.style.background = o <= order ? (o >= 15 ? GRAD : PAPER) : o >= 15 ? "transparent" : "rgba(243,240,234,0.12)";
    b.style.opacity = o === Math.floor(order) || (order % 1 && o === Math.ceil(order)) ? "1" : o <= order ? "0.55" : "1";
  });
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let done = false;
  const close = () => {
    if (done) return;
    done = true; timers.forEach(clearTimeout); root.classList.remove("on");
    document.removeEventListener("keydown", key);
    setTimeout(() => { el.remove(); playing = false; }, 350);
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", key);
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest("[data-rfx]") as HTMLElement | null;
    if (t?.dataset.rfx === "go") { close(); return; } // the link itself navigates
    if (t?.dataset.rfx === "close" || root.querySelector(".rfx-go.on")) close();
  });
  void root.offsetWidth;
  root.classList.add("on");
  lit(from.order);

  // The roll: one beat per step, quick in the middle of a long climb and slower at its ends.
  const n = steps.length - 1;
  const total = still ? 0 : Math.min(2600, 360 + n * 260);
  let at = still ? 0 : 500;
  for (let i = 1; i <= n; i++) {
    const s = steps[i], d = n === 1 ? 520 : (total / n) * (0.6 + 0.8 * Math.abs(i / n - 0.5));
    const rankCross = Math.floor(steps[i - 1].order / 3) !== Math.floor(s.order / 3) || s.order >= 14.5;
    later(at, () => {
      lit(s.order);
      if (rankCross) glow.style.setProperty("--glow", hexA(up ? s.color : RED, up ? 0.32 : 0.22));
      if (i === n) return land();
      show(s.label);
      name.className = "rfx-name";
      void name.offsetWidth;
      name.className = "rfx-name roll";
      name.style.setProperty("--d", `${Math.max(120, d * 0.9)}ms`);
      name.style.setProperty("--from", up ? "70%" : "-70%");
    });
    at += still ? 0 : d;
  }
  if (n === 0) later(at, land);

  function show(label: string) {
    name.textContent = label;
    const fs = Math.round(Math.min(148, Math.max(36, (innerWidth * 0.88) / (label.length * 0.5))));
    name.style.fontSize = `${fs}px`;
    win.style.height = `${Math.round(fs * 1.35)}px`;
  }
  show(from.label);
  function land() {
    show(to.label);
    if (up) {
      name.className = "rfx-name land";
      name.style.setProperty("--fill", funded ? GRAD : `linear-gradient(128deg, ${PEACH} 0%, ${to.color} 50%, ${BLUE} 100%)`);
      glow.style.setProperty("--glow", hexA(PEACH, funded ? 0.42 : 0.3));
      if (!still) { const r = document.createElement("div"); r.className = "rfx-ring"; root.insertBefore(r, win); burst(el.querySelector("canvas")!, funded ? [PEACH, BLUE, PAPER] : [to.color, PAPER, PEACH], 1); }
    } else {
      name.className = "rfx-name drop";
      glow.style.setProperty("--glow", hexA(RED, 0.26));
      if (!still) { later(420, () => (win.style.animation = "rfx-shake 0.35s")); burst(el.querySelector("canvas")!, ["#67636B", "#99938A"], -1); }
    }
    later(still ? 0 : 700, () => { el.querySelector(".rfx-line")!.classList.add("on"); el.querySelector(".rfx-go")!.classList.add("on"); });
    later(9000, close);
  }
}

const hexA = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

// Sparks: up throws them out from the middle and lets them fall, down lets a few drift down like dust.
function burst(c: HTMLCanvasElement, colors: string[], dir: 1 | -1) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext("2d")!;
  g.scale(dpr, dpr);
  const parts = Array.from({ length: dir > 0 ? 140 : 46 }, () => {
    const a = Math.random() * Math.PI * 2, v = dir > 0 ? 4 + Math.random() * 9 : 0.4 + Math.random();
    return dir > 0
      ? { x: w / 2, y: h / 2 - 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, s: 2 + Math.random() * 4, c: colors[Math.floor(Math.random() * colors.length)], r: Math.random() * 6 }
      : { x: w / 2 + (Math.random() - 0.5) * w * 0.6, y: h / 2 - 120 - Math.random() * 80, vx: (Math.random() - 0.5) * 0.4, vy: v, s: 1.5 + Math.random() * 2, c: colors[Math.floor(Math.random() * colors.length)], r: 0 };
  });
  const start = performance.now();
  const frame = (t: number) => {
    const k = (t - start) / (dir > 0 ? 1800 : 1600);
    if (k >= 1 || !c.isConnected) { g.clearRect(0, 0, w, h); return; }
    g.clearRect(0, 0, w, h);
    g.globalAlpha = 1 - k;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += dir > 0 ? 0.22 : 0.02; p.vx *= 0.99; p.r += 0.1;
      g.fillStyle = p.c;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.s / 2, -p.s, p.s, p.s * 2); g.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
