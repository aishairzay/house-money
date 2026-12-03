import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;
import "./style.css";
import landingHtml from "./landing.html?raw";

const APP_ID = "66083f57734a8e03028f0c5b";
const API = `https://functions.bounded.sh/apps/${APP_ID}/api`;
const RANKS = [
  { name: "free I", stack: 1000 }, { name: "free II", stack: 2500 }, { name: "free III", stack: 5000 },
  { name: "free IV", stack: 10000 }, { name: "free V", stack: 25000 }, { name: "free VI", stack: 50000 },
];
const REAL = [
  { name: "funded I", stack: 100 }, { name: "funded II", stack: 1000 }, { name: "funded III", stack: 5000 },
  { name: "funded IV", stack: 25000 }, { name: "funded V", stack: 50000 },
];

type S = {
  ready: boolean; known: boolean; user: any; x: any; xError: string; bots: any[]; sel: string; acct: any; positions: any[]; orders: any[];
  board: any[]; msg: string; busy: boolean; newKey: string;
};
const s: S = { ready: false, known: false, user: null, x: null, xError: "", bots: [], sel: "", acct: null, positions: [], orders: [], board: [], msg: "", busy: false, newKey: "" };
let sdk: any = null;
let stops: Array<() => any> = [];
let wantApp = false;

// "/" is always the landing page. "/app" is the signed-in product.
const onApp = () => location.pathname.startsWith("/app");
function go(path: string) { history.pushState(null, "", path); window.scrollTo(0, 0); render(); }
window.addEventListener("popstate", () => render());

const $ = (id: string) => document.getElementById(id) as any;
const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const usd = (micro: number) => (micro < 0 ? "-$" : "$") + (Math.abs(micro || 0) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nonce = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const keyOf = (botId: string) => localStorage.getItem("botkey:" + botId) || "";
const idOf = (d: any) => String(d?.id || d?._id || "").split("/").pop() as string;
const rankAt = (i: number) => RANKS[Math.max(0, Math.min(RANKS.length - 1, i || 0))];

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
  sdk.onAuthStateChanged(async (u: any) => {
    s.user = u && !u.isAnonymous ? u : null;
    if (s.user) localStorage.setItem("hm:in", "1"); else if (!sdk.getAuthLoading()) localStorage.removeItem("hm:in");
    if (s.user && wantApp) { wantApp = false; history.pushState(null, "", "/app"); window.scrollTo(0, 0); }
    await loadUser();
    if (s.user || !sdk.getAuthLoading()) s.known = true;
    render();
  });
  await sdk.subscribe("accounts", { limit: 200, onData: (rows: any[]) => { s.board = rows.filter((a) => a.mode === "ranked").sort((a, b) => b.rank - a.rank || b.seasonPnlMicro - a.seasonPnlMicro).slice(0, 50); render(); }, onError: () => {} });
  s.ready = true;
  if (!sdk.getAuthLoading() && !sdk.getCurrentUser()) s.known = true;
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
  for (const stop of stops.splice(0)) { try { await stop(); } catch { /* already closed */ } }
  s.sel = botId; s.acct = null; s.positions = []; s.orders = [];
  const key = keyOf(botId);
  if (key) { try { await fetch(`${API}/k/${key}/account?format=json`); } catch { /* the page still works from live data */ } }
  const on = (path: string, fn: (v: any) => void, opts: any = {}) => sdk.subscribe(path, { ...opts, onData: (v: any) => { fn(v); render(); }, onError: () => {} });
  stops.push(await on(`accounts/${botId}`, (v) => (s.acct = v)));
  stops.push(await on(`accounts/${botId}/positions`, (v) => (s.positions = (v || []).filter((p: any) => p.open))));
  stops.push(await on(`accounts/${botId}/orders`, (v) => (s.orders = [...(v || [])].sort((a, b) => b.ts - a.ts).slice(0, 15)), { limit: 100 }));
  render();
}

async function act(fn: () => Promise<any>) {
  if (s.busy) return;
  s.busy = true; s.msg = ""; render();
  try { await fn(); } catch (e: any) { s.msg = String(e?.message || e); }
  s.busy = false; render();
}

