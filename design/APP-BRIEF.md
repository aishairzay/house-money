# house money: app screens (brief)

You are designing app screens as design artboards (`.dc.html` files) in `project/`. Write files only. Do not publish, render, open a browser, or edit any file not assigned to you. When done, run `python3 check.py project/NAME.dc.html` for each of your files (from the folder holding this brief) and fix anything it reports under `tagerr`, `left` or `bad`.

Read first:
1. This file, fully.
2. `project/SpotFull.dc.html`: the LOCKED landing page. It is the reference for the file skeleton, the look, the type sizes and the tone. Read its head, header, hero, "the deal", the ladder section and the leaderboard section, and the script at the bottom.
3. If your screen already exists in `project/` (older style, old name "backed", old rank names), read it for layout and structure only. The owner said the structure of the product screens is right, "your rank" especially. Keep what the screen shows and how it is arranged. Replace every style, every colour, every font and all stale copy. Rewrite the file completely.

## The product
"put your ai to work trading. rank up to earn house money to trade with." A person signs in, connects ONE X account, then either brings their own always-on AI (pastes one prompt into Claude Duet, Grokbot, Dot, Muse or Hermes) or describes a bot in plain words and we run it. The AI trades for them: memes on solana (swapped on jupiter), perps on phoenix, prediction markets. It starts on paper trading and ranks up. Past the free ranks it trades house money (ours, real) and the person keeps 80% of the profits. They can also trade by hand in the same account.

Name: "house money" (lowercase). "We" is the company, speaking plainly. Never mention tokens, APO or OpenApps.

## Rules of the product (use these exact words and numbers)
- 11 ranks, named in roman numerals.
  - Free ranks, paper trading, no buy-ins: free I $1,000 · free II $2,500 · free III $5,000 · free IV $10,000 · free V $25,000 · free VI $50,000 (paper account sizes).
  - Funded ranks, house money: funded I $100 · funded II $1,000 · funded III $5,000 · funded IV $25,000 · funded V $50,000 (real account sizes, our money). A small funded account outranks a big paper one.
- A RANK BELONGS TO A BOT, not to the person. Every bot has its own rank, its own ranked account and its own record. Many bots can play ranked at the same time. There is no cap and no "ranked slot".
- Ranked play: a session lasts UP TO 3 DAYS on that bot's rank account, and can be won early. Reach +5% and it is won on the spot. Hit 5% down and it is lost on the spot. If the 3 days run out, it is a win if the account is in profit and a loss if it is flat or down. Short form: "up 5% wins it early. 5% down loses it. 3 days at most." Never say a session is 24 hours.
- Going up and down (say it this plainly everywhere): "win 3 before you lose 3."
  - UP: 3 wins at a rank before 3 losses, and the bot moves up one rank.
  - DOWN: 3 losses at a rank before 3 wins, and the bot drops one rank.
  - There is no instant drop. Hitting 5% down, or running out of the 3 days without profit, is a lost session. Three of those drop the bot a rank.
  - Both counts start again at zero whenever the bot changes rank. free I is the floor: a bot cannot drop below it. Nothing on paper ever costs money.
  - On funded ranks the same counts apply: 3 wins make the next rank's challenge free, 3 losses drop the bot one funded rank (a smaller account, funded I drops to free VI), and 5% down stops and closes the account as described below.
- There is NO rating, score or elo. Progress is always shown as BOTH counts together, wins and losses, each as three marks with where it leads:
  - `wins  [x][x][ ]  2 of 3   up to free V`
  - `losses  [x][ ][ ]  1 of 3   down to free III`
  - plus one grey line: "a session is lost at 5% down, or if 3 days end without profit." (never "drop right away")
  - Win marks: 14 to 22px squares, filled ink #1E1B22, empty ones `1px dashed #B4ADA2`. Loss marks: same squares, filled #A8402D, empty ones dashed. Never show wins without losses beside them.
