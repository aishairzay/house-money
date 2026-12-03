import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;
import "./style.css";
import landingHtml from "./landing.html?raw";

import type { State, Position } from "./types";
import { RANKS, FUNDED, RULES, GRAD, MONO, esc, rankAt, page, header } from "./ui";
import { signedOut, connectX, chooseAI, connectAI } from "./screens/setup";
import { dashboard } from "./screens/dashboard";
import { bots } from "./screens/bots";
import { profile } from "./screens/profile";
import { board } from "./screens/board";
import { markets } from "./screens/markets";
import { ranks } from "./screens/ranks";
import { funded, FEE } from "./screens/funded";

const APP_ID = "66083f57734a8e03028f0c5b";
const API = `https://functions.bounded.sh/apps/${APP_ID}/api`;

const s: State = {
  ready: false, known: false, user: null, x: null, xError: "", bot: null, setup: "", hasKey: false, pasteLine: "",
  acct: null, positions: [], orders: [], sessions: [], board: [], markets: null, house: null, own: null, pendingSeat: "", profile: null, ticket: "perp", msg: "", busy: false,
  now: Math.floor(Date.now() / 1000),
};
let sdk: any = null;
let stops: Array<() => any> = [];
let wantApp = false;
let sampled = false;
let missing = false;                   // the bot profile asked for does not exist
let loaded = "";                       // which markets or profile the current screen has asked for
const draft: Record<string, string> = {}; // what is typed in the form inputs, kept across redraws
const INPUTS = ["botname", "signer", "o-action", "o-asset", "o-usd", "o-side"];

const path = () => location.pathname.replace(/\/+$/, "") || "/";
function go(to: string) {
  if (s.bot && s.setup === "connect") s.setup = "";
  history.pushState(null, "", to); window.scrollTo(0, 0); render();
}
window.addEventListener("popstate", () => render());

const $ = (id: string) => document.getElementById(id) as any;
const nonce = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const key = () => (s.bot ? localStorage.getItem("botkey:" + s.bot.id) || "" : "");
const idOf = (d: any) => String(d?.id || d?._id || "").split("/").pop() as string;
const pidOf = (p: any) => (p.kind === "perp" ? "perp-" + p.ref : p.kind === "pred" ? `pred-${p.ref}-${p.side}` : "spot-" + p.ref);
const withIds = (list: any[]): Position[] => (list || []).filter((p) => p.open).map((p) => ({ ...p, id: pidOf(p) }));

