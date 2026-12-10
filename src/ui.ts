// Small pieces every screen shares. The look is fixed by design/DESIGN.md.
import type { State } from "./types";
import { house } from "./house";

// The house mark in the nav. It builds itself once, from the first draw after the page loads (.hb in style.css).
// A redraw while it builds carries on from where it is, so re-rendering never restarts it.
let born = 0;
export function mark() {
  born ||= performance.now();
  const t = Math.round(performance.now() - born);
  return `<span class="nav-mark" style="--t: -${t}ms">${house({ look: "light", stroke: 16, build: t < 1800, id: "nav" })}</span>`;
}

export const GRAD = "linear-gradient(128deg, #F7B79A 0%, #A8CBEC 100%)";
export const MONO = "'DM Mono', ui-monospace, monospace";
// Free ranks are paper, each with its own muted color. Funded ranks are house money at the same sizes.
export const RANKS = [
  { name: "iron", short: "iron", color: "#CCC7BE", stack: 100 }, { name: "bronze", short: "bronze", color: "#D8C8B7", stack: 1000 },
  { name: "silver", short: "silver", color: "#D5D3CE", stack: 5000 }, { name: "gold", short: "gold", color: "#DCD0B5", stack: 25000 },
  { name: "diamond", short: "diamond", color: "#CCD3D3", stack: 50000 },
];
export const FUNDED = ["I", "II", "III", "IV", "V"].map((n, i) => ({ name: "funded " + n, short: n, stack: RANKS[i].stack }));
// The funded rank of a challenge or funded account, by its size.
export const fundedOf = (micro: number) => FUNDED.find((f) => f.stack * 1e6 === micro) || FUNDED[0];
export const X_US = "housemoneydotgg"; // our account on x
// The small x mark at the bottom of every page: it opens our account.
export const xLink = () => `<a href="https://x.com/${X_US}" target="_blank" rel="noopener" aria-label="house money on x" style="display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; margin: -14px; color: #67636B"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></a>`;
// The line a signed-in person pastes into their ai, in their own words: what this is, where the ai can read about it
// first, that they made the link themselves and can turn it off. It follows the account, so it never says paper for
// real money. `signed` is a bot that holds its own key: its link is no secret, and every request is signed.
export const AI_TXT = "https://housemoney.gg/ai.txt";
export function pasteLine(link: string, o: { funded?: boolean; signed?: boolean } = {}) {
  const what = o.funded ? "i play house money. my bot has a funded account now: real money the house put up, none of it mine."
    : "i play house money, a paper trading game: pretend money at real prices, free.";
  const how = o.signed ? `, signing every request with your key: ${link} . the link holds no secret.`
    : `: ${link} . i made this link for you on the site and can turn it off there any time.`;
  return `${what} read ${AI_TXT} first, it says how it works. then open my bot's link and trade ${o.funded ? "that account" : "its paper account"} for me${how} ask me how i want to trade before the first order.`;
}
// What the page shows of that line: short, and it trails off so nobody takes it for the whole line. The whole line rides
// along in data-full: the copy button gives it, and so does selecting the preview and copying it by hand (main.ts).
// The preview reads paper or funded off the line itself, so the two can never disagree.
export const shownLine = (full: string) => `read ${AI_TXT} and trade my bot's ${full.includes("funded account") ? "funded" : "paper"} account for me ...`;
export const lineSpan = (full: string, shown: string, style: string) => `<span${shown === full ? "" : ` data-full="${esc(full)}"`} style="${style}">${esc(shown)}</span>`;
// The line for an ai that has no link yet: it makes its own key on the site and sends back an approve link.
// The paper wording is the landing page's line. A funded account's line says real money instead.
export const askLine = (site: string, funded = false) => funded
  ? `read ${site}/ai.txt and trade my bot's funded account for me: real money the house put up, none of it mine. make your key there and send me the approve link. i sign in myself, you never need my password or wallet.`
  : `read ${site}/ai.txt and trade a paper account for me. it is a trading game: pretend money at real prices, free. make your key there and send me the approve link. i sign in myself, you never need my password or wallet.`;
