// The shapes every screen reads. Money is in millionths of a dollar ("micro") unless the name says otherwise.

export type Account = {
  name: string; xHandle: string; ownerId: string;
  mode: "ranked" | "practice";         // "practice": a practice bot's account. no rank, no lives, never house money
  rank: number;                        // 0 = iron ... 4 = diamond
  tier?: "" | "wide";                // "wide" is the hardcore tier, as a seat holds it on chain. everything else is steady
  stage?: "" | "challenge" | "funded"; // "challenge" = a challenge is running on paper (+10% before -10%). "funded" = house money, real trades
  passed?: boolean;                    // has passed a challenge, so its seat can be funded
  seat?: string; seatStack?: number;   // the seat this bot holds (an id on chain) and its size in dollars; an earned challenge has a size and no seat
  wind?: string;                       // set while a funded account is being closed on chain, at its stop or when it climbs
  paidMicro?: number;                  // profit paid out to the owner's wallet so far
  earned?: boolean;                    // a funded account from an earned challenge: it climbs when it closes 10% or more up. a bought one does not
  wins: number; losses: number;        // wins is the step within the rank, 0 to 2. losses is no longer counted
  won: number; lost: number;           // sessions over the whole season
  seasonPnlMicro: number;
  startMicro: number; cashMicro: number; equityMicro: number; exposureMicro: number;
  seq: number;                         // goes up with every fill and every session change
  stopped: boolean;                    // true only between a stop on phoenix leaving a funded account at its line and that account ending
  sessionNo: number; sessionStartedAt?: number; sessionEndsAt: number; sessionFills: number;  // unix seconds
  day?: number; dayOpens?: number; postDay?: number;  // today (unix days, utc) and the trades opened in it; the day of the last counted post
  coins?: boolean; testPass?: boolean; lifeAt?: number; lives?: number; postId?: string; boost?: boolean;     // lives: the free ones are counted from lifeAt (unix seconds), and `lives` are bought or given
  steps?: number;                      // on house money: how many steps of profit the closing line has moved up
};
export type Position = { id: string; kind: "perp" | "spot" | "pred"; asset: string; side: "long" | "short" | "yes" | "no"; ref: string; qty: number; entry: number; mark: number; valueMicro: number; pnlMicro: number; openedAt?: number };
export type Order = { ts: number; who?: string; by: "ai" | "you" | "stop" | "start" | "settled"; action: string; asset: string; usdMicro: number; price: number; status: "filled" | "refused" | "set" | "moved" | "cancelled" | "started"; reason: string; pnlMicro: number; text: string };
export type Session = { no: number; kind?: "session" | "challenge" | "funded" | "practice"; rank: number; rankAfter: number; step?: number; stepAfter?: number; result: "won" | "lost" | "draw" | "ended"; reason: "target" | "stop" | "time" | "left" | "restart"; pnlMicro: number; pnlBps: number; startMicro: number; startedAt: number; endedAt: number };
// One real order the engine sent to Phoenix for a house-money account, as Bounded stores it: when (unix seconds),
// which way ("long", "short" or "close"), and the Solana transaction it went out in.
export type Sent = { at: number; kind: string; tx: string };
export type Trade = { ts: number; who?: string; kind: "perp" | "spot" | "pred"; asset: string; side: string; usdMicro: number; entry: number; exit: number; pnlMicro: number; by: "ai" | "you" | "stop" | "session" | "stop-loss" | "take-profit" | "settled"; sessionNo: number; openedAt: number };
// One connected ai: the hash of the key it holds, the name it gave itself, and whether the owner turned it off.
// "first" stands for the one link of a bot connected before a bot could have several.
export type Link = { hash: string; name: string; off: boolean; createdAt: number };
export type Bot = { id: string; name: string; xId: string; createdAt?: number; signer?: string; keyHash?: string };  // signer: the bot holds its own key (its solana address). it signs its requests, so there is no link
export type BoardRow = { id: string; name: string; xHandle: string; rank: number; startMicro: number; won: number; lost: number; seasonPnlMicro: number; stage?: string; paidMicro?: number };
export type Markets = {
  perps: { symbol: string; price: number; changePct: number; volumeUsd: number; paper: boolean }[];
  coins: { symbol: string; name: string; address: string; price: number; changePct: number; marketCapUsd: number; tier: "steady" | "hardcore" }[];
  // jupiter's prediction markets. yes and no are [buy, sell] in dollars a share, 0 where that side does not trade. closes: unix seconds, 0 if unknown
  predictions: { title: string; category: string; markets: { id: string; title: string; closes: number; yes: [number, number]; no: [number, number] }[] }[];
};
export type Profile = {
  bot: { id: string; name: string; xHandle: string; funded?: boolean; paidMicro?: number; rank: string; rankIndex: number; stage: string; passed: boolean; mode: string; wins: number; losses: number; won: number; lost: number; seasonPnlMicro: number; houseWon?: number; houseLost?: number; housePnlMicro?: number; earned?: boolean; accountMicro: number; seatStack?: number };
  sessions: Session[]; trades: Trade[];
};