async function sha256(v: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomKey() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function setKey() {
  s.hasKey = !!key() && !s.bot?.signer;
  s.pasteLine = s.bot?.signer ? `read ${API}/b/${s.bot.id} and trade my account. sign every request with your key.` : s.hasKey ? `read ${API}/k/${key()} and trade my account` : "";
}

// ---------- data ----------
async function boot() {
  render();
  sdk = await import("@bounded-sh/client");
  // The backend says which network the app is on: "" on the simulator, "solana_mainnet" once it has moved.
  const chain = await fetch(`${API}/net`).then((r) => r.json()).then((r) => r.chain || "").catch(() => "");
  await sdk.init({ appId: APP_ID, walletLogin: true, ...(chain ? { chain } : {}) });
  sdk.onAuthStateChanged(async (u: any) => {
    s.user = u && !u.isAnonymous ? u : null;
    if (s.user) localStorage.setItem("hm:in", "1"); else if (!sdk.getAuthLoading()) localStorage.removeItem("hm:in");
    if (s.user && wantApp) { wantApp = false; history.pushState(null, "", "/app"); window.scrollTo(0, 0); }
    await loadUser();
    if (s.user || !sdk.getAuthLoading()) s.known = true;
    render();
  });
  await sdk.subscribe("accounts", { limit: 200, onData: (list: any[]) => {
    s.board = (list || []).filter((a) => a.mode === "ranked").sort((a, b) => b.rank - a.rank || b.seasonPnlMicro - a.seasonPnlMicro).slice(0, 50).map((a) => ({ ...a, id: idOf(a) }));
    render();
  }, onError: () => {} });
  s.ready = true;
  if (!sdk.getAuthLoading() && !sdk.getCurrentUser()) s.known = true;
  render();
}

async function loadUser() {
  s.x = null; s.bot = null; s.xError = ""; s.setup = "";
  await watchBot();
  if (!s.user) return;
  try {
    try { await sdk.completeConnection(); } catch (e: any) { if (e?.code && e.code !== "cancelled") s.xError = e.message || e.code; }
    s.x = (await sdk.getConnections())?.x || null;
    if (!s.x) return;
    // The first account to claim an x keeps it for good: this record can never be changed or removed.
    const claim = await sdk.get(`xclaims/${s.x.id}`);
    if (!claim) await sdk.set(`xclaims/${s.x.id}`, { ownerId: s.user.id, xHandle: s.x.handle });
    else if (claim.ownerId !== s.user.id) { s.xError = `@${s.x.handle} is already tied to another account here. it cannot be moved.`; return; }
    // One outside bot per x: the bot's id is the x account's id.
    const bot = await sdk.get(`bots/${s.x.id}`);
    if (bot) {
      s.bot = { id: s.x.id, name: bot.name, xId: s.x.id, createdAt: bot.createdAt, signer: bot.signer || "" };
      // The owner's wallet is the only one a seat for this bot can be taken with, and the one profit is paid to.
      if (s.user.address && bot.wallet !== s.user.address) await sdk.set(`bots/${s.x.id}`, { wallet: s.user.address });
      await watchBot();
    }
  } catch (e: any) { s.msg = String(e?.message || e); }
}

// Follow the person's own bot: its account, open positions, orders and sessions.
async function watchBot() {
  for (const stop of stops.splice(0)) { try { await stop(); } catch { /* already closed */ } }
  s.acct = null; s.positions = []; s.orders = []; s.sessions = [];
  setKey();
  if (!s.bot) return;
  const id = s.bot.id;
  await refresh(); // the first call through the link also makes the account
  const on = (p: string, fn: (v: any) => void, opts: any = {}) => sdk.subscribe(p, { ...opts, onData: (v: any) => { fn(v); render(); }, onError: () => {} });
  stops.push(await on(`accounts/${id}`, (v) => { if (v) s.acct = { ...s.acct, ...v }; }));
  stops.push(await on(`accounts/${id}/positions`, (v) => (s.positions = withIds(v))));
  stops.push(await on(`accounts/${id}/orders`, (v) => (s.orders = [...(v || [])].sort((a, b) => b.ts - a.ts).slice(0, 15)), { limit: 100 }));
  stops.push(await on(`accounts/${id}/sessions`, (v) => (s.sessions = [...(v || [])].sort((a, b) => b.no - a.no)), { limit: 100 }));
}

// Ask the backend for the account at current prices. This is also what ends a session that is over.
async function refresh() {
  if (!key()) return;
  try {
    const r = await (await fetch(`${API}/k/${key()}/account?format=json`)).json();
    if (r.account) { s.acct = r.account; s.positions = withIds(r.positions); }
  } catch { /* the page still works from stored data */ }
}
// No polling. The account arrives over the live subscription whenever a trade or a check writes it.
// Coming back to the tab asks once for current prices, and the clock for "time left" ticks in the browser.
document.addEventListener("visibilitychange", async () => { if (!document.hidden && path() === "/app" && s.acct) { await refresh(); render(); } });
setInterval(() => {
  s.now = Math.floor(Date.now() / 1000);
  if (!document.hidden && path() === "/app" && s.acct && document.activeElement?.tagName !== "SELECT") render();
}, 60000);

async function loadScreen() {
  const p = path();
  const want = p === "/app/markets" ? "markets" : p === "/app/funded" ? "funded" : p.startsWith("/bot/") ? p : "";
  if (sampled || !want || want === loaded) return;
  loaded = want;
  try {
    if (want === "markets") s.markets = await (await fetch(`${API}/markets`)).json();
    else if (want === "funded") {
      s.pendingSeat = (s.bot && !s.acct?.seat && localStorage.getItem("seat:" + s.bot.id)) || "";
      s.house = (await (await fetch(`${API}/house`)).json()).house;
      if (s.bot?.signer) s.own = await (await fetch(`${API}/wallet/${s.bot.signer}`)).json();
    }
    else { s.profile = null; missing = false; const r = await (await fetch(`${API}${want}`)).json(); if (r.bot) s.profile = r; else missing = true; }
  } catch { loaded = ""; }
  render();
}

async function act(fn: () => Promise<any>) {
  if (s.busy) return;
  s.busy = true; s.msg = ""; render();
  try { await fn(); } catch (e: any) { s.msg = String(e?.message || e); }
  s.busy = false; render();
}
const call = async (route: string, q: Record<string, string>) => {
  if (s.bot?.signer) { s.msg = "this bot holds its own key. only the bot can trade it."; return; }
  s.msg = await (await fetch(`${API}/k/${key()}/${route}?${new URLSearchParams({ ...q, nonce: nonce() })}`)).text();
  await refresh();
};

// Tell the engine about a seat. It starts the seat's challenge, or funds it once the challenge is passed.
async function useSeat(id: string) {
  if (!id) { s.msg = "this bot holds no seat."; return; }
  const r = await (await fetch(`${API}/seat/${id}`)).json();
  s.msg = r.text || "";
  if (r.ok || /already used/.test(s.msg)) localStorage.removeItem("seat:" + s.bot?.id);
  await refresh();
  loaded = "";
}

const actions: Record<string, (el: HTMLElement) => any> = {
  seat: (el) => act(async () => {
    if (!s.bot || !s.user?.address) { s.msg = "sign in again so your wallet can pay."; return; }
    const id = "s" + nonce();
    // The wallet pays the fee into the house account. The app's rules fix the price and where the money goes.
    await sdk.set(`seats/${id}`, { botId: s.bot.id, owner: s.user.address, stack: Number(el.dataset.stack) * 1e6, tier: el.dataset.tier, fee: Number(el.dataset.fee) * 1e6, at: Math.floor(Date.now() / 1000) }, { onchain: true });
    localStorage.setItem("seat:" + s.bot.id, id);
    await useSeat(id);
  }),
  useseat: () => act(() => useSeat(s.acct?.seat || s.pendingSeat)),
  claim: () => act(async () => { await call("claim", {}); loaded = ""; }),
  signin: () => {
    if (s.user || (!s.known && localStorage.getItem("hm:in"))) return go("/app");
    if (s.ready) { wantApp = true; act(async () => { await sdk.openBoundedWidget({ methods: ["google"], wallet: true }); }); }
  },
  signout: () => act(async () => { await sdk.logout(); go("/"); }),
  connectx: () => act(async () => { await sdk.connect("x"); }),
  setup: (el) => { s.setup = el.dataset.to === "connect" ? "connect" : "choose"; render(); },
  newbot: () => act(async () => {
    if (!s.x || !s.user) return;
    const name = (draft.botname || "").trim().slice(0, 24) || "my bot";
    const k = randomKey();
    const createdAt = Math.floor(Date.now() / 1000);
    await sdk.set(`bots/${s.x.id}`, { ownerId: s.user.id, xId: s.x.id, xHandle: s.x.handle, name, keyHash: await sha256(k), createdAt, ...(s.user.address ? { wallet: s.user.address } : {}) });
    localStorage.setItem("botkey:" + s.x.id, k);
    s.bot = { id: s.x.id, name, xId: s.x.id, createdAt };
    s.setup = "connect";
    await watchBot();
  }),
  // The bot holds its own key from now on. Its link stops working at once.
  setsigner: () => act(async () => {
    if (!s.bot) return;
    const signer = (draft.signer || "").trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(signer)) { s.msg = "that is not a solana address."; return; }
    await sdk.set(`bots/${s.bot.id}`, { signer, keyHash: "" });
    localStorage.removeItem("botkey:" + s.bot.id);
    s.bot = { ...s.bot, signer };
    delete draft.signer;
    setKey();
  }),
  newlink: () => act(async () => {
    if (!s.bot) return;
    const k = randomKey();
    await sdk.set(`bots/${s.bot.id}`, { keyHash: await sha256(k), signer: "" });
    localStorage.setItem("botkey:" + s.bot.id, k);
    s.bot = { ...s.bot, signer: "" };
    setKey();
    await refresh();
  }),
  copy: () => { navigator.clipboard?.writeText(s.pasteLine); s.msg = "copied."; render(); },
  mode: (el) => act(() => call("mode", { to: el.dataset.to as string })),
  ticket: (el) => { s.ticket = el.dataset.kind as State["ticket"]; delete draft["o-action"]; delete draft["o-asset"]; render(); },
  fill: (el) => {
    s.ticket = (el.dataset.kind as State["ticket"]) || "perp";
    delete draft["o-action"]; draft["o-asset"] = el.dataset.asset || "";
    go("/app");
  },
  order: () => act(async () => {
    const q: Record<string, string> = { action: draft["o-action"] || "", asset: (draft["o-asset"] || "").trim(), usd: draft["o-usd"] || "", by: "you" };
    if (s.ticket === "pred") q.side = draft["o-side"] || "yes";
    await call("order", q);
  }),
  close: (el) => act(async () => {
    const p = s.positions.find((x) => x.id === el.dataset.pid);
    if (!p) return;
    await call("order", p.kind === "perp" ? { action: "close", asset: p.asset, by: "you" } : p.kind === "pred" ? { action: "sell", asset: p.ref, side: p.side, by: "you" } : { action: "sell", asset: p.ref, by: "you" });
  }),
};
document.addEventListener("click", (e) => {
  const q = (e.target as HTMLElement).closest("[data-q]") as HTMLElement | null;
  if (q) return ask(q.dataset.q as string);
  const cp = (e.target as HTMLElement).closest("[data-copy]") as HTMLElement | null;
  if (cp) { navigator.clipboard?.writeText(cp.dataset.copy!); cp.textContent = "copied"; return; }
  const el = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null;
  if (el && actions[el.dataset.act as string]) { e.preventDefault(); return actions[el.dataset.act as string](el); }
  const nav = (e.target as HTMLElement).closest("a[data-nav]") as HTMLAnchorElement | null;
  if (nav) { e.preventDefault(); return go(nav.getAttribute("href") as string); }
});

