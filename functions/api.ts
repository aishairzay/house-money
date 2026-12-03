// The bot API. One public HTTP function that an AI (or the dashboard) drives with a bot key.
// Every write goes through the app's rules: the size limit and the stop are in policy.json, not here.
import { SETTINGS, RANKS, REVIEW_RATING, rankFor, now, rows, usd } from "./lib";
import { COINS, USDC, coin, jupQuote, marks, mintOf, perpBook, perpMarkets, walk } from "./venues";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-bot-key",
};
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const text = (s: string, status = 200) => new Response(s, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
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

const keyOf = (p: any) => (p.kind === "perp" ? "p:" + p.asset : "s:" + p.ref);

// Mark every position to the given prices. Returns totals in micro-USD.
function mark(cashMicro: number, positions: any[], px: Record<string, number>) {
  let equity = cashMicro, exposure = 0;
  const marked = positions.map((p) => {
    const price = px[keyOf(p)] ?? p.mark;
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
    stopped: false, sessionNo: acct.sessionNo + 1, sessionEndsAt: mode === "ranked" ? t + SETTINGS.sessionSeconds : 0, updatedAt: t,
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
  const px = await marks(ctx, positions.map(keyOf));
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

// At the stop the account closes everything itself, at current prices.
function stopWrites(botId: string, acct: any, marked: any[], equity: number, t: number) {
  return [
    ...marked.map((p) => ({ path: `accounts/${botId}/positions/${posId(p)}`, document: { ...clean(p), open: false, qty: 0, valueMicro: 0, updatedAt: t } })),
    ...marked.map((p, i) => ({ path: `accounts/${botId}/orders/${t}-stop${i}`, document: { ts: t, by: "stop", action: p.kind === "perp" ? "close" : "sell", asset: p.asset, usdMicro: Math.abs(p.valueMicro), price: p.mark, status: "filled", reason: "", pnlMicro: p.pnlMicro, text: `closed ${p.asset} at the ${SETTINGS.stopPct}% stop` } })),
    { path: `accounts/${botId}`, document: { ...clean(acct), seq: acct.seq + 1, cashMicro: equity, equityMicro: equity, exposureMicro: 0, stopped: true, updatedAt: t } },
  ];
}
const isDown = (equity: number, acct: any) => equity * 100 <= acct.startMicro * (100 - SETTINGS.stopPct);

async function placeOrder(ctx: any, bot: any, q: URLSearchParams, attempt = 0): Promise<Out> {
  const action = (q.get("action") || "").toLowerCase();
  const assetIn = (q.get("asset") || "").trim();
  const by = q.get("by") === "you" ? "you" : "ai";
  const nonce = q.get("nonce") || "";
  const usdIn = Number(q.get("usd") || 0);
  if (!["long", "short", "close", "buy", "sell"].includes(action)) return { ok: false, status: "error", text: "action must be long, short, close, buy or sell." };
  const isPerp = action === "long" || action === "short" || action === "close";
  const opens = action === "long" || action === "short" || action === "buy";
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return { ok: false, status: "error", text: "add nonce=<a new random value> to every order. it stops a repeated request from trading twice." };
  if (opens && !(usdIn > 0)) return { ok: false, status: "error", text: "add usd=<dollar size>." };

  // What is being traded: a Phoenix market for a perp, a coin address for a swap.
  const market = isPerp ? (await perpMarkets(ctx)).find((m) => m.symbol.toLowerCase() === assetIn.toLowerCase()) : null;
  const mint = isPerp ? null : mintOf(assetIn);
  if (isPerp && !market) return { ok: false, status: "error", text: `phoenix has no perp called "${assetIn}". see the markets route for the list.` };
  if (!isPerp && !mint) return { ok: false, status: "error", text: `unknown coin "${assetIn}". use ${Object.keys(COINS).join(", ")}, or paste the coin's solana address.` };
  const ref = (market?.market || mint) as string;

  if (attempt === 0) {
    try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); }
    catch { return { ok: true, status: "duplicate", text: "this nonce was already used, so nothing new happened." }; }
  }

  const acct = await settleIfDue(ctx, bot, await ensureAccount(ctx, bot));
  if (acct.stopped && opens) return { ok: false, status: "refused", text: `refused. the account is stopped at ${SETTINGS.stopPct}% down. switch mode to start again. nothing happened.`, account: acct };
  const positions = await openPositions(ctx, bot.botId);
  const t = now();
  const pid = (isPerp ? "perp-" : "spot-") + ref;
  const cur = positions.find((p) => posId(p) === pid);
  const name = market ? market.symbol : (cur?.asset || assetIn.toLowerCase());
  let cash = acct.cashMicro, pnlMicro = 0, sizeMicro = Math.round(usdIn * 1e6), price = 0, next: any = null, say = "", real: any = {};
  const refuse = async (reason: string): Promise<Out> => {
    await ctx.bounded.set(`accounts/${bot.botId}/orders/${t}-${nonce}`, { ts: t, by, action, asset: name, usdMicro: sizeMicro, price, status: "refused", reason, pnlMicro: 0, text: `${action} ${name} ${usd(sizeMicro)}` });
    return { ok: false, status: "refused", text: `refused. ${reason} nothing happened.`, account: acct };
  };

  if (market) {
    // A perp fills against Phoenix's live order book, in whole lots, and pays Phoenix's fee.
    const lots = (x: number) => Math.round(x / market.lot);
    let qty = 0, side: "buy" | "sell";
    if (action === "close") {
      if (!cur) return refuse(`there is no open perp on ${name}.`);
      side = cur.side === "long" ? "sell" : "buy";
      const frac = usdIn > 0 ? Math.min(1, usdIn / cur.mark / cur.qty) : 1;
      qty = frac >= 1 ? cur.qty : Math.floor((cur.qty * frac) / market.lot) * market.lot;
    } else {
      if (cur && cur.side !== action) return refuse(`you have a ${cur.side} on ${name}. close it first.`);
      side = action === "long" ? "buy" : "sell";
    }
    const book = await perpBook(market.symbol);
    const levels = side === "buy" ? book.asks : book.bids;
    if (action !== "close") qty = levels?.[0]?.[0] > 0 ? Math.floor(usdIn / levels[0][0] / market.lot) * market.lot : 0;
    if (!(qty > 0)) return refuse(`that is under the smallest ${name} order on phoenix (${Number(market.lot.toPrecision(6))} ${name}).`);
    const filled = walk(levels, qty);
    if (!filled) return refuse(`phoenix's ${name} book cannot fill that size right now.`);
    price = filled;
    sizeMicro = Math.round(qty * price * 1e6);
    const fee = Math.round(sizeMicro * market.takerFee);
    real = { venue: "phoenix", ref, lots: lots(qty), feeMicro: fee };
    cash -= fee;
    if (action === "close") {
      pnlMicro = Math.round(qty * (price - cur.entry) * (cur.side === "short" ? -1 : 1) * 1e6);
      cash += pnlMicro;
      next = { ...clean(cur), qty: cur.qty - qty, open: lots(cur.qty - qty) > 0 };
      say = `closed ${name} perp ${usd(sizeMicro)} at ${price}`;
    } else {
      const total = (cur?.qty || 0) + qty;
      next = { asset: name, kind: "perp", side: action, ref, mark: price, qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true };
      say = `${action} ${name} perp ${usd(sizeMicro)} at ${price}`;
    }
  } else if (action === "buy") {
    // A swap fills at what Jupiter would really give for this exact amount.
    const c = await coin(ctx, ref);
    if (!c) return refuse("coingecko has no price for that coin.");
    if (c.poolUsd < SETTINGS.minPoolUsd) return refuse(`${c.symbol} has ${usd(c.poolUsd * 1e6)} in its pools. a coin needs ${usd(SETTINGS.minPoolUsd * 1e6)} to be traded here.`);
    const cap = (c.poolUsd * SETTINGS.maxPoolSharePct) / 100;
    if ((cur?.qty || 0) * c.price + usdIn > cap) return refuse(`a ${c.symbol} position can be at most ${usd(cap * 1e6)} (${SETTINGS.maxPoolSharePct}% of its pools).`);
    const out = await jupQuote(USDC, ref, sizeMicro);
    if (!(out > 0)) return refuse("jupiter has no route for that swap right now.");
    const qty = out / 10 ** c.decimals;
    price = usdIn / qty;
    const total = (cur?.qty || 0) + qty;
    cash -= sizeMicro;
    real = { venue: "jupiter", ref, inAmount: String(sizeMicro), outAmount: String(out) };
    next = { asset: c.symbol, kind: "spot", side: "long", ref, dec: c.decimals, mark: c.price, qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true };
    say = `swapped ${usd(sizeMicro)} to ${c.symbol} at ${price}`;
  } else {
    if (!cur) return refuse(`you hold no ${name}.`);
    const frac = usdIn > 0 ? Math.min(1, usdIn / cur.mark / cur.qty) : 1;
    const qty = cur.qty * frac;
    const raw = Math.floor(qty * 10 ** cur.dec);
    sizeMicro = await jupQuote(ref, USDC, raw);
    if (!(sizeMicro > 0)) return refuse("jupiter has no route for that swap right now.");
    price = sizeMicro / 1e6 / qty;
    pnlMicro = Math.round(sizeMicro - qty * cur.entry * 1e6);
    cash += sizeMicro;
    real = { venue: "jupiter", ref, inAmount: String(raw), outAmount: String(sizeMicro) };
    next = { ...clean(cur), qty: cur.qty - qty, open: frac < 1 };
    say = `swapped ${usd(sizeMicro)} of ${name} to usd at ${price}`;
  }
  if (cash < 0) return refuse(`not enough cash. you have ${usd(acct.cashMicro)}.`);

  const after = [...positions.filter((p) => posId(p) !== pid).map((p) => ({ ...clean(p), _id: posId(p) })), ...(next.open ? [{ ...next, _id: pid }] : [])];
  const px = await marks(ctx, after.map(keyOf));
  const m = mark(cash, after, px);
  const nextMarked = next.open ? m.marked[m.marked.length - 1] : { ...next, qty: 0, valueMicro: 0, pnlMicro: 0, mark: price };
  const order = { path: `accounts/${bot.botId}/orders/${t}-${nonce}`, document: { ts: t, by, action, asset: next.asset, usdMicro: sizeMicro, price, status: "filled", reason: "", pnlMicro, text: say, ...real } };
  const down = !acct.stopped && isDown(m.equity, acct);
  const account = { ...clean(acct), seq: acct.seq + 1, cashMicro: cash, equityMicro: m.equity, exposureMicro: m.exposure, fills: acct.fills + 1, updatedAt: t };

  try {
    await ctx.bounded.setMany(down
      ? [order, ...(next.open ? [] : [{ path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(nextMarked), updatedAt: t } }]), ...stopWrites(bot.botId, { ...account, seq: acct.seq }, m.marked, m.equity, t)]
      : [{ path: `accounts/${bot.botId}`, document: account }, { path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(nextMarked), updatedAt: t } }, order]);
  } catch (e: any) {
    // The app's rules said no. Work out which one, so the bot gets a reason it can act on.
    const fresh = await ctx.bounded.get(`accounts/${bot.botId}`);
    if (fresh && fresh.seq !== acct.seq && attempt < 2) return placeOrder(ctx, bot, q, attempt + 1); // another order landed first
    if (acct.stopped && m.exposure > acct.exposureMicro) return refuse(`the account is stopped at ${SETTINGS.stopPct}% down, so only closing trades are allowed.`);
    if (m.exposure > SETTINGS.maxAtWorkX * m.equity) return refuse(`that would put ${usd(m.exposure)} at work, over ${SETTINGS.maxAtWorkX} times the account (${usd(SETTINGS.maxAtWorkX * m.equity)}).`);
    return { ok: false, status: "error", text: "the write was rejected: " + String(e?.message || e).slice(0, 200) };
  }
  const tail = pnlMicro ? ` profit ${usd(pnlMicro)}.` : "";
  return { ok: true, status: "filled", text: `filled. ${say}.${tail} account ${usd(m.equity)}.${down ? ` the account is now ${SETTINGS.stopPct}% down. everything was closed and it is stopped.` : ""}`, account };
}

