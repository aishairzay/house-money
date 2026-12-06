// The landing page's first screen: example runs, one after another, each drawn as a balance line. The current value stays in
// the middle right and leaves a smooth trail, and the view pulls back until the whole run shows. A prompt is typed to
// an ai and the line climbs slowly on paper. A second prompt is typed and it shoots up, crosses the dotted line into
// house money and pays out. Then the trail clears, the value glides back to where it began, and another path starts.
import { RANKS, FUNDED } from "./ui";

// What is typed to the ai: a strategy, then a change to it. Each run takes the next pair.
const ASKS = [
  ["buy $nvidia when it dips. sell when it is back.", "trade with 3x leverage instead."],
  ["long $btc when the fed sounds soft.", "short it when they sound tough too."],
  ["buy $sol every time it drops 5% in a day.", "only when $btc is green that day."],
  ["do the opposite of my group chat.", "double the size when they are sure."],
  ["buy $tsla after every earnings beat.", "add $nvda and $aapl. same rule."],
  ["when it snows in new york, long $btc.", "also when it rains in london."],
  ["buy the meme with the most new holders today.", "sell the moment its volume fades."],
  ["long $eth when gas is cheap.", "go 2x when it stays cheap for a day."],
  ["buy $wif when elon posts a dog.", "take profit at 20%. no exceptions."],
  ["short $sol when everyone on x is bullish.", "only after three green days."],
  ["buy $aapl on mondays. sell on fridays.", "skip weeks with a fed meeting."],
  ["copy the best wallet on solana.", "only its buys over $50k."],
  ["long $btc at night. flat during the day.", "2x on weekends."],
  ["buy $bonk when it is down 10%.", "sell half at +10%. let the rest run."],
  ["trade $btc on the 4 hour trend.", "cut losers at 1%. let winners run."],
  ["buy the stocks congress is buying.", "sell when they sell."],
  ["long $sol when its volume doubles.", "5x, with a stop 2% under."],
  ["buy $nvda the day before earnings.", "sell at the open. never hold through."],
];
const PAPER = RANKS.map((r) => r.name), SIZES = FUNDED.map((r) => r.stack);
const INK = "#1E1B22", QUIET = "#67636B", MONO = "'DM Mono', ui-monospace, monospace", SANS = "'Funnel Display', system-ui, sans-serif";
const LOOP = 26000;                          // one run, in ms
const RUN = 0.9, CLEAR = 0.95;               // the run ends, it holds, then from CLEAR the trail clears and the value glides back
const P1 = [0.02, 0.09, 0.12], P2 = [0.42, 0.48, 0.51]; // each prompt: typing starts, typing ends, it has faded and applies
const CROSS = 0.7;                           // when the line crosses into house money
const N = 480, NEAR = 70;                    // points in a run, and how many the view holds before it starts pulling back

type Run = { raw: number[]; calm: number[]; pays: Array<{ i: number; usd: number }>; ask: string[] };