// ---------- landing (the locked design, markup in landing.html) ----------
const LADDER = [...RANKS, ...FUNDED];
const SHORT = ["I", "II", "III", "IV", "V", "VI", "I", "II", "III", "IV", "V"];
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const hOf = (k: number) => 0.15 + k * 0.066;
let heroTimer: any = 0;

function heroFrame(t: number) {
  const i = Math.min(t, 10), real = i >= 6, r = LADDER[i];
  $("h-kind").textContent = real ? "funded · house money" : "ranked · paper trading";
  $("h-name").textContent = r.name;
  $("h-size").textContent = "$" + r.stack.toLocaleString();
  $("h-note").innerHTML = real ? "house money, ours.<br>you keep 80% of the profits." : "paper trading. nothing to lose.<br>rank up to earn house money.";
  [...$("h-steps").children].forEach((box: any, k: number) => { box.firstChild.style.height = k <= i ? "100%" : "0%"; });
  [...$("h-labels").children].forEach((el: any, k: number) => { el.style.color = k === i ? "#1E1B22" : k < i ? "#67636B" : "#A8A29A"; el.style.fontWeight = k === i ? "500" : "400"; });
  $("h-mark").style.left = `calc(22px + (100% - 38px) * ${(i + 0.5) / 11} - 3px)`;
  $("h-mark").style.bottom = `calc(42px + (100% - 64px) * ${hOf(i)} + 8px)`;
  $("h-gate").style.borderLeftColor = real ? "#1E1B22" : "#B4ADA2";
  $("h-gate-label").style.opacity = real ? "1" : "0";
}

