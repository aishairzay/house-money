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
// Free ranks are paper, funded ranks are house money at the same sizes.
export const RANKS = [
  { name: "free I", short: "I", stack: 100 }, { name: "free II", short: "II", stack: 1000 }, { name: "free III", short: "III", stack: 5000 },
  { name: "free IV", short: "IV", stack: 25000 }, { name: "free V", short: "V", stack: 50000 },
];
export const FUNDED = RANKS.map((r) => ({ ...r, name: r.name.replace("free", "funded") }));
// The funded rank of a challenge or funded account, by its size.
export const fundedOf = (micro: number) => FUNDED.find((f) => f.stack * 1e6 === micro) || FUNDED[0];
export const RULES = { winPct: 5, stopPct: 5, wins: 3, losses: 3, days: 3, maxAtWorkX: 3, challengeWinPct: 8, challengeStack: 100 };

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
// "1 day 6 hours 12 minutes"
export function span(seconds: number) {
  const s = Math.max(0, Math.floor(seconds)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
  return [part(d, "day"), part(h, "hour"), part(m, "minute")].filter(Boolean).join(" ") || "under a minute";
}

// The rank chip from the design: a small box with the numeral, then the name.
export function rankChip(rank: number, withName = true) {
  const r = rankAt(rank);
  return `<span style="display: inline-flex; align-items: center; gap: 8px"><span style="display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; box-sizing: border-box; border: 1px dashed #B4ADA2; background: #DCD6CB; font-family: ${MONO}; font-size: 11px">${r.short}</span>${withName ? r.name : ""}</span>`;
}

// Three square marks for a count out of three. Wins are ink, losses are red.
export function marks(n: number, kind: "wins" | "losses", size = 16) {
  const fill = kind === "wins" ? "#1E1B22" : "#A8402D";
  return `<span style="display: inline-flex; gap: 5px; vertical-align: middle">${[0, 1, 2].map((k) => `<span style="width: ${size}px; height: ${size}px; box-sizing: border-box; ${k < n ? "background: " + fill : "border: 1px dashed #B4ADA2"}"></span>`).join("")}</span>`;
}

// The kind of a position or trade, with its venue logo.
export function kindTag(kind: string) {
  const logo = kind === "perp" ? `<img src="/phoenix.png" alt="" style="width: 14px; height: 14px">` : kind === "spot" ? `<img src="/jupiter.svg" alt="" style="width: 14px; height: 14px">` : "";
  const label = kind === "perp" ? "perp" : kind === "spot" ? "meme" : "prediction";
  return `<span style="display: inline-flex; align-items: center; gap: 6px; font-family: ${MONO}; font-size: 11px; color: #67636B">${logo}${label}</span>`;
}

export const BTN = "display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; background: #1E1B22; color: #F3F0EA; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; border: 1px solid #1E1B22; border-radius: 0; cursor: pointer; box-sizing: border-box";
export const BTN2 = "display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; background: transparent; color: #1E1B22; font: 500 14px 'Funnel Display', system-ui, sans-serif; text-decoration: none; border: 1px solid #1E1B22; border-radius: 0; cursor: pointer; box-sizing: border-box";

// The signed-in header. `here` is the current screen: dashboard | bots | markets | ranks | board | "" (setup screens).
export function header(s: State, here: string) {
  const link = (id: string, label: string, href: string) => `<a href="${href}" data-nav style="display: flex; align-items: center; min-height: 44px; font-size: 13px; text-decoration: none; color: ${here === id ? "#1E1B22" : "#67636B"}; ${here === id ? "box-shadow: inset 0 -1px 0 #1E1B22" : ""}">${label}</a>`;
  const nav = s.bot ? link("dashboard", "dashboard", "/app") + link("bots", "bots", "/app/bots") + link("markets", "markets", "/app/markets") + link("ranks", "ranks", "/app/ranks") + link("funded", "funded", "/app/funded") + link("board", "leaderboard", "/app/board") : "";
  const right = s.x ? `<span style="display: inline-flex; align-items: center; gap: 10px; font-family: ${MONO}; font-size: 12px">${s.acct ? rankChip(s.acct.rank, false) : ""}@${esc(s.x.handle)}</span>` : "";
  const out = s.user ? `<a href="#" data-act="signout" style="font-size: 13px; color: #67636B; text-decoration: none">sign out</a>` : "";
  return `<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 28px; min-height: 96px">
<a href="/" data-nav style="margin-right: auto; min-height: 44px; display: flex; align-items: center; gap: 10px; color: #1E1B22; font-size: 16px; font-weight: 500; letter-spacing: -0.01em; text-decoration: none">${mark()}house money</a>
${nav}${right}${out}</header>`;
}

// Wraps a screen in the page ground and the 1200px container.
export const page = (inner: string) => `<div style="min-height: 100vh; box-sizing: border-box; background: #F3F0EA; color: #1E1B22; font-family: 'Funnel Display', system-ui, sans-serif; font-weight: 300; font-size: 15px; line-height: 1.5; font-variant-numeric: tabular-nums"><div style="max-width: 1200px; margin: 0 auto; padding: 0 24px 96px">${inner}</div></div>`;

// The landing's section pattern: a small label column on the left, content on the right.
export const section = (no: string, label: string, content: string) => `<section style="display: flex; flex-wrap: wrap; gap: 24px 48px; margin-top: 88px"><div style="flex: 0 0 240px; font-size: 14px; font-weight: 500"><span style="font-family: ${MONO}; font-weight: 400; color: #67636B; margin-right: 10px">${no}</span>${label}</div><div style="flex: 1 1 560px; min-width: 0">${content}</div></section>`;
