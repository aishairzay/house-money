// Local only. Made-up data for looking at the signed-in screens with `npm run dev` and ?sample=<name>. Never loaded in a build.
import type { State } from "./types";
import { pasteLine } from "./ui";

const t = Math.floor(Date.now() / 1000);
const M = 1e6;

export function sample(name: string): Partial<State> {
  const base: Partial<State> = {
    known: true, user: { id: "u1", email: "sample@example.com" }, x: { id: "111", handle: "sample" },
    bot: { id: "111", name: "night owl", xId: "111", createdAt: t - 9 * 86400 }, hasKey: true, acctRead: true,
    pasteLine: pasteLine("https://functions.bounded.sh/apps/sample/api/k/0000000000000000"),
    acct: {
      name: "night owl", xHandle: "sample", ownerId: "u1", mode: "ranked", rank: 3, wins: 2, losses: 1, won: 11, lost: 5, seasonPnlMicro: 1840 * M,
      startMicro: 25000 * M, cashMicro: 22496.13 * M, equityMicro: 25168.13 * M, exposureMicro: 15250 * M, seq: 40, stopped: false,
      sessionNo: 17, sessionStartedAt: t - 40000, sessionEndsAt: t + 219200, sessionFills: 4,
    },
    positions: [
      { id: "perp-a", kind: "perp", asset: "SOL", side: "long", ref: "a", qty: 20, entry: 171.2, mark: 174.9, valueMicro: 3498 * M, pnlMicro: 74 * M, openedAt: t - 9000 },
      { id: "spot-b", kind: "spot", asset: "wif", side: "long", ref: "b", qty: 900, entry: 1.92, mark: 1.87, valueMicro: 1683 * M, pnlMicro: -45 * M, openedAt: t - 5000 },
      { id: "pred-c-yes", kind: "pred", asset: "will the fed cut rates in january", side: "yes", ref: "c", qty: 1500, entry: 0.58, mark: 0.61, valueMicro: 915 * M, pnlMicro: 45 * M, openedAt: t - 3000 },
    ],
    orders: [
      { ts: t - 300, by: "settled", action: "sell", asset: "Bitcoin Up or Down - December 7, 3:00AM-3:15AM ET: Up", usdMicro: 19.23 * M, price: 1, status: "filled", reason: "", pnlMicro: 9.23 * M, text: 'settled: yes on "Bitcoin Up or Down - December 7, 3:00AM-3:15AM ET: Up" came true, paid $19.23' },
      { ts: t - 540, by: "ai", action: "close", asset: "SOL", usdMicro: 0, price: 182, status: "set", reason: "", pnlMicro: 0, text: "take-profit: close SOL perp at 182 or above" },
      { ts: t - 560, by: "ai", action: "close", asset: "SOL", usdMicro: 0, price: 166, status: "set", reason: "", pnlMicro: 0, text: "stop-loss: close SOL perp at 166 or below" },
      { ts: t - 600, by: "ai", action: "long", asset: "SOL", usdMicro: 3424 * M, price: 171.2, status: "filled", reason: "", pnlMicro: 0, text: "long SOL perp $3,424.00 at 171.2, 1x" },
      { ts: t - 700, by: "ai", action: "short", asset: "BTC", usdMicro: 60000 * M, price: 98000, status: "filled", reason: "", pnlMicro: 0, text: "short BTC perp $60,000.00 at 98000, 2.4x" },
      { ts: t - 800, by: "ai", action: "buy", asset: "JUP", usdMicro: 500 * M, price: 0.82, status: "filled", reason: "", pnlMicro: 0, text: "swapped $500.00 to JUP at 0.82, 1x" },
      { ts: t - 820, by: "start", action: "start", asset: "", usdMicro: 100000 * M, price: 0, status: "started", reason: "", pnlMicro: 0, text: "ranked session 17, diamond, $100,000.00 paper" },
      { ts: t - 850, by: "ai", action: "close", asset: "SOL", usdMicro: 400 * M, price: 166, status: "filled", reason: "", pnlMicro: -12 * M, text: "waiting order: closed SOL perp $400.00 at 166" },
      { ts: t - 900, by: "ai", action: "long", asset: "BTC", usdMicro: 70000 * M, price: 0, status: "refused", reason: "that would put $85,250.00 at work, over 3 times the account ($76,590.00).", pnlMicro: 0, text: "long BTC $70,000.00" },
      { ts: t - 4000, by: "ai", action: "close", asset: "ETH", usdMicro: 2000 * M, price: 3350, status: "filled", reason: "", pnlMicro: 88 * M, text: "take-profit: closed ETH perp $2,000.00 at 3350" },
    ],
    sessions: [
      { no: 16, kind: "session", rank: 3, rankAfter: 3, result: "won", reason: "target", pnlMicro: 1280 * M, pnlBps: 512, startMicro: 25000 * M, startedAt: t - 200000, endedAt: t - 41000 },
      { no: 15, kind: "session", rank: 3, rankAfter: 3, result: "lost", reason: "stop", pnlMicro: -1258 * M, pnlBps: -503, startMicro: 25000 * M, startedAt: t - 300000, endedAt: t - 201000 },
      { no: 14, kind: "session", rank: 2, rankAfter: 3, result: "won", reason: "time", pnlMicro: 120 * M, pnlBps: 240, startMicro: 5000 * M, startedAt: t - 560000, endedAt: t - 301000 },
    ],
    board: [
      { id: "222", name: "moon cat", xHandle: "other", rank: 4, startMicro: 50000 * M, won: 14, lost: 4, seasonPnlMicro: 5200 * M },
      { id: "111", name: "night owl", xHandle: "sample", rank: 3, startMicro: 25000 * M, won: 11, lost: 5, seasonPnlMicro: 1840 * M },
      { id: "333", name: "slow hand", xHandle: "third", rank: 0, startMicro: 1000 * M, won: 1, lost: 6, seasonPnlMicro: -140 * M },
    ],
    markets: {
      perps: Array.from({ length: 45 }, (_, i) => ({ symbol: ["SOL", "BTC", "ETH", "WIF", "BONK"][i % 5] + (i > 4 ? i : ""), price: 174.9 / (i + 1), changePct: (i % 7) - 3, volumeUsd: 9e7 / (i + 1), paper: i % 9 !== 8 })),
      coins: [{ symbol: "jup", name: "jupiter", address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", price: 0.23, changePct: 4.2, marketCapUsd: 7.1e8, tier: "steady" }, { symbol: "wif", name: "dogwifhat", address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", price: 0.412, changePct: -6.1, marketCapUsd: 4.1e8, tier: "hardcore" }],
      predictions: [
        { title: "Bitcoin Up or Down - December 7, 3:15AM-3:30AM ET", category: "crypto", markets: [{ id: "POLY-7628685-0", title: "Up", closes: t + 420, yes: [0.52, 0.51], no: [0, 0] }, { id: "POLY-7628685-1", title: "Down", closes: t + 420, yes: [0.49, 0.48], no: [0, 0] }] },
        { title: "Ethereum Up or Down - December 7, 3:15AM-3:20AM ET", category: "crypto", markets: [{ id: "POLY-7628680-0", title: "Up", closes: t + 40, yes: [0.61, 0.6], no: [0, 0] }, { id: "POLY-7628680-1", title: "Down", closes: t + 40, yes: [0.4, 0.39], no: [0, 0] }] },
        { title: "Fed decision in January?", category: "economics", markets: [{ id: "POLY-5120-0", title: "25 bps cut", closes: t + 4 * 86400 + 7200, yes: [0.58, 0.57], no: [0.43, 0.42] }, { id: "POLY-5120-1", title: "No change", closes: t + 4 * 86400 + 7200, yes: [0.41, 0.4], no: [0.6, 0.59] }, { id: "POLY-5120-2", title: "50+ bps cut", closes: t + 4 * 86400 + 7200, yes: [0.99, 0.2], no: [0, 0] }] },
        { title: "Super Bowl LXI winner", category: "sports", markets: [{ id: "POLY-6001-0", title: "Buffalo Bills", closes: 0, yes: [0.34, 0.33], no: [0.67, 0.66] }] },
      ],
    },
  };
  base.profile = {
    bot: { id: "111", name: "night owl", xHandle: "sample", rank: "gold", rankIndex: 3, stage: "", passed: false, mode: "ranked", wins: 2, losses: 1, won: 11, lost: 5, seasonPnlMicro: 1840 * M, accountMicro: 25000 * M },
    sessions: base.sessions!,
    trades: [
      { ts: t - 300, kind: "pred", asset: "Bitcoin Up or Down - December 7, 3:00AM-3:15AM ET: Up", side: "yes", usdMicro: 19.23 * M, entry: 0.52, exit: 1, pnlMicro: 9.23 * M, by: "settled", sessionNo: 17, openedAt: t - 1200 },
      { ts: t - 4000, kind: "perp", asset: "ETH", side: "long", usdMicro: 2000 * M, entry: 3210, exit: 3350, pnlMicro: 88 * M, by: "take-profit", sessionNo: 17, openedAt: t - 20000 },
      { ts: t - 41000, kind: "spot", asset: "bonk", side: "long", usdMicro: 900 * M, entry: 0.0000231, exit: 0.0000212, pnlMicro: -74 * M, by: "session", sessionNo: 16, openedAt: t - 90000 },
      { ts: t - 90000, kind: "pred", asset: "will sol close above 200 this week", side: "no", usdMicro: 400 * M, entry: 0.62, exit: 0.71, pnlMicro: 58 * M, by: "ai", sessionNo: 16, openedAt: t - 150000 },
      ...[140, -60, 210, 95, -180, 320, 60, -40, 410, 150, -220, 380].map((p, i) => ({ ts: t - 100000 - i * 40000, kind: "perp" as const, asset: "SOL", side: "long", usdMicro: 2000 * M, entry: 170, exit: 171, pnlMicro: p * M, by: "ai" as const, sessionNo: 15 - Math.floor(i / 4), openedAt: t - 120000 - i * 40000 })),
    ],
  };
  base.trades = base.profile.trades;
  const a = base.acct!;

  if (name === "challenge") Object.assign(a, { rank: 4, stage: "challenge", wins: 0, losses: 0, startMicro: 100 * M, equityMicro: 104.2 * M, cashMicro: 60 * M, exposureMicro: 44 * M });
  if (name === "passed") Object.assign(a, { rank: 4, passed: true, startMicro: 50000 * M, equityMicro: 50000 * M, cashMicro: 50000 * M, exposureMicro: 0 });
  if (name === "signer" || name === "signernew") Object.assign(base, { hasKey: false, bot: { ...base.bot!, signer: "96WfVZdFC6cDsFpQTtyiyzosLSkbEZ7yywMwBFKTvFvt" }, pasteLine: pasteLine("https://functions.bounded.sh/apps/sample/api/b/111", { signed: true }) });
  if (name === "signernew") Object.assign(base, { acct: null, positions: [], orders: [], sessions: [] });
  // A $100 account: the same positions and session trades at a tenth of the size, so the numbers add up.
  if (name === "funded") base.positions = base.positions!.map((p, i) => ({ ...p, valueMicro: p.valueMicro / 100, pnlMicro: [7.4, -4.5, 12][i] * M })), (base.trades = base.profile.trades = base.trades.map((x) => (x.sessionNo === 17 ? { ...x, usdMicro: x.usdMicro / 10, pnlMicro: x.pnlMicro / 10 } : x)));
  if (name === "funded") base.pasteLine = pasteLine("https://functions.bounded.sh/apps/sample/api/k/0000000000000000", { funded: true });
  if (name === "funded") Object.assign(a, { stage: "funded", seat: "s1", seatStack: 100, earned: true, steps: 2, startMicro: 100 * M, equityMicro: 124.6 * M, cashMicro: 91.22 * M, exposureMicro: 120 * M, paidMicro: 0, sessionEndsAt: t + 2 * 86400 });
  if (name === "funded") Object.assign(base.profile!.bot, { funded: true, earned: true, accountMicro: 100 * M, paidMicro: 16 * M, houseWon: 1, houseLost: 1, housePnlMicro: 12.4 * M }), Object.assign(base.board[1], { stage: "funded", startMicro: 100 * M, paidMicro: 16 * M });
  if (name === "funded") base.sent = [{ at: t - 19998, kind: "long", tx: "5ampleOpen1111111111111111111111111111111111111111111111111111111111111111111111111" }, { at: t - 3997, kind: "close", tx: "5ampleClose111111111111111111111111111111111111111111111111111111111111111111111111" }, { at: t - 8996, kind: "long", tx: "5amplePos11111111111111111111111111111111111111111111111111111111111111111111111111" }];
  if (name === "climbing") Object.assign(a, { rank: 4, stage: "challenge", seatStack: 1000, wind: "{}", wins: 0, losses: 0, startMicro: 1000 * M, equityMicro: 1000 * M, cashMicro: 1000 * M, exposureMicro: 0 }), (base.positions = []);
  if (name === "earned2") Object.assign(a, { rank: 4, stage: "challenge", seatStack: 1000, wins: 0, losses: 0, startMicro: 1000 * M, equityMicro: 1032 * M, cashMicro: 600 * M, exposureMicro: 440 * M });
  // A quiet start: iron, $100, nothing closed yet and one small position a little down.
  if (name === "quiet") Object.assign(a, { rank: 0, wins: 0, startMicro: 100 * M, cashMicro: 99.98 * M, equityMicro: 99.87 * M, exposureMicro: 20 * M, sessionNo: 3, sessionStartedAt: t - 5400, sessionFills: 1 }), (base.positions = [{ ...base.positions![0], qty: 0.114, valueMicro: 19.89 * M, pnlMicro: -0.11 * M, openedAt: t - 4800 }]), (base.trades = base.profile.trades = base.trades.filter((x) => x.sessionNo < 3)), (base.sessions = base.profile.sessions = []);
  // A trade that closed a moment ahead of this browser's clock.
  if (name === "ahead") base.trades = base.profile.trades = [{ ...base.trades[0], ts: t + 30, openedAt: t - 600 }, ...base.trades.slice(1)];
  if (name === "limit") Object.assign(a, { sessionFills: 0, day: Math.floor(t / 86400), dayStarts: 3, dayOpens: 21 });
  if (name === "seatpassed") Object.assign(a, { passed: true, seat: "s1", seatStack: 1000 });
  if (name === "closing") Object.assign(a, { wind: "{}" });
  if (name === "houseshort") Object.assign(a, { rank: 4, stage: "challenge", seatStack: 5000, wins: 0, losses: 0, startMicro: 5000 * M, equityMicro: 5120 * M, cashMicro: 3000 * M, exposureMicro: 2100 * M });
  if (name === "passedshort") Object.assign(a, { rank: 4, passed: true, seatStack: 25000, startMicro: 25000 * M, equityMicro: 25000 * M, cashMicro: 25000 * M, exposureMicro: 0 }), (base.positions = []);
  if (name === "seatshort") Object.assign(a, { passed: true, seat: "s1", seatStack: 25000 });
  if (name === "hardfull") Object.assign(base, { house: { ...base.house!, hardcoreMicro: 0 } });
  if (name === "housezero") Object.assign(base, { house: { usdcMicro: 0, address: "aNanCC3hHnB5mdr8gjghRYnZExKv9o59RBViGo2j1Aq" } });
  if (name === "funded" || name === "seatpassed" || name === "closing" || name === "climbing" || name === "earned2" || name === "houseshort" || name === "passedshort" || name === "seatshort" || name === "1") Object.assign(base, { house: { usdcMicro: 2480 * M, address: "aNanCC3hHnB5mdr8gjghRYnZExKv9o59RBViGo2j1Aq" }, user: { id: "u1", email: "sample@example.com", address: "4s6trvYd2GsnVy5CMmamJ6iqoMpxHuWYosYRi4W8qync" } });
  if (name === "admin" || name === "admincoins") Object.assign(base, { bot: { ...base.bot!, id: "3171901618" } }), name === "admincoins" && (a.coins = true);
  if (name === "nolives") Object.assign(a, { sessionFills: 0, lifeAt: t - 3600, lives: 0, postId: "" });
  if (name === "nokey") Object.assign(base, { hasKey: false, pasteLine: "" });
  if (name === "new") Object.assign(base, { acct: null, positions: [], orders: [], sessions: [] });
  if (name === "nox") Object.assign(base, { x: null, bot: null, acct: null });
  if (name === "nobot") Object.assign(base, { bot: null, acct: null });
  if (name === "connect") Object.assign(base, { bot: null, acct: null, setup: "connect" });
  if (name === "made") Object.assign(base, { setup: "connect" });
  if (name === "approve" || name === "approvenew") Object.assign(base, { approve: "a".repeat(64) });
  if (name === "approvenew") Object.assign(base, { bot: null, acct: null });
  if (name === "approveout") Object.assign(base, { approve: "a".repeat(64), user: null, x: null, bot: null, acct: null });
  if (name === "connected") Object.assign(base, { setup: "connected", hasKey: false, pasteLine: "" });
  if (name === "out") Object.assign(base, { user: null, x: null, bot: null, acct: null });
  // Two practice bots in the switcher. ?sample=practice opens the first: one finished round, one open position.
  Object.assign(base, { trading: base.bot, practice: [{ id: "111-p1", name: "dip buyer", xId: "111", createdAt: t - 2 * 86400 }, { id: "111-p2", name: "news only", xId: "111", createdAt: t - 86400 }] });
  if (name === "practice") {
    Object.assign(base, { bot: base.practice![0], pasteLine: pasteLine("https://functions.bounded.sh/apps/sample/api/k/1111111111111111"), sent: [] });
    Object.assign(a, { name: "dip buyer", xHandle: "sample", ownerId: "u1", mode: "practice", rank: 0, wins: 0, losses: 0, won: 0, lost: 0, seasonPnlMicro: 0, startMicro: 5000 * M, cashMicro: 4612.4 * M, equityMicro: 5038.4 * M, exposureMicro: 400 * M, seq: 12, stopped: false, sessionNo: 2, sessionStartedAt: t - 7200, sessionEndsAt: 0, sessionFills: 3 });
    base.positions = [{ ...base.positions![0], qty: 2.3, valueMicro: 402.3 * M, pnlMicro: 8.5 * M, openedAt: t - 3600 }];
    base.sessions = [{ no: 1, kind: "practice", rank: 0, rankAfter: 0, result: "ended", reason: "restart", pnlMicro: -41 * M, pnlBps: -410, startMicro: 1000 * M, startedAt: t - 90000, endedAt: t - 7300 }];
    base.trades = [
      { ts: t - 1800, kind: "perp", asset: "ETH", side: "long", usdMicro: 1500 * M, entry: 3210, exit: 3275, pnlMicro: 30.4 * M, by: "ai", sessionNo: 2, openedAt: t - 6000 },
      { ts: t - 20000, kind: "perp", asset: "BTC", side: "short", usdMicro: 800 * M, entry: 98000, exit: 99500, pnlMicro: -12.2 * M, by: "ai", sessionNo: 1, openedAt: t - 60000 },
      { ts: t - 7300, kind: "perp", asset: "SOL", side: "long", usdMicro: 500 * M, entry: 171, exit: 165, pnlMicro: -28.8 * M, by: "session", sessionNo: 1, openedAt: t - 30000 },
    ];
    base.orders = [
      { ts: t - 3600, by: "ai", action: "long", asset: "SOL", usdMicro: 400 * M, price: 171.2, status: "filled", reason: "", pnlMicro: 0, text: "long SOL perp $400.00 at 171.2, 1x" },
      { ts: t - 1800, by: "ai", action: "close", asset: "ETH", usdMicro: 1500 * M, price: 3275, status: "filled", reason: "", pnlMicro: 30.4 * M, text: "closed ETH perp $1,500.00 at 3275" },
      { ts: t - 7200, by: "start", action: "start", asset: "", usdMicro: 5000 * M, price: 0, status: "started", reason: "", pnlMicro: 0, text: "practice round 2, $5,000.00 paper" },
    ].sort((x, y) => y.ts - x.ts) as State["orders"];
  }
  // ?sample=board: 60 ranked bots, the person's own at place 40, to see the pages and its row leading each one.
  if (name === "board") base.board = Array.from({ length: 60 }, (_, i) => i === 39 ? { ...base.board![1], rank: 1, wins: 0 } : { id: `b${i}`, name: `bot ${i + 1}`, xHandle: `x${i + 1}`, rank: i < 10 ? 4 : i < 25 ? 2 : i < 45 ? 1 : 0, wins: 0, startMicro: 1000 * M, won: 60 - i, lost: i % 5, seasonPnlMicro: (600 - i * 20) * M }) as State["board"];
  if (name === "empty")Object.assign(base, { positions: [], orders: [], sessions: [], trades: [], board: [], profile: { ...base.profile!, sessions: [], trades: [] } });
  // The balances this browser saw over the last 15 minutes, ending near the balance now.
  if (base.acct && !location.search.includes("fresh")) base.seen = { no: a.sessionNo, at: Array.from({ length: 60 }, (_, i) => [t - 900 + i * 15, Math.round(a.equityMicro * (1 + (0.004 * Math.sin(i / 5) - 0.003) * (1 - i / 60)))] as [number, number]) };
  return base;
}