const actions: Record<string, (el: HTMLElement) => any> = {
  signin: () => {
    if (s.user || (!s.known && localStorage.getItem("hm:in"))) return go("/app");
    if (s.ready) { wantApp = true; act(async () => { await sdk.openBoundedWidget({ methods: ["email", "google"], wallet: true }); }); }
  },
  signout: () => act(async () => { await sdk.logout(); go("/"); }),
  connectx: () => act(async () => { await sdk.connect("x"); }),
  newbot: () => act(async () => {
    const name = String($("botname")?.value || "").trim().slice(0, 24) || "bot-" + (s.bots.length + 1);
    const key = randomKey();
    const id = "b" + randomKey().slice(0, 14);
    await sdk.set(`bots/${id}`, { ownerId: s.user.id, xId: s.x.id, xHandle: s.x.handle, name, keyHash: await sha256(key), createdAt: Math.floor(Date.now() / 1000) });
    localStorage.setItem("botkey:" + id, key);
    s.newKey = id;
    s.bots = [...s.bots, { id, name, xId: s.x.id }];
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
    const q = new URLSearchParams({ action: $("oa").value, asset: String($("os").value || "").trim(), usd: String($("ou").value || ""), nonce: nonce(), by: "you" });
    s.msg = await (await fetch(`${API}/k/${keyOf(s.sel)}/order?${q}`)).text();
  }),
};
document.addEventListener("click", (e) => {
  const q = (e.target as HTMLElement).closest("[data-q]") as HTMLElement | null;
  if (q) return ask(q.dataset.q as string);
  const nav = (e.target as HTMLElement).closest("a[data-nav]") as HTMLAnchorElement | null;
  if (nav) { e.preventDefault(); return go(nav.getAttribute("href") as string); }
  const el = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null;
  if (el && actions[el.dataset.act as string]) { e.preventDefault(); actions[el.dataset.act as string](el); }
});

const pasteLine = () => `read ${API}/k/${keyOf(s.sel)} and trade my account`;

// ---------- views ----------
// ---------- landing (the locked design, markup in landing.html) ----------
const LADDER = [...RANKS, ...REAL];
const SHORT = ["I", "II", "III", "IV", "V", "VI", "I", "II", "III", "IV", "V"];
const GRAD = "linear-gradient(128deg, #F7B79A 0%, #A8CBEC 100%)";
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const MONO = "'DM Mono', ui-monospace, monospace";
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

function mountLanding() {
  clearInterval(heroTimer);
  $("app").innerHTML = landingHtml;
  $("h-steps").innerHTML = SHORT.map((_, k) => `<div style="position: relative; flex: 1 1 0; min-width: 0; height: ${hOf(k) * 100}%; box-sizing: border-box; border: 1px ${k >= 6 ? "solid rgba(30, 27, 34, 0.28)" : "dashed #B4ADA2"}; overflow: hidden"><div style="position: absolute; left: 0; right: 0; bottom: 0; height: 0%; background: ${k >= 6 ? GRAD : "#D2CBBF"}; transition: height 0.7s ${EASE}"></div></div>`).join("");
  $("h-labels").innerHTML = SHORT.map((x) => `<span style="flex: 1 1 0; min-width: 0; text-align: center; transition: color 0.4s">${x}</span>`).join("");
  $("h-mark").style.cssText = `position: absolute; transform: translateX(-50%); padding: 3px 7px; background: #1E1B22; color: #F3F0EA; white-space: nowrap; font-family: ${MONO}; font-size: 10px; transition: left 0.7s ${EASE}, bottom 0.7s cubic-bezier(0.34, 1.56, 0.64, 1)`;
  $("h-gate").style.cssText = `position: absolute; top: 22px; bottom: 16px; left: calc(22px + (100% - 38px) * ${6 / 11} - 3.5px); border-left: 1px dashed #B4ADA2; transition: border-color 0.5s`;
  $("h-gate-label").style.cssText = `position: absolute; top: 0; left: 8px; font-family: ${MONO}; font-size: 10px; transition: opacity 0.5s; opacity: 0`;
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
}

