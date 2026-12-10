import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;
import "./style.css";
import landingHtml from "./landing.html?raw";
import { startHero } from "./hero";

import type { State, Account, Position, Sent } from "./types";
import { RANKS, FUNDED, RULES, GRAD, MONO, esc, rankAt, stepName, page, header, inside, xLink, rankChip, isPractice, pasteLine, askLine, shownLine, lineSpan } from "./ui";
import { signedOut, connectX, chooseAI, connectAI, approveAI, connectedAI, liveAIs } from "./screens/setup";
import { SETTINGS, moveSlug, sessionMove } from "../functions/lib";
import { dashboard } from "./screens/dashboard";
import { bots } from "./screens/bots";
import { pointAt, profile, showSession } from "./screens/profile";
import { board } from "./screens/board";
import { moveOf, unseenMove, playMove } from "./rankfx";
import { moves } from "./screens/moves";
import { markets } from "./screens/markets";
import { ranks } from "./screens/ranks";
import { wallet } from "./screens/wallet";
import { funded, FEE } from "./screens/funded";

const APP_ID = "66083f57734a8e03028f0c5b";
const CHAIN = "solana_mainnet";
const API = `https://functions.openapps.xyz/apps/${APP_ID}/api`;

const s: State = {
  known: false, user: null, x: null, xError: "", bot: null, trading: null, practice: [], setup: "", approve: "", approveName: "", links: [], linksOpen: false, hasKey: false, pasteLine: "",
  acct: null, positions: [], orders: [], sessions: [], trades: [], sent: [], seen: { no: 0, at: [] }, board: [], markets: null, house: undefined, own: null, mine: null, pendingSeat: "", profile: null, msg: "", busy: false,
  now: Math.floor(Date.now() / 1000),
};
let sdk: any = null;
let stops: Array<() => any> = [];
let wantApp = false;
// A press before the page has finished loading waits for it, so no press is lost.
let ready = () => {};
const booted = new Promise<void>((done) => (ready = done));
// The button whose action is running, so it can show that it was pressed.
let pressed = "";
const pressKey = (el: HTMLElement) => JSON.stringify(el.dataset);
let sampled = false;
let missing = false;                   // the bot profile asked for does not exist
let loaded = "";                       // which markets or profile the current screen has asked for
let houseAsked = false;                // the house is read once per page load, and again each time the funded screen opens
const draft: Record<string, string> = {}; // what is typed in the form inputs, kept across redraws
const INPUTS = ["botname", "signer", "postlink", "givehandle", "givecount", "sendto", "sendamt", "practicename", "practicesize", "restartsize"];