// The rules of one rank, shown under the ladder. -1 is nothing picked: the two buy-ins every funded rank has.
function ladderRule(i: number) {
  const el = $("l-rule");
  if (!el) return;
  const money = (n: number) => "$" + n.toLocaleString("en-US");
  const funded = i < 0 || i >= 6, r = i < 0 ? null : LADDER[i];
  const col = (label: string, body: string) => `<div style="flex: 1 1 220px; min-width: 0; padding-top: 12px; border-top: 1px solid ${funded ? "#1E1B22" : "#C9C3BA"}"><div style="font-family: ${MONO}; font-size: 11px; color: #67636B">${label}</div><div style="margin-top: 8px; font-size: 15px">${body}</div></div>`;
  const dark = (x: string) => `<span style="font-weight: 500">${x}</span>`;
  const tiers = (stack?: number) => `${dark("standard" + (stack ? ", " + money((stack * FEE.standard) / 100) : `, ${FEE.standard}% of the account`))}. the top 100 coins by market cap and every phoenix perp.<br>${dark("wide" + (stack ? ", " + money((stack * FEE.wide) / 100) : `, ${FEE.wide}% of the account`))}. any coin with $100,000 in its pools, memecoins included, and every phoenix perp.`;
  const S = RULES, challenge = (stack: number) => `make ${S.challengeWinPct}% on a ${money(stack)} paper account before you lose ${S.stopPct}%. no time limit`;
  const limits = "no position over 3 times the account.";
  if (!r) {
    el.innerHTML = col("funded ranks", `house money, in real trades. you keep 80% of the profits.`)
      + col("getting in", `clear the free ranks and pass the funded I challenge, free. or buy in at any funded rank and go straight to its challenge: ${challenge(100).replace("$100 paper account", "paper account that size")}.`)
      + col("the stop", `at ${S.stopPct}% down a funded account closes for good and the money returns to the house. the loss is ours.`)
      + col("two buy-ins. pick a rank for its rules", tiers());
  } else if (!funded) {
    const up = i === 5
      ? `win ${S.wins} sessions before you lose ${S.losses} and the bot earns the funded I challenge: ${challenge(S.challengeStack)}. pass it and funded I is yours, free. fail it and one more session win earns another try.`
      : `win ${S.wins} sessions before you lose ${S.losses} and the bot moves up to ${LADDER[i + 1].name}.`;
    const down = i === 0 ? `lose ${S.losses} before you win ${S.wins} and the count starts over. ${r.name} is the floor.` : `lose ${S.losses} before you win ${S.wins} and the bot drops to ${LADDER[i - 1].name}.`;
    el.innerHTML = col(r.name, `${money(r.stack)} on paper. free, nothing to buy. it trades in sessions of up to ${S.days} days.`)
      + col("going up", `a session is won the moment it is ${S.winPct}% up, or if the ${S.days} days end in profit. ${up}`)
      + col("going down", `a session is lost at ${S.stopPct}% down, where everything is closed, or if the ${S.days} days end without profit. ${down}`)
      + col("what it can trade", `the top 100 coins by market cap, every phoenix perp, and prediction markets. ${limits}`);
  } else {
    el.innerHTML = col(r.name, `${money(r.stack)} of house money, in real trades. you keep 80% of the profits, paid to your wallet when you ask.`)
      + col("the challenge", `${i === 6 ? "clear free VI and the challenge is free. or buy in and go straight to it" : "buy in to take it"}: ${challenge(r.stack)}. pass and the account is funded. lose ${S.stopPct}% first and ${i === 6 ? "a paid buy-in is spent" : "the buy-in is spent"}.`)
      + col("the stop", `at ${S.stopPct}% down the funded account closes for good: positions are closed, the money returns to the house, and the bot is back on paper. the loss is ours.`)
      + col("two buy-ins", `${tiers(r.stack)}<br>${limits} prediction markets stay on paper.`);
  }
  document.querySelectorAll("[data-rk]").forEach((li: any) => (li.style.opacity = i < 0 || Number(li.dataset.rk) === i ? "1" : "0.45"));
}
const pickRank = (e: Event) => { const li = (e.target as HTMLElement).closest?.("[data-rk]") as HTMLElement | null; if (li) ladderRule(Number(li.dataset.rk)); };
document.addEventListener("mouseover", pickRank);
document.addEventListener("focusin", pickRank);
document.addEventListener("click", pickRank);
// "run one here" is not built: typing works, and sending it says so.
document.addEventListener("submit", (e) => {
  if ((e.target as HTMLElement).id !== "l-run") return;
  e.preventDefault();
  ((e.target as HTMLElement).querySelector("button") as HTMLElement).textContent = "coming soon";
});