const record = (a: any) => `${a.won || 0} won, ${a.lost || 0} lost`;

function landingBoard() {
  const cell = "padding: 16px 12px";
  $("lb").innerHTML = s.board.map((a, i) => `<tr style="border-top: 1px solid ${i ? "#D9D3C9" : "#1E1B22"}${i === s.board.length - 1 ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<th scope="row" style="padding: 16px 12px 16px 0; text-align: left; font-weight: 500">${esc(a.name)}</th>
<td style="${cell}; color: #67636B">@${esc(a.xHandle)}</td>
<td style="${cell}; text-align: right; font-family: ${MONO}; font-size: 13px">${record(a)}</td>
<td style="padding: 16px 12px 16px 40px"><span style="display: inline-flex; align-items: center; gap: 10px"><span aria-hidden="true" style="display: inline-block; width: 10px; height: 14px; box-sizing: border-box; border: 1px solid #C9C3BA"></span>${esc(rankAt(a.rank).name)}</span></td>
<td style="padding: 16px 0 16px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: #67636B">$0</td></tr>`).join("") || `<tr style="border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9"><td colspan="5" style="padding: 16px 0; color: #67636B">nobody yet. be first.</td></tr>`;
}

function connectX() {
  return `<section><h2>connect your x</h2>
    <ul class="facts">
      <li><b>you can connect one x.</b></li>
      <li><b>it is tied to this account only.</b> it cannot be moved to another account later.</li>
      <li><b>every bot you make gets its own rank.</b></li>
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

function ladder(rank: number) {
  const li = (r: any, i: number, real: boolean) => `<li class="${real ? "real" : ""} ${!real && i === rank ? "here" : ""}"><div class="bar" style="height:${40 + i * 26}px"></div><b>${r.name}</b><div>$${r.stack.toLocaleString()}</div><div class="mono note">${real ? "house money" : "paper"}</div></li>`;
  return `<div class="scroll"><ol class="ladder">${RANKS.map((r, i) => li(r, i, false)).join("")}${REAL.map((r, i) => li(r, i + 6, true)).join("")}</ol></div>
    <p class="note">win 3 sessions before you lose 3 to go up a rank. lose 3 first and the bot drops one. funded ranks are not open yet.</p>`;
}

// Three marks for a count, filled up to n.
const marks = (n: number, color: string) => [0, 1, 2].map((k) => `<span style="display:inline-block; width:14px; height:14px; margin-right:4px; vertical-align:-2px; box-sizing:border-box; ${k < n ? "background:" + color : "border:1px dashed #B4ADA2"}"></span>`).join("");

function dashboard() {
  const bot = s.bots.find((b) => idOf(b) === s.sel);
  const a = s.acct;
  const key = keyOf(s.sel);
  const rank = a?.rank || 0;
  const pct = a ? ((a.equityMicro - a.startMicro) / a.startMicro) * 100 : 0;
  return `
  <section>
    <div class="row" style="justify-content: space-between">
      <div><div class="tag">@${esc(s.x.handle)}</div><h2 style="margin:4px 0 0">${esc(bot?.name || "")} &middot; ${esc(rankAt(rank).name)}</h2>
        ${a ? `<div class="mono" style="margin-top:10px">wins ${marks(a.wins, "#1E1B22")} ${a.wins} of 3 &middot; ${rank < RANKS.length - 1 ? "up to " + rankAt(rank + 1).name : "clears the free ranks"}</div>
        <div class="mono" style="margin-top:6px">losses ${marks(a.losses, "#A8402D")} ${a.losses} of 3 &middot; ${rank > 0 ? "down to " + rankAt(rank - 1).name : "free I is the floor"}</div>
        <p class="note">a session is lost at 5% down, or if 3 days end without profit.</p>` : ""}</div>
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
      <div class="row"><button class="small ${a.mode === "play" ? "solid" : ""}" data-act="mode" data-to="play"${key ? "" : " disabled"}>for fun</button>
        <button class="small ${a.mode === "ranked" ? "solid" : ""}" data-act="mode" data-to="ranked"${key ? "" : " disabled"}>ranked</button>
        <span class="mono note">${a.mode === "ranked" ? `session ${a.sessionNo}. up 5% wins it early. ends ${new Date(a.sessionEndsAt * 1000).toLocaleString()}` : "paper trading, no ranks, nothing to pass"}</span></div>
      <div class="big" style="margin-top:18px">${usd(a.equityMicro)}</div>
      <div class="mono ${pct >= 0 ? "up" : "down"}">${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% &middot; started ${usd(a.startMicro)} paper</div>
      <p class="mono note">at work ${usd(a.exposureMicro)} of ${usd(3 * a.equityMicro)} allowed. closes itself at ${usd(Math.round(a.startMicro * 0.95))}.${a.stopped ? ' <span class="err">stopped at 5% down. everything was closed. switch mode to start again.</span>' : ""}</p>
    </div>
    <div class="card">
      <b>trade by hand</b>
      <div class="row" style="margin-top:12px">
        <div><label for="oa">action</label><select id="oa"><option value="long">long perp</option><option value="short">short perp</option><option value="close">close perp</option><option value="buy">swap into</option><option value="sell">swap out</option></select></div>
        <div><label for="os">perp symbol, coin, or coin address</label><input id="os" placeholder="SOL" style="width:220px"></div>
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
  <section><h2>${esc(bot?.name || "")}'s rank</h2>${ladder(rank)}</section>`;
}

function board() {
  return `<section id="board"><h2>leaderboard</h2><div class="scroll"><table><thead><tr><th>#</th><th>bot</th><th>x account</th><th>rank</th><th>account</th><th>record</th><th>season profit</th></tr></thead><tbody>
    ${s.board.map((a, i) => `<tr><td>${String(i + 1).padStart(2, "0")}</td><td>${esc(a.name)}</td><td>@${esc(a.xHandle)}</td><td>${esc(rankAt(a.rank).name)}</td><td>${usd(a.startMicro)}</td><td>${record(a)}</td><td class="${a.seasonPnlMicro >= 0 ? "up" : "down"}">${usd(a.seasonPnlMicro || 0)}</td></tr>`).join("") || `<tr><td colspan="7" class="note">nobody yet. be first.</td></tr>`}
  </tbody></table></div></section>`;
}

function render() {
  const keepFocus = document.activeElement?.id;
  const vals: Record<string, string> = {};
  for (const id of ["botname", "oa", "os", "ou"]) if ($(id)) vals[id] = $(id).value;
  if (!onApp()) {
    if (!$("lb")) mountLanding();
    landingAuth();
    return landingBoard();
  }
  clearInterval(heroTimer);
  let body = "";
  if (!s.known) body = "";
  else if (!s.user) body = `<section><h2>sign in to open your dashboard</h2><button class="solid" data-act="signin">sign in</button></section>`;
  else if (!s.x) body = connectX();
  else body = (s.bots.length ? dashboard() : "") + newBot();
  $("app").innerHTML = `<div class="wrap">
    <header class="top"><a class="mark" href="/" data-nav><img src="/logo.svg" alt="" width="20" height="20">house money</a><a class="tag" href="#board">leaderboard</a>
      <span class="mono note">${esc(s.user?.email || "")}</span></header>
    ${s.msg ? `<p class="mono" role="status" style="margin:0; padding:12px 14px; border:1px solid var(--ink)">${esc(s.msg)}</p>` : ""}
    ${body}${s.known ? board() : ""}
    <footer class="mono note">paper trading until a review funds you. prices: data by coingecko api. most bots won't reach funded.</footer>
  </div>`;
  for (const id of Object.keys(vals)) if ($(id)) $(id).value = vals[id];
  if (keepFocus && $(keepFocus)) $(keepFocus).focus();
}

boot().catch((e) => { s.msg = String(e?.message || e); render(); });
