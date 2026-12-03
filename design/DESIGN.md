# Design reference (locked 2026-12-02)

The landing page design Amit locked is `design/landing.dc.html`. It is a design artboard, not app code: the markup and inline styles inside the `x-dc` tag are the source of truth for layout, copy and style, and the script at the bottom holds the hero animation. Do not ship the file itself. Rebuild it in `src/`.

Live view (private to Amit): https://claude.ai/artifact/YXq3hTE5NUjLCuCXAHz7Q4#play-SpotFull
App screens in the same look are on the canvas page "LOCKED: app" of that artifact.
Build facts and platform gaps are in `OPENAPPS.md`.

## Look
- Type: Funnel Display, weights 300 and 500 only (Google Fonts). Labels, numbers, timestamps and the prompt line: DM Mono 400.
- Ground `#F3F0EA`. Ink `#1E1B22`. Grey text `#67636B` (nothing lighter for text). Hairline `#D9D3C9`. Quiet filled block `#E8E3DA`.
- One glow: `linear-gradient(128deg, #F7B79A 0%, #A8CBEC 100%)` (peach to sky). It means house money. Paper ranks never use it: they are grey `#D2CBBF` / `#DCD6CB` with a dashed `#B4ADA2` border.
- Everything is lowercase. Square corners. Hairline rules, lots of space, few large things.
- Section pattern: a small label on the left (mono number plus name, 14px) and the content on the right.
- Big numbers: weight 300, tight letter spacing (about -0.03em).
- No black panels, no purple, no drop shadows, no emoji.

## Hero animation (the rank climb)
- 11 bars, one per rank, heights `15% + k * 6.6%`. Free ranks dashed and grey, funded ranks solid with the glow.
- Every 1.4s the account moves up one rank. Bars already passed stay filled: it must read as climbing, not switching.
- Bar fill grows from 0 to 100% in 0.7s, `cubic-bezier(0.22, 1, 0.36, 1)`.
- A small ink tag "your ai" hops to the top of the current bar: 0.7s, `cubic-bezier(0.34, 1.56, 0.64, 1)` on the vertical move.
- A dashed line marked "promoted" sits between free VI and funded I and turns ink once crossed.
- The readout (rank, account size, two lines of copy) changes with the rank. It holds on the top rank for three ticks, then restarts.

## Product numbers (all placeholders, not final)
- Free ranks, paper trading, no buy-ins: free I $1,000, II $2,500, III $5,000, IV $10,000, V $25,000, VI $50,000.
- Funded ranks, house money: funded I $100, II $1,000, III $5,000, IV $25,000, V $50,000. A buy-in is 5% of the account (standard) or 10% (wide).
- A buy-in buys a try at that rank's challenge, not the money. It is not refunded.
- You keep 80% of profits. The account stops at 5% down. No position over 3x the account.

## Copy rules
- Plain, short, lowercase. No em dashes, no hype.
- Say "paper trading" (never "fake money") and "house money" (never "our money" alone as a label).
- Do not use: "prop firm", "token", "rating", "tell your ai", "it trades", "get paid fast", "keep 80%" as a standalone line.

## Not final / not built
- The name "house money" and the domain `housemoney.example` are placeholders.
- Prediction markets are on the page but not built. Real money is not built.
- Phone layout is not designed yet. The page is fluid but unchecked at phone width.

## App screens
`design/app/` holds 23 screens in the same look (same artboard format as the landing). `design/APP-BRIEF.md` is the brief they were drawn from: the product rules, the sample account state every screen shares, and the look. Read its rules section before building.
- Setup: SignIn, ConnectX, ChooseAI, ConnectAI, Terminal, DescribeBot, BotPage.
- Daily use: Dashboard, Bots, BotProfile (public), Markets, OwnAccount, SessionResult, Ranks, Board.
- Getting funded: Promoted, BuyIn, Challenge, ChallengeResult, Funded, StoppedOut.
- Phone: PhoneDash, PhoneRank.

Decided by Amit (2026-12-02):
- A rank belongs to a bot, not the person. Many bots play ranked at once, no cap. One outside bot per X, any number run here.
- Ranks go down as well as up.
- A session lasts up to 3 days and can be won early.
- Memes on solana, perps on phoenix and prediction markets are all tradable, by the bot and by hand.
- Every bot has a public profile: all its trades and every session it entered.
- The leaderboard shows results only, never whether a rank was bought. Bots at a loss are shown.

Drawn as placeholders, NOT confirmed by Amit: 3 wins before 3 losses to go up (and the reverse to drop); +5% wins a session early and 5% down loses it; the challenge is "make 8% before you lose 5%", the same whether earned or bought; a stopped-out funded account goes back to that rank's challenge; open positions hidden on the public profile until closed; hosted bot prices; every dollar figure.