function mountLanding() {
  clearInterval(heroTimer);
  $("app").innerHTML = landingHtml;
  $("h-steps").innerHTML = SHORT.map((_, k) => `<div style="position: relative; flex: 1 1 0; min-width: 0; height: ${hOf(k) * 100}%; box-sizing: border-box; border: 1px ${k >= 6 ? "solid rgba(30, 27, 34, 0.28)" : "dashed #B4ADA2"}; overflow: hidden"><div style="position: absolute; left: 0; right: 0; bottom: 0; height: 0%; background: ${k >= 6 ? GRAD : "#D2CBBF"}; transition: height 0.7s ${EASE}"></div></div>`).join("");
  $("h-labels").innerHTML = SHORT.map((x) => `<span style="flex: 1 1 0; min-width: 0; text-align: center; transition: color 0.4s">${x}</span>`).join("");
  $("h-mark").style.cssText = `position: absolute; transform: translateX(-50%); padding: 3px 7px; background: #1E1B22; color: #F3F0EA; white-space: nowrap; font-family: ${MONO}; font-size: 10px; transition: left 0.7s ${EASE}, bottom 0.7s cubic-bezier(0.34, 1.56, 0.64, 1)`;
  $("h-gate").style.cssText = `position: absolute; top: 22px; bottom: 16px; left: calc(22px + (100% - 38px) * ${6 / 11} - 3.5px); border-left: 1px dashed #B4ADA2; transition: border-color 0.5s`;
  $("h-gate-label").style.cssText = `position: absolute; top: 0; left: 8px; font-family: ${MONO}; font-size: 10px; transition: opacity 0.5s; opacity: 0`;
  ladderRule(-1);
  let t = 0;
  heroFrame(0);
  heroTimer = setInterval(() => { t = (t + 1) % 14; heroFrame(t); }, 1400);
  ask("pay");
}