// A path as heights from 0 (bottom) to 1 (top). The dotted line sits at 0.5.
function path(seed: number): Run {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280), r / 233280);
  // No two runs take the same road. Some climb steadily. Some swing hard, up and down, the whole way. In some the
  // first prompt barely works and the second one saves it. Where it ends, and how it bends on the way, differs too.
  const rough: number[] = [], d1 = 0.3 + rnd() * 0.1, d2 = 0.78 + rnd() * 0.12, deep1 = rnd() < 0.7 ? 0.06 + rnd() * 0.09 : 0.02, deep2 = rnd() < 0.6 ? 0.05 + rnd() * 0.08 : 0.02;
  const wild = rnd() < 0.5, swing = wild ? 0.07 + rnd() * 0.07 : rnd() * 0.02, turns = 3 + rnd() * 5, lean = rnd() * 6.283;
  const first = rnd() < 0.3 ? -0.04 + rnd() * 0.06 : 0.09 + rnd() * 0.08, bend1 = 0.6 + rnd() * 0.9, bend2 = 0.55 + rnd() * 0.8, top = 0.36 + rnd() * 0.09, rough1 = wild ? 1.5 : 0.6 + rnd() * 0.8;
  // Sharp moves: it jumps or drops within a moment, then works its way back to its course.
  const jolts = Array.from({ length: 8 }, (_, k) => ({ at: 0.16 + ((k + rnd() * 0.8) / 8) * 0.8, size: (rnd() < 0.45 ? -1 : 1) * (0.025 + rnd() * 0.035) * rough1 }));
  const jolt = (t: number) => jolts.reduce((s, j) => s + (t < j.at ? 0 : j.size * Math.min(1, (t - j.at) / 0.008) * Math.exp(-(t - j.at) / 0.045)), 0);
  let wob = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), mid1 = 0.14 + first;
    wob = wob * 0.9 + (rnd() - 0.5) * 0.02;
    const base = t < P1[2] ? 0.14                                                                 // nothing to trade on yet
      : t < P2[2] ? 0.14 + first * ((t - P1[2]) / (P2[2] - P1[2]))                                // the first prompt
      : t < CROSS ? mid1 + (0.5 - mid1) * Math.pow((t - P2[2]) / (CROSS - P2[2]), bend1)          // the second: it shoots up
      : 0.5 + top * Math.pow((t - CROSS) / (1 - CROSS), bend2);                                   // house money
    const dip = (at: number, wide: number, deep: number) => -deep * Math.exp(-(((t - at) / wide) ** 2));
    const wave = swing * Math.sin(t * turns * 6.283 + lean) * Math.min(1, Math.max(0, (t - P1[2]) / 0.06));
    const off = dip(d1, 0.04, deep1) + dip(d2, 0.03, deep2) + jolt(t) + wave + wob * (t < P1[2] ? 0.2 : 1);
    // However hard it swings, it stays on its side of the dotted line: under it on paper, over it on house money.
    const room = Math.abs(base - 0.5) * 0.75;
    rough.push(Math.min(0.95, Math.max(0.05, base + (t < CROSS ? Math.min(off, room) : Math.max(off, -room)))));
  }
  // The value itself moves without jitter: each point is the average of the last few. The trail is the same path with
  // the bumps taken out altogether.
  const raw = rough.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 3); k <= i; k++) { s += rough[k]; n++; } return s / n; });
  const calm = raw.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 6); k <= Math.min(N - 1, i + 6); k++) { s += raw[k]; n++; } return s / n; });
  // Profit is cashed four or five times on house money, each bigger than the last.
  const pays = [], count = 4 + Math.floor(rnd() * 2);
  for (let k = 0; k < count; k++) {
    const t = CROSS + ((k + 0.8 + rnd() * 0.3) / (count + 0.6)) * (1 - CROSS);
    pays.push({ i: Math.round(t * (N - 1)), usd: Math.round((SIZES[Math.min(4, k)] * (0.08 + rnd() * 0.1)) / 10) * 10 });
  }
  return { raw, calm, pays, ask: ASKS[seed % ASKS.length] };
}

// How many characters of a line are typed at a point in its typing. Keys land unevenly, the way a person types:
// quick inside a word, a beat after a space, longer after a full stop.
function keys(text: string, at: number): number {
  let total = 0;
  const due = [...text].map((ch, i) => (total += ch === " " ? 1.7 : text[i - 1] === "." ? 3.2 : 0.6 + ((i * 7919) % 5) * 0.22));
  return due.filter((d) => d <= at * total).length;
}