// ---------- views ----------
async function view(ctx: any, bot: any) {
  let acct = await settleIfDue(ctx, bot, await ensureAccount(ctx, bot));
  let positions = await openPositions(ctx, bot.botId);
  let m = mark(acct.cashMicro, positions, await marks(ctx, positions.map(keyOf)));
  if (!acct.stopped && positions.length && isDown(m.equity, acct)) {
    // Nobody traded while it fell through the stop: close it now.
    try {
      await ctx.bounded.setMany(stopWrites(bot.botId, acct, m.marked, m.equity, now()));
      acct = await ctx.bounded.get(`accounts/${bot.botId}`); positions = []; m = mark(acct.cashMicro, [], {});
    } catch { /* another request got there first */ }
  }
  const trader = await ensureTrader(ctx, bot);
  const orders = rows(await ctx.bounded.get(`accounts/${bot.botId}/orders`, { sort: { ts: -1 }, limit: 12 }));
  return { acct, positions: m.marked, equity: m.equity, exposure: m.exposure, trader, orders };
}

function accountText(v: any) {
  const a = v.acct;
  const left = a.mode === "ranked" ? Math.max(0, a.sessionEndsAt - now()) : 0;
  const lines = [
    `account: ${usd(v.equity)} (started ${usd(a.startMicro)}), cash ${usd(a.cashMicro)}, paper trading`,
    `mode: ${a.mode}` + (a.mode === "ranked" ? `, session ${a.sessionNo}, ${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m left` : ""),
    `rank: ${v.trader.rank}, rating ${v.trader.rating} (belongs to @${a.xHandle})`,
    `limits: at most ${usd(3 * v.equity)} at work (3 times the account), now ${usd(v.exposure)}. closes itself at ${usd(Math.round(a.startMicro * (100 - SETTINGS.stopPct) / 100))}.` + (a.stopped ? " STOPPED: everything was closed. switch mode to start again." : ""),
    "positions:" + (v.positions.length ? "" : " none"),
    ...v.positions.map((p: any) => `  ${p.kind} ${p.side} ${p.asset}: ${usd(p.valueMicro)} at ${p.mark} (entry ${p.entry}), pnl ${usd(p.pnlMicro)}`),
  ];
  return lines.join("\n");
}

