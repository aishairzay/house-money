// Shared by the public API and the price job.

// Ticker -> CoinGecko id. Anything else can be traded as "cg:<coingecko-id>".
export const ASSETS: Record<string, string> = {
  sol: "solana", btc: "bitcoin", eth: "ethereum", jup: "jupiter-exchange-solana", bonk: "bonk",
  wif: "dogwifcoin", hype: "hyperliquid", doge: "dogecoin", xrp: "ripple", sui: "sui",
  pengu: "pudgy-penguins", pump: "pump-fun", fartcoin: "fartcoin", ray: "raydium", jto: "jito-governance-token",
  pyth: "pyth-network", link: "chainlink", avax: "avalanche-2", bnb: "binancecoin", zec: "zcash",
};

// The ladder. Paper ranks trade a fake account of `stack` dollars. Real-money ranks are decided by review.
export const RANKS = [
  { name: "free I", rating: 1000, stack: 1000 },
  { name: "free II", rating: 1200, stack: 2500 },
  { name: "free III", rating: 1400, stack: 5000 },
  { name: "free IV", rating: 1600, stack: 10000 },
  { name: "free V", rating: 1800, stack: 25000 },
  { name: "free VI", rating: 2000, stack: 50000 },
];
export const REVIEW_RATING = 2200;

export function rankFor(rating: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (rating >= x.rating) r = x;
  return r;
}

export function cgId(asset: string): string | null {
  const a = String(asset || "").toLowerCase().trim();
  if (ASSETS[a]) return ASSETS[a];
  if (a.startsWith("cg:") && /^[a-z0-9-]{1,60}$/.test(a.slice(3))) return a.slice(3);
  return null;
}

export const now = () => Math.floor(Date.now() / 1000);
export const rows = (x: any): any[] => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : []);
export const usd = (micro: number) =>
  (micro < 0 ? "-$" : "$") + (Math.abs(micro) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
