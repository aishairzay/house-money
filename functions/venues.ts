// The real venues a paper trade is priced from. Plain HTTPS reads, nothing is signed or sent to a chain.
//   perps: Phoenix order book and mark price
//   coins: a Jupiter quote for the exact size, CoinGecko for what the coin is, its pool size and its value between trades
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
export type PerpMarket = { symbol: string; market: string; lot: number; takerFee: number };

// Every market Phoenix lists, kept for ten minutes.
export async function perpMarkets(ctx: any): Promise<PerpMarket[]> {
  const doc = await ctx.bounded.get("prices/phoenix");
  if (doc?.json && now() - doc.ts < 600) return JSON.parse(doc.json);
  const list = (await getJson(`${PHX}/view/exchange/markets`))
    .filter((m: any) => m.marketStatus === "active")
    .map((m: any) => ({ symbol: m.symbol, market: m.marketPubkey, lot: 10 ** -m.baseLotsDecimals, takerFee: m.takerFee }));
  await ctx.bounded.set("prices/phoenix", { json: JSON.stringify(list), ts: now(), source: "phoenix" });
  return list;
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

// The standard coins: CoinGecko's ids for the top coins by market cap, kept for an hour.
export async function standardCoins(ctx: any): Promise<string[]> {
  const doc = await ctx.bounded.get("prices/top100");
  if (doc?.json && now() - doc.ts < 3600) return JSON.parse(doc.json);
  const list = await getJson(`https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${SETTINGS.standardTop}&page=1`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY });
  const ids = list.map((c: any) => c.id);
  await ctx.bounded.set("prices/top100", { json: JSON.stringify(ids), ts: now(), source: "coingecko" });
  return ids;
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

// ---------- the markets screen: what there is to trade, refreshed every five minutes ----------
export async function marketsBoard(ctx: any) {
  const doc = await ctx.bounded.get("prices/markets");
  if (doc?.json && now() - doc.ts < 300) return JSON.parse(doc.json);
  const cg = { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY };
  const [stats, pools, events, standard] = await Promise.all([
    getJson(`${PHX}/markets/stats/latest`).catch(() => null),
    getJson(`${CG}/networks/solana/trending_pools?duration=24h&include=base_token`, cg).catch(() => null),
    getJson(`${JUP_PRED}/events?includeMarkets=true`).catch(() => null),
    standardCoins(ctx).catch(() => [] as string[]),
  ]);
  const tokens: Record<string, any> = {};
  for (const t of pools?.included || []) tokens[t.id] = t.attributes;
  const seen = new Set<string>();
  const board = {
    perps: (stats?.markets || [])
      .map((m: any) => ({ symbol: m.symbol, price: m.mark_price, changePct: m.prev_day_mark_price > 0 ? (m.mark_price / m.prev_day_mark_price - 1) * 100 : 0, volumeUsd: m.day_volume_usd || 0 }))
      .sort((a: any, b: any) => b.volumeUsd - a.volumeUsd),
    coins: (pools?.data || []).map((p: any) => {
      const t = tokens[p.relationships?.base_token?.data?.id] || {};
      return { symbol: t.symbol || p.attributes.name, name: t.name || "", address: t.address || "", price: Number(p.attributes.base_token_price_usd) || 0, changePct: Number(p.attributes.price_change_percentage?.h24) || 0, volumeUsd: Number(p.attributes.volume_usd?.h24) || 0, poolUsd: Number(p.attributes.reserve_in_usd) || 0, standard: !!t.coingecko_coin_id && standard.includes(t.coingecko_coin_id) };
    }).filter((c: any) => c.address && !seen.has(c.address) && seen.add(c.address)),
    predictions: (events?.data || []).slice(0, 10).map((e: any) => ({
      title: e.metadata?.title || "", closes: e.metadata?.closeTime || "",
      markets: (e.markets || []).filter((m: any) => m.status === "open").slice(0, 4).map((m: any) => ({ id: m.marketId, title: m.title, yes: (m.pricing?.buyYesPriceUsd || 0) / 1e6, no: (m.pricing?.buyNoPriceUsd || 0) / 1e6 })),
    })).filter((e: any) => e.markets.length),
  };
  await ctx.bounded.set("prices/markets", { json: JSON.stringify(board), ts: now(), source: "phoenix + coingecko + jupiter" });
  return board;
}

// ---------- marks: what open positions are worth right now ----------
// Keys are "p:<SYMBOL>" for a perp, "s:<mint>" for a coin and "m:<market>:<yes|no>" for a prediction. Cached for a few seconds in one document.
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
  const [perps, coins, preds] = await Promise.all([
    want.some((k) => k.startsWith("p:")) ? getJson(`${PHX}/markets/stats/latest`) : null,
    mints.length ? getJson(`${CG}/simple/networks/solana/token_price/${mints.join(",")}`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY }) : null,
    Promise.all(predIds.map(predMarket)),
  ]);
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