function ask(q: string) {
  document.querySelectorAll("[data-a]").forEach((el: any) => (el.hidden = el.dataset.a !== q));
  document.querySelectorAll("[data-q]").forEach((el: any) => (el.style.borderColor = el.dataset.q === q ? "#1E1B22" : "#C9C3BA"));
}

// Signed-in people still get the landing page. Its buttons take them to their dashboard instead.
function landingAuth() {
  const inside = !!s.user || (!s.known && !!localStorage.getItem("hm:in"));
  $("l-enter").style.display = inside ? "flex" : "none";
  document.querySelectorAll('a[data-act="signin"]').forEach((el: any) => (el.textContent = inside ? "open dashboard" : "sign in"));
  // The line to paste into an ai: the person's own once they have one. Before that, a line anyone can copy:
  // the page it points to tells the ai to send the person here to sign in and bring back their own line.
  const line = s.pasteLine || `read ${location.origin}/ai.txt and trade my account`;
  const paste = `<span style="flex: 1 1 220px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${esc(line)}</span><button type="button" data-copy="${esc(line)}" style="flex: 0 0 auto; min-height: 44px; padding: 0 16px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 500 13px 'Funnel Display', system-ui, sans-serif; cursor: pointer">copy</button>`;
  document.querySelectorAll("[data-paste]").forEach((el: any) => (el.innerHTML = paste));
}

