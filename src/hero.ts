// The landing page's first screen: one example run, drawn as a balance line that loops. A prompt trades on paper and
// loses, the prompt is rewritten, the line climbs the ranks, crosses the dotted line into house money and pays out.
// It is an illustration, and says so. Every loop picks another prompt and another path.

import { RANKS, FUNDED } from "./ui";

const RUNS = [
  { bad: "buy whatever is pumping right now.", good: "buy sol only while it holds above its 4 hour average. cut any loser at 2%." },
  { bad: "go 10x long on every dip.", good: "long btc dips at 2x. stop at 3%. one trade open at a time." },
  { bad: "ape into every new meme.", good: "trade the 3 memes with the most volume. take profit at 8%, stop at 4%." },
];
const PAPER = RANKS.map((r) => r.name), SIZES = FUNDED.map((r) => r.stack);
const INK = "#1E1B22", QUIET = "#67636B", MONO = "'DM Mono', ui-monospace, monospace";
const LOOP = 24000;                       // one run, in ms
const EDIT = [0.2, 0.32], CROSS = 0.56;    // when the prompt is rewritten, and when the line crosses into house money
const N = 480;

type Run = { ys: number[]; pays: Array<{ i: number; usd: number }>; bad: string; good: string };

// A path as heights from 0 (bottom) to 1 (top). The dotted line sits at 0.5.
function path(seed: number): Run {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280), r / 233280);
  const ys: number[] = [];
  let wob = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    wob = wob * 0.9 + (rnd() - 0.5) * 0.03;
    const base = t < EDIT[0] ? 0.2 - 0.1 * (t / EDIT[0])                                   // the first prompt bleeds
      : t < EDIT[1] ? 0.1                                                                  // flat while it is rewritten
      : t < CROSS ? 0.1 + 0.4 * Math.pow((t - EDIT[1]) / (CROSS - EDIT[1]), 0.85)           // the climb on paper
      : 0.5 + 0.4 * Math.pow((t - CROSS) / (1 - CROSS), 0.8);                              // house money
    const calm = t >= EDIT[0] && t < EDIT[1] ? 0.15 : t < EDIT[0] ? 1.4 : 1;
    ys.push(Math.min(0.94, Math.max(0.05, base + wob * calm)));
  }
  // Profit is cashed four or five times on house money, each bigger than the last.
  const pays = [], count = 4 + Math.floor(rnd() * 2);
  for (let k = 0; k < count; k++) {
    const t = CROSS + ((k + 0.8 + rnd() * 0.3) / (count + 0.6)) * (1 - CROSS);
    pays.push({ i: Math.round(t * (N - 1)), usd: Math.round((SIZES[Math.min(4, k)] * (0.08 + rnd() * 0.1)) / 10) * 10 });
  }
  const p = RUNS[seed % RUNS.length];
  return { ys, pays, ...p };
}