export function startHero(root: HTMLElement): () => void {
  const canvas = root.querySelector("canvas") as HTMLCanvasElement, c = canvas.getContext("2d")!;
  const chat = root.querySelector(".h-chat") as HTMLElement, words = root.querySelector('[data-h="prompt"]') as HTMLElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, raf = 0, seed = Math.floor(Math.random() * 1000), run = path(seed), next = path(seed + 1), t0 = performance.now(), shown = "";

  // The line runs between the words above it and the paste bar below it, wherever those are on this screen.
  let hi = 0, lo = 0, ox = 0, oy = 0, chatH = 0, chatY = -1;
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1), b = canvas.getBoundingClientRect();
    w = b.width; h = b.height; canvas.width = w * d; canvas.height = h * d; c.setTransform(d, 0, 0, d, 0, 0);
    // On a wide screen the prompt rides just above the value, so there is one place to look. On a phone it sits
    // under the headline, right over the line.
    chat.style.transform = "";
    const cb = chat.getBoundingClientRect();
    ox = cb.left - b.left; oy = cb.top - b.top; chatH = cb.height; chatY = -1;
    hi = w < 760 ? cb.bottom - b.top + 64 : Math.max(h * 0.3, chatH + 84);
    lo = h - (document.getElementById("l-bar")?.offsetHeight || 0) - (w < 760 ? 34 : 62);
    if (still) frame(0);
  };
  const Y = (y: number) => lo - y * (lo - hi);

  function frame(now: number) {
    let t = ((now - t0) % LOOP) / LOOP;
    if (now - t0 >= LOOP) { t0 = now; run = next; next = path(++seed + 1); t = 0; }
    const tt = still ? 1 : Math.min(1, t / RUN), headF = tt * (N - 1), head = Math.floor(headF), part = headF - head, cross = Math.round(CROSS * (N - 1));
    // The ending: first the trail clears from its far end up to the value, then the value glides down to the next start.
    const end = still ? 0 : Math.max(0, (t - CLEAR) / (1 - CLEAR)), wipe = Math.min(1, end * 2), glide = Math.max(0, end * 2 - 1), ease = glide * glide * (3 - 2 * glide);
    const fade = (1 - wipe) * (still ? 1 : Math.min(1, t / 0.02));
    // The value sits at headX. Behind it the trail takes the room to the left edge: at first a short stretch of it,
    // then all of it, squeezed closer as the run gets longer.
    const pad = w < 760 ? 20 : 48, headX = w * (w < 760 ? 0.56 : 0.66), dx = (headX - pad) / Math.max(headF, NEAR);
    const X = (i: number) => headX - (headF - i) * dx;
    // The value moves between points, not from one to the next.
    const live = run.raw[head] + (run.raw[Math.min(N - 1, head + 1)] - run.raw[head]) * part;
    // Near the value the line is as it moved. Further back it settles into the smooth trail.
    const at = (i: number) => { const far = Math.min(1, (head - i) / 24); return Y(run.raw[i] + (run.calm[i] - run.raw[i]) * far); };
    const from = Math.max(Math.max(0, head - Math.ceil((headX + 10) / dx)), Math.round(head * wipe * wipe * (3 - 2 * wipe)));
    c.clearRect(0, 0, w, h);

    const mid = Y(0.5), real = head >= cross && wipe < 1, c0 = Math.max(cross, from);
    // Moments worth marking. Each new rank gives the value a small pulse. Crossing into house money is the big one,
    // and it belongs to the dotted line: the line catches from the value outward and burns solid, the house's colours
    // rise off it like light, and the number jumps as it turns into dollars.
    // `up` and `boom` run from 0 to 1 while one plays.
    const ms = (T: number) => (tt - T) * LOOP * RUN, out3 = (p: number) => 1 - (1 - p) ** 3;
    const playing = (p: number) => !still && p >= 0 && p < 1;
    const boom = ms(CROSS) / 2400, big = playing(boom), jump = big ? Math.max(0, 1 - boom * 3) ** 2 : 0;
    const up = Math.min(...[1, 2, 3, 4].flatMap((j) => [P1[2] + (j * (CROSS - P1[2])) / 5, CROSS + (j * (1 - CROSS)) / 5]).map((T) => (playing(ms(T) / 520) ? ms(T) / 520 : 1)));
    const house = (x0: number, x1: number) => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, "#F7B79A"); g.addColorStop(1, "#A8CBEC"); return g; };
    const pop = (by: number, x: number, y: number, draw: () => void) => { c.save(); c.translate(x, y); c.scale(1 + by, 1 + by); draw(); c.restore(); };
    if (big) {
      const rise = mid * out3(Math.min(1, boom * 1.5)), veil = c.createLinearGradient(0, mid - rise, 0, mid);
      veil.addColorStop(0, "rgba(0, 0, 0, 1)"); veil.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.globalAlpha = (1 - boom) ** 1.5; c.fillStyle = house(0, w); c.fillRect(0, mid - rise, w, rise);
      c.globalAlpha = 1; c.globalCompositeOperation = "destination-out"; c.fillStyle = veil; c.fillRect(0, mid - rise - 1, w, rise + 1);
      c.globalCompositeOperation = "source-over";
    }

    // the dotted line, and what is on each side of it
    c.setLineDash([2, 6]); c.lineWidth = 1; c.strokeStyle = real ? INK : "#B4ADA2";
    c.beginPath(); c.moveTo(0, mid); c.lineTo(w, mid); c.stroke(); c.setLineDash([]);
    c.font = `11px ${MONO}`; c.textBaseline = "alphabetic"; c.textAlign = "left";
    c.fillStyle = real ? INK : "#A8A29A"; pop(0.5 * jump, pad, mid - 8, () => c.fillText("funded by the house", 0, 0));
    c.fillStyle = QUIET; c.fillText("paper trading", pad, mid + 18);
    if (big) {
      const reach = w * out3(Math.min(1, boom * 2)), hot = (1 - boom) ** 2;
      c.globalAlpha = Math.min(1, (1 - boom) * 2); c.strokeStyle = INK; c.lineWidth = 1 + 5 * hot;
      c.beginPath(); c.moveTo(headX - reach, mid); c.lineTo(headX + reach, mid); c.stroke();
    }
    c.globalAlpha = fade;

    // house money: a soft fill from the line down to the dotted line
    if (real) {
      const g = c.createLinearGradient(X(cross), 0, headX, 0); g.addColorStop(0, "#F7B79A"); g.addColorStop(1, "#A8CBEC");
      c.beginPath(); c.moveTo(X(c0), mid);
      for (let i = c0; i <= head; i++) c.lineTo(X(i), Math.min(mid, at(i)));
      c.lineTo(headX, Math.min(mid, Y(live))); c.lineTo(headX, mid); c.closePath(); c.globalAlpha = fade * 0.55; c.fillStyle = g; c.fill(); c.globalAlpha = fade;
    }
    // the line itself: thin on paper, heavier on house money
    c.lineJoin = "round"; c.lineCap = "round"; c.strokeStyle = INK;
    c.beginPath(); for (let i = from; i <= (head >= cross ? cross : head); i++) (i > from ? c.lineTo(X(i), at(i)) : c.moveTo(X(i), at(i)));
    if (!real && wipe < 1) c.lineTo(headX, Y(live));
    c.lineWidth = 2; c.stroke();
    if (real) { c.beginPath(); for (let i = c0; i <= head; i++) (i > c0 ? c.lineTo(X(i), at(i)) : c.moveTo(X(i), at(i))); c.lineTo(headX, Y(live)); c.lineWidth = 3; c.stroke(); }

    // where each prompt took hold
    for (const p of [P1, P2]) {
      const i = Math.round(p[2] * (N - 1));
      if (head >= i && i >= from) { c.beginPath(); c.arc(X(i), at(i), 3, 0, 7); c.fillStyle = INK; c.fill(); }
    }
    // profit paid out: a mark on the trail each time. The total rides with the value.
    const paid = run.pays.filter((p) => head >= p.i), last = paid[paid.length - 1];
    for (const p of paid) if (p.i >= from) {
      const age = Math.min(1, (head - p.i) / 14);
      c.globalAlpha = fade * age; c.fillStyle = INK;
      c.beginPath(); c.arc(X(p.i), at(p.i), 3, 0, 7); c.fill(); c.globalAlpha = fade;
    }

    // the value itself: a dot, its number, and its rank on its own tag
    const hy = Y(live + (next.raw[0] - live) * ease), climbing = tt >= P1[2], e1 = Math.round(P1[2] * (N - 1));
    const k = real ? Math.max(0, Math.min(4, Math.floor(((tt - CROSS) / (1 - CROSS)) * 5))) : climbing ? Math.min(4, Math.floor(((tt - P1[2]) / (CROSS - P1[2])) * 5)) : 0;
    // The number steps a few times a second, so it can be read.
    const pct = (run.raw[head - (head % 4)] - run.raw[real ? cross : e1]) * (real ? 60 : 110);
    const num = real ? `$${Math.round(SIZES[k] * (1 + Math.max(0, pct) / 100)).toLocaleString()}` : climbing ? `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%` : "$100";
    const rank = real ? FUNDED[k].name : PAPER[k], tag = real ? "real money" : "paper";
    if (!big && up < 1) {
      c.globalAlpha = fade * (1 - up); c.strokeStyle = INK; c.lineWidth = 1.5;
      c.beginPath(); c.arc(headX, hy, 5 + 22 * out3(up), 0, 7); c.stroke();
    }
    const swell = (big ? 3 * (1 - boom) ** 2 : 0) + (up < 1 ? 3 * Math.sin(up * Math.PI) : 0);
    c.globalAlpha = 1; c.beginPath(); c.arc(headX, hy, 5 + swell, 0, 7); c.fillStyle = INK; c.fill(); c.globalAlpha = fade;
    // The number jumps as it turns into dollars, and the tag jumps as the rank on it changes.
    const hop = Math.max(jump, up < 1 ? (1 - up) ** 2 : 0);
    c.textAlign = "left"; c.font = `300 ${w < 760 ? 26 : 34}px ${SANS}`; c.fillStyle = INK;
    pop(0.4 * jump, headX + 14, hy - 10, () => c.fillText(num, 0, 0));
    c.font = `11px ${MONO}`;
    const rw = c.measureText(rank).width + 14;
    pop(0.3 * hop, headX + 14, hy + 9.5, () => { c.fillRect(0, -9.5, rw, 19); c.fillStyle = "#F3F0EA"; c.fillText(rank, 7, 3.5); });
    c.fillStyle = QUIET; if (w >= 760) c.fillText(tag, headX + 14 + rw + 8, hy + 13);
    // What was paid out is the point of the run. When the run ends it grows and turns green, holds where the run
    // ended while the trail clears, and lifts away as the value glides back down.
    if (last && (real || end > 0)) {
      const won = still ? 0 : Math.max(0, Math.min(1, (t - RUN) / (CLEAR - RUN))), grown = won * won * (3 - 2 * won), px = 11 + (w < 760 ? 3 : 10) * grown;
      c.globalAlpha = Math.max(fade, grown) * (1 - ease); c.font = `${px}px ${MONO}`; c.fillStyle = grown > 0.5 ? "#1F8A4C" : INK;
      c.fillText(`$${paid.reduce((n, p) => n + p.usd, 0).toLocaleString()} paid to you`, headX + 14, Y(live) + 36 + px - 11 - 14 * ease);
      c.font = `11px ${MONO}`;
    }
    c.globalAlpha = 1;

    // the prompt, typed to the ai. It stays while it is being traded. The second is typed under the first, then the
    // first fades and closes up, and the second is the prompt.
    const typed = (p: number[], text: string) => text.slice(0, keys(text, Math.max(0, Math.min(1, (tt - p[0]) / (p[1] - p[0])))));
    const one = still ? "" : typed(P1, run.ask[0]), two = still ? run.ask[1] : typed(P2, run.ask[1]);
    const out = still ? 1 : Math.max(0, Math.min(1, (tt - P2[1]) / (P2[2] - P2[1]))), dim = Math.min(1, out * 2), shut = Math.max(0, out * 2 - 1);
    const caret = `<span style="opacity: ${now % 700 < 400 ? 0.8 : 0}">\u258c</span>`, mark = `<span style="opacity: 0.5">&gt; </span>`, show = still ? 1 : Math.min(1, Math.max(0, (tt - P1[0]) / 0.01)) * (1 - wipe);
    const state = `${one}|${two}|${out.toFixed(2)}|${show.toFixed(2)}|${now % 700 < 400}`;
    if (state !== shown) {
      shown = state;
      words.innerHTML = (shut < 1 ? `<div style="overflow: hidden; opacity: ${1 - dim}; max-height: ${(1 - shut) * 3}em">${mark}${one}${tt < P2[0] ? caret : ""}</div>` : "")
        + (tt >= P2[0] || still ? `<div>${mark}${two}${wipe < 1 ? caret : ""}</div>` : "");
      chat.style.opacity = String(show);
    }
    if (w >= 760) {
      const want = Math.max(8, hy - 62 - chatH);
      chatY = chatY < 0 ? want : chatY + (want - chatY) * 0.3;
      chat.style.transform = `translate(${headX + 10 - ox}px, ${chatY - oy}px)`;
    }
    if (!still) raf = requestAnimationFrame(frame);
  }
  size();
  const ro = new ResizeObserver(size); ro.observe(canvas);
  // The headline's font moves the prompt when it arrives, so its place is measured again then.
  document.fonts.ready.then(size);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
