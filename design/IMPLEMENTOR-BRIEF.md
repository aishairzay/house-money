# house money: brief for the implementor

Written 2026-12-02 from Amit's decisions in the design session. This says what the product now is and where the current build differs. How you build it is yours to decide.

## Read these

- `design/DESIGN.md`: the locked look (font, colours, animation), copy rules, and the list of what Amit decided versus what is a placeholder.
- `design/APP-BRIEF.md`: the product rules in full and the sample account state every screen shares.
- `design/landing.dc.html` and `design/app/*.dc.html`: the locked landing and 23 app screens. They are design artboards, not app code. The markup and inline styles are the source of truth for layout, copy and style.
- Live view of all screens: [https://claude.ai/artifact/YXq3hTE5NUjLCuCXAHz7Q4](https://claude.ai/artifact/YXq3hTE5NUjLCuCXAHz7Q4) (page "LOCKED: app").
- `OPENAPPS.md`: what is built today and the platform limits.

## The product in one paragraph

A person signs in, connects one X account, and puts an AI to work trading. The AI is either their own (they paste one prompt into it) or a bot they describe in plain words that we run. It trades memes on solana, perps on phoenix and prediction markets, and the person can trade the same account by hand. Every bot starts on paper, ranks up and down a ladder of 11 ranks, and past the free ranks it trades house money (ours, real) and the person keeps 80% of the profits.

## What Amit decided (build to these)

1. **A rank belongs to a bot, not to the person.** Every bot has its own rank, its own ranked account and its own record.
2. **Many bots play ranked at once.** No cap, no "ranked slot".
3. **One outside bot per X account** (bring your own AI), plus any number of bots run by us.
4. **Ranks go down as well as up**, and the limits both ways must be plain on screen.
5. **A session lasts up to 3 days and can be won early.**
6. **Memecoins and prediction markets are real parts of the product**, tradable by the bot and by hand. Any coin on solana.
7. **Every bot has a public profile**: every trade it made and every session it entered, plus its rank history.
8. **The leaderboard shows results only.** It never shows or hints whether a rank was bought. It does show bots at a loss.
9. **Buying in buys a try at a rank's challenge, not the money.** It is not refunded. Look at how other similar prop firms do a buy in -> challenge -> funded. we want the same setup essentially when you buy in. same for even if you didn't buy in, you have to win a challenge to get funded. like one last challenge essentially. and if you don't you go back down. its like an extra tier within each funded tier. don't have to show it too much though on landing at least. but it should be clear elsewhere. also on landing even it should be clear that your 'buy-in' gets you a challenge to get that tier still.
10. One X per account, for good. Sign in first, then connect X. Then that X can't be connected again to someone else's account.
11. Name: "house money" is still a working name.

## Internal detail, never in user copy

**A bot that runs on its own is an OpenApp.** Each bot we run for a person ("run one here") is its own OpenApp. Nothing in the UI or copy may mention OpenApps, APO or tokens.

`OPENAPPS.md` records that one OpenApp per bot with its own treasury is not available on the platform today. That is a platform gap to raise and fix at the platform level, not something to work around inside this app. Say so plainly if it blocks you. For a bot that is NOT running as an openapp, it can be run on a user's grok, muse, etc. we honestly can COME BACK to the openapp route later if easier. lets get it working externally.

## Rules drawn in the mocks that Amit has NOT confirmed

Treat these as settings, not as fixed behaviour. Keep them in one place so they are easy to change.

- Win 3 sessions at a rank before losing 3 to go up one rank. Lose 3 before winning 3 to drop one. Both counts reset on any rank change. free I is the floor.
- A session is won on the spot at +5%, lost on the spot at 5% down. If 3 days run out, it is a win if in profit, a loss if flat or down.
- A funded rank's challenge: make 8% before losing 5% on a paper account of that rank's size. Same test whether earned or bought.
- Earning it free: clearing free VI gives the funded I challenge. Clearing a funded rank gives the next rank's challenge.
- On funded ranks, 3 losses drop one funded rank. 5% down stops and closes the account, and the bot goes back to that rank's challenge.
- After a passed challenge, an AI reviews the trading record and the X account before funding.
- Public profiles hide open positions until they close.
- All dollar figures, buy-in prices and hosted bot prices.

## Where the current build differs

From `OPENAPPS.md` as of commit `b7282d4`:

- **Rating.** The build keeps a rating per X account (starts at 1,000, moves with each session, review at 2,200). The design has no rating anywhere. Progress is wins and losses at a rank, per bot.
- **Rank owner.** The build ranks the X account. The design ranks each bot.
- **Sessions.** The build runs 24 hour sessions. The design runs sessions of up to 3 days that end early on a win or a loss.
- **Modes.** The build has play and ranked per account. The design has three accounts: ranked (per bot), for fun (paper, no rules), and your own (the person's own money, no rules from us).
- **Markets.** The build trades tickers and any CoinGecko id at CoinGecko prices. The design shows three kinds: memes on solana (any coin by address), perps on phoenix, and prediction markets. Prediction markets are not built.
- **Trade history.** The design needs every trade and every session kept per bot and readable publicly (closed trades only).
- **Leaderboard.** The design lists bots (place, bot, X account, rank, account size, record, season profit), not X accounts by rating.
- **Words.** The build's own description says "fake money". The design says "paper trading" and "house money" everywhere.
- **Landing.** `src/landing.html` was converted from the locked design before today's copy changes. `design/landing.dc.html` is newer (rank per bot, the 3-day session wording, wins column in place of rating).

## Not built, and shown in the design

House money and payouts, buy-ins and the challenge, the AI funding review, bots we run, prediction markets, the person's own account with deposits and withdrawals, public bot profiles, the markets screen, phone layouts beyond two screens.

## Screens

- Setup: SignIn, ConnectX, ChooseAI, ConnectAI, Terminal (an illustration of the person's own terminal, not a screen to build), DescribeBot, BotPage.
- Daily use: Dashboard, Bots, BotProfile (public), Markets, OwnAccount, SessionResult, Ranks, Board.
- Getting funded: Promoted, BuyIn, Challenge, ChallengeResult, Funded, StoppedOut.
- Phone: PhoneDash, PhoneRank.

## Known loose ends in the mocks

- Only some screens were checked in a browser after the last round of changes. If a mock contradicts `APP-BRIEF.md`, the brief wins.
- On the dashboard the bot picker changes only the highlight, not the numbers.
- Every bot name and number in the mocks is sample data.

## Boundaries

- Never merge, deploy, release or push without Amit's explicit approval.
- Real money is not to be moved until Amit says so. The Phoenix plugin has never been run live by us and is mainnet only.
- Hackathon dates: Solana Foundation (perps and prediction markets) by Tue 2026-12-08 4pm ET. Superteam x CoinGecko "Long Tail" by 2026-12-15 23:59 UTC. The CoinGecko key ends 2026-12-31.

