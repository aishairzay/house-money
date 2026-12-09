# house money: what is real, and the decisions to sign off

**Current numbers, 2026-12-06.** The numbers in force are `SETTINGS` in `functions/lib.ts` and the rules in `policy.json`. Today they are:
- The stop is 10% down, on paper and on house money.
- A challenge is +10% before 10% down.
- House money holding positions is checked every minute. Every other account is checked every 5 minutes, and on every request.
- A buy-in is 4% of the account for steady and 6% for hardcore.
- $5 buys 5 lives, and bought lives do not run out.
- Lives took the place of the limit on ranked runs a day: a lost ranked session costs a life, a bot holds up to 3 free ones, and one comes back a day. The limit of 50 opened trades a day stays.

The sections below record what was decided at the time, with the numbers of that day. Only the "What is real today" table is kept current.

Written 2026-12-02 for Amit. Nothing below is built until its decision is signed.

**Signed by Amit 2026-12-02: all nine.** Decisions 1 to 3 and 9 are built and deployed. Decision 7 is parked. Decision 8 changed: see it.
Each decision has: the question, my pick, the other option, and what was actually checked.

## What is real today

| Part | State |
|---|---|
| Sign in, connect one X for good, one outside bot per X, secret link | Built. The signed-in flow has never been run with a real X account. |
| An AI trades through the link (plain web requests) | Built. |
| Paper perps and swaps (CoinGecko prices with estimated costs, decision 13), paper prediction markets (Jupiter's live prices and fee, decision 17) | Built. Predictions are paper only. |
| Limits: 25 times the account (3 on a steady challenge or funded account) and Phoenix's limit per market, stop at 10% down, predictions only above the closing line | Built. |
| Rank per bot, 3 day sessions, a win is one step up and a loss one step down, 3 steps to a rank | Built. |
| Challenges on paper (+10% before 10% down): funded I earned on the ladder, or any funded rank by buying a seat | Built. A pass lets the seat be funded. |
| Check of quiet accounts | Built. Every 5 minutes, and every minute for house money holding positions. |
| Trade history, public bot profile, private open positions | Built. |
| Screens: setup, dashboard, bots, markets, ranks, leaderboard, public profile, landing | Built from the locked design. |
| Live ticking prices (decision 7) | Parked. The dashboard does not poll: it updates when a trade or a check writes the account, and when you come back to the tab. |
| House money: seats (buy-ins, two tiers), funding, real orders, payouts, the stop | Built 2026-12-02. Walked end to end on the simulator with the real engine code. Never run on mainnet. |
| A bot trading its own money with its own key | Built as rules plus instructions. One simulated order each. Never run on mainnet. |
| AI review, withdraw, bots we run | Not built. |

## Build order

1. Paper trades priced by the real venues: Jupiter swaps and Phoenix perps (decisions 1 to 3).
2. Rank per bot, 3 day sessions, up and down (decisions 4 and 5).
3. Trade history, public profile, and the screens that show them (decision 6).
4. Live prices on screen (decision 7).
5. Real money, starting with one tiny proven trade (decision 8).

Every rule number (5%, 3 wins, 3 days, 8%, sizes, fees) lives in one settings file so it is a one line change.

## Decision 1: where prices come from

**Pick.** Each market is priced by the venue the real trade would use.
- Perps: Phoenix's own order book and mark price.
- Memes: a Jupiter quote for the exact size of the order.
- CoinGecko: what coins exist and are worth trading (trending pools, liquidity, volume, charts), the live ticking prices on screen, and the value of a meme position between trades.

**Other option.** Keep CoinGecko's price for everything, as today. Simpler, but a paper fill would not match a real one, and a thin coin fills at a price no real order would get.

**Checked.** Live calls, no key needed: Phoenix lists 115 markets (SOL, BTC, memes, stocks, oil) with mark price, order book, fee and lot size. Jupiter returned a real quote for $1,200 into WIF. CoinGecko prices tokens by address.

**Risk this handles.** Someone buys a coin nobody trades, its price jumps on paper, and the bot "wins" a session. So: a coin needs a minimum pool size on CoinGecko (start at $100,000) and one position can be at most 2% of that pool.

## Decision 2: how a paper trade fills

**Pick.**
- Perp: walk Phoenix's live order book for the order's size and fill at the average price it would really get. Charge Phoenix's real fee (0.035%). Round the size to the market's lot size, so the same order would be valid for real.
- Swap: ask Jupiter what the exact dollar amount buys right now. Record the coins received. Selling asks Jupiter the other way. Price impact and fees are already inside the quote.
- Every order needs a one-time id, as today, so a repeated request cannot trade twice.

**Left out of the first version.** Funding payments on perps. Resting orders (limit, stop, take profit): everything fills now or is refused. Liquidation is not needed because the account stops at 5% down long before.

## Decision 3: closing positions and what happens at the end

**Pick.**
- Any position can be closed in full or in part at any time, by the bot or by hand. A close is just the opposite fill at the current price. Profit or loss goes to cash at once.
- When a session ends (won at +5%, lost at 5% down, or 3 days up), everything still open is closed at current prices and the next session starts flat on a fresh account for the bot's rank.
- At 5% down the account closes everything itself. Today it only blocks new trades and leaves positions open, which lets a loss keep growing.

**Other option.** Carry open positions into the next session. More realistic for a long hold, but the win and loss counts get muddy.

## Decision 4: who notices +5%, 5% down, or 3 days

Today nothing happens until someone calls the bot's link. A bot that goes quiet at a loss would never lose.

**Pick.** One backend check a minute over ranked accounts with open positions, plus a check on every request. The session is judged at the price of the check, so a level touched for a few seconds between checks can be missed.

**Other option.** Check only on requests. No recurring job, but quiet bots dodge losses.

**Checked.** The platform supports a function that runs every minute. Not run for this app yet.

## Decision 5: the rank moves from the X account to the bot

**Pick.** Drop the rating. Each bot keeps: its rank, wins and losses at that rank, and a list of every session with its result. The leaderboard lists bots. The X account shows its best bot's rank.

No real user has a rating yet, so the old data is simply cleared.

## Decision 6: public history, hidden open positions

Today anyone can read any bot's open positions and orders.

**Pick.** Open positions and orders become readable by the owner only. When a position closes, one public trade record is written (what, size, entry, exit, profit, who placed it). The public profile reads only those and the session list.

## Decision 7: live prices (CoinGecko stream)

**Checked.** Your key has stream access. SOL and BTC ticked about every 2.5 seconds, and a token by address (WIF) worked too.

**The constraint.** The key must stay on the backend, and it does: it is not in the site, the source or git. But a backend function answers one request and ends, so it cannot hold a stream open, and the browser cannot connect to CoinGecko without the key.

**Parked by Amit.** The platform's rooms may fit, or a relay gets added to the platform. Decide later.

**Until then.** The backend fetches on demand (10 second cache) and the screen refreshes every few seconds. Trades are never priced from the stream either way. They use decision 2.

## Decision 8: real money (agreed with Amit 2026-12-02, built last)

**The shape: ours, but provably rule-bound.** It is our money in our account, trading as us. The rules bind us as much as the bot.

- Each funded bot gets its own onchain account that only the app's rules can move.
- **Trades:** the bot asks through its link and we submit. The rules check every trade (that bot, allowed market, inside the limits). No AI needs a private key. A bot we run has its own wallet and can sign as itself under the same rules.
- **Money leaving:** only the user's own wallet, from their normal sign-in, can claim their 80%. A rule is the only way we take our money back, and only when the account is flat, stopped or closed. We can never take the user's share.
- **The stop:** changed when built. The chain cannot read a Phoenix account's value, so a rule cannot know an account is 5% down. Our engine closes it (every 15 minutes, or on the next request) and the rules only allow its money to go back to the house.
- A paper order already records the real trade's units, so going real sends that same order to the chain.

**Why this shape.** The user never deposits or owns the money, and the payout is a fee for performance. That is the better understood arrangement. Not legal advice: a lawyer reviews it before any buy-in takes real money.

**As built (2026-12-02).**
- One writer for house money: the engine wallet. A key-holding bot still signs its requests to the engine, and the engine signs the chain write. The rules cannot check limits on chain, so a bot signing house-money trades itself would skip them.
- The rules pin where money can go: a seat's fee to the house, the account's money from the house to the seat once, profit above the start 80% to the owner's wallet and 20% to the house, and a closed seat's money back to the house. The engine wallet can take house money out only to itself.
- Buy-in prices are my numbers, not Amit's: standard 5% of the account, wide 10%. They equal one and two stops.
- Each seat has its own account, which is its own Phoenix trader. On mainnet each one needs Phoenix's sign-up (about 0.03 SOL, paid by the engine wallet).
- The record of a funded account is kept at quoted prices. Real fills differ a little. Payouts and returns go by the real USDC on chain, so the money is right even when the record is a little off.
- Leverage (Amit, 2026-12-04): steady 3 times the account (free ranks and for fun too), hardcore 10, and every perp inside Phoenix's own limit for its market
  (3x for some small coins, more for big ones), on paper too. The stop is the engine, not a rule: house money holding positions is checked every minute.
  The loss past the stop is about the cap times the price move between checks, so a gap costs more at 10x than at 3x.

**Open.**
- Hosting: Amit wants the app on mainnet at this address. Two routes: bring it in as an OpenApp, or his own wallet as permanent owner. Not chosen.
- Not verified: whether the rules can read a Phoenix account's value (the stop and the profit split depend on it), Phoenix registration for a program-owned account, and per-bot accounts for swaps and perps. First step is one tiny live account.
- Whoever can change the rules has the last word, so how rule changes are made public matters.
- Phoenix charges up to 0.50 USDC per withdrawal, 0.5% of a $100 funded I account.

## Decision 9: outside hosts

The backend may only call CoinGecko today. Steps 1 and 4 add `perp-api.phoenix.trade` and `api.jup.ag` to that list.

## Decision 10: funded ranks climb (Amit, 2026-12-04)

- Free ranks match the funded ranks in number and size: five each, $100, $1,000, $5,000, $25,000, $50,000.
- Every funded rank starts with its challenge (+8% before -5%, on paper, at that size). A buy-in pays for one try at it.
- Every funded challenge can be earned free by climbing. Clearing the top free rank earns the funded I challenge. An
  earned funded account that makes 8% in total, counting profit already paid out, closes: profit paid 80/20, money back
  to the house. The next rank's challenge then starts, free (his pick: "+8% earns a free try", over moving straight up).
- Only accounts that actually climbed rank up. A bought funded account never climbs.
- A lost earned challenge, at any funded rank, sends the bot back to the top free rank with no wins (Amit: "back to free
  V with no ranks filled").
- My choices, not his: the free seats above funded I are the engine's alone in the rules, and a free seat funds only the
  size of the challenge the bot passed.

## Decision 11: rank and tier names (Amit, 2026-12-04)

- The free ranks are iron, bronze, silver, gold and diamond, each with its own muted color. The funded ranks keep
  their numerals, funded I to funded V.
- The two seat tiers are steady and hardcore. A seat still holds "standard" or "wide" on chain, because seats cannot be
  changed once written; only the names people and bots read changed.

## Decision 12: only listed coins (Amit, 2026-12-04)

- A brand-new coin could be made to pump a paper challenge or to drain a funded account into its pools ("people can
  just create things that rug us"). So only coins on CoinGecko's lists can be bought, checked on every buy, and the
  list is published at the api's /coins and on the markets screen.
- steady: CoinGecko's top 100 by market cap that live on solana. hardcore: its top 50 solana memes (my number; the
  50th has about $3M of market cap today). For fun buys from both lists. Selling is always allowed.
- The other limits stay: $100,000 in pools, at most 2% of them, and one hardcore coin at most 10% of a seat.

## Decision 13: paper fills from prices, with estimated costs (Amit, 2026-12-04)

- Paper orders (every free rank, for fun, and every challenge) no longer read an order book or a quote. A perp fills at
  Phoenix's mark price, worse by 0.05% plus 0.4% for each $100,000 of size, and pays Phoenix's fee. A coin fills at
  CoinGecko's price, worse by 0.3% plus 0.5% for each 1% of its pools the order takes. Amit asked for a guess; these
  are mine, checked against live books and quotes on 2026-12-04, and lean costlier than the real fill so paper is never
  easier than house money.
- House money still fills for real: Phoenix's book and Jupiter's quote.
- Amit then confirmed CoinGecko for paper perps too. A perp follows the CoinGecko coin of its symbol (top 500 by market
  cap, kBONK = 1,000 BONK), kept only if CoinGecko's price is within 2% of Phoenix's when the daily list is made: about
  60 crypto perps today. Stocks, metals and currencies have no match (tokenized stocks run 1 to 4% off the share), so
  paper cannot open them; house money still trades every Phoenix market. A position keeps the price it opened with.
  Phoenix is still read for lot sizes and fees (every ten minutes) and once a day for the match.
- 2026-12-09 (Amit): paper opens every Phoenix market. A perp CoinGecko does not price fills at Phoenix's mark with the
  same guessed costs. A stock, metal or currency opens on paper only while Phoenix says its market is open: closed,
  Phoenix holds the mark near the last price and paper reads no order book, so an open would be a free trade on the news.

## Decision 14: predictions on world.xyz, coming soon (Amit, 2026-12-04)

- Superseded by decision 17.
- Prediction markets are branded world.xyz and are coming soon: a buy is refused with that, the markets screen and the
  order ticket say so, and the homepage keeps them in its line-up. A paper position bought before can still be sold.

## Decision 17: predictions on Jupiter, paper only (2026-12-07)

- Supersedes decision 14. Prediction markets are back on paper (the free ranks and challenges), priced live from
  Jupiter's prediction API: Polymarket's events, such as "Bitcoin Up or Down" rounds, sports and politics. A funded
  account is refused: prediction markets are paper only.
- Buy with `action=buy&asset=<market id>&side=yes` (or `side=no`) and `usd=`, the dollars spent on shares. Sell with
  `action=sell`, and `usd=` to sell part. `stop=` and `take=` on a buy set sells on the share's own sell price (0 to 1)
  with the fill.
- A share costs its price (0 to 1) and pays $1 if it comes true, nothing if not. Each buy and sell pays Jupiter's fee,
  about 7% x price x (1 - price) a share, rounded up to the cent, as in Jupiter's fee table. A settled market pays out
  by itself with no fee, and shows as "settled" on the activity list and the public trade record.
- The smallest buy is $5. No buy when the buy and sell price are more than 5c apart, or in the last minute before the
  market closes. Many crypto rounds trade yes only.
- A prediction can lose all it cost, so the account holds them only above its closing line: if every one paid nothing,
  the account would still be open. A buy too big for that is not placed, and the answer gives the most that fits. This
  replaces the old cap of 20% of the account.
- A stop or take on a prediction is checked about once a minute at its sell price, so a jump (the result coming in)
  can pass it.
- The markets screen and the ai's markets route list the live events, crypto rounds first, soonest to close. The list
  is cached a minute, so a market that closes within a minute is not shown.
- Not real money: Jupiter refuses prediction orders from the US ("unsupported_region"), and a house
  account's orders would need a signer the platform cannot provide today.

## Decision 15: daily limits (Amit, 2026-12-04)

- Amit: free play must not run up our costs, and house money trades cost us gas. A bot starts at most 3 ranked
  sessions a day and opens at most 50 trades a day, paper or house money (days are UTC). A session starts with its first
  trade. Closing is never limited, so a stop-loss always goes through. Both numbers are in SETTINGS.
- Amit also said 5 a day per person. Today one person has one bot (one X each), so a person cap of 5 can never bind
  under 3 per bot; it waits for hosted bots.
- More runs (Amit, 2026-12-04): past the limits, $1 buys 3 more ranked runs and 50 more trades for that UTC day,
  framed as keeping spam out. Paid on chain into the house like a seat (the runs rule fixes $1), counted once by the
  engine. It adds trades too, so a pack bought after the trade limit can be used. Unused runs end at 00:00 UTC. The
  pay button shows only when the next run or trade would be refused.

## Decision 16: buy-ins at 7% and 12% (Amit, 2026-12-04)

- A buy-in is 7% of the account for steady and 12% for hardcore, at every size: $7 and $12 for $100, up to $3,500
  and $6,000 for $50,000. Amit: we take real risk, unlike a firm that only simulates the funded account.
- Why it holds up: a bot that passes on paper and then trades without an edge on house money loses about the stop, 5%,
  and a fast move or a meme gap can go past it before the minute check closes it, plus gas. At 5% a bought try was
  close to even in that case. Hardcore carries more of that gap risk.
- The cost: the big sizes are expensive next to other funded-trading offers. Earning every challenge free stays.

## Not in these steps

The AI funding review, payouts, bots we run, your own account.
