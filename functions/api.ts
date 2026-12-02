// The bot API. One public HTTP function that an AI (or the dashboard) drives with a bot key.
// Every write goes through the app's rules: the size limit and the stop are in policy.json, not here.
import { ASSETS, RANKS, REVIEW_RATING, rankFor, cgId, now, rows, usd } from "./lib";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-bot-key",
};
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const text = (s: string, status = 200) => new Response(s, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FEE_BPS = 10; // 0.1% per fill, so churning is not free
const SESSION_SECONDS = 86400;

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- prices ----------
async function getPrices(ctx: any, ids: string[]): Promise<Record<string, number>> {
  const want = [...new Set(ids)];
  const hasKey = !!ctx.env?.COINGECKO_API_KEY;
  const ttl = hasKey ? 10 : 30;
  const read = async () => {
    const doc = await ctx.bounded.get("prices/latest");
    let map: Record<string, [number, number]> = {};
    try { map = doc?.json ? JSON.parse(doc.json) : {}; } catch { map = {}; }
    return map;
  };
  const fresh = (map: Record<string, [number, number]>) => want.every((id) => map[id] && now() - map[id][1] <= ttl);
  const pick = (map: Record<string, [number, number]>) => Object.fromEntries(want.filter((id) => map[id]).map((id) => [id, map[id][0]]));

  let map = await read();
  if (fresh(map)) return pick(map);
  const all = [...new Set([...Object.values(ASSETS), ...want])];

  if (hasKey) {
    const q = "/api/v3/simple/price?ids=" + encodeURIComponent(all.join(",")) + "&vs_currencies=usd&precision=full";
    let r = await fetch("https://pro-api.coingecko.com" + q, { headers: { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY } });
    if (!r.ok) r = await fetch("https://api.coingecko.com" + q, { headers: { "x-cg-demo-api-key": ctx.env.COINGECKO_API_KEY } });
    if (r.ok) {
      const body = await r.json();
      for (const id of Object.keys(body)) if (typeof body[id]?.usd === "number") map[id] = [body[id].usd, now()];
      await ctx.bounded.set("prices/latest", { json: JSON.stringify(map), ts: now(), source: "coingecko key" });
      return pick(map);
    }
  }
  // No key (or it failed): ask the background job to fetch through the pay-per-call route, then wait for the cache.
  await ctx.enqueue("prices", { ids: all.join(",") });
  for (let i = 0; i < 30; i++) {
    await sleep(700);
    map = await read();
    if (fresh(map)) return pick(map);
  }
  return pick(map); // possibly stale or missing: callers check
}

// ---------- accounts ----------
async function loadBot(ctx: any, key: string) {
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(key || "")) return null;
  const hash = await sha256(key);
  const found = rows(await ctx.bounded.get("bots", { filter: { keyHash: hash }, limit: 1 }));
  const bot = found[0];
  if (!bot || bot.keyHash !== hash) return null;
  const id = String(bot._id || bot.pathId || "").split("/").pop();
  return { ...bot, botId: id };
}

async function ensureTrader(ctx: any, bot: any) {
  const path = `traders/${bot.xId}`;
  let t = await ctx.bounded.get(path);
  if (!t) {
    t = { ownerId: bot.ownerId, xHandle: bot.xHandle || "", rating: 1000, rank: RANKS[0].name, sessions: 0, lastPnlBps: 0, bestBot: "", review: "", updatedAt: now() };
    await ctx.bounded.set(path, t);
  }
  return t;
}

async function ensureAccount(ctx: any, bot: any) {
  const path = `accounts/${bot.botId}`;
  let a = await ctx.bounded.get(path);
  if (!a) {
    const t = await ensureTrader(ctx, bot);
    const start = rankFor(t.rating).stack * 1e6;
    a = {
      ownerId: bot.ownerId, xId: bot.xId, xHandle: bot.xHandle || "", name: bot.name || "bot", mode: "play", seq: 0,
      startMicro: start, cashMicro: start, equityMicro: start, exposureMicro: 0, stopped: false,
      sessionNo: 0, sessionEndsAt: 0, fills: 0, refusals: 0, updatedAt: now(),
    };
    await ctx.bounded.set(path, a);
  }
  return a;
}

const openPositions = async (ctx: any, botId: string) => rows(await ctx.bounded.get(`accounts/${botId}/positions`)).filter((p) => p.open);
const posId = (p: any) => String(p._id || p.pathId || "").split("/").pop() as string;

