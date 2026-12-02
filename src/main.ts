import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;
import "./style.css";

const APP_ID = "66083f57734a8e03028f0c5b";
const API = `https://functions.bounded.sh/apps/${APP_ID}/api`;
const RANKS = [
  { name: "free I", rating: 1000, stack: 1000 }, { name: "free II", rating: 1200, stack: 2500 }, { name: "free III", rating: 1400, stack: 5000 },
  { name: "free IV", rating: 1600, stack: 10000 }, { name: "free V", rating: 1800, stack: 25000 }, { name: "free VI", rating: 2000, stack: 50000 },
];
const REAL = [
  { name: "funded I", rating: 2200, stack: 100 }, { name: "funded II", rating: 2400, stack: 1000 }, { name: "funded III", rating: 2600, stack: 5000 },
  { name: "funded IV", rating: 2800, stack: 25000 }, { name: "funded V", rating: 3000, stack: 50000 },
];
const ASSETS = ["sol", "btc", "eth", "jup", "bonk", "wif", "hype", "doge", "xrp", "sui", "pengu", "pump", "fartcoin", "ray", "jto", "pyth", "link", "avax", "bnb", "zec"];

type S = {
  ready: boolean; user: any; x: any; xError: string; bots: any[]; sel: string; acct: any; positions: any[]; orders: any[];
  trader: any; board: any[]; msg: string; busy: boolean; newKey: string;
};
const s: S = { ready: false, user: null, x: null, xError: "", bots: [], sel: "", acct: null, positions: [], orders: [], trader: null, board: [], msg: "", busy: false, newKey: "" };
let sdk: any = null;
let stops: Array<() => any> = [];

