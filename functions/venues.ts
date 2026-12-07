// The venues trades are priced from. Plain HTTPS reads, nothing is signed or sent to a chain.
//   house money: Phoenix's order book and mark price for perps, a Jupiter quote for coins
//   paper: CoinGecko's prices, for perps and coins
//   CoinGecko also says what a coin is, its pool size, and which coins can be bought
import { SETTINGS, now } from "./lib";

const PHX = "https://perp-api.phoenix.trade/v1";
const CG = "https://pro-api.coingecko.com/api/v3/onchain";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

// Short names for common coins. Any other coin is traded by its address.
export const COINS: Record<string, string> = {
  sol: "So11111111111111111111111111111111111111112",
  wif: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  bonk: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  jup: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  popcat: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  pengu: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
  fartcoin: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump",
};
export const mintOf = (asset: string) => COINS[asset.toLowerCase()] || (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(asset) ? asset : null);

async function getJson(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return r.json();
}

// ---------- phoenix ----------
// tick: phoenix's price ticks in one dollar, for this market.
export type PerpMarket = { symbol: string; market: string; lot: number; takerFee: number; maxLev: number; tick: number };

// Every market Phoenix lists, kept for an hour.
export async function perpMarkets(ctx: any): Promise<PerpMarket[]> {
  const doc = await ctx.bounded.get("prices/perpmarkets");
  const kept = doc?.json && now() - doc.ts < 3600 ? JSON.parse(doc.json) : null;
  if (kept?.[0]?.tick) return kept;
  const list = (await getJson(`${PHX}/view/exchange/markets`))
    .filter((m: any) => m.marketStatus === "active")
    .map((m: any) => ({ symbol: m.symbol, market: m.marketPubkey, lot: 10 ** -m.baseLotsDecimals, takerFee: m.takerFee, maxLev: m.leverageTiers[0].maxLeverage, tick: 1e6 / (m.tickSize * 10 ** m.baseLotsDecimals) }));
  await ctx.bounded.set("prices/perpmarkets", { json: JSON.stringify(list), ts: now(), source: "phoenix" });
  return list;
}

// What an address holds on Phoenix, per market, in signed lots. null when Phoenix could not be read or does not list
// the account: never an empty answer to act on.
export async function phoenixPositions(authority: string): Promise<Record<string, number> | null> {
  try {
    const s = await getJson(`${PHX}/trader/state/${authority}?traderPdaIndex=0`);
    const sub = (s?.snapshot?.subaccounts || []).find((x: any) => Number(x.subaccountIndex) === 0);
    if (!sub) return null;
    // Phoenix leaves the list out when the account holds nothing.
    return Object.fromEntries((sub.positions || []).map((p: any) => [String(p.symbol), Number(p.basePositionLots)]));
  } catch { return null; }
}

// What an address is worth on Phoenix by Phoenix's own answer, in millionths: 0 when it holds no account there, null
// when Phoenix could not be read. The second source for a perpsval 0 (see desk).
export async function phoenixValue(authority: string): Promise<number | null> {
  try {
    const s = await getJson(`${PHX}/trader/state/${authority}?traderPdaIndex=0`);
    const sub = (s?.snapshot?.subaccounts || []).find((x: any) => Number(x.subaccountIndex) === 0);
    const v = Number(sub ? sub.margin?.portfolioValue?.value ?? sub.collateral : 0);
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}

export async function perpBook(symbol: string): Promise<{ bids: [number, number][]; asks: [number, number][] }> {
  return getJson(`${PHX}/view/orderbook/${symbol}`);
}

// Fill `qty` against one side of the book. Returns the average price, or null if the book is too thin.
export function walk(levels: [number, number][], qty: number): number | null {
  let left = qty, cost = 0;
  for (const [price, size] of levels || []) {
    const take = Math.min(left, size);
    cost += take * price; left -= take;
    if (left <= 1e-12) return cost / qty;
  }
  return null;
}

// ---------- coins ----------
export type Coin = { symbol: string; decimals: number; price: number; poolUsd: number; cgId: string };

export async function coin(ctx: any, mint: string): Promise<Coin | null> {
  try {
    const a = (await getJson(`${CG}/networks/solana/tokens/${mint}`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY })).data.attributes;
    const price = Number(a.price_usd);
    if (!(price > 0)) return null;
    return { symbol: String(a.symbol || "").replace(/^\$/, "").toLowerCase(), decimals: a.decimals, price, poolUsd: Number(a.total_reserve_in_usd) || 0, cgId: a.coingecko_coin_id === "wrapped-solana" ? "solana" : a.coingecko_coin_id || "" }; // sol trades as its wrapped form, which coingecko lists apart from sol itself
  } catch { return null; }
}