// Mark every position to the given prices. Returns totals in micro-USD.
function mark(cashMicro: number, positions: any[], px: Record<string, number>) {
  let equity = cashMicro, exposure = 0;
  const marked = positions.map((p) => {
    const price = px[cgId(p.asset) as string] ?? p.mark;
    const value = Math.round(p.qty * price * 1e6);
    const pnl = Math.round(p.qty * (price - p.entry) * (p.side === "short" ? -1 : 1) * 1e6);
    equity += p.kind === "perp" ? pnl : value;
    exposure += Math.abs(value);
    return { ...p, mark: price, valueMicro: value, pnlMicro: pnl };
  });
  return { equity, exposure, marked };
}

// Start a fresh stack: used when the mode changes and when a ranked session ends.
async function resetAccount(ctx: any, bot: any, acct: any, positions: any[], mode: string, stackMicro: number) {
  const t = now();
  const writes: any[] = positions.map((p) => ({ path: `accounts/${bot.botId}/positions/${posId(p)}`, document: { ...clean(p), open: false, qty: 0, valueMicro: 0, pnlMicro: 0, updatedAt: t } }));
  const next = {
    ...clean(acct), mode, seq: acct.seq + 1, startMicro: stackMicro, cashMicro: stackMicro, equityMicro: stackMicro, exposureMicro: 0,
    stopped: false, sessionNo: acct.sessionNo + 1, sessionEndsAt: mode === "ranked" ? t + SESSION_SECONDS : 0, updatedAt: t,
  };
  writes.push({ path: `accounts/${bot.botId}`, document: next });
  await ctx.bounded.setMany(writes);
  return next;
}

// Strip the platform's own fields before writing a document back.
function clean(d: any) {
  const o: any = {};
  for (const k of Object.keys(d || {})) if (!k.startsWith("_") && !["pathId", "relativePath", "absolutePath", "botId", "id"].includes(k)) o[k] = d[k];
  return o;
}

// A ranked session that has run out: score it, move the rating, start the next one.
async function settleIfDue(ctx: any, bot: any, acct: any) {
  if (acct.mode !== "ranked" || !acct.sessionEndsAt || now() < acct.sessionEndsAt) return acct;
  const positions = await openPositions(ctx, bot.botId);
  const px = positions.length ? await getPrices(ctx, positions.map((p) => cgId(p.asset) as string)) : {};
  const { equity } = mark(acct.cashMicro, positions, px);
  const pnlMicro = equity - acct.startMicro;
  const pnlBps = Math.round((pnlMicro / acct.startMicro) * 10000);
  const delta = Math.max(-100, Math.min(100, Math.round(pnlBps / 10))); // +1% is +10 rating, capped at 100 a session
  const trader = await ensureTrader(ctx, bot);
  const after = Math.max(0, trader.rating + delta);
  await ctx.bounded.set(`traders/${bot.xId}/results/${bot.botId}-${acct.sessionNo}`, {
    botId: bot.botId, botName: acct.name, sessionNo: acct.sessionNo, pnlBps, pnlMicro, ratingBefore: trader.rating, ratingAfter: after, ts: now(),
  });
  await ctx.bounded.set(`traders/${bot.xId}`, {
    ...clean(trader), rating: after, rank: after >= REVIEW_RATING ? "review" : rankFor(after).name, sessions: trader.sessions + 1,
    lastPnlBps: pnlBps, bestBot: delta > 0 ? acct.name : trader.bestBot, review: after >= REVIEW_RATING && !trader.review ? "eligible" : trader.review, updatedAt: now(),
  });
  return resetAccount(ctx, bot, acct, positions, "ranked", rankFor(after).stack * 1e6);
}

// ---------- orders ----------
type Out = { ok: boolean; status: "filled" | "refused" | "duplicate" | "error"; text: string; account?: any };