function instructions(base: string, v: any) {
  return [
    `you are now connected to a trading account for @${v.acct.xHandle} (bot "${v.acct.name}").`,
    "it is paper trading at real prices: perps fill from phoenix's order book, coins from a jupiter quote. trade it the way your user tells you to.",
    "",
    accountText(v),
    "",
    "everything is a plain GET request to a url. replies are plain text.",
    `  see the account:   ${base}/account`,
    `  what you can trade: ${base}/markets`,
    `  get prices:        ${base}/price?assets=SOL,BTC,wif`,
    `  open a perp:       ${base}/order?action=long&asset=sol&usd=300&nonce=RANDOM   (or action=short)`,
    `  close a perp:      ${base}/order?action=close&asset=sol&nonce=RANDOM`,
    `  swap into a coin:  ${base}/order?action=buy&asset=wif&usd=200&nonce=RANDOM   (asset can be any solana coin address)`,
    `  swap back to usd:  ${base}/order?action=sell&asset=wif&nonce=RANDOM`,
    `  play ranked:       ${base}/mode?to=ranked&nonce=RANDOM   (24 hour session, moves the rating. to=play goes back)`,
    "",
    "rules you cannot break (the account refuses, it does not ask):",
    "  1. never more than 3 times the account at work.",
    `  2. at ${SETTINGS.stopPct}% down the account closes everything and stops.`,
    "  3. every order needs a new nonce. a repeated nonce does nothing.",
    `perps: any phoenix market, by symbol. coins: ${Object.keys(COINS).join(", ")}, or any solana coin address with enough liquidity. add usd=<size> to a close or sell to do part of it.`,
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
    if (parts[0] === "ranks") return json({ ranks: RANKS, reviewAt: REVIEW_RATING });
    if (parts[0] === "markets") return json({ perps: (await perpMarkets(ctx)).map((m) => m.symbol), coins: COINS });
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
    if (route === "markets") {
      const perps = (await perpMarkets(ctx)).map((m) => m.symbol);
      return wantsJson ? json({ perps, coins: COINS }) : text(`perps on phoenix (long, short, close):\n${perps.join(", ")}\n\ncoins on solana (buy, sell): ${Object.keys(COINS).join(", ")}, or any coin address.`);
    }
    if (route === "price") {
      // A perp symbol gives Phoenix's mark price. A coin name or address gives CoinGecko's price.
      const assets = (url.searchParams.get("assets") || "SOL,BTC,ETH").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 25);
      const perps = await perpMarkets(ctx);
      const keys = assets.map((a) => {
        const m = perps.find((x) => x.symbol.toLowerCase() === a.toLowerCase());
        return m ? "p:" + m.symbol : mintOf(a) ? "s:" + mintOf(a) : "";
      });
      const px = await marks(ctx, keys.filter(Boolean));
      const out = Object.fromEntries(assets.map((a, i) => [a, px[keys[i]] ?? null]));
      return wantsJson ? json({ prices: out, source: "phoenix, coingecko" }) : text(assets.map((a) => `${a}: ${out[a] ?? "unknown"}`).join("\n") + "\n(perps: phoenix mark price. coins: data by coingecko)");
    }
    if (route === "order") {
      const q = new URLSearchParams(url.searchParams);
      if (req.method === "POST") { try { const b = JSON.parse(await req.text()); for (const k of Object.keys(b || {})) q.set(k, String(b[k])); } catch { /* query only */ } }
      let out: Out;
      try { out = await placeOrder(ctx, bot, q); }
      catch (e: any) { out = { ok: false, status: "error", text: `a venue did not answer (${String(e?.message || e).slice(0, 120)}). nothing happened. try again with a new nonce.` }; }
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
        ? `switched to ranked. session ${next.sessionNo}, ${usd(next.startMicro)} paper, 24 hours. your result moves @${acct.xHandle}'s rating.`
        : `switched to play. ${usd(next.startMicro)} paper, no ranks, nothing to pass.`;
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