// The coins that can be bought, each with its solana address, kept for ten minutes. steady: CoinGecko's top coins by
// market cap that live on solana, and its top tokenized stocks that do. hardcore: its top solana memes. A brand-new
// coin is on neither list.
export type Listed = { id: string; symbol: string; name: string; address: string; price: number; changePct: number; marketCapUsd: number; tier: "steady" | "hardcore" };
const CGAPI = "https://pro-api.coingecko.com/api/v3";

export async function listed(ctx: any): Promise<Listed[]> {
  const doc = await ctx.bounded.get("prices/coins");
  if (doc?.json && now() - doc.ts < 600) return JSON.parse(doc.json);
  const cg = { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY };
  const [top, stocks, memes] = await Promise.all([
    getJson(`${CGAPI}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${SETTINGS.standardTop}&page=1`, cg),
    getJson(`${CGAPI}/coins/markets?vs_currency=usd&category=tokenized-stock&order=market_cap_desc&per_page=${SETTINGS.stocksTop}&page=1`, cg),
    getJson(`${CGAPI}/coins/markets?vs_currency=usd&category=solana-meme-coins&order=market_cap_desc&per_page=${SETTINGS.hardcoreMemes}&page=1`, cg),
  ]);
  const at = await solanaAddresses(ctx, [...top, ...stocks, ...memes].map((c: any) => c.id));
  const seen = new Set<string>();
  const list: Listed[] = [...[...top, ...stocks].map((c: any) => [c, "steady"]), ...memes.map((c: any) => [c, "hardcore"])]
    .filter(([c]) => at[c.id] && at[c.id] !== USDC && !seen.has(c.id) && seen.add(c.id))
    .map(([c, tier]) => ({ id: c.id, symbol: c.symbol, name: c.name, address: at[c.id], price: c.current_price || 0, changePct: c.price_change_percentage_24h || 0, marketCapUsd: c.market_cap || 0, tier }));
  await ctx.bounded.set("prices/coins", { json: JSON.stringify(list), ts: now(), source: "coingecko" });
  return list;
}

// Solana addresses by CoinGecko id, from its full coin list, kept for a day or until a new id shows up. "" is a coin
// that does not live on solana. sol itself trades as its wrapped form.
async function solanaAddresses(ctx: any, ids: string[]): Promise<Record<string, string>> {
  const doc = await ctx.bounded.get("prices/soladdr");
  const kept: Record<string, string> = doc?.json ? JSON.parse(doc.json) : {};
  if (doc?.json && now() - doc.ts < 86400 && ids.every((id) => id in kept)) return kept;
  const map: Record<string, string> = Object.fromEntries(ids.map((id) => [id, ""]));
  for (const c of await getJson(`${CGAPI}/coins/list?include_platform=true`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY })) if (c.id in map) map[c.id] = c.platforms?.solana || "";
  map.solana = COINS.sol;
  await ctx.bounded.set("prices/soladdr", { json: JSON.stringify(map), ts: now(), source: "coingecko" });
  return map;
}