// A practice bot is told by its id, <x id>-p1 to -p3.
export const isPractice = (id?: string) => /-p[1-3]$/.test(id || "");
export const ADMIN_BOT = "3171901618"; // its owner can give lives (the api checks the same id)
export const RULES = { winPcts: [3, 6, 9, 12, 15], drawBelow: 3, stopPct: 10, stepPct: 10, wins: 3, days: 7, hardcoreDays: 2, livesCap: 3, startLives: 2, markLives: 6, markPerDay: 3, packLives: 5, opensPerDay: 50, packUsd: 5, steadyX: 3, maxX: 25, challengeWinPct: 10, challengeStack: 100 };
// Lives, as the api counts them: the free ones are the whole periods since lifeAt, up to the stage's number, plus bought
// and given ones. Three stages: before the person's post on x (no postId), after it, and with the mark in their x name.
type Lives = { lifeAt?: number; lives?: number; postId?: string; boost?: boolean };
export const MARK = "\u{1F3E0}\u{1F4B8}";
export const lifeRule = (a: Lives) => !a.postId ? { cap: RULES.startLives, per: 86400 } : a.boost ? { cap: RULES.markLives, per: 86400 / RULES.markPerDay } : { cap: RULES.livesCap, per: 86400 };
export const freeLives = (a: Lives, now: number) => a.lifeAt == null ? lifeRule(a).cap : Math.min(lifeRule(a).cap, Math.max(0, Math.floor((now - a.lifeAt) / lifeRule(a).per)));
export const livesOf = (a: Lives, now: number) => freeLives(a, now) + (a.lives || 0);
// A funded account's closing line and the equity that moves it up next. The line starts stepPct under the start and
// moves up a step with every step of profit made.
export function lineOf(a: { startMicro: number; steps?: number }) {
  const step = Math.round((a.startMicro * RULES.stepPct) / 100), steps = a.steps || 0;
  return { step, line: steps > 0 ? a.startMicro + (steps - 1) * step : a.startMicro - step, next: a.startMicro + (steps + 1) * step };
}
// Which funded ranks the house can fund now, the same words as the api's /house. A pass at a bigger one waits.
export function houseLine(held: number) {
  const n = FUNDED.filter((r) => r.stack * 1e6 <= held).length;
  return `the house holds ${usd(held)} now` + (n === FUNDED.length ? ", enough for every rank."
    : n ? `, enough for ${FUNDED[n - 1].name}. bigger ranks wait until it is topped up.`
    : ". a pass waits until it is topped up.");
}
export const SHORT = "#A8402D"; // the dashboard's loss red, for what the house cannot fund now