async function placeOrder(ctx: any, bot: any, q: URLSearchParams, attempt = 0): Promise<Out> {
  const action = (q.get("action") || "").toLowerCase();
  const asset = (q.get("asset") || "").toLowerCase();
  const by = q.get("by") === "you" ? "you" : "ai";
  const nonce = q.get("nonce") || "";
  const usdIn = Number(q.get("usd") || 0);
  if (!["long", "short", "close", "buy", "sell"].includes(action)) return { ok: false, status: "error", text: "action must be long, short, close, buy or sell." };
  const id = cgId(asset);
  if (!id) return { ok: false, status: "error", text: `unknown asset "${asset}". use a ticker like sol, btc, eth, jup, or cg:<coingecko-id>.` };
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return { ok: false, status: "error", text: "add nonce=<a new random value> to every order. it stops a repeated request from trading twice." };
  if ((action === "long" || action === "short" || action === "buy") && !(usdIn > 0)) return { ok: false, status: "error", text: "add usd=<dollar size>." };

  if (attempt === 0) {
    try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); }
    catch { return { ok: true, status: "duplicate", text: "this nonce was already used, so nothing new happened." }; }
  }

  let acct = await settleIfDue(ctx, bot, await ensureAccount(ctx, bot));
  const positions = await openPositions(ctx, bot.botId);
  const px = await getPrices(ctx, [id, ...positions.map((p) => cgId(p.asset) as string)]);
  const price = px[id];
  if (!(price > 0)) return { ok: false, status: "error", text: `no price for ${asset} right now. try again in a few seconds.` };

  const t = now();
  const pid = (action === "buy" || action === "sell" ? "spot-" : "perp-") + asset.replace(/[^a-z0-9]/g, "-");
  const cur = positions.find((p) => posId(p) === pid);
  let cash = acct.cashMicro, pnlMicro = 0, sizeMicro = Math.round(usdIn * 1e6), next: any = null, say = "";
  const refuse = async (reason: string): Promise<Out> => {
    await ctx.bounded.set(`accounts/${bot.botId}/orders/${t}-${nonce}`, { ts: t, by, action, asset, usdMicro: sizeMicro, price, status: "refused", reason, pnlMicro: 0, text: `${action} ${asset} ${usd(sizeMicro)}` });
    return { ok: false, status: "refused", text: `refused. ${reason} nothing happened.`, account: acct };
  };

  if (action === "long" || action === "short") {
    if (cur && cur.side !== action) return refuse(`you have a ${cur.side} on ${asset}. close it first.`);
    const qty = sizeMicro / 1e6 / price;
    const total = (cur?.qty || 0) + qty;
    next = { asset, kind: "perp", side: action, qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true };
    say = `${action} ${asset} perp ${usd(sizeMicro)} at ${price}`;
  } else if (action === "close") {
    if (!cur) return refuse(`there is no open perp on ${asset}.`);
    const frac = usdIn > 0 ? Math.min(1, (usdIn / price) / cur.qty) : 1;
    const qty = cur.qty * frac;
    pnlMicro = Math.round(qty * (price - cur.entry) * (cur.side === "short" ? -1 : 1) * 1e6);
    sizeMicro = Math.round(qty * price * 1e6);
    cash += pnlMicro;
    next = { ...clean(cur), qty: cur.qty - qty, open: cur.qty - qty > 1e-12 };
    say = `closed ${asset} perp ${usd(sizeMicro)} at ${price}`;
  } else if (action === "buy") {
    const qty = sizeMicro / 1e6 / price;
    const total = (cur?.qty || 0) + qty;
    cash -= sizeMicro;
    next = { asset, kind: "spot", side: "long", qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true };
    say = `swapped ${usd(sizeMicro)} to ${asset} at ${price}`;
  } else {
    if (!cur) return refuse(`you hold no ${asset}.`);
    const frac = usdIn > 0 ? Math.min(1, (usdIn / price) / cur.qty) : 1;
    const qty = cur.qty * frac;
    sizeMicro = Math.round(qty * price * 1e6);
    pnlMicro = Math.round(qty * (price - cur.entry) * 1e6);
    cash += sizeMicro;
    next = { ...clean(cur), qty: cur.qty - qty, open: cur.qty - qty > 1e-12 };
    say = `swapped ${usd(sizeMicro)} of ${asset} to usd at ${price}`;
  }
  const fee = Math.round((sizeMicro * FEE_BPS) / 10000);
  cash -= fee;
  if (cash < 0) return refuse(`not enough cash. you have ${usd(acct.cashMicro)}.`);

  const after = [...positions.filter((p) => posId(p) !== pid).map(clean), ...(next.open ? [next] : [])];
  const m = mark(cash, after, px);
  const nextMarked = mark(0, [next], px).marked[0];
  const stopped = acct.stopped || m.equity * 100 <= acct.startMicro * 95;
  const account = { ...clean(acct), seq: acct.seq + 1, cashMicro: cash, equityMicro: m.equity, exposureMicro: m.exposure, stopped, fills: acct.fills + 1, updatedAt: t };

  try {
    await ctx.bounded.setMany([
      { path: `accounts/${bot.botId}`, document: account },
      { path: `accounts/${bot.botId}/positions/${pid}`, document: { ...nextMarked, open: next.open, updatedAt: t } },
      { path: `accounts/${bot.botId}/orders/${t}-${nonce}`, document: { ts: t, by, action, asset, usdMicro: sizeMicro, price, status: "filled", reason: "", pnlMicro, text: say } },
    ]);
  } catch (e: any) {
    // The app's rules said no. Work out which one, so the bot gets a reason it can act on.
    const fresh = await ctx.bounded.get(`accounts/${bot.botId}`);
    if (fresh && fresh.seq !== acct.seq && attempt < 2) return placeOrder(ctx, bot, q, attempt + 1); // another order landed first
    if (acct.stopped && m.exposure > acct.exposureMicro) return refuse("the account is stopped at 5% down, so only closing trades are allowed.");
    if (m.exposure > 3 * m.equity) return refuse(`that would put ${usd(m.exposure)} at work, over 3 times the account (${usd(3 * m.equity)}).`);
    return { ok: false, status: "error", text: "the write was rejected: " + String(e?.message || e).slice(0, 200) };
  }
  const tail = pnlMicro ? ` profit ${usd(pnlMicro)}.` : "";
  return { ok: true, status: "filled", text: `filled. ${say}.${tail} account ${usd(m.equity)}.${stopped && !acct.stopped ? " the account is now 5% down and stopped: only closing trades are allowed." : ""}`, account };
}

