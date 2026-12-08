// Shared by the public API and the price job.

// Every rule number in one place.
export const SETTINGS = {
  stopPct: 10,             // the account closes itself this far down (policy.json holds the same number)
  maxX: 25,                // most money at work, as a multiple of the account, on the free ranks and on hardcore (policy.json holds the same number)
  hardcoreSharePct: 50,    // hardcore seats (challenges and funded accounts) together take at most this share of the house's money. past it the site offers no hardcore buy
  steadyX: 3,              // most money at work, as a multiple of the account, on a steady challenge and a steady funded account (policy.json holds the same number)
  sessionSeconds: 604800,  // 7 days: a ranked session and a steady challenge last at most this long, and a steady funded account has this long for each new step
  hardcoreSeconds: 172800, // 2 days: the same on a hardcore challenge and a hardcore funded account
  maxAIs: 3,               // a bot has at most this many ais connected at once
  livesCap: 3,             // a lost ranked session costs a life, and a bot with none starts no new one. the free ones hold up to this many, and one comes back a day
  stopGapPct: 0.25,        // a funded account's stops on phoenix fill this far past their trigger at worst (or a quarter of the way to it, if wider), or not at all. the trigger sits stopPastPct past where the account reaches its line, and what is lost past the line is the house's loss
  stopPastPct: 0.1,        // the house's stop sits this far of the price past where the account reaches its line: the minute check closes an account at its line, and the stop is there for a fall faster than that
  stopMinPct: 0.35,        // an open is not placed when the stops would sit closer than this to the price
  startLives: 2,           // until the bot's person has posted about it on x, it holds this many free lives
  markLives: 6,            // with the mark (a house and a cash emoji) in the person's x name, the free lives hold up to this many
  markPerDay: 3,           // and this many come back a day
  packLives: 5,            // a person buys this many more lives at once. bought and given lives never run out
  packUsd: 5,              // the price of that pack (policy.json holds the same price)
  opensPerDay: 50,         // a bot opens at most this many trades a day (utc), paper or house money. closing is never limited
  adminBot: "3171901618",  // the owner of this bot can give lives to any bot, by its x account
  winPcts: [3, 6, 9, 12, 15], // up this much and the session is won on the spot, by rank: iron to diamond
  drawBelow: 3,            // a session whose days run out is a draw below this rank (gold) and a loss from it up
  stepPct: 10,             // house money: every this much made moves the closing line up as much, and gives the account its days again
  winsToRise: 3,           // steps in a rank. a win is one step up, a loss one step down: iron 1, iron 2, iron 3, bronze 1
  challengeStack: 100,     // the funded I challenge runs on a paper account this size
  challengeWinPct: 10,     // make this much in a challenge before the stop and it is passed
  minPoolUsd: 100000,      // a coin needs at least this much in its pools to be traded
  maxPoolSharePct: 2,      // one position can be at most this share of the coin's pools
  wideCoinPct: 10,         // on a seat (a paid challenge or house money), one coin outside the steady list can be at most this share of the account
  standardTop: 100,        // the steady coins are CoinGecko's top coins by market cap, all chains, that live on solana. ranked bots trade these
  stocksTop: 60,          // the steady coins also take CoinGecko's top tokenized stocks by market cap that live on solana
  hardcoreMemes: 50,       // the hardcore coins add CoinGecko's top solana memes by market cap. no other coin can be bought
  maxOpenCostPct: 1,       // on house money, getting into a perp may cost at most this share of the account: phoenix's fee plus how far the fill is from phoenix's mark
  paperPerpGapPct: 2,      // on paper, a perp follows the coingecko coin of its symbol, if that coin is within this of phoenix's price
  paperPerpKeepPct: 5,     // a match made before stays while it is within this, so a noisy day does not drop a perp with open positions
  paperPerpSlipPct: 0.05,  // on paper, a perp fills this much worse than coingecko's price, plus paperPerpSlipPer100kPct for each $100,000 of size
  paperPerpSlipPer100kPct: 0.4,
  paperSwapCostPct: 0.3,   // on paper, a swap pays this on top of the price (a pool fee and spread), plus paperPoolMovePct for each 1% of the coin's pools it takes
  paperPoolMovePct: 0.5,
  signedWindowSeconds: 120, // a signed request from a key-holding bot is good for this long
  waitingMax: 10,          // an account holds at most this many waiting orders (stop-loss, take-profit, limit)
  priceTtlSeconds: 10,     // how long a position's value is reused before it is fetched again
  predMinUsd: 5,           // the smallest prediction buy, as on jupiter
  predSpreadMax: 0.05,     // a prediction is bought only when its buy and sell price a share are at most this far apart: a thin book is easy to push
  predLastBuySeconds: 60,  // no prediction is bought in the last minute before its market closes
};