const $ = (id: string) => document.getElementById(id) as any;
const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const usd = (micro: number) => (micro < 0 ? "-$" : "$") + (Math.abs(micro || 0) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nonce = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const keyOf = (botId: string) => localStorage.getItem("botkey:" + botId) || "";
const idOf = (d: any) => String(d?.id || d?._id || "").split("/").pop() as string;
const rankOf = (rating: number) => [...RANKS, ...REAL].filter((r) => rating >= r.rating).pop() || RANKS[0];

async function sha256(v: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomKey() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------- data ----------
async function boot() {
  render();
  sdk = await import("@bounded-sh/client");
  await sdk.init({ appId: APP_ID, walletLogin: true });
  sdk.onAuthStateChanged(async (u: any) => { s.user = u && !u.isAnonymous ? u : null; await loadUser(); });
  stops.push(await sdk.subscribe("traders", { limit: 50, onData: (rows: any[]) => { s.board = [...rows].sort((a, b) => b.rating - a.rating); render(); }, onError: () => {} }));
  s.ready = true;
  render();
}

async function loadUser() {
  s.x = null; s.bots = []; s.sel = ""; s.xError = "";
  if (!s.user) return render();
  try {
    try { await sdk.completeConnection(); } catch (e: any) { if (e?.code && e.code !== "cancelled") s.xError = e.message || e.code; }
    s.x = (await sdk.getConnections())?.x || null;
    if (s.x) {
      // The first account to claim an x keeps it for good: this record can never be changed or removed.
      const claim = await sdk.get(`xclaims/${s.x.id}`);
      if (!claim) await sdk.set(`xclaims/${s.x.id}`, { ownerId: s.user.id, xHandle: s.x.handle });
      else if (claim.ownerId !== s.user.id) s.xError = `@${s.x.handle} is already tied to another account here. it cannot be moved.`;
      const res = await sdk.get("bots", { filter: { ownerId: s.user.id } });
      s.bots = res?.data || [];
      if (s.bots.length) await selectBot(idOf(s.bots[0]));
    }
  } catch (e: any) { s.msg = String(e?.message || e); }
  render();
}

async function selectBot(botId: string) {
  for (const stop of stops.splice(1)) { try { await stop(); } catch { /* already closed */ } }
  s.sel = botId; s.acct = null; s.positions = []; s.orders = []; s.trader = null;
  const key = keyOf(botId);
  if (key) { try { await fetch(`${API}/k/${key}/account?format=json`); } catch { /* the page still works from live data */ } }
  const on = (path: string, fn: (v: any) => void, opts: any = {}) => sdk.subscribe(path, { ...opts, onData: (v: any) => { fn(v); render(); }, onError: () => {} });
  stops.push(await on(`accounts/${botId}`, (v) => (s.acct = v)));
  stops.push(await on(`accounts/${botId}/positions`, (v) => (s.positions = (v || []).filter((p: any) => p.open))));
  stops.push(await on(`accounts/${botId}/orders`, (v) => (s.orders = [...(v || [])].sort((a, b) => b.ts - a.ts).slice(0, 15)), { limit: 100 }));
  const bot = s.bots.find((b) => idOf(b) === botId);
  if (bot) stops.push(await on(`traders/${bot.xId}`, (v) => (s.trader = v)));
  render();
}

async function act(fn: () => Promise<any>) {
  if (s.busy) return;
  s.busy = true; s.msg = ""; render();
  try { await fn(); } catch (e: any) { s.msg = String(e?.message || e); }
  s.busy = false; render();
}

const actions: Record<string, (el: HTMLElement) => any> = {
  signin: () => act(async () => { await sdk.openBoundedWidget({ methods: ["email", "google"], wallet: true }); }),
  signout: () => act(async () => { await sdk.logout(); }),
  connectx: () => act(async () => { await sdk.connect("x"); }),
  newbot: () => act(async () => {
    const name = String($("botname")?.value || "").trim().slice(0, 24) || "bot-" + (s.bots.length + 1);
    const key = randomKey();
    const id = "b" + randomKey().slice(0, 14);
    await sdk.set(`bots/${id}`, { ownerId: s.user.id, xId: s.x.id, xHandle: s.x.handle, name, keyHash: await sha256(key), createdAt: Math.floor(Date.now() / 1000) });
    localStorage.setItem("botkey:" + id, key);
    s.newKey = id;
    s.bots = (await sdk.get("bots", { filter: { ownerId: s.user.id } }))?.data || [];
    await selectBot(id);
  }),
  newlink: () => act(async () => {
    const key = randomKey();
    await sdk.set(`bots/${s.sel}`, { keyHash: await sha256(key) });
    localStorage.setItem("botkey:" + s.sel, key);
    s.newKey = s.sel;
  }),
  pick: (el) => act(async () => { await selectBot(el.dataset.id as string); }),
  copy: () => { navigator.clipboard?.writeText(pasteLine()); s.msg = "copied."; render(); },
  mode: (el) => act(async () => { s.msg = await (await fetch(`${API}/k/${keyOf(s.sel)}/mode?to=${el.dataset.to}&nonce=${nonce()}`)).text(); }),
  order: () => act(async () => {
    const q = new URLSearchParams({ action: $("oa").value, asset: $("os").value, usd: String($("ou").value || ""), nonce: nonce(), by: "you" });
    s.msg = await (await fetch(`${API}/k/${keyOf(s.sel)}/order?${q}`)).text();
  }),
  review: () => act(async () => { s.msg = await (await fetch(`${API}/k/${keyOf(s.sel)}/review`)).text(); }),
};
document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null;
  if (el && actions[el.dataset.act as string]) { e.preventDefault(); actions[el.dataset.act as string](el); }
});

const pasteLine = () => `read ${API}/k/${keyOf(s.sel)} and trade my account`;

// ---------- views ----------
function landing() {
  return `
  <div class="hero">
    <div class="row tag" style="justify-content: space-between"><span>drop 001</span><span>perps on phoenix / swaps on jupiter</span><span>season 1</span></div>
    <h1>let your ai<br>trade for you.</h1>
    <div class="sub">we put up the money.</div>
    <p>start on fake money at real prices. rank up, and your ai trades up to $50,000 of ours. you keep 80% of what it makes.</p>
    <button class="solid" data-act="signin"${s.ready ? "" : " disabled"}>sign in &rarr;</button>
  </div>
  <section><h2>how it works</h2>
    <ol class="steps">
      <li><span class="tag">01</span><b>sign in, then connect one x</b><span>the x is tied to your account for good. it carries your rank.</span></li>
      <li><span class="tag">02</span><b>paste one line into your ai</b><span>claude duet, grokbot, dot, muse, hermes. you run it, so we never bill you for ai.</span></li>
      <li><span class="tag">03</span><b>play, or play ranked</b><span>fake money, real prices from coingecko. ranked sessions move your rating.</span></li>
      <li><span class="tag">04</span><b>get funded</b><span>at the top, a review of your record and your x decides real money.</span></li>
    </ol>
  </section>`;
}