// ---------- views ----------
async function view(ctx: any, bot: any) {
  const acct = await settleIfDue(ctx, bot, await ensureAccount(ctx, bot));
  const positions = await openPositions(ctx, bot.botId);
  const px = positions.length ? await getPrices(ctx, positions.map((p) => cgId(p.asset) as string)) : {};
  const m = mark(acct.cashMicro, positions, px);
  const trader = await ensureTrader(ctx, bot);
  const orders = rows(await ctx.bounded.get(`accounts/${bot.botId}/orders`, { sort: { ts: -1 }, limit: 12 }));
  return { acct, positions: m.marked, equity: m.equity, exposure: m.exposure, trader, orders };
}

function accountText(v: any) {
  const a = v.acct;
  const left = a.mode === "ranked" ? Math.max(0, a.sessionEndsAt - now()) : 0;
  const lines = [
    `account: ${usd(v.equity)} (started ${usd(a.startMicro)}), cash ${usd(a.cashMicro)}, fake money`,
    `mode: ${a.mode}` + (a.mode === "ranked" ? `, session ${a.sessionNo}, ${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m left` : ""),
    `rank: ${v.trader.rank}, rating ${v.trader.rating} (belongs to @${a.xHandle})`,
    `limits: at most ${usd(3 * v.equity)} at work (3 times the account), now ${usd(v.exposure)}. stops at ${usd(Math.round(a.startMicro * 0.95))}.` + (a.stopped ? " STOPPED: only closing trades are allowed." : ""),
    "positions:" + (v.positions.length ? "" : " none"),
    ...v.positions.map((p: any) => `  ${p.kind} ${p.side} ${p.asset}: ${usd(p.valueMicro)} at ${p.mark} (entry ${p.entry}), pnl ${usd(p.pnlMicro)}`),
  ];
  return lines.join("\n");
}

function instructions(base: string, v: any) {
  return [
    `you are now connected to a trading account for @${v.acct.xHandle} (bot "${v.acct.name}").`,
    "it is fake money at real prices from coingecko. trade it the way your user tells you to.",
    "",
    accountText(v),
    "",
    "everything is a plain GET request to a url. replies are plain text.",
    `  see the account:   ${base}/account`,
    `  get prices:        ${base}/price?assets=sol,btc,eth`,
    `  open a perp:       ${base}/order?action=long&asset=sol&usd=300&nonce=RANDOM   (or action=short)`,
    `  close a perp:      ${base}/order?action=close&asset=sol&nonce=RANDOM`,
    `  swap into a coin:  ${base}/order?action=buy&asset=jup&usd=200&nonce=RANDOM`,
    `  swap back to usd:  ${base}/order?action=sell&asset=jup&nonce=RANDOM`,
    `  play ranked:       ${base}/mode?to=ranked&nonce=RANDOM   (24 hour session, moves the rating. to=play goes back)`,
    "",
    "rules you cannot break (the account refuses, it does not ask):",
    "  1. never more than 3 times the account at work.",
    "  2. at 5% down the account stops. only closing trades work after that.",
    "  3. every order needs a new nonce. a repeated nonce does nothing.",
    `assets: ${Object.keys(ASSETS).join(", ")}, or cg:<any coingecko id>. each fill costs 0.1%.`,
    "after each order, tell your user in one line what happened. if an order is refused, say why and do not retry it unchanged.",
    "ask your user how they want you to trade before the first order.",
  ].join("\n");
}