// Most money at work, as a multiple of the account, by its tier.
export const capX = (a: { tier?: string; stage?: string } | null) => ((a?.stage === "funded" || a?.stage === "challenge") && a.tier !== "wide" ? RULES.steadyX : RULES.maxX);
export const daysOf = (a: { tier?: string } | null) => (a?.tier === "wide" ? RULES.hardcoreDays : RULES.days);
// How leveraged a position is: its size over the account. A position smaller than the account is 1x, the same as a swap.
export const levX = (size: number, equity: number) => { const x = Math.max(1, size / equity); return (x >= 10 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, "")) + "x"; };
export const rankAt = (i: number) => RANKS[Math.max(0, Math.min(RANKS.length - 1, i || 0))];
export const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
export const usd = (micro: number) => (micro < 0 ? "-$" : "$") + (Math.abs(micro || 0) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const signed = (micro: number) => (micro >= 0 ? "+" : "") + usd(micro);
export const pct = (v: number, digits = 1) => (v >= 0 ? "+" : "") + v.toFixed(digits) + "%";
// A price with sensible digits for anything from BTC to a meme.
export const price = (v: number) => (!v ? "0" : v >= 100 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v >= 1 ? v.toFixed(3) : Number(v.toPrecision(4)).toString());
export const cents = (v: number) => Math.round(v * 100) + "c";
export const upDown = (v: number) => `color: ${v >= 0 ? "#2F6B4F" : "#A8402D"}`;
export const clock = (ts: number) => new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const day = (ts: number) => new Date(ts * 1000).toLocaleDateString([], { month: "short", day: "numeric" }).toLowerCase();
// "1 day 6 hours 12 minutes", or its first `parts` parts: "1 day 6 hours"
export function span(seconds: number, parts = 3) {
  const s = Math.max(0, Math.floor(seconds)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
  return [part(d, "day"), part(h, "hour"), part(m, "minute")].filter(Boolean).slice(0, parts).join(" ") || "under a minute";
}

// A ranked bot climbs its rank one step per win: gold 1, gold 2, gold 3. The third win moves it up a rank.
export const stepName = (rank: number, wins: number) => `${rankAt(rank).name} ${Math.min(Math.max(wins || 0, 0), RULES.wins - 1) + 1}`;

// A rank's symbol, small: the cut stone of the rank clips (rankfx.ts), with more sides the higher the rank, in its metal.
const STONE = [[3, 1.16, 0, "#A9B3C1"], [4, 1.1, 45, "#C98552"], [5, 1.02, 0, "#CDD6E2"], [6, 1, 0, "#EBC064"], [8, 1, 22.5, "#86D9EA"]] as const;
export function rankMark(rank: number, size = 18) {
  const [sides, k, turn, color] = STONE[Math.min(Math.max(rank || 0, 0), STONE.length - 1)];
  const at = (m: number) => Array.from({ length: sides }, (_, i) => { const a = ((-90 + turn + (i * 360) / sides) * Math.PI) / 180; return `${(Math.cos(a) * k * m).toFixed(3)},${(Math.sin(a) * k * m).toFixed(3)}`; }).join(" ");
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="-1.25 -1.25 2.5 2.5" style="flex: none"><polygon points="${at(1)}" fill="${color}" stroke="rgba(30,27,34,0.45)" stroke-width="0.09" stroke-linejoin="round"/><polygon points="${at(0.55)}" fill="rgba(255,255,255,0.5)"/></svg>`;
}

// A free rank: its symbol, then its name, or its step when the bot is climbing it.
export function rankChip(rank: number, wins?: number) {
  return `<span style="display: inline-flex; align-items: center; gap: 8px">${rankMark(rank)}${wins == null ? rankAt(rank).name : stepName(rank, wins)}</span>`;
}

// Where the next win takes a ranked bot: the next step, the next rank, or past the top rank to the funded I challenge.
export const nextStep = (rank: number, wins: number) => {
  const w = Math.min(Math.max(wins || 0, 0), RULES.wins - 1);
  return w + 1 < RULES.wins ? `${rankAt(rank).name} ${w + 2}` : rank < RANKS.length - 1 ? `${RANKS[rank + 1].name} 1` : `the ${FUNDED[0].name} evaluation`;
};

// Where the next loss takes a ranked bot: one step down, and nowhere from the floor.
export const lossStep = (rank: number, wins: number) => {
  const w = Math.min(Math.max(wins || 0, 0), RULES.wins - 1);
  return w > 0 ? `${rankAt(rank).name} ${w}` : rank > 0 ? `${RANKS[rank - 1].name} ${RULES.wins}` : "";
};
export const lossLine = (rank: number, wins: number) => { const to = lossStep(rank, wins); return `<span style="color: #67636B">${to ? `a loss: back to ${to}.` : `${RANKS[0].name} 1 is the floor: a loss stays here.`}</span>`; };

// The whole ladder as bars, small: five free ranks on paper, then five funded ranks on house money, with the bot's
// own rank marked. Under a free rank, its three steps.
const BARS = [14, 22, 30, 38, 48, 58, 68, 78, 88, 100];
export function ladder(at: number, wins: number | null, tag: string) {
  const bar = (h: number, k: number) => {
    const free = k < RANKS.length, here = k === at;
    const box = free ? `border: 1px dashed #B4ADA2; background: ${RANKS[k].color}` : `background: ${GRAD}`;
    const steps = here && wins != null ? `<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: calc(100% + 6px); display: flex; gap: 3px">${[0, 1, 2].map((i) => `<span style="flex: 1 1 0; height: 4px; background: ${i <= wins ? "#1E1B22" : "#D9D3C9"}"></span>`).join("")}</div>` : "";
    const name = here ? `<span style="position: absolute; ${k > 6 ? "right: 0" : "left: 0"}; bottom: calc(100% + 8px); z-index: 1; padding: 3px 7px; background: #1E1B22; color: #F3F0EA; white-space: nowrap; font-family: ${MONO}; font-size: 10px">${tag}</span>` : "";
    return `<li${here ? ` aria-current="step"` : ""} title="${free ? RANKS[k].name : FUNDED[k - RANKS.length].name}" style="position: relative; flex: 1 1 0; min-width: 0${k === RANKS.length ? "; margin-left: 8px" : ""}">${name}<div aria-hidden="true" style="height: ${h}px; box-sizing: border-box; ${box}${here ? "; outline: 1px solid #1E1B22; outline-offset: 3px" : ""}"></div>${steps}</li>`;
  };
  return `<ol aria-label="all ten ranks, ${tag} marked" style="list-style: none; margin: 0; padding: 26px 0 0; display: flex; align-items: flex-end; gap: 5px">${BARS.map(bar).join("")}</ol>
<div aria-hidden="true" style="margin-top: 18px; display: flex; gap: 5px; font-family: ${MONO}; font-size: 10px; color: #67636B"><span style="flex: 5 1 0">paper</span><span style="flex: 5 1 0; margin-left: 8px; color: #1E1B22">house money</span></div>`;
}

// The kind of a position or trade, with its venue logo.
export function kindTag(kind: string) {
  const logo = kind === "perp" ? `<img src="/phoenix.png" alt="" style="width: 14px; height: 14px">` : kind === "spot" ? `<img src="/jupiter.svg" alt="" style="width: 14px; height: 14px">` : "";
  const label = kind === "perp" ? "perp" : kind === "spot" ? "meme" : "prediction";
  return `<span style="display: inline-flex; align-items: center; gap: 6px; font-family: ${MONO}; font-size: 11px; color: #67636B">${logo}${label}</span>`;
}

export const BTN = "display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; background: #1E1B22; color: #F3F0EA; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; border: 1px solid #1E1B22; border-radius: 0; cursor: pointer; box-sizing: border-box";
export const BTN2 = "display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; background: transparent; color: #1E1B22; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; border: 1px solid #1E1B22; border-radius: 0; cursor: pointer; box-sizing: border-box";

// Signed in, or about to be: this browser was signed in last time and the check is still out, so no link pops in after load.
export const inside = (s: State) => !!s.user || (!s.known && !!localStorage.getItem("hm:in"));

// The header of every page, the homepage included: the same links to the same places, signed in or not.
// `here` is the current screen: home | dashboard | ranks | funded | board | wallet | "" (setup screens, markets, profiles).
export function header(s: State, here: string) {
  const link = (id: string, label: string, href: string) => `<a href="${href}" data-nav style="display: flex; align-items: center; min-height: 44px; font-size: 13px; text-decoration: none; color: ${here === id ? "#1E1B22" : "#67636B"}; ${here === id ? "box-shadow: inset 0 -1px 0 #1E1B22" : ""}">${label}</a>`;
  const in_ = inside(s);
  const how = here === "home" ? `<a href="#how" class="l-top-how" style="display: flex; align-items: center; min-height: 44px; font-size: 13px; text-decoration: none; color: #67636B">how it works</a>` : "";
  const nav = (in_ ? link("dashboard", "dashboard", "/app") : "") + how + link("ranks", "ranks", "/app/ranks") + link("funded", "get funded", "/app/funded") + link("board", "leaderboard", "/app/board");
  // The person's name is their wallet: it opens the usdc they hold, adding to it and sending it out.
  const name = s.x ? `<span style="font-family: ${MONO}; font-size: 12px; color: #1E1B22">@${esc(s.x.handle)}</span>` : "wallet";
  const right = s.user?.address ? link("wallet", name, "/app/wallet") : s.x ? name : "";
  const out = s.user ? `<a href="#" data-act="signout" style="display: flex; align-items: center; min-height: 44px; font-size: 13px; color: #67636B; text-decoration: none">sign out</a>` : "";
  // Signed out, "sign in" stays in the top row on a phone too: it is the way in.
  const enter = in_ ? "" : `<a href="/app" data-nav class="hd-in" style="display: flex; align-items: center; min-height: 44px; font-size: 13px; font-weight: 500; color: #1E1B22; text-decoration: none">sign in</a>`;
  // On a phone the links fold behind one button at the top right: three lines, or a cross while they are open (style.css, .hd).
  const lines = s.menuOpen ? "M4 1l12 12M16 1L4 13" : "M0 1h20M0 7h20M0 13h20";
  return `<header class="hd${s.menuOpen ? " open" : ""}" style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 28px; min-height: 72px">
<a href="/" data-nav style="margin-right: auto; min-height: 44px; display: flex; align-items: center; gap: 10px; color: #1E1B22; font-size: 16px; font-weight: 500; letter-spacing: -0.01em; text-decoration: none">${mark()}house money</a>
${enter}<button type="button" class="hd-btn" data-act="menu" aria-expanded="${s.menuOpen ? "true" : "false"}" aria-label="${s.menuOpen ? "close" : "menu"}"><svg width="20" height="14" viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${lines}"/></svg></button>
<nav class="hd-nav">${nav}${right}${out}</nav></header>`;
}

// Wraps a screen in the page ground and the 1200px container.
export const page = (inner: string) => `<div style="min-height: 100vh; box-sizing: border-box; background: #F3F0EA; color: #1E1B22; font-family: 'Funnel Display', system-ui, sans-serif; font-weight: 300; font-size: 15px; line-height: 1.5; font-variant-numeric: tabular-nums"><div style="max-width: 1200px; margin: 0 auto; padding: 0 24px 40px">${inner}<footer style="display: flex; align-items: center; justify-content: space-between; margin-top: 96px; padding-top: 18px; border-top: 1px solid #D9D3C9; font-size: 12px; color: #67636B"><span>house money</span>${xLink()}</footer></div></div>`;

// The landing's section pattern: a small label column on the left, content on the right.
export const section = (no: string, label: string, content: string) => `<section style="display: flex; flex-wrap: wrap; gap: 24px 48px; margin-top: 88px"><div style="flex: 0 0 240px; font-size: 14px; font-weight: 500"><span style="font-family: ${MONO}; font-weight: 400; color: #67636B; margin-right: 10px">${no}</span>${label}</div><div style="flex: 1 1 560px; min-width: 0">${content}</div></section>`;