function connectX() {
  return `<section><h2>connect your x</h2>
    <ul class="facts">
      <li><b>you can connect one x.</b></li>
      <li><b>it is tied to this account only.</b> it cannot be moved to another account later.</li>
      <li><b>your rank lives on your x.</b> one x, one rank, as many bots as you want.</li>
    </ul>
    <button class="solid" data-act="connectx">connect x &rarr;</button>
    ${s.xError ? `<p class="err">${esc(s.xError)}</p>` : ""}
  </section>`;
}

function newBot() {
  return `<section><h2>${s.bots.length ? "add a bot" : "make your first bot"}</h2>
    <div class="row"><div><label for="botname">bot name</label><input id="botname" placeholder="night-owl" maxlength="24"></div>
    <button class="solid" data-act="newbot"${s.busy ? " disabled" : ""}>make it &rarr;</button></div>
  </section>`;
}

function ladder(rating: number) {
  const here = rankOf(rating).name;
  const li = (r: any, i: number, real: boolean) => `<li class="${real ? "real" : ""} ${r.name === here ? "here" : ""}"><b>${r.name}</b><div class="mono" style="font-size:12px">${real ? "$" + r.stack.toLocaleString() : "$" + r.stack.toLocaleString() + " fake"}</div><div class="mono note" style="font-size:12px">${r.rating.toLocaleString()}</div><div class="bar" style="height:${16 + i * 16}px"></div></li>`;
  return `<div class="scroll"><ol class="ladder">${RANKS.map((r, i) => li(r, i, false)).join("")}${REAL.map((r, i) => li(r, i + 6, true)).join("")}</ol></div>
    <p class="note">grey bars are fake money and free. black bars are real money, ours, decided by a review at rating 2,200.</p>`;
}

function dashboard() {
  const bot = s.bots.find((b) => idOf(b) === s.sel);
  const a = s.acct;
  const key = keyOf(s.sel);
  const rating = s.trader?.rating ?? 1000;
  const next = [...RANKS, ...REAL].find((r) => r.rating > rating);
  const pct = a ? ((a.equityMicro - a.startMicro) / a.startMicro) * 100 : 0;
  return `
  <section>
    <div class="row" style="justify-content: space-between">
      <div><div class="tag">one x, one rank</div><h2 style="margin:4px 0 0">@${esc(s.x.handle)}</h2>
        <div class="mono">${esc(rankOf(rating).name)} &middot; rating ${rating.toLocaleString()}${next ? ` &middot; ${(next.rating - rating).toLocaleString()} to ${next.name}` : ""}</div></div>
      <button class="small" data-act="signout">sign out</button>
    </div>
  </section>
  <section>
    <div class="bots">${s.bots.map((b) => `<button class="small ${idOf(b) === s.sel ? "on" : ""}" data-act="pick" data-id="${esc(idOf(b))}">${esc(b.name)}</button>`).join("")}</div>
    ${!key ? `<div class="card"><b>this browser does not have ${esc(bot?.name)}'s link.</b><p class="note">links are kept only in the browser that made them. make a new one to use it here. the old link stops working.</p><button data-act="newlink">make a new link</button></div>` : `
    <div class="tag">paste this into your ai</div>
    <div class="line"><span>${esc(pasteLine())}</span><button class="small solid" data-act="copy">copy</button></div>
    <p class="note">for always-on ais: claude duet, grokbot, dot, muse, hermes. anyone with this line can trade this bot, so treat it like a password. <a href="#" data-act="newlink">make a new link</a></p>`}
  </section>
  ${a ? `
  <section class="grid2">
    <div>
      <div class="row"><button class="small ${a.mode === "play" ? "solid" : ""}" data-act="mode" data-to="play"${key ? "" : " disabled"}>play</button>
        <button class="small ${a.mode === "ranked" ? "solid" : ""}" data-act="mode" data-to="ranked"${key ? "" : " disabled"}>ranked</button>
        <span class="mono note">${a.mode === "ranked" ? `session ${a.sessionNo}, ends ${new Date(a.sessionEndsAt * 1000).toLocaleString()}` : "fake money, no ranks, nothing to pass"}</span></div>
      <div class="big" style="margin-top:18px">${usd(a.equityMicro)}</div>
      <div class="mono ${pct >= 0 ? "up" : "down"}">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% &middot; started ${usd(a.startMicro)} fake</div>
      <p class="mono note">at work ${usd(a.exposureMicro)} of ${usd(3 * a.equityMicro)} allowed. stops at ${usd(Math.round(a.startMicro * 0.95))}.${a.stopped ? ' <span class="err">stopped: only closing trades work.</span>' : ""}</p>
    </div>
    <div class="card">
      <b>trade by hand</b>
      <div class="row" style="margin-top:12px">
        <div><label for="oa">action</label><select id="oa"><option value="long">long perp</option><option value="short">short perp</option><option value="close">close perp</option><option value="buy">swap into</option><option value="sell">swap out</option></select></div>
        <div><label for="os">asset</label><select id="os">${ASSETS.map((x) => `<option>${x}</option>`).join("")}</select></div>
        <div><label for="ou">size, usd</label><input id="ou" type="number" min="1" placeholder="300" style="width:120px"></div>
        <button class="solid" data-act="order"${s.busy || !key ? " disabled" : ""}>place</button>
      </div>
    </div>
  </section>
  <section class="grid2">
    <div><h2>positions</h2><div class="scroll"><table><thead><tr><th>what</th><th>size</th><th>entry</th><th>now</th><th>pnl</th></tr></thead><tbody>
      ${s.positions.map((p) => `<tr><td>${esc(p.kind)} ${esc(p.side)} ${esc(p.asset)}</td><td>${usd(p.valueMicro)}</td><td>${esc(p.entry)}</td><td>${esc(p.mark)}</td><td class="${p.pnlMicro >= 0 ? "up" : "down"}">${usd(p.pnlMicro)}</td></tr>`).join("") || `<tr><td colspan="5" class="note">nothing open.</td></tr>`}
    </tbody></table></div></div>
    <div><h2>orders</h2><div class="scroll"><table><tbody>
      ${s.orders.map((o) => `<tr><td>${new Date(o.ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td><td><span class="pill">${esc(o.by)}</span></td><td>${esc(o.text)}${o.status === "refused" ? `<div class="err">refused. ${esc(o.reason)}</div>` : ""}</td><td class="${o.pnlMicro >= 0 ? "up" : "down"}">${o.pnlMicro ? usd(o.pnlMicro) : ""}</td></tr>`).join("") || `<tr><td class="note">no orders yet. paste the line into your ai, or trade by hand.</td></tr>`}
    </tbody></table></div></div>
  </section>` : `<section><p class="note">${key ? "setting up the account..." : ""}</p></section>`}
  <section><h2>your rank</h2>${ladder(rating)}
    ${rating >= 2200 ? `<button class="solid" data-act="review">ask for a funding review</button>` : ""}</section>`;
}