// ---------- router ----------
export default async function api(req: Request, ctx: any) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const wantsJson = url.searchParams.get("format") === "json";
  try {
    if (parts[0] === "board") {
      const traders = rows(await ctx.bounded.get("traders", { sort: { rating: -1 }, limit: 50 }));
      return json({ traders: traders.map((t) => ({ xHandle: t.xHandle, rating: t.rating, rank: t.rank, sessions: t.sessions, bestBot: t.bestBot })) });
    }
    if (parts[0] === "ranks") return json({ ranks: RANKS, reviewAt: REVIEW_RATING, assets: Object.keys(ASSETS) });
    if (parts[0] !== "k" && parts[0] !== "c") {
      return text("this is a trading api for ai bots. make a bot on the site, then give your ai the link it shows you.", 404);
    }
    const key = parts[1] || req.headers.get("x-bot-key") || "";
    const bot = await loadBot(ctx, key);
    if (!bot) return text("that link is not a bot. make one on the site and paste the line it gives you.", 401);
    const base = `https://functions.bounded.sh/apps/${ctx.appId}/api/k/${key}`;
    const route = parts[2] || "";

    if (route === "" || route === "account") {
      const v = await view(ctx, bot);
      if (wantsJson) return json({ account: { ...clean(v.acct), equityMicro: v.equity, exposureMicro: v.exposure }, positions: v.positions.map(clean), trader: clean(v.trader), orders: v.orders.map(clean) });
      return text(route === "" ? instructions(base, v) : accountText(v));
    }
    if (route === "price") {
      const assets = (url.searchParams.get("assets") || "sol,btc,eth").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 25);
      const ids = assets.map(cgId);
      const px = await getPrices(ctx, ids.filter(Boolean) as string[]);
      const out = Object.fromEntries(assets.map((a, i) => [a, ids[i] ? px[ids[i] as string] ?? null : null]));
      return wantsJson ? json({ prices: out, source: "coingecko" }) : text(assets.map((a) => `${a}: ${out[a] ?? "unknown"}`).join("\n") + "\n(data by coingecko)");
    }
    if (route === "order") {
      const q = new URLSearchParams(url.searchParams);
      if (req.method === "POST") { try { const b = JSON.parse(await req.text()); for (const k of Object.keys(b || {})) q.set(k, String(b[k])); } catch { /* query only */ } }
      const out = await placeOrder(ctx, bot, q);
      return wantsJson ? json(out, out.status === "error" ? 400 : 200) : text(out.text, out.status === "error" ? 400 : 200);
    }
    if (route === "mode") {
      const to = url.searchParams.get("to") === "ranked" ? "ranked" : "play";
      const nonce = url.searchParams.get("nonce") || "";
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const acct = await settleIfDue(ctx, bot, await ensureAccount(ctx, bot));
      if (acct.mode === to) return text(`already in ${to} mode.`);
      const trader = await ensureTrader(ctx, bot);
      const next = await resetAccount(ctx, bot, acct, await openPositions(ctx, bot.botId), to, rankFor(trader.rating).stack * 1e6);
      const msg = to === "ranked"
        ? `switched to ranked. session ${next.sessionNo}, ${usd(next.startMicro)} fake, 24 hours. your result moves @${acct.xHandle}'s rating.`
        : `switched to play. ${usd(next.startMicro)} fake, no ranks, nothing to pass.`;
      return wantsJson ? json({ ok: true, text: msg, account: next }) : text(msg);
    }
    if (route === "review") {
      const trader = await ensureTrader(ctx, bot);
      if (trader.rating < REVIEW_RATING) return text(`not yet. funding review opens at rating ${REVIEW_RATING}. @${trader.xHandle} is at ${trader.rating}.`);
      if (trader.review !== "requested") await ctx.bounded.set(`traders/${bot.xId}`, { ...clean(trader), review: "requested", updatedAt: now() });
      return text("review requested. a person and an ai will read your record and your x before any real money is put behind this bot.");
    }
    return text("unknown route. open " + base + " for the instructions.", 404);
  } catch (e: any) {
    return json({ error: String(e?.message || e).slice(0, 300) }, 500);
  }
}