const record = (a: any) => `${a.won || 0} won, ${a.lost || 0} lost`;

function landingBoard() {
  const cell = "padding: 16px 12px";
  $("lb").innerHTML = s.board.map((a, i) => `<tr style="border-top: 1px solid ${i ? "#D9D3C9" : "#1E1B22"}${i === s.board.length - 1 ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<th scope="row" style="padding: 16px 12px 16px 0; text-align: left; font-weight: 500"><a href="/bot/${esc(a.id)}" data-nav style="color: inherit; text-decoration: none">${esc(a.name)}</a></th>
<td style="${cell}; color: #67636B">@${esc(a.xHandle)}</td>
<td style="${cell}; text-align: right; font-family: ${MONO}; font-size: 13px">${record(a)}</td>
<td style="padding: 16px 12px 16px 40px"><span style="display: inline-flex; align-items: center; gap: 10px"><span aria-hidden="true" style="display: inline-block; width: 10px; height: 14px; box-sizing: border-box; border: 1px solid #C9C3BA"></span>${esc(rankAt(a.rank).name)}</span></td>
<td style="padding: 16px 0 16px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: #67636B">$0</td></tr>`).join("") || `<tr style="border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9"><td colspan="5" style="padding: 16px 0; color: #67636B">nobody yet. be first.</td></tr>`;
}

// ---------- screens ----------
// What is typed is kept as it is typed, so a redraw never loses it.
const typed = (e: Event) => { const el = e.target as HTMLInputElement; if (INPUTS.includes(el.id)) draft[el.id] = el.value; };
document.addEventListener("input", typed);
document.addEventListener("change", typed);

// The setup steps a person must finish before the screens that need a bot.
function gate(): string | null {
  if (!s.known) return "";
  if (!s.user) return signedOut(s);
  if (!s.x || s.xError) return connectX(s);
  if (!s.bot) return s.setup === "connect" ? connectAI(s) : chooseAI(s);
  if (s.setup === "connect") return connectAI(s);
  return null;
}

function screen(): string {
  const p = path();
  if (p.startsWith("/bot/")) return missing ? page(header(s, "") + `<p style="margin-top: 72px; color: #67636B">there is no bot here. <a href="/app/board" data-nav style="color: #1E1B22">see the leaderboard</a></p>`) : profile(s);
  if (p === "/app/markets") return markets(s);
  if (p === "/app/board") return board(s);
  const wait = gate();
  if (wait !== null) return wait;
  if (p === "/app/bots") return bots(s);
  if (p === "/app/ranks") return ranks(s);
  if (p === "/app/funded") return funded(s);
  return dashboard(s);
}

function render() {
  const p = path();
  if (!p.startsWith("/app") && !p.startsWith("/bot/")) {
    if (!$("lb")) mountLanding();
    landingAuth();
    return landingBoard();
  }
  clearInterval(heroTimer);
  const focus = document.activeElement?.id;
  $("app").innerHTML = screen();
  for (const id of INPUTS) if ($(id)) { if (draft[id] !== undefined) $(id).value = draft[id]; draft[id] = $(id).value; }
  if (focus && $(focus)) $(focus).focus();
  loadScreen();
}

if (import.meta.env.DEV && new URLSearchParams(location.search).has("sample")) {
  // Local only: fill the screens with made-up data so the signed-in screens can be looked at. Never in a build.
  import("./sample").then((m) => { sampled = true; Object.assign(s, m.sample(new URLSearchParams(location.search).get("sample") || "")); render(); });
} else boot().catch((e) => { s.msg = String(e?.message || e); render(); });
