// Shared by the public API and the price job.

// Every rule number in one place.
export const SETTINGS = {
  stopPct: 5,              // the account closes itself this far down (policy.json holds the same number)
  maxAtWorkX: 3,           // most money at work, as a multiple of the account (policy.json holds the same number)
  sessionSeconds: 86400,   // ranked session length
  minPoolUsd: 100000,      // a coin needs at least this much in its pools to be traded
  maxPoolSharePct: 2,      // one position can be at most this share of the coin's pools
  priceTtlSeconds: 10,     // how long a position's value is reused before it is fetched again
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

export const now = () => Math.floor(Date.now() / 1000);
export const rows = (x: any): any[] => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : []);
export const usd = (micro: number) =>
  (micro < 0 ? "-$" : "$") + (Math.abs(micro) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