const path = () => location.pathname.replace(/\/+$/, "") || "/";
// A rank link, /rank/<move>?bot=<id>: the bot whose page it plays on.
const linkBot = () => (path().startsWith("/rank/") && new URLSearchParams(location.search).get("bot")) || "";
// An ai that set itself up sends its person to /app/connect?ask=<hash of its key> (key= on links made before). It is kept for 30 minutes, so
// signing in and connecting x on the way do not lose it, and an old link opened once does not come back days later.
const asked = new URLSearchParams(location.search).get("ask") || new URLSearchParams(location.search).get("key") || "";
const aiName = (v: any) => String(v || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);
if (path() === "/app/connect" && /^[0-9a-f]{64}$/.test(asked)) localStorage.setItem("hm:approve", `${asked}:${Date.now()}:${aiName(new URLSearchParams(location.search).get("name"))}`);
const [pending, since, calls] = (localStorage.getItem("hm:approve") || "").split(":");
if (Date.now() - Number(since || 0) < 30 * 60000) { s.approve = pending; s.approveName = aiName(calls); } else localStorage.removeItem("hm:approve");
function go(to: string) {
  if (s.bot && (s.setup === "connect" || s.setup === "connected")) s.setup = "";
  s.menuOpen = false;
  history.pushState(null, "", to); window.scrollTo(0, 0); render();
  // A link to a part of a page ("/#how") lands on that part.
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
// The bot a path shows: a practice bot only on its own page, the trading bot everywhere else, and always while an ai
// waits to be approved (that connects the trading bot).
const botFor = () => { const p = path(); return (!s.approve && p.startsWith("/app/bot/") && s.practice.find((b) => b.id === decodeURIComponent(p.slice(9)))) || s.trading; };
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
// What a person pastes into an ai that has never heard of us. It says in their own words that this is paper money
// and how connecting works, so the ai does not have to take that from a web page.
// The bar at the bottom shows this short form, so it fits in one row. Copy always takes the whole line, ASK.
const ASK_SHOWN = `read ${location.origin}/ai.txt and trade for me, free`;
const ASK = askLine(location.origin);
// A bot has room for one more ai while fewer than the most are on.
const full = () => !!s.bot && liveAIs(s) >= SETTINGS.maxAIs;
// A name no other connected ai of this bot has.
function freeName(name: string) {
  const taken = new Set(s.links.filter((l) => !l.off).map((l) => l.name));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name.slice(0, 17)}-${i}`)) return `${name.slice(0, 17)}-${i}`;
}
// One more link for the bot, made here: this browser keeps its key and shows the prompt. The ai names itself.
async function addLink(name: string, id = s.bot!.id) {
  const k = randomKey();
  await sdk.set(`links/${await sha256(k)}`, { botId: id, ownerId: s.user!.id, name, off: false, createdAt: Math.floor(Date.now() / 1000) });
  localStorage.setItem("botkey:" + id, k);
}
// The line follows the account: paper until the account says house money. It is built again when the account arrives.
function setKey() {
  s.hasKey = !!key() && !s.bot?.signer;
  const funded = s.acct?.stage === "funded";
  s.pasteLine = s.bot?.signer ? pasteLine(`${API}/b/${s.bot.id}`, { funded, signed: true }) : s.hasKey ? pasteLine(`${API}/k/${key()}`, { funded }) : "";
}

// ---------- data ----------
async function boot() {
  render();
  sdk = await import("@bounded-sh/client");
  await sdk.init({ appId: APP_ID, walletLogin: true, chain: CHAIN });
  ready();
  sdk.onAuthStateChanged(async (u: any) => {
    s.user = u && !u.isAnonymous ? u : null;
    if (s.user) localStorage.setItem("hm:in", "1"); else if (!sdk.getAuthLoading()) localStorage.removeItem("hm:in");
    if (s.user && wantApp) { wantApp = false; if (!path().startsWith("/app")) { history.pushState(null, "", "/app"); window.scrollTo(0, 0); } }
    await loadUser();
    if (s.user || !sdk.getAuthLoading()) s.known = true;
    render();
  });
  sdk.subscribe("accounts", { filter: { mode: "ranked" }, limit: 200, onData: (list: any[]) => {
    s.board = (list || []).filter((a) => a.mode === "ranked" && a.fills > 0).sort((a, b) => b.rank - a.rank || (b.wins || 0) - (a.wins || 0) || b.seasonPnlMicro - a.seasonPnlMicro).map((a) => ({ ...a, id: idOf(a) }));
    render();
  }, onError: () => {} });
  if (!sdk.getAuthLoading() && !sdk.getCurrentUser()) s.known = true;
  render();
}

async function loadUser() {
  s.x = null; s.bot = null; s.trading = null; s.practice = []; s.xError = ""; s.setup = "";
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
      const trading = { id: s.x.id, name: bot.name, xId: s.x.id, createdAt: bot.createdAt, signer: bot.signer || "", keyHash: bot.keyHash || "" };
      // The owner's wallet is the only one a seat for this bot can be taken with, and the one profit is paid to.
      if (s.user.address && bot.wallet !== s.user.address) await sdk.set(`bots/${s.x.id}`, { wallet: s.user.address });
      try { await loadPractice(); } catch { /* the trading bot still shows */ }
      // Set together, so no draw in between picks a bot and starts a second watch.
      s.trading = trading; s.bot = botFor();
      await watchBot();
    }
  } catch (e: any) { s.msg = String(e?.message || e); }
}

// The owner's practice bots, read fresh: there is no list of them, only the three ids.
async function loadPractice() {
  const ids = [1, 2, 3].map((n) => `${s.x!.id}-p${n}`), rows = await Promise.all(ids.map((id) => sdk.get(`bots/${id}`)));
  s.practice = ids.flatMap((id, i) => (rows[i] ? [{ id, name: rows[i].name, xId: s.x!.id, createdAt: rows[i].createdAt }] : []));
}

// A practice bot made in a place another one was removed from does not show that one's history: only what is as new
// as the bot itself, with a few minutes for clocks that differ.
const newerThan = () => (isPractice(s.bot?.id) ? (s.bot!.createdAt || 0) - 300 : 0);

// Recent activity shows the newest orders, 15 at first and 25 more with each "show more". One more than shown is asked
// for, which is how the page knows there are older ones.
let orderShown = 15;
let stopOrders: (() => any) | null = null;
async function watchOrders(id: string) {
  const old = stopOrders;
  stopOrders = await sdk.subscribe(`accounts/${id}/orders`, { sort: { ts: -1 }, limit: orderShown + 1, onError: () => {}, onData: (v: any) => {
    if (s.bot?.id !== id) return;
    const all = [...(v || [])].filter((o) => o.ts >= newerThan()).sort((a, b) => b.ts - a.ts || Number(b.by === "start") - Number(a.by === "start"));
    s.moreOrders = all.length > orderShown; s.orders = all.slice(0, orderShown); render();
  } });
  if (old) { try { await old(); } catch { /* already closed */ } }
}

// House money: the real orders sent for every seat the bot has used, the one its account holds now and the ones of
// its finished accounts. Bounded keeps the transaction each went out in, and the page links it.
let sentFor = "";
let stopSent: (() => any)[] = [];
async function watchSent(bot: string, seat: string) {
  if (bot + " " + seat === sentFor) return;
  const mine = (sentFor = bot + " " + seat), by: Record<string, Sent[]> = {};
  s.sent = [];
  for (const stop of stopSent.splice(0)) { try { await stop(); } catch { /* already closed */ } }
  if (!bot || isPractice(bot)) return;
  let used: any = [];
  try { used = await sdk.get("spent", { filter: { botId: bot }, limit: 50 }); } catch { /* the seat held now still shows */ }
  const seats = [...new Set([...(Array.isArray(used) ? used : used?.data || []).map(idOf), seat].filter(Boolean))];
  for (const id of seats) {
    const stop = await sdk.subscribe(`perps/${id}/p`, { limit: 200, onError: () => {}, onData: (v: any) => {
      if (sentFor !== mine) return;
      by[id] = (v || []).map((d: any): Sent => ({ at: d.at, kind: d.kind, tx: d._transaction_hash || "" })).filter((d: Sent) => d.tx);
      s.sent = Object.values(by).flat(); render();
    } });
    if (sentFor === mine) stopSent.push(stop); else { try { await stop(); } catch { /* already closed */ } }
  }
}

// Follow the bot being shown: its account, open positions, orders and sessions. What the last bot had is cleared at
// once, and data that arrives for a bot no longer shown is dropped.
async function watchBot() {
  s.acct = null; s.acctRead = false; s.positions = []; s.orders = []; s.moreOrders = false; s.sessions = []; s.trades = []; s.links = [];
  setKey();
  s.seen = { no: 0, at: [] };
  for (const stop of stops.splice(0)) { try { await stop(); } catch { /* already closed */ } }
  if (stopOrders) { try { await stopOrders(); } catch { /* already closed */ } stopOrders = null; }
  orderShown = 15;
  await watchSent("", "");
  if (!s.bot) return;
  const id = s.bot.id;
  try { const kept = JSON.parse(localStorage.getItem("hm:line:" + id) || "null"); if (kept?.no && Array.isArray(kept.at)) s.seen = kept; } catch { /* nothing kept */ }
  await refresh(); // the first call through the link also makes the account
  if (s.bot?.id !== id) return; // another bot is shown by now: its own watch follows it
  const on = (p: string, fn: (v: any) => void, opts: any = {}) => sdk.subscribe(p, { ...opts, onData: (v: any) => { if (s.bot?.id !== id) return; fn(v); render(); }, onError: () => {} });
  stops.push(await on(`accounts/${id}`, (v) => {
    // A write with no new fill (same seq) carries the balance from the last fill: the one at current prices stays.
    const was = s.acct;
    s.acctRead = true;
    if (v) s.acct = { ...was, ...v, ...(was && was.seq === v.seq ? { equityMicro: was.equityMicro, exposureMicro: was.exposureMicro } : {}) };
    if (v) setKey(); // the line says house money once the account does
    if (v && !was && !key()) refresh().then(render); // the owner without the link: current prices once the account is known
    if (v) watchSent(id, v.seat || "");
    if (v && (v.stage === "challenge" || v.passed) && !houseAsked) loadHouse().then(render); // a pass may wait for the house
  }));
  // A stored position is marked at its last write, so one already marked at current prices keeps those until the next ask.
  stops.push(await on(`accounts/${id}/positions`, (v) => (s.positions = withIds(v).map((p) => {
    const live = s.positions.find((q) => q.id === p.id && q.qty === p.qty);
    return live ? { ...p, mark: live.mark, valueMicro: live.valueMicro, pnlMicro: live.pnlMicro } : p;
  }))));
  stops.push(await on("links", (v) => (s.links = (v || []).map((l: any) => ({ hash: idOf(l), name: aiName(l.name), off: !!l.off, createdAt: l.createdAt || 0 })).sort((a: any, b: any) => a.createdAt - b.createdAt)), { filter: { ownerId: s.user!.id, botId: id } }));
  await watchOrders(id);
  stops.push(await on(`accounts/${id}/sessions`, (v) => (s.sessions = [...(v || [])].filter((x) => x.endedAt >= newerThan()).sort((a, b) => b.no - a.no)), { limit: 100 }));
  stops.push(await on(`accounts/${id}/trades`, (v) => (s.trades = v || []), { sort: { ts: -1 }, limit: 300 }));
}

// Ask the backend for the account at current prices, through the link when this browser holds it and as the signed-in
// owner when it does not. This is also what ends a session that is over.
async function refresh() {
  if (!s.bot || !(key() || s.acct)) return;
  const id = s.bot.id;
  try {
    const r = key() ? await (await fetch(`${API}/k/${key()}/account?format=json`)).json()
      : JSON.parse((await sdk.functions.invoke("owner", { bot: id, route: "account", format: "json", nonce: nonce() })).text);
    if (r.account && s.bot?.id === id) { s.acct = r.account; s.positions = withIds(r.positions); keep(r.account); setKey(); }
  } catch { /* the page still works from stored data */ }
}
// The balance at current prices, kept in this browser each time it is asked for: the graph draws its line through
// them. One session's worth, at most one every 10 seconds, and the older half is thinned when there are many.
function keep(a: Account) {
  const t = Math.floor(Date.now() / 1000), last = s.seen.at[s.seen.at.length - 1];
  if (s.seen.no !== a.sessionNo) s.seen = { no: a.sessionNo, at: [] };
  else if (last && t - last[0] < 10) return;
  s.seen.at.push([t, a.equityMicro]);
  if (s.seen.at.length > 2000) s.seen.at = s.seen.at.filter((_, i) => i >= 1000 || i % 2 === 0);
  try { localStorage.setItem("hm:line:" + s.bot!.id, JSON.stringify(s.seen)); } catch { /* storage is full or off: the line still shows for this visit */ }
}
// The account arrives over the live subscription whenever a trade or a check writes it. Coming back to the tab asks
// once for current prices, and the clock for "time left" and for when a prediction closes ticks in the browser. While a
// position is open the page asks for current prices as long as it is in view: every 15 seconds on house money, which is
// real money moving, and every minute on paper. The graph draws each answer.
document.addEventListener("visibilitychange", async () => { if (!document.hidden && path().startsWith("/app/bot/") && s.acct) { await refresh(); render(); } });
setInterval(() => {
  s.now = Math.floor(Date.now() / 1000);
  if (!document.hidden && ((path().startsWith("/app/bot/") && s.acct) || path() === "/app/markets") && document.activeElement?.tagName !== "SELECT") render();
}, 60000);

let ticks = 0;
setInterval(async () => {
  ticks++;
  if (document.hidden || !path().startsWith("/app/bot/") || !s.positions?.length || (s.acct?.stage !== "funded" && ticks % 4)) return;
  await refresh();
  if (document.activeElement?.tagName !== "SELECT") render();
}, 15000);

// What the house holds. A failed read leaves it unknown, and then nothing is said about it.
async function loadHouse() {
  houseAsked = true;
  try { const r = await (await fetch(`${API}/house`)).json(); s.house = r.house?.address ? { ...r.house, out: r.out } : null; } catch { s.house ??= null; /* unknown */ }
}

// The person's usdc, read from the chain. The last number this browser saw shows at once while the read is out.
async function loadMine() {
  const w = s.user?.address;
  if (!w) return;
  const key = "hm:usdc:" + w, last = localStorage.getItem(key);
  if (!s.mine && last != null) { s.mine = { usdcMicro: Number(last) }; render(); }
  s.mine = { usdcMicro: Number((await sdk.runQuery(`wallets/${w}`, "usdc", {})) ?? 0) };
  localStorage.setItem(key, String(s.mine.usdcMicro));
}

async function loadScreen() {
  const p = path();
  const want = p === "/app/markets" ? "markets" : p === "/app/funded" ? "funded" : p === "/app/wallet" || p === "/app" || p.startsWith("/app/bot/") ? "mine" : p.startsWith("/bot/") ? p : linkBot() ? `/bot/${encodeURIComponent(linkBot())}` : "";
  if (sampled || !want || want === loaded) return;
  // The wallet is read for the signed-in person, so these wait until it is known who that is.
  if ((want === "mine" || want === "funded") && !s.known) return;
  loaded = want;
  try {
    if (want === "markets") s.markets = await (await fetch(`${API}/markets`)).json();
    else if (want === "mine") await loadMine();
    else if (want === "funded") {
      s.pendingSeat = (s.bot && !s.acct?.seat && localStorage.getItem("seat:" + s.bot.id)) || "";
      await loadHouse();
      await loadMine();
      if (s.bot?.signer) s.own = await (await fetch(`${API}/wallet/${s.bot.signer}`)).json();
    }
    else { s.profile = null; missing = false; const r = await (await fetch(`${API}${want}`)).json(); if (r.bot) s.profile = r; else missing = true; }
  } catch { loaded = ""; }
  render();
  playLast();
}

async function act(fn: () => Promise<any>) {
  if (s.busy) return;
  s.busy = true; s.msg = ""; render();
  try { await fn(); } catch (e: any) { s.msg = String(e?.message || e); }
  s.busy = false; render();
}
// The owner's own actions, as the signed-in person. The app's rules let only the bot's owner call this function.
// A practice bot can only be started again; everything else (funding, quitting, ranks, the admin switches) is for the
// trading bot alone.
const call = async (route: string, args: Record<string, string>) => {
  if (!s.bot || isPractice(s.bot.id) !== (route === "restart")) return;
  s.msg = (await sdk.functions.invoke("owner", { bot: s.bot.id, route, ...args, nonce: nonce() })).text;
  await refresh();
};

// Tell the engine about a seat. It starts the seat's challenge, or funds it once the challenge is passed.
async function useSeat(id: string) {
  if (isPractice(s.bot?.id)) return false;
  if (!id) { s.msg = "this bot holds no seat."; return; }
  const r = await (await fetch(`${API}/seat/${id}`)).json();
  s.msg = r.text || "";
  if (r.ok || /already used/.test(s.msg)) localStorage.removeItem("seat:" + s.bot?.id);
  await refresh();
  loaded = "";
  return !!r.ok;
}

const actions: Record<string, (el: HTMLElement) => any> = {
  // Coinbase's own window sells the usdc and sends it to this person's wallet. No card money comes to us.
  card: async () => {
    s.msg = ""; render();
    try {
      const r = await sdk.onramp({ asset: "USDC" });
      await loadMine();
      s.msg = r.status === "completed" ? "the usdc arrived." : "when the usdc arrives it shows here. it can take a few minutes.";
    } catch (e: any) {
      s.msg = /not supported|unsupported/i.test(String(e?.message)) ? "cards do not work where you are. send usdc instead." : "the card window could not open. send usdc instead.";
    }
    render();
  },
  seat: (el) => act(async () => {
    if (!s.bot || isPractice(s.bot.id) || !s.user?.address) { s.msg = "sign in again so your wallet can pay."; return; }
    const id = "s" + nonce();
    // The wallet pays the fee into the house account. The app's rules fix the price and where the money goes.
    await sdk.set(`seats/${id}`, { botId: s.bot.id, owner: s.user.address, stack: Number(el.dataset.stack) * 1e6, tier: el.dataset.tier, fee: Number(el.dataset.fee) * 1e6, at: Math.floor(Date.now() / 1000) }, { onchain: true });
    localStorage.setItem("seat:" + s.bot.id, id);
    // Bought and started: the dashboard is where the challenge shows.
    if (await useSeat(id)) go("/app");
  }),
  useseat: () => act(() => useSeat(s.acct?.seat || s.pendingSeat)),
  runs: () => act(async () => {
    if (!s.bot || isPractice(s.bot.id) || !s.user?.address) { s.msg = "sign in again so your wallet can pay."; return; }
    // Not enough usdc: the wallet opens, where it can be added.
    await loadMine();
    if (!localStorage.getItem("runs:" + s.bot.id) && s.mine && s.mine.usdcMicro < RULES.packUsd * 1e6) { go("/app/wallet"); s.msg = `${RULES.packLives} lives cost $${RULES.packUsd} in usdc, and your wallet holds $${(s.mine.usdcMicro / 1e6).toFixed(2)}. add usdc here first.`; return; }
    // A payment that went through but was not counted yet is counted first, so a press never pays twice for it.
    const kept = "runs:" + s.bot.id;
    let id = localStorage.getItem(kept);
    if (!id) {
      id = "r" + nonce();
      // The wallet pays into the house account. The app's rules fix the price and where the money goes.
      await sdk.set(`runs/${id}`, { botId: s.bot.id, owner: s.user.address, fee: RULES.packUsd * 1e6, at: Math.floor(Date.now() / 1000) }, { onchain: true });
      localStorage.setItem(kept, id);
    }
    const r = await (await fetch(`${API}/runs/${id}`)).json();
    s.msg = r.text || "";
    if (r.ok) localStorage.removeItem(kept);
    await refresh();
    loaded = "";
  }),
  post: () => act(async () => {
    if (!s.bot || isPractice(s.bot.id)) return;
    if (!(draft.postlink || "").trim()) { s.msg = "paste the link to your post first."; return; }
    const r = await (await fetch(`${API}/post/${s.bot.id}?format=json&url=${encodeURIComponent((draft.postlink || "").trim())}`)).json();
    s.msg = r.text || "";
    if (r.ok) { draft.postlink = ""; await refresh(); loaded = ""; }
  }),
  // The counted post again makes the api look at the name on x now.
  mark: () => act(async () => {
    const a = s.acct;
    if (!s.bot || isPractice(s.bot.id) || !a?.postId) return;
    const r = await (await fetch(`${API}/post/${s.bot.id}?format=json&url=${encodeURIComponent(`https://x.com/${a.xHandle}/status/${a.postId}`)}`)).json();
    s.msg = r.text || "";
    if (r.ok) { await refresh(); loaded = ""; }
  }),
  // Sends usdc out of the person's own wallet. Said back once before it goes: it cannot be undone.
  send: () => {
    const to = (draft.sendto || "").trim(), amount = Math.round(Number((draft.sendamt || "").trim()) * 1e6);
    if (!s.user?.address) { s.msg = "sign in again to use your wallet."; return render(); }
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to) || to === s.user.address) { s.sendAsk = ""; s.msg = "that is not a solana address to send to."; return render(); }
    if (!(amount >= 10000)) { s.sendAsk = ""; s.msg = "type an amount in usdc, like 25 or 12.50."; return render(); }
    if (s.mine && amount > s.mine.usdcMicro) { s.sendAsk = ""; s.msg = `your wallet holds $${(s.mine.usdcMicro / 1e6).toFixed(2)}.`; return render(); }
    const ask = `send $${(amount / 1e6).toFixed(2)} of usdc to ${to}?`;
    if (s.sendAsk !== ask) { s.sendAsk = ask; s.msg = ""; return render(); }
    s.sendAsk = "";
    act(async () => {
      await sdk.set(`sends/s${nonce()}`, { owner: s.user!.address, to, amount, at: Math.floor(Date.now() / 1000) }, { onchain: true });
      draft.sendto = ""; draft.sendamt = "";
      await loadMine();
      s.msg = `sent $${(amount / 1e6).toFixed(2)} of usdc.`;
    });
  },
  fund: () => act(async () => { await call("fund", {}); loaded = ""; }),
  chart: (el) => { if (el.dataset.no) { showSession(Number(el.dataset.no)); render(); } },
  playmove: (el) => { const m = moveOf(el.dataset.move || ""); if (m) playMove(m.from, m.to); },
  give: () => act(async () => { await call("give", { handle: draft.givehandle || "", n: draft.givecount || "5" }); }),
  coins: () => act(async () => { await call("coins", { on: s.acct?.coins ? "0" : "1" }); }),
  testpass: () => act(async () => { await call("testpass", { on: s.acct?.testPass ? "0" : "1" }); }),
  signin: () => {
    if (s.user || (!s.known && localStorage.getItem("hm:in"))) return go("/app");
    wantApp = true;
    act(async () => { await booted; await sdk.openBoundedWidget({ methods: ["google"], wallet: true }); });
  },
  signout: () => act(async () => { await sdk.logout(); go("/"); }),
  connectx: () => act(async () => { await sdk.connect("x"); }),
  setup: (el) => { s.setup = el.dataset.to === "connect" ? "connect" : "choose"; render(); },
  newbot: () => act(async () => {
    if (!s.x || !s.user) return;
    const name = (draft.botname || "").trim().slice(0, 24) || "my bot";
    const createdAt = Math.floor(Date.now() / 1000);
    await sdk.set(`bots/${s.x.id}`, { ownerId: s.user.id, xId: s.x.id, xHandle: s.x.handle, name, keyHash: "", createdAt, ...(s.user.address ? { wallet: s.user.address } : {}) });
    s.bot = s.trading = { id: s.x.id, name, xId: s.x.id, createdAt };
    // An ai that asked to connect gets its link when the person presses connect. Otherwise the bot starts with one.
    if (!s.approve) await addLink("");
    s.setup = "connect";
    await watchBot();
  }),
  // The bot holds its own key from now on. Its links stop working at once, and are turned off so none comes back.
  setsigner: () => act(async () => {
    if (!s.bot || isPractice(s.bot.id)) return;
    const signer = (draft.signer || "").trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(signer)) { s.msg = "that is not a solana address."; return; }
    await sdk.set(`bots/${s.bot.id}`, { signer, keyHash: "" });
    for (const l of s.links.filter((l) => !l.off)) await sdk.set(`links/${l.hash}`, { off: true });
    localStorage.removeItem("botkey:" + s.bot.id);
    s.bot = { ...s.bot, signer, keyHash: "" };
    delete draft.signer;
    setKey();
    loaded = ""; // the funded page reads its wallet
  }),
  approve: () => act(async () => {
    if (!s.bot || isPractice(s.bot.id) || !s.user || !/^[0-9a-f]{64}$/.test(s.approve)) return;
    if (full()) return;
    // One more ai for this bot. The ones already connected keep working.
    try { await sdk.set(`links/${s.approve}`, { botId: s.bot.id, ownerId: s.user.id, name: freeName(s.approveName || "ai"), off: false, createdAt: Math.floor(Date.now() / 1000) }); }
    catch { s.msg = "that link could not be connected. it may be connected already. ask your ai for a new one."; return; }
    if (s.bot.signer) await sdk.set(`bots/${s.bot.id}`, { signer: "" });
    localStorage.removeItem("hm:approve");
    s.approve = ""; s.approveName = "";
    s.bot = { ...s.bot, signer: "" };
    s.setup = "connected";
    setKey();
    history.replaceState(null, "", "/app");
  }),
  notnow: () => { localStorage.removeItem("hm:approve"); s.approve = ""; go("/app"); },
  newlink: () => act(async () => {
    if (!s.bot || full()) return;
    await addLink("");
    if (s.bot.signer) await sdk.set(`bots/${s.bot.id}`, { signer: "" });
    s.bot = { ...s.bot, signer: "" };
    setKey();
    await refresh();
  }),
  // A press right after the hover that opened it (a tap does both) leaves it open.
  menu: () => { s.menuOpen = !s.menuOpen; render(); },
  links: () => { if (Date.now() - linksHover < 600) return; s.linksOpen = !s.linksOpen; render(); },
  linkoff: (el) => act(async () => {
    if (!s.bot) return;
    const hash = el.dataset.hash || "", gone = hash === "first" ? s.bot.keyHash : hash;
    // The one link from before a bot could have several lives on the bot itself. It becomes a link like the others,
    // marked off, which is how a removed ai's key stays dead.
    if (hash === "first" && s.bot.keyHash && s.user) {
      await sdk.set(`links/${s.bot.keyHash}`, { botId: s.bot.id, ownerId: s.user.id, name: "", off: true, createdAt: s.bot.createdAt || 0 });
      await sdk.set(`bots/${s.bot.id}`, { keyHash: "" });
      s.bot = { ...s.bot, keyHash: "" };
    } else await sdk.set(`links/${hash}`, { off: true });
    // The prompt for a removed link would be a dead line: this browser forgets its key.
    if (key() && gone === (await sha256(key()))) { localStorage.removeItem("botkey:" + s.bot.id); setKey(); }
  }),
  copy: () => { navigator.clipboard?.writeText(s.pasteLine); s.msg = "copied."; render(); },
  // Quitting ends the account for good, so it takes a second press.
  quit: () => { if (!s.quitAsk) { s.quitAsk = true; render(); return; } s.quitAsk = false; act(async () => { await call("quit", {}); loaded = ""; }); },
  stepdown: () => act(() => call("rank", { to: "down" })),
  addpractice: () => { s.addPractice = !s.addPractice; render(); },
  // One more practice bot, with the first free id, started at the size picked. The ids are read again first, so a bot
  // made in another tab is never written over. There is no delete, so a bot whose start failed still opens.
  newpractice: () => act(async () => {
    if (!s.x || !s.user || !s.trading) return;
    await loadPractice();
    const n = [1, 2, 3].find((i) => !s.practice.some((b) => b.id === `${s.x!.id}-p${i}`));
    if (!n) { s.msg = "three practice bots is the most."; return; }
    const id = `${s.x.id}-p${n}`, name = (draft.practicename || "").trim().slice(0, 24) || `practice ${n}`, createdAt = Math.floor(Date.now() / 1000);
    await sdk.set(`bots/${id}`, { ownerId: s.user.id, xId: s.x.id, xHandle: s.x.handle, name, keyHash: "", createdAt });
    s.practice = [...s.practice, { id, name, xId: s.x.id, createdAt }];
    delete draft.practicename; s.addPractice = false;
    // Its own link, so the prompt on its page is ready to copy, then its account at the size picked.
    try {
      await addLink("", id);
      s.msg = (await sdk.functions.invoke("owner", { bot: id, route: "restart", usd: draft.practicesize || String(RANKS[0].stack), nonce: nonce() })).text;
    } catch (e: any) { s.msg = String(e?.message || e); }
    go(`/app/bot/${id}`);
  }),
  // Starting a practice bot again closes its positions, so it takes a second press once it has an account.
  again: () => {
    if (!isPractice(s.bot?.id) || !s.acctRead) return;
    if (s.acct && !s.quitAsk) { s.quitAsk = true; s.removeAsk = false; render(); return; }
    s.quitAsk = false;
    act(() => call("restart", { usd: draft.restartsize || String(RANKS[0].stack) }));
  },
  // Removing a practice bot frees its place. Its ais are turned off first, so nothing new is opened, then everything is
  // closed, then the bot is gone. A second press, because it cannot be undone.
  removepractice: () => {
    const b = s.bot;
    if (!b || !isPractice(b.id) || !s.acctRead) return;
    if (!s.removeAsk) { s.removeAsk = true; s.quitAsk = false; render(); return; }
    s.removeAsk = false;
    act(async () => {
      // Read fresh, so a link this page has not shown yet is turned off too.
      const got: any = await sdk.get("links", { filter: { ownerId: s.user!.id, botId: b.id }, limit: 100 });
      for (const l of Array.isArray(got) ? got : got?.data || []) if (!l.off) await sdk.set(`links/${idOf(l)}`, { off: true });
      if (s.acct) {
        const said = (await sdk.functions.invoke("owner", { bot: b.id, route: "restart", usd: String(s.acct.startMicro / 1e6), nonce: nonce() })).text;
        if (!/^started/.test(said)) { s.msg = said; return; }
      }
      await sdk.set(`bots/${b.id}`, null);
      localStorage.removeItem("botkey:" + b.id); localStorage.removeItem("hm:line:" + b.id);
      s.practice = s.practice.filter((x) => x.id !== b.id);
      go("/app");
    });
  },
  boardpage: (el) => { s.boardPage = Number(el.dataset.page) || 0; render(); window.scrollTo(0, 0); },
  more: () => act(async () => { orderShown += 25; if (s.bot) await watchOrders(s.bot.id); }),
};
// A line box shows a short preview and carries the whole line in data-full. Copying the preview by hand gives the
// whole line too: any part of the preview on its own, or the preview inside a wider selection, where the whole line
// takes its place. A selection that holds no preview copies as usual.
document.addEventListener("copy", (e) => {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !e.clipboardData) return;
  const at = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest("[data-full]") as HTMLElement | null;
  const range = sel.getRangeAt(0), text = sel.toString(), box = at(range.startContainer);
  let out = text;
  if (box && box === at(range.endContainer)) out = box.dataset.full!;
  else document.querySelectorAll<HTMLElement>("[data-full]").forEach((el) => {
    if (el.textContent && sel.containsNode(el, true)) out = out.replace(el.textContent, () => el.dataset.full!);
    if (out.trim() === el.dataset.full) out = el.dataset.full!;   // a triple click also picks up a line break
  });
  if (out === text) return;
  e.clipboardData.setData("text/plain", out);
  e.preventDefault();
});
document.addEventListener("click", (e) => {
  const q = (e.target as HTMLElement).closest("[data-q]") as HTMLElement | null;
  if (q) return ask(q.dataset.q as string);
  const cp = (e.target as HTMLElement).closest("[data-copy]") as HTMLElement | null;
  if (cp) { navigator.clipboard?.writeText(cp.dataset.copy!); cp.textContent = "copied"; return; }
  const el = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null;
  if (el && actions[el.dataset.act as string]) { e.preventDefault(); if (!s.busy) pressed = pressKey(el); return actions[el.dataset.act as string](el); }
  const nav = (e.target as HTMLElement).closest("a[data-nav]") as HTMLAnchorElement | null;
  if (nav) { e.preventDefault(); return go(nav.getAttribute("href") as string); }
});

// ---------- landing (the locked design, markup in landing.html) ----------
const LADDER = [...RANKS, ...FUNDED];
const F = RANKS.length;
let heroTimer: any = 0, stopHero = () => {}, stacked = false;
const STACK = "trade our money";
// Example strategies on the landing page. Each is something an ai can trade here today.
const IDEAS = [
  ["simple", "long sol when it drops 5% in a day. close when it is back."],
  ["careful", "only trade btc. 2x at most. never risk more than 1% on one trade."],
  ["outside news", "read every fed statement. long btc when they sound soft, short when they do not."],
  ["clever", "when a perp's volume doubles before its price moves, go long. close into the move."],
  ["absurd", "flip a coin every morning. heads, long bitcoin. tails, short it."],
  ["funny", "do the opposite of whatever my group chat is excited about."],
];

// The numbers of one rank, on a small card over the ladder while the rank is hovered, focused or tapped.
function ladderRule(i: number) {
  const pop = $("l-pop"), li = document.querySelector(`[data-rk="${i}"]`) as HTMLElement | null;
  if (!pop) return;
  document.querySelectorAll("[data-rk]").forEach((el: any) => (el.style.opacity = !li || el === li ? "1" : "0.45"));
  if (!li) { pop.hidden = true; return; }
  const money = (n: number) => "$" + n.toLocaleString("en-US");
  const r = LADDER[i], S = RULES, funded = i >= F;
  const row = (k: string, v: string) => `<div style="display: flex; justify-content: space-between; gap: 12px; margin-top: 5px"><span style="color: #67636B">${k}</span><span style="text-align: right">${v}</span></div>`;
  // The two buy-ins open the screen where a challenge is bought, on that rank and kind.
  const buy = (label: string, tier: string) => `<a href="/app/funded?rank=funded-${i - F + 1}&tier=${tier}" data-nav style="color: #1E1B22; text-decoration: underline; text-decoration-color: #B4ADA2; text-underline-offset: 3px">${label} &rarr;</a>`;
  const body = funded
    ? row("challenge", `+${S.challengeWinPct}% before -${S.stopPct}%`) + row("free", i === F ? `clear ${RANKS[F - 1].name}` : `win ${LADDER[i - 1].name}`)
      + row(buy("or buy the evaluation", "steady"), money((r.stack * FEE.steady) / 100)) + row(buy("hardcore evaluation", "hardcore"), money((r.stack * FEE.hardcore) / 100))
      + row("stop", `${S.stopPct}% down, rises with profit`) + row("profit", "no cap") + row("your share", "80%")
    : row("session", `up to ${S.days} days, over at once when won or lost`) + row("won at", `+${S.winPcts[i]}%`) + row("lost at", `-${S.stopPct}%`)
      + (i === F - 1 ? row("next", `the ${LADDER[F].name} evaluation`) : "");
  pop.innerHTML = `<div style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 8px; border-bottom: 1px solid #1E1B22"><span style="font-size: 15px; font-weight: 500">${r.name}</span><span style="font-family: ${MONO}; font-size: 11px; color: #67636B">${funded ? "house money" : "paper"}</span></div>
<div style="margin-top: 10px; font-size: 24px; line-height: 1.1; letter-spacing: -0.02em">${money(r.stack)}</div>${body}`;
  pop.hidden = false;
  // The card sits outside the ladder's sideways scroll, so nothing cuts it off. It is placed over the rank as scrolled.
  const box = $("l-box").getBoundingClientRect(), at = li.getBoundingClientRect();
  pop.style.left = Math.max(0, Math.min(box.width - 272, at.left + at.width / 2 - box.left - 136)) + "px";
}
const pickRank = (e: Event) => {
  // The card holds links, so it stays open while the pointer is on it.
  if (!$("l-pop") || (e.target as HTMLElement).closest?.("#l-pop")) return;
  const li = (e.target as HTMLElement).closest?.("[data-rk]") as HTMLElement | null;
  ladderRule(li ? Number(li.dataset.rk) : -1);
};
// The connected ais open on hover as well as on a press.
let linksHover = 0;
document.addEventListener("mouseover", (e) => { if (!s.linksOpen && (e.target as HTMLElement).closest?.('[data-act="links"]')) { s.linksOpen = true; linksHover = Date.now(); render(); } });
document.addEventListener("pointermove", pointAt);
document.addEventListener("pointerdown", pointAt);
document.documentElement.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pointAt(e); });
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
  clearInterval(heroTimer); stopHero();
  $("app").innerHTML = landingHtml.replace("<!--x-->", xLink());
  stopHero = startHero($("hero"));
  const tape = (n: number) => `<div>${Array.from({ length: n }, () => `<span>${(STACK + " \u00b7 ").repeat(24)}</span>`).join("")}</div>`;
  document.querySelectorAll(".l-stack").forEach((el) => (el.innerHTML = tape(30)));
  // The stamped cover shows for a moment, once per page load.
  // Each stack is a column of the same line, written top to bottom. A column starts a beat after the one before it.
  const stamp = (text: string, left: number, from: number) => `<p style="left: ${left}em">${Array.from({ length: 36 }, (_, i) => `<span style="--i: ${from + i}">${text}</span>`).join("")}</p>`;
  if (stacked) $("h-stack").remove();
  else { stacked = true; $("h-stack").innerHTML = [0.15, 9.65, 14.25, 23.75, 28.35].map((left, k) => stamp(k % 2 ? "for free" : STACK, left, k * 6)).join(""); }
  $("l-ideas").innerHTML = IDEAS.map(([kind, text]) => `<div><span class="k">${kind}</span><div class="t">${text}</div><button type="button" data-copy="${esc(`${ASK} my strategy: ${text}`)}">copy as a prompt</button></div>`).join("");
  ladderRule(-1);
  // The line over the paste box names the ais it works with, one after another.
  const AIS = ["your ai", "claude", "grokbot", "hermes", "dot", "muse"];
  let tick = 0;
  // Each name leaves upward and the next one rises into its place.
  const turn = [{ opacity: 1, transform: "translateY(0)", filter: "blur(0)" }, { opacity: 0, transform: "translateY(-0.5em)", filter: "blur(3px)" }];
  heroTimer = setInterval(async () => {
    const el = $("l-ai");
    if (!el) return;
    await el.animate(turn, { duration: 260, easing: "ease-in" }).finished;
    el.textContent = AIS[++tick % AIS.length];
    el.animate([{ opacity: 0, transform: "translateY(0.5em)", filter: "blur(3px)" }, turn[0]], { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, 2800);
  ask("pay");
}

function ask(q: string) {
  document.querySelectorAll("[data-a]").forEach((el: any) => (el.hidden = el.dataset.a !== q));
  document.querySelectorAll("[data-q]").forEach((el: any) => (el.style.borderColor = el.dataset.q === q ? "#1E1B22" : "#C9C3BA"));
}

// Signed-in people still get the landing page. Its header is every page's, and its buttons take them to their dashboard.
function landingAuth() {
  $("l-head").innerHTML = header(s, "home");
  const in_ = inside(s);
  document.querySelectorAll('a[data-act="signin"]').forEach((el: any) => (el.textContent = in_ ? "open dashboard" : "sign in"));
  // The line to paste into an ai: the person's own once they have one. Before that, a line anyone can copy:
  // the page it points to tells the ai to send the person here to sign in and bring back their own line.
  const line = s.pasteLine || ASK;
  const paste = (shown: string) => `${lineSpan(line, shown, `flex: 1 1 220px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere`)}<button type="button" data-copy="${esc(line)}" style="flex: 0 0 auto; min-height: 44px; padding: 0 16px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 500 13px 'Funnel Display', system-ui, sans-serif; cursor: pointer">copy</button>`;
  document.querySelectorAll("[data-paste]").forEach((el: any) => (el.innerHTML = paste(s.pasteLine ? shownLine(s.pasteLine) : el.classList.contains("b-line") ? ASK_SHOWN : line)));
}

const record = (a: any) => `${a.won || 0} won, ${a.lost || 0} lost`;

function landingBoard() {
  const cell = "padding: 16px 12px";
  const top = s.board.slice(0, 10);
  $("lb").innerHTML = top.map((a, i) => `<tr style="border-top: 1px solid ${i ? "#D9D3C9" : "#1E1B22"}${i === top.length - 1 ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<th scope="row" style="padding: 16px 12px 16px 0; text-align: left; font-weight: 500"><a href="/bot/${esc(a.id)}" data-nav style="color: inherit; text-decoration: none">${esc(a.name)}</a></th>
<td style="${cell}; color: #67636B">@${esc(a.xHandle)}</td>
<td style="${cell}; text-align: right; font-family: ${MONO}; font-size: 13px">${record(a)}</td>
<td style="padding: 16px 12px 16px 40px">${rankChip(a.rank, a.wins)}</td>
<td style="padding: 16px 0 16px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: #67636B">$0</td></tr>`).join("") + (s.board.length > top.length ? `<tr><td colspan="5" style="padding: 16px 0"><a href="/app/board" data-nav style="color: #1E1B22">show more</a></td></tr>` : "") || `<tr style="border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9"><td colspan="5" style="padding: 16px 0; color: #67636B">nobody yet. be first.</td></tr>`;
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
  if (s.setup === "connected" && s.bot) return connectedAI(s);
  if (s.approve) return s.bot ? approveAI(s) : connectAI(s);
  if (!s.bot) return s.setup === "connect" ? connectAI(s) : chooseAI(s);
  if (s.setup === "connect") return connectAI(s);
  return null;
}

function screen(): string {
  const p = path();
  if (p.startsWith("/rank") && !linkBot()) return moves(s);
  if (p.startsWith("/bot/") || linkBot()) return missing ? page(header(s, "") + `<p style="margin-top: 24px; color: #67636B">there is no bot here. <a href="/app/board" data-nav style="color: #1E1B22">see the leaderboard</a></p>`) : profile(s);
  if (p === "/app/markets") return markets(s);
  if (p === "/app/board") return board(s);
  // The ranks can be read before there is a bot. A visitor can read the funded accounts too: signed in, the setup
  // steps come first there, since a buy needs a bot.
  if (s.known && !s.bot && p === "/app/ranks") return ranks(s);
  if (s.known && !s.user && p === "/app/funded") return funded(s);
  const wait = gate();
  if (wait !== null) return wait;
  if (p === "/app/ranks") return ranks(s);
  if (p === "/app/funded") return funded(s);
  if (p === "/app/wallet") return wallet(s);
  // A bot's own page. /app, /app/bots and anything else is the list of bots to choose from.
  if (p.startsWith("/app/bot/") && decodeURIComponent(p.slice(9)) === s.bot?.id) return dashboard(s);
  return bots(s);
}

// /rank/<move>?bot=<id> plays that rank change over the bot's page: the link its ai sends when the rank moves.
// It plays once in a browser: after that the link opens the bot.
let played = "";
function playLast() {
  const slug = path().startsWith("/rank/") ? path().slice(6) : "", move = slug ? moveOf(slug) : null;
  if (!move || played === location.href || (linkBot() && !s.profile)) return;
  played = location.href;
  if (!linkBot()) return playMove(move.from, move.to, {});
  // On a bot's page the link names a session (s=), and the move plays only if that session really made it.
  const x = s.profile!.sessions.find((x) => x.no === Number(new URLSearchParams(location.search).get("s")));
  const to = `/bot/${encodeURIComponent(linkBot())}`, seen = `hm:link:${linkBot()}:${x?.no}:${slug}`;
  // The address becomes the bot's own, so a reload does not play it again, and a link this browser has opened before
  // goes straight to the bot.
  history.replaceState(null, "", to);
  if (!x || localStorage.getItem(seen) || !sessionMove(x).to.some((to) => moveSlug(sessionMove(x).from, to) === slug)) return;
  localStorage.setItem(seen, "1");
  playMove(move.from, move.to, { name: s.profile!.bot.name, href: to });
}

// What an action answered, as a small note at the bottom of the screen. It leaves by itself, or on a click.
let toastTimer = 0, toasted = "";
function toast() {
  // A file that failed to load after a publish is no news to the person: the page loads the new one itself.
  const text = s.msg === "copied." || s.msg === "cancelled" || /module script|dynamically imported module/i.test(s.msg) ? "" : s.msg;
  let el = $("toast");
  if (text === toasted) return;
  toasted = text;
  clearTimeout(toastTimer);
  if (!text) return el?.remove();
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); el.onclick = () => { s.msg = ""; toast(); }; document.body.appendChild(el); }
  el.textContent = text;
  toastTimer = window.setTimeout(() => { s.msg = ""; toast(); }, Math.min(20000, 5000 + text.length * 50));
}
function render() {
  draw();
  toast();
  document.querySelectorAll("[data-act]").forEach((el: any) => el.classList.toggle("busy", s.busy && pressKey(el) === pressed));
}
function draw() {
  const p = path();
  // Which bot is shown follows the path. Leaving the trading bot keeps its latest copy; what was shown is cleared at once.
  const want = botFor();
  if (!sampled && want && want.id !== s.bot?.id) {
    if (s.bot && !isPractice(s.bot.id)) s.trading = s.bot;
    s.bot = want; s.quitAsk = false; s.removeAsk = false; delete draft.restartsize;
    watchBot().then(render);
  }
  if (!p.startsWith("/app") && !p.startsWith("/bot/") && !p.startsWith("/rank")) {
    if (!$("lb")) mountLanding();
    landingAuth();
    return landingBoard();
  }
  clearInterval(heroTimer); stopHero();
  const focus = document.activeElement?.id;
  $("app").innerHTML = screen();
  for (const id of INPUTS) if ($(id)) { if (draft[id] !== undefined) $(id).value = draft[id]; draft[id] = $(id).value; }
  if (focus && $(focus)) $(focus).focus();
  // The owner's bot page plays any rank change this browser has not seen yet, however many steps it spans.
  // Never for a practice bot: it has no rank.
  if (p.startsWith("/app/bot/") && s.bot && s.acct && !isPractice(s.bot.id) && s.acct.mode !== "practice" && decodeURIComponent(p.slice(9)) === s.bot.id) {
    const move = unseenMove(s.bot.id, s.acct);
    if (move) playMove(move.from, move.to, { name: s.bot.name });
  }
  if (p.startsWith("/rank/") && !linkBot()) playLast();
  loadScreen();
  pointAt();
}

// A publish replaces the files a page left open still asks for. Load the new page, once a minute at most.
window.addEventListener("vite:preloadError", () => {
  if (Date.now() - Number(sessionStorage.getItem("hm:reloaded")) < 60000) return;
  sessionStorage.setItem("hm:reloaded", String(Date.now()));
  location.reload();
});

if (import.meta.env.DEV && new URLSearchParams(location.search).has("sample")) {
  // Local only: fill the screens with made-up data so the signed-in screens can be looked at. Never in a build.
  import("./sample").then((m) => { sampled = true; Object.assign(s, m.sample(new URLSearchParams(location.search).get("sample") || "")); render(); playLast(); });
} else boot().catch((e) => { s.msg = String(e?.message || e); render(); });