// What `amount` (smallest units) of one coin really buys of another right now, price impact and fees included.
export async function jupQuote(inMint: string, outMint: string, amount: number): Promise<number> {
  const q = await getJson(`https://api.jup.ag/swap/v2/order?inputMint=${inMint}&outputMint=${outMint}&amount=${Math.floor(amount)}`);
  return Number(q.outAmount) || 0;
}

// ---------- prediction markets ----------
const JUP_PRED = "https://api.jup.ag/prediction/v1";
export type Pred = { id: string; title: string; open: boolean; buy: { yes: number; no: number }; sell: { yes: number; no: number } };

// One yes or no market. Prices are dollars per share, between 0 and 1. A settled market pays 1 or 0.
export async function predMarket(id: string): Promise<Pred | null> {
  try {
    const m = await getJson(`${JUP_PRED}/markets/${id}`);
    const p = m.pricing || {};
    const won = String(m.result || "").toLowerCase();
    if (won === "yes" || won === "no") {
      const pay = { yes: won === "yes" ? 1 : 0, no: won === "no" ? 1 : 0 };
      return { id, title: m.title, open: false, buy: pay, sell: pay };
    }
    return { id, title: m.title, open: m.status === "open", buy: { yes: p.buyYesPriceUsd / 1e6, no: p.buyNoPriceUsd / 1e6 }, sell: { yes: p.sellYesPriceUsd / 1e6, no: p.sellNoPriceUsd / 1e6 } };
  } catch { return null; }
}
export const isPredId = (asset: string) => /^[A-Z]{2,12}-[A-Za-z0-9-]{1,40}$/.test(asset);

// The CoinGecko coin each Phoenix perp follows on paper: [id, how many coins one unit of the perp is] (kBONK is 1,000
// BONK). Crypto only, matched by symbol among CoinGecko's top 500, and added only if CoinGecko's price is within
// paperPerpGapPct of Phoenix's when the list is made, which also keeps out a coin that merely shares a symbol. A match
// already made stays while Phoenix lists the perp, unless its coin is now over paperPerpKeepPct off. Stocks, metals and
// currencies have no match (tokenized stocks drift too far from the share), so they trade on house money only. Made
// once a day.
export async function perpCoins(ctx: any): Promise<Record<string, [string, number]>> {
  const doc = await ctx.bounded.get("prices/perpcoins");
  const kept: Record<string, [string, number]> = doc?.json ? JSON.parse(doc.json) : {};
  if (doc?.json && now() - doc.ts < 86400) return kept;
  const cg = { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY };
  const [stats, p1, p2] = await Promise.all([
    getJson(`${PHX}/markets/stats/latest`),
    getJson(`${CGAPI}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1`, cg),
    getJson(`${CGAPI}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=2`, cg),
  ]);
  const bySymbol: Record<string, any> = {};
  for (const c of [...p1, ...p2]) bySymbol[String(c.symbol).toUpperCase()] ??= c; // the biggest coin with a symbol wins
  const map: Record<string, [string, number]> = {};
  for (const m of stats?.markets || []) {
    const per = /^k[A-Z]/.test(m.symbol) ? 1000 : 1;
    const c = bySymbol[(per > 1 ? m.symbol.slice(1) : m.symbol).toUpperCase()];
    const gap = c?.current_price > 0 && m.mark_price > 0 ? Math.abs((c.current_price * per) / m.mark_price - 1) * 100 : null;
    const was = kept[m.symbol];
    if (gap !== null && gap <= SETTINGS.paperPerpGapPct) map[m.symbol] = [c.id, per];
    else if (was && (gap === null || (c.id === was[0] && gap <= SETTINGS.paperPerpKeepPct))) map[m.symbol] = was;
  }
  if (!Object.keys(map).length) return kept; // a thin answer is not saved over a good list
  await ctx.bounded.set("prices/perpcoins", { json: JSON.stringify(map), ts: now(), source: "phoenix + coingecko" });
  return map;
}

