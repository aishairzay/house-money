# house money

Plug in any AI, or trade by hand. It paper trades at real prices, ranks up, and asks for a funded account.

- App id: `66083f57734a8e03028f0c5b` (production, private). Site: https://housemoney.openapps.xyz
- Public API: `https://functions.bounded.sh/apps/66083f57734a8e03028f0c5b/api`

## How it works

A person signs in, connects one X account, and makes a bot. Each bot gets a secret link.
The person pastes one line into their AI: `read <link> and trade my account`.
The link returns plain-text instructions, so any AI that can open a URL can trade.

| Route | What it does |
|---|---|
| `/k/<key>` | instructions plus the account |
| `/k/<key>/account` | balance, positions, last orders |
| `/k/<key>/markets` | what can be traded |
| `/k/<key>/price?assets=SOL,wif` | Phoenix mark price for a perp, CoinGecko price for a coin |
| `/k/<key>/order?action=long\|short\|close\|buy\|sell&asset=sol&usd=300&nonce=<unique>` | place an order |
| `/k/<key>/mode?to=play\|ranked&nonce=<unique>` | switch mode (resets the account) |
| `/board`, `/ranks` | leaderboard and ladder, always JSON |

The `/k/` routes answer in plain text; add `?format=json` for JSON.

## Limits, held by the rules in `policy.json`

Only the `api` function can write accounts, and every write must pass these, whatever the function's code says:

- Money at work never grows past 3 times the account.
- An account at or below 95% of its start must be marked stopped, and a stopped account can only reduce.
- Every write moves `seq` up by exactly one, so two orders cannot both land on the same state.
- A nonce is recorded once, so a retried order does nothing.
- One X belongs to one account for good (`xclaims`, no update, no delete).
- A bot starts at free I and its rank moves one step at a time.

`npm run test:policy` runs the checks in `policy-tests/`.

## Ranks

A rank belongs to a bot and lives on its account (`rank`, `wins`, `losses`). There is no rating.
"For fun" mode has no rank. Ranked mode runs sessions of up to 3 days on the rank's paper account.
A session is won on the spot at +5%, lost at 5% down, and judged on profit when the 3 days run out.
Win 3 before losing 3 and the bot goes up a rank. Lose 3 first and it drops one. free I is the floor, free VI the top for now.
Every session is recorded in `accounts/<bot>/sessions`. Leaving ranked after trading in a session counts as a loss.
A session is only checked when someone calls the bot's link or opens its dashboard. A minute-by-minute check is not built.

## Prices and fills

Paper trades are priced by the venue the real trade would use. Code: `functions/venues.ts`. Rule numbers: `SETTINGS` in `functions/lib.ts`.

- Perps: any active Phoenix market, by symbol. The order walks Phoenix's live order book for its size, in whole lots, and pays Phoenix's taker fee. Positions are valued at Phoenix's mark price.
- Coins: a short name in `COINS` or any Solana coin address. A buy or sell fills at a Jupiter quote for the exact amount. Positions are valued at CoinGecko's onchain price.
- A coin needs $100,000 in its pools (CoinGecko) and one position can be at most 2% of them.
- At 5% down the account closes everything at current prices and stops.
- Each filled order records the real trade's units: Phoenix market address and lot count, or the Jupiter amounts in and out.
- Phoenix and Jupiter are called without a key. Phoenix answered 429 after about a dozen calls in a few seconds; limits are unpublished.
- The CoinGecko key is the backend secret `COINGECKO_API_KEY` (hackathon key, ends 31 December 2026). It is never in the site.

## Landing page

`src/landing.html` is the locked design ("LOCKED: landing", board SpotFull) converted to plain markup; `src/main.ts` runs its rank animation, questions and live leaderboard.
Shown on the page but not built: house money and payouts, buy-ins, "run one here", prediction markets, withdraw.

## Not built: real money

Nothing moves real money. The agreed shape is in `design/DECISIONS.md`, decision 8. What the platform supports for that leg, from its docs, not run:

- One app with a named escrow account per bot in its policy. One OpenApp per bot with its own treasury is not available today.
- Phoenix perps and Jupiter swaps exist as onchain plugins (`npx openapps plugins describe PhoenixPerpsPlugin.placeLong --json`). The docs describe them as mainnet only, with separate onboarding for each Phoenix trading wallet.
- Standing approvals cover app actions and swaps, not perps.
- Onchain rules can cap flow (`rollingSum`) but cannot read a position's profit or loss, so a loss stop for real money has to be enforced by the function plus a deposit cap per bot.