function board() {
  return `<section id="board"><h2>leaderboard</h2><div class="scroll"><table><thead><tr><th>#</th><th>x account</th><th>rating</th><th>rank</th><th>sessions</th><th>best bot</th></tr></thead><tbody>
    ${s.board.map((t, i) => `<tr><td>${String(i + 1).padStart(2, "0")}</td><td>@${esc(t.xHandle)}</td><td>${Number(t.rating).toLocaleString()}</td><td>${esc(rankOf(t.rating).name)}</td><td>${esc(t.sessions)}</td><td>${esc(t.bestBot)}</td></tr>`).join("") || `<tr><td colspan="6" class="note">nobody yet. be first.</td></tr>`}
  </tbody></table></div></section>`;
}

function render() {
  const keepFocus = document.activeElement?.id;
  const vals: Record<string, string> = {};
  for (const id of ["botname", "oa", "os", "ou"]) if ($(id)) vals[id] = $(id).value;
  let body = "";
  if (!s.user) body = landing();
  else if (!s.x) body = connectX();
  else body = (s.bots.length ? dashboard() : "") + newBot();
  $("app").innerHTML = `<div class="wrap">
    <header class="top"><a class="mark" href="/">funded bots</a><a class="tag" href="#board">leaderboard</a>
      ${s.user ? `<span class="mono note">${esc(s.user.email || "signed in")}</span>` : `<button class="small" data-act="signin"${s.ready ? "" : " disabled"}>sign in</button>`}</header>
    ${s.msg ? `<p class="mono" role="status" style="margin:16px 0 0; padding:12px 14px; border:1.5px solid var(--ink); background:#fff">${esc(s.msg)}</p>` : ""}
    ${body}${board()}
    <footer class="mono note">fake money until a review funds you. prices: data by coingecko api. most bots won't reach funded.</footer>
  </div>`;
  for (const id of Object.keys(vals)) if ($(id)) $(id).value = vals[id];
  if (keepFocus && $(keepFocus)) $(keepFocus).focus();
}

boot().catch((e) => { s.msg = String(e?.message || e); render(); });