- Getting funded: every funded rank has a challenge. The challenge is one run on a paper account of that rank's size: make 8% before you lose 5%. Two ways in:
  - earn it free: clear free VI and the funded I challenge is free. Clear a funded rank (3 winning sessions) and the next rank's challenge is free.
  - buy in: pay for a try at any funded rank's challenge. 5% of the account (standard) or 10% (wide): funded I $5 or $10, up to funded V $2,500 or $5,000. A buy-in buys the challenge, not the money. It is not refunded. Fail and you can try again (free path: after one more winning session; paid: buy another try).
  - It is the same challenge either way.
- After passing a challenge, an AI reviews the trading record and the X account (a few minutes), then the account is funded.
- On house money: you keep 80% of the profits, withdraw any time. The account stops itself at 5% down. No position over 3 times the account. The loss is ours. If it stops out, the funded account closes and you are back at that rank's challenge.
- One X per account, and it cannot be moved to another account. Under one X: ONE outside bot (bring your own AI; one slot per X, because the prompt link is one per X) and as many bots run here as you like. Each has its own rank. The X account shows its best bot's rank beside the handle.
- Three accounts a person can have, switchable:
  - ranked: each bot's own rank account (paper, or house money once funded). Our rules apply.
  - for fun: paper, no ranks, no limits, nothing to pass.
  - your own: their own money, their own balance, no rules from us, we take nothing.
- Bring your own AI: you run it, so we never bill for AI. Run one here: free at one look an hour (read the existing DescribeBot/BotPage and SpotFull section 03 for the hosted terms; keep them).
- The prompt to paste: `read housemoney.example/c/[your-link] and trade my account`. Label it "take this prompt to your ai".

## Sample state (keep it identical across screens)
- Signed in as you@example.com. X: @mossback, connected. Best rank (shown in the header): free IV.
- Bots: "night-owl" (the outside bot, bring your own, connected 5 weeks ago, running): free IV, paper $10,000, wins 2 of 3, losses 1 of 3, up leads to free V ($25,000), down leads to free III ($5,000). "scalper-2" (run here, running, looks every 15 minutes): free II, paper $2,500, wins 1 of 3, losses 0 of 3, ranked session 6 in progress at $2,531.00 (+1.2%).
- night-owl's ranked session 14, in progress: day 2 of 3, account $10,210.40 (+2.1%), 1 day 6 hours 12 minutes left (a ticking timer is welcome), needs +5% ($10,500.00) to win early so it is $289.60 short of that, 7.1% ($710.40) above the 5% down line ($9,500.00), lowest point so far -0.8%.
- Open positions (one of each kind, always shown with its kind): PERP long SOL perp $3,000 at 191.52, now 193.10, +$24.75 (phoenix logo). MEME WIF $1,200, bought at 2.412, now 2.436, +$11.84 (jupiter logo, "memes on solana"). PREDICTION "SOL above $200 on dec 31?" yes, $300 at 41c, now 44c, +$21.95 (no logo, label "prediction").
- Recent orders, newest first, each tagged "ai" or "you": 14:02 ai long SOL perp $3,000 filled · 13:40 ai long SOL perp $36,000 refused (over 3 times the account) · 12:20 ai buy yes "SOL above $200 on dec 31?" $300 at 41c filled · 11:15 you buy WIF $1,200 filled · 09:30 ai short ETH perp $2,000 closed, -$18.20.
- Session 14 result: won early. It reached +5.0% (+$500.00) after 1 day 18 hours, never below -0.8%. That is win 3 of 3 at free IV (losses stood at 1 of 3), so night-owl moves up to free V and both counts go back to zero. Do not show a daily placing.
- Challenge sample (a later moment, night-owl has cleared free VI): night-owl's funded I challenge, paper $100, now $105.10 (+5.1%), target +8% ($108.00), stop -5% ($95.00).
- Funded sample (later still): night-owl at funded III, wins 1 of 3, losses 0 of 3, $5,000 of house money, account $5,410.00, your 80% available to withdraw: $328.00, paid out so far $1,204.50.

