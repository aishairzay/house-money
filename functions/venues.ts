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
export type Coin = { symbol: string; decimals: number; price: number; poolUsd: number };

export async function coin(ctx: any, mint: string): Promise<Coin | null> {
  try {
    const a = (await getJson(`${CG}/networks/solana/tokens/${mint}`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY })).data.attributes;
    const price = Number(a.price_usd);
    if (!(price > 0)) return null;
    return { symbol: String(a.symbol || "").replace(/^\$/, "").toLowerCase(), decimals: a.decimals, price, poolUsd: Number(a.total_reserve_in_usd) || 0 };
  } catch { return null; }
}

// What `amount` (smallest units) of one coin really buys of another right now, price impact and fees included.
export async function jupQuote(inMint: string, outMint: string, amount: number): Promise<number> {
  const q = await getJson(`https://api.jup.ag/swap/v2/order?inputMint=${inMint}&outputMint=${outMint}&amount=${Math.floor(amount)}`);
  return Number(q.outAmount) || 0;
}

// ---------- marks: what open positions are worth right now ----------
// Keys are "p:<SYMBOL>" for a perp and "s:<mint>" for a coin. Cached for a few seconds in one document.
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
  const [perps, coins] = await Promise.all([
    want.some((k) => k.startsWith("p:")) ? getJson(`${PHX}/markets/stats/latest`) : null,
    mints.length ? getJson(`${CG}/simple/networks/solana/token_price/${mints.join(",")}`, { "x-cg-pro-api-key": ctx.env.COINGECKO_API_KEY }) : null,
  ]);
  for (const m of perps?.markets || []) if (m.mark_price > 0) map["p:" + m.symbol] = [m.mark_price, t];
  const prices = coins?.data?.attributes?.token_prices || {};
  for (const mint of Object.keys(prices)) if (Number(prices[mint]) > 0) map["s:" + mint] = [Number(prices[mint]), t];
  // Drop anything not refreshed for a day so the document stays small.
  for (const k of Object.keys(map)) if (t - map[k][1] > 86400) delete map[k];
  await ctx.bounded.set("prices/latest", { json: JSON.stringify(map), ts: t, source: "phoenix + coingecko" });
  return pick();
}