// ---------- the markets screen: what there is to trade, refreshed every five minutes ----------
export async function marketsBoard(ctx: any) {
  const doc = await ctx.bounded.get("prices/markets");
  if (doc?.json && now() - doc.ts < 300) return JSON.parse(doc.json);
  const [stats, coins, paper] = await Promise.all([
    getJson(`${PHX}/markets/stats/latest`).catch(() => null),
    listed(ctx).catch(() => [] as Listed[]),
    perpCoins(ctx).catch(() => ({} as Record<string, [string, number]>)),
  ]);
  const board = {
    perps: (stats?.markets || [])
      .map((m: any) => ({ symbol: m.symbol, price: m.mark_price, changePct: m.prev_day_mark_price > 0 ? (m.mark_price / m.prev_day_mark_price - 1) * 100 : 0, volumeUsd: m.day_volume_usd || 0, paper: m.symbol in paper }))
      .sort((a: any, b: any) => b.volumeUsd - a.volumeUsd),
    coins,
  };
  await ctx.bounded.set("prices/markets", { json: JSON.stringify(board), ts: now(), source: "phoenix + coingecko" });
  return board;
}

// ---------- marks: what open positions are worth right now ----------
// Keys are "p:<SYMBOL>" for a perp at Phoenix's mark, "g:<SYMBOL>" for a perp at CoinGecko's price (paper), "s:<mint>"
// for a coin and "m:<market>:<yes|no>" for a prediction. Cached for a few seconds in one document.
export async function marks(ctx: any, keys: string[]): Promise<Record<string, number>> {
  const want = [...new Set(keys)];
  if (!want.length) return {};
  const doc = await ctx.bounded.get("prices/latest");
  let map: Record<string, [number, number]> = {};
  try { map = doc?.json ? JSON.parse(doc.json) : {}; } catch { map = {}; }
  const pick = () => Object.fromEntries(want.filter((k) => map[k]).map((k) => [k, map[k][0]]));
  if (want.every((k) => map[k] && now() - map[k][1] <= SETTINGS.priceTtlSeconds)) return pick();

  const t = now();
  const mints = want.filter((k) => k.startsWith("s:")).map((k) => k.slice(2));
  const predIds = [...new Set(want.filter((k) => k.startsWith("m:")).map((k) => k.split(":")[1]))];
  // One call prices every perp on paper, so the next order on any of them reads the cache.
  const follows = want.some((k) => k.startsWith("g:")) ? await perpCoins(ctx) : {};
  const followed = Object.keys(follows);
  const ids = [...new Set(followed.map((s) => follows[s][0]))];
  const [perps, coins, preds, simple] = await Promise.all([
    want.some((k) => k.startsWith("p:")) ? getJson(`${PHX}/markets/stats/latest`) : null,
    mints.length ? getJson(`${CG}/simple/networks/solana/token_price/${mints.join(",")}`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY }) : null,
    Promise.all(predIds.map(predMarket)),
    ids.length ? getJson(`${CGAPI}/simple/price?ids=${ids.join(",")}&vs_currencies=usd`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY }) : null,
  ]);
  for (const s of followed) { const [id, per] = follows[s]; if (Number(simple?.[id]?.usd) > 0) map["g:" + s] = [Number(simple[id].usd) * per, t]; }
  // A prediction position is worth what it would sell for right now.
  for (const m of preds) if (m) { map[`m:${m.id}:yes`] = [m.sell.yes, t]; map[`m:${m.id}:no`] = [m.sell.no, t]; }
  for (const m of perps?.markets || []) if (m.mark_price > 0) map["p:" + m.symbol] = [m.mark_price, t];
  const prices = coins?.data?.attributes?.token_prices || {};
  for (const mint of Object.keys(prices)) if (Number(prices[mint]) > 0) map["s:" + mint] = [Number(prices[mint]), t];
  // Drop anything not refreshed for a day so the document stays small.
  for (const k of Object.keys(map)) if (t - map[k][1] > 86400) delete map[k];
  await ctx.bounded.set("prices/latest", { json: JSON.stringify(map), ts: t, source: "phoenix + coingecko" });
  return pick();
}
