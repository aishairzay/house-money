import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;
import "./style.css";
import landingHtml from "./landing.html?raw";

import type { State, Position } from "./types";
import { RANKS, FUNDED, RULES, GRAD, MONO, esc, rankAt, page, header, mark, houseLine } from "./ui";
import { signedOut, connectX, chooseAI, connectAI, approveAI, connectedAI } from "./screens/setup";
import { dashboard } from "./screens/dashboard";
import { bots } from "./screens/bots";
import { profile } from "./screens/profile";
import { board } from "./screens/board";
import { lastMove, unseenMove, playMove } from "./rankfx";
import { markets } from "./screens/markets";
import { ranks } from "./screens/ranks";
import { funded, FEE } from "./screens/funded";

const APP_ID = "66083f57734a8e03028f0c5b";
const CHAIN = "solana_mainnet";
const API = `https://functions.bounded.sh/apps/${APP_ID}/api`;

const s: State = {
  known: false, user: null, x: null, xError: "", bot: null, setup: "", approve: "", approveName: "", links: [], linksOpen: false, hasKey: false, pasteLine: "",
  acct: null, positions: [], orders: [], sessions: [], board: [], markets: null, house: null, own: null, mine: null, pendingSeat: "", profile: null, msg: "", busy: false,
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
const INPUTS = ["botname", "signer", "postlink"];

const path = () => location.pathname.replace(/\/+$/, "") || "/";
// An ai that set itself up sends its person to /app/connect?key=<hash of its key>. It is kept for 30 minutes, so
// signing in and connecting x on the way do not lose it, and an old link opened once does not come back days later.
const asked = new URLSearchParams(location.search).get("key") || "";
const aiName = (v: any) => String(v || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);
if (path() === "/app/connect" && /^[0-9a-f]{64}$/.test(asked)) localStorage.setItem("hm:approve", `${asked}:${Date.now()}:${aiName(new URLSearchParams(location.search).get("name"))}`);
const [pending, since, calls] = (localStorage.getItem("hm:approve") || "").split(":");
if (Date.now() - Number(since || 0) < 30 * 60000) { s.approve = pending; s.approveName = aiName(calls); } else localStorage.removeItem("hm:approve");
function go(to: string) {
  if (s.bot && (s.setup === "connect" || s.setup === "connected")) s.setup = "";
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
// A name no other connected ai of this bot has.
function freeName(name: string) {
  const taken = new Set(s.links.filter((l) => !l.off).map((l) => l.name));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name.slice(0, 17)}-${i}`)) return `${name.slice(0, 17)}-${i}`;
}
// One more link for the bot, made here: this browser keeps its key and shows the prompt. The ai names itself.
async function addLink(name: string) {
  const k = randomKey();
  await sdk.set(`links/${await sha256(k)}`, { botId: s.bot!.id, ownerId: s.user!.id, name, off: false, createdAt: Math.floor(Date.now() / 1000) });
  localStorage.setItem("botkey:" + s.bot!.id, k);
}
function setKey() {
  s.hasKey = !!key() && !s.bot?.signer;
  s.pasteLine = s.bot?.signer ? `read ${API}/b/${s.bot.id} and trade my account. sign every request with your key.` : s.hasKey ? `read ${API}/k/${key()} and trade my account` : "";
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
  sdk.subscribe("accounts", { limit: 200, onData: (list: any[]) => {
    s.board = (list || []).filter((a) => a.mode === "ranked" && a.fills > 0).sort((a, b) => b.rank - a.rank || b.seasonPnlMicro - a.seasonPnlMicro).slice(0, 50).map((a) => ({ ...a, id: idOf(a) }));
    render();
  }, onError: () => {} });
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
      s.bot = { id: s.x.id, name: bot.name, xId: s.x.id, createdAt: bot.createdAt, signer: bot.signer || "", keyHash: bot.keyHash || "" };
      // The owner's wallet is the only one a seat for this bot can be taken with, and the one profit is paid to.
      if (s.user.address && bot.wallet !== s.user.address) await sdk.set(`bots/${s.x.id}`, { wallet: s.user.address });
      await watchBot();
    }
  } catch (e: any) { s.msg = String(e?.message || e); }
}

// Recent activity shows the newest orders, 15 at first and 25 more with each "show more". One more than shown is asked
// for, which is how the page knows there are older ones.
let orderShown = 15;
let stopOrders: (() => any) | null = null;
async function watchOrders(id: string) {
  const old = stopOrders;
  stopOrders = await sdk.subscribe(`accounts/${id}/orders`, { sort: { ts: -1 }, limit: orderShown + 1, onError: () => {}, onData: (v: any) => {
    const all = [...(v || [])].sort((a, b) => b.ts - a.ts || Number(b.by === "start") - Number(a.by === "start"));
    s.moreOrders = all.length > orderShown; s.orders = all.slice(0, orderShown); render();
  } });
  if (old) { try { await old(); } catch { /* already closed */ } }
}

// Follow the person's own bot: its account, open positions, orders and sessions.
async function watchBot() {
  for (const stop of stops.splice(0)) { try { await stop(); } catch { /* already closed */ } }
  if (stopOrders) { try { await stopOrders(); } catch { /* already closed */ } stopOrders = null; }
  orderShown = 15;
  s.acct = null; s.positions = []; s.orders = []; s.moreOrders = false; s.sessions = []; s.links = [];
  setKey();
  if (!s.bot) return;
  const id = s.bot.id;
  await refresh(); // the first call through the link also makes the account
  const on = (p: string, fn: (v: any) => void, opts: any = {}) => sdk.subscribe(p, { ...opts, onData: (v: any) => { fn(v); render(); }, onError: () => {} });
  stops.push(await on(`accounts/${id}`, (v) => {
    if (v) s.acct = { ...s.acct, ...v };
    if (v && (v.stage === "challenge" || v.passed) && !houseAsked) loadHouse().then(render); // a pass may wait for the house
  }));
  stops.push(await on(`accounts/${id}/positions`, (v) => (s.positions = withIds(v))));
  stops.push(await on("links", (v) => (s.links = (v || []).map((l: any) => ({ hash: idOf(l), name: aiName(l.name), off: !!l.off, createdAt: l.createdAt || 0 })).sort((a: any, b: any) => a.createdAt - b.createdAt)), { filter: { ownerId: s.user!.id, botId: id } }));
  await watchOrders(id);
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
document.addEventListener("visibilitychange", async () => { if (!document.hidden && path().startsWith("/app/bot/") && s.acct) { await refresh(); render(); } });
setInterval(() => {
  s.now = Math.floor(Date.now() / 1000);
  if (!document.hidden && path().startsWith("/app/bot/") && s.acct && document.activeElement?.tagName !== "SELECT") render();
}, 60000);

// What the house holds. A failed read leaves it unknown, and then nothing is said about it.
async function loadHouse() {
  houseAsked = true;
  try { const r = await (await fetch(`${API}/house`)).json(); s.house = r.house?.address ? { ...r.house, out: r.out } : null; } catch { /* unknown */ }
}

async function loadMine() {
  if (s.user?.address) s.mine = await (await fetch(`${API}/wallet/${s.user.address}`)).json();
}

async function loadScreen() {
  const p = path();
  const want = p === "/app/markets" ? "markets" : p === "/app/funded" ? "funded" : p.startsWith("/bot/") ? p : "";
  if (sampled || !want || want === loaded) return;
  loaded = want;
  try {
    if (want === "markets") s.markets = await (await fetch(`${API}/markets`)).json();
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
const call = async (route: string, args: Record<string, string>) => {
  if (!s.bot) return;
  s.msg = (await sdk.functions.invoke("owner", { bot: s.bot.id, route, ...args, nonce: nonce() })).text;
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
    if (!s.bot || !s.user?.address) { s.msg = "sign in again so your wallet can pay."; return; }
    const id = "s" + nonce();
    // The wallet pays the fee into the house account. The app's rules fix the price and where the money goes.
    await sdk.set(`seats/${id}`, { botId: s.bot.id, owner: s.user.address, stack: Number(el.dataset.stack) * 1e6, tier: el.dataset.tier, fee: Number(el.dataset.fee) * 1e6, at: Math.floor(Date.now() / 1000) }, { onchain: true });
    localStorage.setItem("seat:" + s.bot.id, id);
    await useSeat(id);
  }),
  useseat: () => act(() => useSeat(s.acct?.seat || s.pendingSeat)),
  runs: () => act(async () => {
    if (!s.bot || !s.user?.address) { s.msg = "sign in again so your wallet can pay."; return; }
    // A payment that went through but was not counted yet is counted first, so a press never pays twice for it.
    const kept = "runs:" + s.bot.id;
    let id = localStorage.getItem(kept);
    if (!id) {
      id = "r" + nonce();
      // The wallet pays into the house account. The app's rules fix the price at $1 and where the money goes.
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
    if (!s.bot) return;
    if (!(draft.postlink || "").trim()) { s.msg = "paste the link to your post first."; return; }
    const r = await (await fetch(`${API}/post/${s.bot.id}?format=json&url=${encodeURIComponent((draft.postlink || "").trim())}`)).json();
    s.msg = r.text || "";
    if (r.ok) { draft.postlink = ""; await refresh(); loaded = ""; }
  }),
  fund: () => act(async () => { await call("fund", {}); loaded = ""; }),
  claim: () => act(async () => { await call("claim", {}); loaded = ""; }),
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
    s.bot = { id: s.x.id, name, xId: s.x.id, createdAt };
    // An ai that asked to connect gets its link when the person presses connect. Otherwise the bot starts with one.
    if (!s.approve) await addLink("");
    s.setup = "connect";
    await watchBot();
  }),
  // The bot holds its own key from now on. Its links stop working at once, and are turned off so none comes back.
  setsigner: () => act(async () => {
    if (!s.bot) return;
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
    if (!s.bot || !s.user || !/^[0-9a-f]{64}$/.test(s.approve)) return;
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
    if (!s.bot) return;
    await addLink("");
    if (s.bot.signer) await sdk.set(`bots/${s.bot.id}`, { signer: "" });
    s.bot = { ...s.bot, signer: "" };
    setKey();
    await refresh();
  }),
  // A press right after the hover that opened it (a tap does both) leaves it open.
  links: () => { if (Date.now() - linksHover < 600) return; s.linksOpen = !s.linksOpen; render(); },
  linkoff: (el) => act(async () => {
    if (!s.bot) return;
    const hash = el.dataset.hash || "", gone = hash === "first" ? s.bot.keyHash : hash;
    // The one link from before a bot could have several lives on the bot itself. It becomes a link like the others,
    // turned off, so it can be turned on again.
    if (hash === "first" && s.bot.keyHash && s.user) {
      await sdk.set(`links/${s.bot.keyHash}`, { botId: s.bot.id, ownerId: s.user.id, name: "", off: true, createdAt: s.bot.createdAt || 0 });
      await sdk.set(`bots/${s.bot.id}`, { keyHash: "" });
      s.bot = { ...s.bot, keyHash: "" };
    } else await sdk.set(`links/${hash}`, { off: true });
    // The prompt for a link that is off would be a dead line: this browser forgets its key.
    if (key() && gone === (await sha256(key()))) { localStorage.removeItem("botkey:" + s.bot.id); setKey(); }
  }),
  // Back on. If another ai took its name meanwhile, it gets a free one.
  linkon: (el) => act(async () => { const l = s.links.find((x) => x.hash === el.dataset.hash); if (l) await sdk.set(`links/${l.hash}`, { off: false, ...(l.name ? { name: freeName(l.name) } : {}) }); }),
  copy: () => { navigator.clipboard?.writeText(s.pasteLine); s.msg = "copied."; render(); },
  // Quitting ends the account for good, so it takes a second press.
  quit: () => { if (!s.quitAsk) { s.quitAsk = true; render(); return; } s.quitAsk = false; act(async () => { await call("quit", {}); loaded = ""; }); },
  stepdown: () => act(() => call("rank", { to: "down" })),
  more: () => act(async () => { orderShown += 25; if (s.bot) await watchOrders(s.bot.id); }),
};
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
const SHORT = LADDER.map((r) => r.short), N = LADDER.length, F = RANKS.length;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const hOf = (k: number) => 0.15 + k * 0.073;
let heroTimer: any = 0;

function heroFrame(t: number) {
  const i = Math.min(t, N - 1), real = i >= F, r = LADDER[i];
  $("h-kind").textContent = real ? "funded · house money" : "ranked · paper trading";
  $("h-name").textContent = r.name;
  $("h-size").textContent = "$" + r.stack.toLocaleString();
  $("h-note").innerHTML = real ? "house money, ours.<br>you keep 80% of the profits." : "paper trading. nothing to lose.<br>rank up to earn house money.";
  [...$("h-steps").children].forEach((box: any, k: number) => { box.firstChild.style.height = k <= i ? "100%" : "0%"; });
  [...$("h-labels").children].forEach((el: any, k: number) => { el.style.color = k === i ? "#1E1B22" : k < i ? "#67636B" : "#A8A29A"; el.style.fontWeight = k === i ? "500" : "400"; el.classList.toggle("on", k === i); });
  $("h-mark").style.left = `calc(22px + (100% - 38px) * ${(i + 0.5) / N} - 3px)`;
  $("h-mark").style.bottom = `calc(42px + (100% - 64px) * ${hOf(i)} + 8px)`;
  $("h-gate").style.borderLeftColor = real ? "#1E1B22" : "#B4ADA2";
  $("h-gate-label").style.opacity = real ? "1" : "0";
}

// The numbers of one rank, on a small card over the ladder while the rank is hovered, focused or tapped.
function ladderRule(i: number) {
  const pop = $("l-pop"), li = document.querySelector(`[data-rk="${i}"]`) as HTMLElement | null;
  if (!pop) return;
  document.querySelectorAll("[data-rk]").forEach((el: any) => (el.style.opacity = !li || el === li ? "1" : "0.45"));
  if (!li) { pop.hidden = true; return; }
  const money = (n: number) => "$" + n.toLocaleString("en-US");
  const r = LADDER[i], S = RULES, funded = i >= F;
  const row = (k: string, v: string) => `<div style="display: flex; justify-content: space-between; gap: 12px; margin-top: 5px"><span style="color: #67636B">${k}</span><span style="text-align: right">${v}</span></div>`;
  const part = (t: string) => `<div style="margin-top: 16px; padding-bottom: 4px; border-bottom: 1px solid #D9D3C9; font-family: ${MONO}; font-size: 10px; color: #67636B">${t}</div>`;
  const tier = (name: string, fee: number, what: string) => `<div style="margin-top: 8px"><div style="display: flex; justify-content: space-between; gap: 12px"><span style="font-weight: 500">${name}</span><span>${money((r.stack * fee) / 100)}</span></div><div style="color: #67636B">${what}</div></div>`;
  const body = funded
    ? `<div style="margin-top: 4px">first comes the challenge, on paper: make ${S.challengeWinPct}% before ${S.stopPct}% down. pass it to trade house money.</div>`
      + part("free") + `<div style="margin-top: 8px">${i === F ? `clear ${RANKS[F - 1].name}` : `make ${S.challengeWinPct}% on ${LADDER[i - 1].name}`}, and the challenge is yours.</div>`
      + part("or buy the challenge") + `<div style="margin-top: 8px">one try, on paper. it is not house money until you pass.</div>`
      + tier("steady", FEE.steady, `the top 100 coins and the perps, leverage up to ${RULES.steadyX}x. no memes.`)
      + tier("hardcore", FEE.hardcore, `steady, plus the top 50 solana memes on coingecko, each up to 10% of the account. leverage up to ${RULES.hardcoreX}x.`)
      + part("once funded") + row("stop", `closes at ${S.stopPct}% down`) + row("your share", "80% of the profit")
    : row("session", `up to ${S.days} days`) + row("won at", `+${S.winPct}%`) + row("lost at", `-${S.stopPct}%`) + row("a win", "one step up")
      + row("a loss", "one step down") + row("steps", `${S.wins} to a rank`) + row("coins", "steady: top 100") + (i === F - 1 ? row("next", `the ${LADDER[F].name} challenge`) : "");
  pop.innerHTML = `<div style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 8px; border-bottom: 1px solid #1E1B22"><span style="font-size: 15px; font-weight: 500">${r.name}</span><span style="font-family: ${MONO}; font-size: 11px; color: #67636B">${funded ? "house money" : "paper"}</span></div>
<div style="margin-top: 10px; font-size: 24px; line-height: 1.1; letter-spacing: -0.02em">${money(r.stack)}</div>${body}`;
  pop.hidden = false;
  const wrap = $("l-lad"), x = li.offsetLeft + li.offsetWidth / 2 - 136;
  pop.style.left = Math.max(0, Math.min(wrap.offsetWidth - 272, x)) + "px";
}
const pickRank = (e: Event) => {
  if (!$("l-pop")) return;
  const li = (e.target as HTMLElement).closest?.("[data-rk]") as HTMLElement | null;
  ladderRule(li ? Number(li.dataset.rk) : -1);
};
// The connected ais open on hover as well as on a press.
let linksHover = 0;
document.addEventListener("mouseover", (e) => { if (!s.linksOpen && (e.target as HTMLElement).closest?.('[data-act="links"]')) { s.linksOpen = true; linksHover = Date.now(); render(); } });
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
  $("app").innerHTML = landingHtml.replace("<!--mark-->", mark());
  $("h-steps").innerHTML = SHORT.map((_, k) => `<div style="position: relative; flex: 1 1 0; min-width: 0; height: ${hOf(k) * 100}%; box-sizing: border-box; border: 1px ${k >= F ? "solid rgba(30, 27, 34, 0.28)" : "dashed #B4ADA2"}; overflow: hidden"><div style="position: absolute; left: 0; right: 0; bottom: 0; height: 0%; background: ${k >= F ? GRAD : RANKS[k].color}; transition: height 0.7s ${EASE}"></div></div>`).join("");
  $("h-labels").innerHTML = SHORT.map((x, k) => `<span${k < F ? ` class="free"` : ""} style="flex: 1 1 0; min-width: 0; text-align: center; white-space: nowrap; transition: color 0.4s">${x}</span>`).join("");
  $("h-mark").style.cssText = `position: absolute; transform: translateX(-50%); padding: 3px 7px; background: #1E1B22; color: #F3F0EA; white-space: nowrap; font-family: ${MONO}; font-size: 10px; transition: left 0.7s ${EASE}, bottom 0.7s cubic-bezier(0.34, 1.56, 0.64, 1)`;
  $("h-gate").style.cssText = `position: absolute; top: 22px; bottom: 16px; left: calc(22px + (100% - 38px) * ${F / N} - 3.5px); border-left: 1px dashed #B4ADA2; transition: border-color 0.5s`;
  $("h-gate-label").style.cssText = `position: absolute; top: 0; left: 8px; font-family: ${MONO}; font-size: 10px; transition: opacity 0.5s; opacity: 0`;
  ladderRule(-1);
  let t = 0;
  heroFrame(0);
  heroTimer = setInterval(() => { t = (t + 1) % (N + 3); heroFrame(t); }, 1400);
  ask("pay");
  // The house's balance as the last statement on house money: its first sentence bold, the rest quiet.
  const showHouse = () => {
    const el = $("l-house");
    if (!s.house || !el) return;
    const [held, ...rest] = houseLine(s.house.usdcMicro).split(". ");
    el.innerHTML = `<span style="font-weight: 500">${held}.</span> <span style="color: #67636B">${rest.join(". ")}</span>`;
    el.hidden = false;
  };
  if (houseAsked || sampled) showHouse(); else loadHouse().then(showHouse);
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
  if (s.setup === "connected" && s.bot) return connectedAI(s);
  if (s.approve) return s.bot ? approveAI(s) : connectAI(s);
  if (!s.bot) return s.setup === "connect" ? connectAI(s) : chooseAI(s);
  if (s.setup === "connect") return connectAI(s);
  return null;
}

function screen(): string {
  const p = path();
  if (p.startsWith("/bot/")) return missing ? page(header(s, "") + `<p style="margin-top: 24px; color: #67636B">there is no bot here. <a href="/app/board" data-nav style="color: #1E1B22">see the leaderboard</a></p>`) : profile(s);
  if (p === "/app/markets") return markets(s);
  if (p === "/app/board") return board(s);
  const wait = gate();
  if (wait !== null) return wait;
  if (p === "/app/ranks") return ranks(s);
  if (p === "/app/funded") return funded(s);
  // A bot's own page. /app, /app/bots and anything else is the list of bots to choose from.
  if (p.startsWith("/app/bot/") && decodeURIComponent(p.slice(9)) === s.bot?.id) return dashboard(s);
  return bots(s);
}

// /bot/<id>/rank plays the bot's latest rank change: the link its ai sends when the rank moves.
function playLast() {
  const m = /^\/bot\/([^/]+)\/rank$/.exec(path());
  const move = m && s.profile ? lastMove(s.profile) : null;
  if (move) playMove(move.from, move.to, { name: s.profile!.bot.name, href: `/bot/${m![1]}` });
}

// What an action answered, as a small note at the bottom of the screen. It leaves by itself, or on a click.
let toastTimer = 0, toasted = "";
function toast() {
  const text = s.msg === "copied." || s.msg === "cancelled" ? "" : s.msg;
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
  // The owner's bot page plays any rank change this browser has not seen yet, however many steps it spans.
  if (p.startsWith("/app/bot/") && s.bot && s.acct && decodeURIComponent(p.slice(9)) === s.bot.id) {
    const move = unseenMove(s.bot.id, s.acct);
    if (move) playMove(move.from, move.to, { name: s.bot.name });
  }
  loadScreen();
}

if (import.meta.env.DEV && new URLSearchParams(location.search).has("sample")) {
  // Local only: fill the screens with made-up data so the signed-in screens can be looked at. Never in a build.
  import("./sample").then((m) => { sampled = true; Object.assign(s, m.sample(new URLSearchParams(location.search).get("sample") || "")); render(); playLast(); });
} else boot().catch((e) => { s.msg = String(e?.message || e); render(); });