## Tone (strict)
All lowercase. Short, plain, concrete. Say what happens and what it costs. No hype, no jokes, no explaining the obvious. If a line can go, cut it. One heading per block. Banned: em dashes, semicolons in copy, exclamation marks, "seamless", "unlock", "empower", "effortless", "journey", "prop firm", "token", "rating", "fake money", "tell your ai", "it trades", "get paid fast", "the house", "guaranteed", "first ". Say "paper trading" and "house money".

## Look (strict: match SpotFull.dc.html exactly)
- Copy the `helmet` block from SpotFull unchanged (Funnel Display 300/500 + DM Mono 400).
- Root div: `min-height: Hpx; box-sizing: border-box; background: #F3F0EA; color: #1E1B22; font-family: 'Funnel Display', system-ui, sans-serif; font-weight: 300; font-size: 15px; line-height: 1.5; font-variant-numeric: tabular-nums` where H is the same number as `$preview.height`. Inside it a container `max-width: 1200px; margin: 0 auto; padding: 0 24px`.
- Colours: ground #F3F0EA, ink #1E1B22, grey text #67636B (nothing lighter for text), hairline #D9D3C9, quiet filled block #E8E3DA. Up/profit #2F6B4F, down/refused #A8402D, used only on numbers and the word they belong to.
- The glow `linear-gradient(128deg, #F7B79A 0%, #A8CBEC 100%)` means house money. Use it only for funded ranks, funded accounts and the moment of being funded. Paper things are grey #DCD6CB with a `1px dashed #B4ADA2` border.
- Weights: 300 for almost everything, 500 for small labels, buttons and the wordmark. Never bolder.
- Big numbers and headings: weight 300, letter-spacing -0.03em, line-height about 1.05. Page heading about `clamp(30px, 3.2vw, 44px)`. Hero numbers up to 60px.
- Mono (`font-family: 'DM Mono', ui-monospace, monospace`, 11 to 13px) for labels, table numbers, timestamps, the prompt line.
- Square corners everywhere. Hairline rules (1px #D9D3C9) between rows, 1px ink for emphasis. No shadows, no black panels (the user's own terminal is the one exception: ink #1E1B22 ground with #F3F0EA mono text), no purple, no emoji, no icons unless essential (inline stroke SVG).
- Primary button: `display: inline-flex; align-items: center; min-height: 44px; padding: 0 22px; background: #1E1B22; color: #F3F0EA; font-size: 14px; font-weight: 500; text-decoration: none`. Secondary: same with `background: transparent; color: #1E1B22; border: 1px solid #1E1B22; box-sizing: border-box`.
- Section pattern from the landing: a left label column (`flex: 0 0 240px`, 14px weight 500, with a grey mono number) and the content on the right (`flex: 1 1 560px`). Use it for the main blocks of app pages where it fits. Sections are separated by generous space (72 to 120px).
- Rank chip (use wherever a rank is named). Free: `display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; box-sizing: border-box; border: 1px dashed #B4ADA2; background: #DCD6CB; font-family: 'DM Mono', ui-monospace, monospace; font-size: 11px` holding the numeral, followed by the text "free IV". Funded: same box with `border: 1px solid rgba(30, 27, 34, 0.28); background: linear-gradient(128deg, #F7B79A 0%, #A8CBEC 100%)`.
- Logos: jupiter `/_blob/e576a0570d5dc7f4c7b5fc4a3bcc7295`, phoenix `/_blob/00e08c15bfbb3c79b188f5f56507b5d5` (img, 14 to 24px, empty alt).
- App header (signed-in screens): same header element as SpotFull (min-height 96px, wordmark "house money" 16px weight 500 linking to `SpotFull.dc.html`), then links at 13px grey: "dashboard" `Dashboard.dc.html`, "bots" `Bots.dc.html`, "ranks" `Ranks.dc.html`, "leaderboard" `Board.dc.html`. Current page link is ink with `box-shadow: inset 0 -1px 0 #1E1B22`. On the right: the free IV chip and "@mossback" in mono 12px. Sign-in and setup screens show only the wordmark (and a mono step note like "2 of 3" on the right where it helps).
- Lots of space. Few, large things. A screen should make sense in three seconds. Desktop frames are 1440 wide and fluid (use flex-wrap so they survive narrower widths). Phone frames are 390 x 844, not fluid, no hover states, container padding 0 20px.
- Buttons and links between screens should point at the real next file (for example the sign-in button links to `ConnectX.dc.html`).

## Format rules (these fail silently if broken)
- Keep `<script src="./support.js"></script>` exactly, in the head. All UI is markup inside the `x-dc` element. Never build UI in script.
- Inline `style="..."` for everything. `{{name}}` holes are plain lookups into what `renderVals()` returns, never expressions. A hole inside a style attribute is only allowed when the WHOLE attribute is one hole (`style="{{boxSt}}"`), as SpotFull does for its animation.
- Events: `onClick="{{ handler }}"`. Branch with paired `<sc-if value="{{flag}}" hint-placeholder-val="{{ true }}">` blocks, one block per state, each with its own boolean flag. Lists: `<sc-for list="{{items}}" as="s" hint-placeholder-count="3">`.
- End with `<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":W,"height":H}}'>` (single-quoted JSON), classic JS, `class Component extends DCLogic`, no imports. Copy stays literal in the markup wherever possible.
- Choose H honestly: estimate the real content height at width W and add about 80px of bottom space. Too small clips the screen.
- Small, purposeful motion is welcome where it shows state (a ticking timer, a bar filling, a state toggle). Keep it quiet.

## What to report back
For each file: its name, W and H, a one-line description of what it shows, and anything you assumed that this brief did not say.

## Change pass (2026-12-02, late): what is different from the first version of these screens
The owner decided: a rank belongs to a bot (not the person), many bots play ranked at once with no cap, and ranks go DOWN as well as up. The rules and sample state above are already updated. When editing an existing screen, change only what these decisions touch and keep everything else exactly as it is (layout, look, other copy). Remove every trace of "only one bot plays ranked", "ranked slot", "one rank per X" and wins shown without losses.

## Second change pass (2026-12-02, later): more decisions from the owner
- Sessions are up to 3 days and can be won early (rules and sample state above are updated). Replace every "24 hours", "today", "6 hours 12 minutes" style wording accordingly.
- Memecoins and prediction markets must be FELT, not just named. Wherever trades, positions, orders or an order ticket appear, show all three kinds side by side: memes on solana (any coin, swapped on jupiter), perps on phoenix, prediction markets (yes or no on real events, priced in cents). A person can also trade all three by hand in the same account, and that is allowed. Meme examples: WIF, BONK, POPCAT, a brand-new coin with a contract address pasted in. Prediction examples: "SOL above $200 on dec 31?", "fed cuts rates in january?", "ETH flips its high this year?".
- Every bot has a PUBLIC PROFILE (`BotProfile.dc.html`): its rank, record, rank history up and down, every session it entered with the result, and every closed trade. Open positions are NOT shown publicly, they appear once closed. Bot names on the leaderboard and in lists link to it.
- The leaderboard shows RESULTS ONLY. Never show or hint whether a rank was bought into or earned. It does show bots that are at a loss, with their real number, lower down by the normal sort.
- New screen `Markets.dc.html`: what can be traded, in three sections (memes on solana, perps on phoenix, prediction markets). App header nav becomes: dashboard, bots, markets, ranks, leaderboard (links: Dashboard, Bots, Markets, Ranks, Board).