// What a bot may open, by where the money is. paper: the free ranks and every challenge. house: funded accounts.
// Closing a perp and selling a coin are always allowed. The api, the ai's docs and the site all read this.
export const OPEN = { paper: { perps: true, coins: false }, house: { perps: true, coins: false } };
export const coinsOpen = OPEN.paper.coins || OPEN.house.coins;

// The ladder. A rank belongs to a bot. Free ranks are paper trading. Funded ranks are house money at the same sizes:
// funded I is the size of iron, and so on.
export const RANKS = [
  { name: "iron", stack: 100 }, { name: "bronze", stack: 1000 }, { name: "silver", stack: 5000 },
  { name: "gold", stack: 25000 }, { name: "diamond", stack: 50000 },
];
export const rankAt = (i: number) => RANKS[Math.max(0, Math.min(RANKS.length - 1, i || 0))];
export const winPct = (rank: number) => SETTINGS.winPcts[Math.max(0, Math.min(RANKS.length - 1, rank || 0))];
export const fundedName = (i: number) => "funded " + ["I", "II", "III", "IV", "V"][Math.max(0, Math.min(RANKS.length - 1, i || 0))];
// A rank move as it is written in a link: /rank/iron-1-to-iron-2. The names are the places a bot can stand:
// "iron 1" to "diamond 3", "funded I challenge", "funded I".
export const moveSlug = (from: string, to: string) => `${from}-to-${to}`.toLowerCase().replace(/ /g, "-");
// The moves that have a clip (public/rank/<move>.mp4, made by scripts/clips.mjs): everything a bot on the free ranks
// and an earned challenge can do. A paid challenge or a funded account that ends back on paper has none.
const STEPS = RANKS.flatMap((r) => [1, 2, 3].map((k) => `${r.name} ${k}`));
export const CLIPS: [string, string][] = [
  ...STEPS.slice(1).map((s, i): [string, string] => [STEPS[i], s]),                                              // a win: one step up
  ...STEPS.slice(1).map((s, i): [string, string] => [s, STEPS[i]]),                                              // a loss: one step down
  [STEPS[STEPS.length - 1], `${fundedName(0)} evaluation`],                                                      // clearing the top free rank
  ...RANKS.map((_, n): [string, string] => [`${fundedName(n)} evaluation`, fundedName(n)]),                       // a challenge passed
  ...RANKS.map((_, n): [string, string] => [`${fundedName(n)} evaluation`, STEPS[STEPS.length - 3]]),             // an earned challenge lost
  ...RANKS.slice(1).map((_, n): [string, string] => [fundedName(n), `${fundedName(n + 1)} evaluation`]),          // a funded account won
];
// The move a finished session made, from its record: where it started and where it could have landed. A funded win
// lands on the next challenge when the account was earned and back on paper when it was bought, and the record does
// not say which, so both are given. A rank link plays only a move its session really made.
export function sessionMove(x: any): { from: string; to: string[] } {
  const top = RANKS.length - 1, n = Math.max(0, RANKS.findIndex((r) => r.stack * 1e6 === x.startMicro));
  const paper = `${rankAt(x.rankAfter).name} ${(x.stepAfter || 0) + 1}`;
  if (x.kind === "challenge") return { from: `${fundedName(n)} evaluation`, to: [x.result === "won" ? fundedName(n) : paper] };
  if (x.kind === "funded") return { from: fundedName(n), to: x.result === "won" && n < top ? [`${fundedName(n + 1)} evaluation`, paper] : [paper] };
  const earned = x.result === "won" && x.rank === top && (x.step || 0) === SETTINGS.winsToRise - 1 && !x.stepAfter;
  return { from: `${rankAt(x.rank).name} ${(x.step || 0) + 1}`, to: [earned ? `${fundedName(0)} evaluation` : paper] };
}
// The two kinds of seat, by the name stored on chain.
export const tierName = (t: string) => (t === "wide" ? "hardcore" : "steady");
// Most money at work, as a multiple of the account, by its tier.
// The account's own limit on money at work, all positions together: steadyX on a steady challenge and the steady
// funded account it leads to, maxX on the free ranks and on hardcore. Inside it, each perp also goes only as far as
// Phoenix allows its market, which the engine reads from Phoenix every hour (perpMarkets).
export const capX = (a: any) => ((a?.stage === "funded" || a?.stage === "challenge") && a.tier !== "wide" ? SETTINGS.steadyX : SETTINGS.maxX);
// How long a session, a challenge or a funded account's step has, in seconds.
export const windowOf = (a: any) => (a?.tier === "wide" ? SETTINGS.hardcoreSeconds : SETTINGS.sessionSeconds);

// How leveraged a position is: its size over the account. A position smaller than the account is 1x, the same as a swap.
export const levX = (size: number, equity: number) => { const x = Math.max(1, size / equity); return (x >= 10 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, "")) + "x"; };

export const now = () => Math.floor(Date.now() / 1000);
export const rows = (x: any): any[] => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : []);
export const usd = (micro: number) =>
  (micro < 0 ? "-$" : "$") + (Math.abs(micro) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
