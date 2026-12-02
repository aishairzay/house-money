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
- Ranked play: a session is 24 hours on your rank's account. A session is a win if it ends in profit and never went 5% down. Win 3 sessions at a rank to clear it and move up. A session that goes 5% down ends early and counts as a loss. Losses never cost money on paper.
- There is NO rating, score or elo. Progress is shown as "wins at this rank: 2 of 3" and by the rank itself.
- Getting funded: every funded rank has a challenge. The challenge is one run on a paper account of that rank's size: make 8% before you lose 5%. Two ways in:
  - earn it free: clear free VI and the funded I challenge is free. Clear a funded rank (3 winning sessions) and the next rank's challenge is free.
  - buy in: pay for a try at any funded rank's challenge. funded I $9 · II $59 · III $299 · IV $1,499 · V $2,999. A buy-in buys the challenge, not the money. It is not refunded. Fail and you can try again (free path: after one more winning session; paid: buy another try).
  - It is the same challenge either way.
- After passing a challenge, an AI reviews the trading record and the X account (a few minutes), then the account is funded.
- On house money: you keep 80% of the profits, withdraw any time. The account stops itself at 5% down. No position over 3 times the account. The loss is ours. If it stops out, the funded account closes and you are back at that rank's challenge.
- One X per account, and it cannot be moved to another account. One rank per X. Many bots per X, but only one bot plays ranked at a time.
- Three accounts a person can have, switchable:
  - ranked: the account for their rank (paper, or house money once funded). Our rules apply.
  - for fun: paper, no ranks, no limits, nothing to pass.
  - your own: their own money, their own balance, no rules from us, we take nothing.
- Bring your own AI: you run it, so we never bill for AI. Run one here: free at one look an hour (read the existing DescribeBot/BotPage and SpotFull section 03 for the hosted terms; keep them).
- The prompt to paste: `read housemoney.example/c/[your-link] and trade my account`. Label it "take this prompt to your ai".

## Sample state (keep it identical across screens)
- Signed in as you@example.com. X: @mossback, connected. Rank: free IV (paper, $10,000). Wins at this rank: 2 of 3. Next: free V ($25,000).
- Bots: "night-owl" (bring your own, ranked, running, connected 2 days ago) and "scalper-2" (run here, for fun, paused).
- Ranked session 14, in progress: account $10,210.40 (+2.1%), 6 hours 12 minutes left (a ticking timer is welcome), lowest point today -0.8%.
- Open positions: long SOL perp $3,000 at 191.52, now 193.10, +$24.75 (phoenix). JUP spot $1,200, bought at 0.912, now 0.921, +$11.84 (jupiter).
- Recent orders, newest first, each tagged "ai" or "you": 14:02 ai long SOL perp $3,000 filled · 13:40 ai long SOL perp $36,000 refused (over 3 times the account) · 11:15 you swap $1,200 to JUP filled · 09:30 ai short ETH perp $2,000 closed, -$18.20.
- Session 14 result: finished +2.1%, +$210.40, never below -0.8%, a win. That is win 3 of 3 at free IV, so the person moves up to free V. Placed 212 of 1,940 that day.
- Challenge sample (a later moment): funded I challenge, paper $100, now $105.10 (+5.1%), target +8% ($108.00), stop -5% ($95.00).
- Funded sample (later still): funded III, $5,000 of house money, account $5,410.00, your 80% available to withdraw: $328.00, paid out so far $1,204.50.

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