export function startHero(root: HTMLElement): () => void {
  const canvas = root.querySelector("canvas") as HTMLCanvasElement, c = canvas.getContext("2d")!;
  const el = (id: string) => root.querySelector(`[data-h="${id}"]`) as HTMLElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, raf = 0, seed = Math.floor(Math.random() * 1000), run = path(seed), t0 = performance.now(), shown = "";

  // The line runs between the words above it and the paste bar below it, wherever those are on this screen.
  let hi = 0, lo = 0;
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1), b = canvas.getBoundingClientRect();
    w = b.width; h = b.height; canvas.width = w * d; canvas.height = h * d; c.setTransform(d, 0, 0, d, 0, 0);
    const panel = (root.querySelector(".h-panel") as HTMLElement).getBoundingClientRect().bottom - b.top;
    hi = Math.max(h * (w < 760 ? 0 : 0.36), panel + 36);
    lo = h - (document.getElementById("l-bar")?.offsetHeight || 0) - (w < 760 ? 26 : 46);
    if (still && run) frame(0);
  };

  // The line lives in the lower part of the screen, under the words.
  const top = () => hi, bottom = () => lo, padX = () => (w < 760 ? 20 : 48);
  const X = (i: number) => padX() + (i / (N - 1)) * (w - 2 * padX() - (w < 760 ? 28 : 80));
  const Y = (y: number) => bottom() - y * (bottom() - top());

  const prompt = (t: number) => {
    // The first prompt, struck, then the second typed in.
    const a = EDIT[0], b = EDIT[1], strike = a + (b - a) * 0.25;
    if (t < a) return `<span>${run.bad}</span>`;
    if (t < strike) return `<span style="text-decoration: line-through; color: ${QUIET}">${run.bad}</span>`;
    const n = Math.round(Math.min(1, (t - strike) / (b - strike)) * run.good.length);
    return `<span>${run.good.slice(0, n)}</span>${n < run.good.length ? `<span style="opacity: 0.5">|</span>` : ""}`;
  };

  function frame(now: number) {
    let t = ((now - t0) % LOOP) / LOOP;
    if (now - t0 >= LOOP) { t0 = now; run = path(++seed); t = 0; }
    const hold = 0.93, tt = still ? 1 : Math.min(1, t / hold), head = Math.round(tt * (N - 1)), cross = Math.round(CROSS * (N - 1));
    const fade = still ? 1 : t > 0.97 ? 1 - (t - 0.97) / 0.03 : t < 0.015 ? t / 0.015 : 1;
    c.clearRect(0, 0, w, h);
    c.globalAlpha = fade;

    // the dotted line, and what is on each side of it
    const mid = Y(0.5);
    c.setLineDash([2, 6]); c.lineWidth = 1; c.strokeStyle = head >= cross ? INK : "#B4ADA2";
    c.beginPath(); c.moveTo(0, mid); c.lineTo(w, mid); c.stroke(); c.setLineDash([]);
    c.font = `11px ${MONO}`; c.textBaseline = "alphabetic";
    c.fillStyle = head >= cross ? INK : "#A8A29A"; c.textAlign = "left"; c.fillText("funded by the house", padX(), mid - 8);
    c.fillStyle = QUIET; c.fillText("paper trading", padX(), mid + 18);

    // house money: a soft fill from the line down to the dotted line
    if (head > cross) {
      const g = c.createLinearGradient(X(cross), 0, X(N - 1), 0); g.addColorStop(0, "#F7B79A"); g.addColorStop(1, "#A8CBEC");
      c.beginPath(); c.moveTo(X(cross), mid);
      for (let i = cross; i <= head; i++) c.lineTo(X(i), Math.min(mid, Y(run.ys[i])));
      c.lineTo(X(head), mid); c.closePath(); c.globalAlpha = fade * 0.55; c.fillStyle = g; c.fill(); c.globalAlpha = fade;
    }
    // the line itself: thin on paper, heavier on house money
    c.lineJoin = "round"; c.lineCap = "round";
    c.beginPath(); for (let i = 0; i <= Math.min(head, cross); i++) (i ? c.lineTo(X(i), Y(run.ys[i])) : c.moveTo(X(i), Y(run.ys[i])));
    c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
    if (head > cross) { c.beginPath(); for (let i = cross; i <= head; i++) (i > cross ? c.lineTo(X(i), Y(run.ys[i])) : c.moveTo(X(i), Y(run.ys[i]))); c.lineWidth = 3; c.stroke(); }

    // where the prompt was rewritten
    const e = Math.round(EDIT[1] * (N - 1));
    if (head >= e) { c.fillStyle = QUIET; c.textAlign = "left"; c.fillText("new prompt", X(e) - 4, Y(run.ys[e]) + 22); c.beginPath(); c.arc(X(e), Y(run.ys[e]), 3, 0, 7); c.fillStyle = INK; c.fill(); }
    // profit paid out, each one rising a little as it fades in
    // A phone has room for one amount at a time: the latest.
    const last = run.pays.filter((p) => head >= p.i).pop();
    for (const p of run.pays) if (head >= p.i) {
      const age = Math.min(1, (head - p.i) / 14);
      c.globalAlpha = fade * age; c.fillStyle = INK; c.textAlign = "center";
      if (w >= 760 || (p === last && head - p.i < 40)) c.fillText(`+$${p.usd.toLocaleString()} paid`, Math.min(w - padX() - 40, X(p.i)), Y(run.ys[p.i]) - (w < 760 ? 40 : 14) - age * 6);
      c.beginPath(); c.arc(X(p.i), Y(run.ys[p.i]), 3, 0, 7); c.fill(); c.globalAlpha = fade;
    }
    // the head of the line
    const hx = X(head), hy = Y(run.ys[head]);
    c.beginPath(); c.arc(hx, hy, 4.5, 0, 7); c.fillStyle = INK; c.fill();
    c.font = `10px ${MONO}`; const tw = c.measureText("your ai").width + 14;
    c.fillStyle = INK; c.fillRect(hx - tw / 2, hy - 30, tw, 18); c.fillStyle = "#F3F0EA"; c.textAlign = "center"; c.fillText("your ai", hx, hy - 17.5);
    c.globalAlpha = 1;

    // the words beside it: the prompt, where the run stands, and its number
    const real = head >= cross, climbing = tt >= EDIT[1];
    const k = real ? Math.max(0, Math.min(4, Math.floor(((tt - CROSS) / (1 - CROSS)) * 5))) : climbing ? Math.min(4, Math.floor(((tt - EDIT[1]) / (CROSS - EDIT[1])) * 5)) : 0;
    const paid = run.pays.filter((p) => head >= p.i).reduce((n, p) => n + p.usd, 0);
    const pct = ((run.ys[head] - run.ys[real ? cross : climbing ? e : 0]) * (real ? 60 : climbing ? 45 : 60)).toFixed(1);
    const state = [prompt(tt), real ? `real money · ${FUNDED[k].name}` : `paper · ${PAPER[k]}`,
      real ? `$${Math.round(SIZES[k] * (1 + Math.max(0, Number(pct)) / 100)).toLocaleString()}` : `${Number(pct) >= 0 ? "+" : ""}${pct}%`,
      real ? `$${paid.toLocaleString()} paid to you` : tt < EDIT[0] ? "losing" : climbing ? "winning" : "rewriting the prompt"].join("\n");
    if (state !== shown) {
      shown = state;
      const [p, kind, num, note] = state.split("\n");
      el("prompt").innerHTML = p; el("kind").textContent = kind; el("num").textContent = num; el("note").textContent = note;
    }
    if (!still) raf = requestAnimationFrame(frame);
  }
  size();
  const ro = new ResizeObserver(size); ro.observe(canvas);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