export type State = {
  known: boolean;                      // we know whether the person is signed in
  user: { id: string; email?: string; address?: string } | null;
  x: { id: string; handle: string } | null;   // the connected X account
  xError: string;
  bot: Bot | null;                     // the bot being shown: a practice bot only on its own page, the trading bot everywhere else
  trading: Bot | null;                 // the person's outside bot (one per X). null until they make it
  practice: Bot[];                     // the owner's practice bots, <x id>-p1 to -p3. paper only, never house money
  addPractice?: boolean;               // the small form for one more practice bot is showing
  setup: "" | "choose" | "connect" | "connected";  // which setup step is showing. "connected": an ai was just connected
  approveName: string;                 // the name that ai gave itself
  links: Link[];                       // the ais connected to the bot
  menuOpen?: boolean;                  // on a phone, the top links are showing
  linksOpen: boolean;                  // the list of connected ais is showing
  approve: string;                     // the hash of a key an ai asked to connect (from /app/connect?key=), until the person decides
  hasKey: boolean;                     // this browser holds the bot's link, so it shows the prompt. false for a bot that holds its own key
  pasteLine: string;                   // what the person pastes into their ai (pasteLine in ui.ts)
  acctRead?: boolean;                  // the shown bot's account has been read once, so a null acct means it has none yet
  acct: Account | null; positions: Position[]; orders: Order[]; sessions: Session[]; trades: Trade[];
  sent: Sent[];                        // house money: the real orders sent for the seats the bot has used
  seen: { no: number; at: [number, number][] };  // the running session's number, and the balance at current prices each time this browser asked: [unix seconds, micro]
  board: BoardRow[];                   // ranked bots, best first
  boardPage?: number;                  // the leaderboard page being shown, from 0
  removeAsk?: boolean;                 // remove (a practice bot) was pressed once and waits for the second press
  markets: Markets | null;
  house?: { usdcMicro: number; hardcoreMicro?: number; address: string; out?: { accounts: number; startMicro: number; equityMicro: number; closing: number } } | null;   // undefined until first read, null when unknown. what the house account holds, read live
  own: { usdcMicro: number; perpsMicro: number } | null;  // what a key-holding bot's own wallet holds, read live
  pendingSeat: string; mine: { usdcMicro: number } | null;                 // a seat this browser paid for that the bot does not hold yet
  profile: Profile | null;             // the public profile being viewed, null while loading
  moreOrders?: boolean;                 // there are older orders than the ones shown
  sendAsk?: string;                    // a send out of the wallet, said back once and waiting for the second press
  quitAsk?: boolean;                    // quit (or start again, on a practice bot) was pressed once and waits for the second press
  msg: string;                         // last result line from the backend, shown once
  busy: boolean;
  now: number;                         // unix seconds, refreshed every second for timers
};

// What a screen may put in markup to make things happen. Nothing else is wired.
//   <a href="/app/markets" data-nav>          go to another screen without a page load
//   data-act="signin" | "signout" | "connectx"
//   data-act="setup" data-to="choose|connect" move between setup steps
//   data-act="newbot"                         makes the bot, reads the input with id="botname"
//   data-act="newlink"                        makes one more link for the bot, for another ai. the others keep working
//   data-act="links"                          shows or hides the connected ais
//   data-act="linkoff|linkon" data-hash       turns one connected ai off or on
//   data-act="setsigner"                     the bot holds its own key from now on, reads the input with id="signer" (its solana address)
//   data-act="copy"                           copies state.pasteLine
//   data-full="<the whole line>"              on a box that shows a short preview: copying the preview by hand gives the whole line

//   data-act="seat" data-stack="100" data-tier="standard|wide" (steady or hardcore, as stored on chain) data-fee="5"   buys one try at a funded rank's challenge with the signed-in wallet
//   data-act="useseat"                        starts the challenge or the funded account for the seat the bot holds
//   data-act="fund"                           starts the funded account after a passed challenge the bot earned
