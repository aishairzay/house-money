// House money: where the bot's funded account stands, the seats a person can buy, and paying out profit.
import type { State } from "../types";
import { coinsOpen } from "../../functions/lib";
import { page, header, usd, signed, esc, BTN, BTN2, FUNDED, fundedOf, RULES, daysOf, lineOf, MONO, GRAD, houseLine, SHORT } from "../ui";

const H1 = "margin: 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
const SUB = "margin: 14px 0 0; max-width: 640px; font-size: 18px; color: #67636B";
const LABEL = `font-family: ${MONO}; font-size: 12px; color: #67636B`;
const STAT = "font-size: 26px; line-height: 1.05; letter-spacing: -0.02em";
const CELL = "flex: 1 1 150px; min-width: 0; padding-top: 14px; border-top: 1px solid #1E1B22";
const NOTE = "font-size: 13px; color: #67636B";
const dollars = (n: number) => "$" + n.toLocaleString("en-US");
const head = (no: string, label: string) => `<h2 style="margin: 0; font-size: 14px; font-weight: 500"><span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">${no}</span>${label}</h2>`;
export const FEE = { steady: 8, hardcore: 15 }; // percent of the account
type Tier = keyof typeof FEE;
const stored = (t: Tier) => (t === "hardcore" ? "wide" : "standard"); // the name a seat holds on chain
// Said only when the house holds less than an account of this size: then a pass waits for it.
const shortOf = (s: State, micro: number) => !!s.house && s.house.usdcMicro < micro;

function where(s: State): string {
  const a = s.acct;
  const size = usd((a?.seatStack || 0) * 1e6), rank = fundedOf((a?.seatStack || FUNDED[0].stack) * 1e6);
  const held = usd(s.house?.usdcMicro || 0), short = !!a && shortOf(s, a.stage === "challenge" ? a.startMicro : (a.seatStack || RULES.challengeStack) * 1e6);
  const waits = short ? `<p style="margin: 14px 0 0; max-width: 640px; font-size: 18px; color: ${SHORT}">the house holds ${held} now, less than this account. ${a?.passed ? "it starts when the house is topped up." : "if it passes first, funding waits until the house is topped up."}</p>` : "";
  if (a?.wind) return a.stage === "challenge"
    ? `<h1 style="${H1}">it closed ${RULES.stepPct}% or more up. on to ${rank.name}.</h1><p style="${SUB}">the funded account is closing: its profit is paid out, 80% to your wallet, and its money goes back to the house. then the ${rank.name} evaluation starts, free.</p>`
    : `<h1 style="${H1}">the funded account is closing.</h1><p style="${SUB}">its positions are being closed, its profit pays out, 80% to your wallet, and its money goes back to the house. the bot is back on paper.</p>`;
  if (a?.stage === "funded") {
    const start = a.startMicro, { step, line: stop, next: up } = lineOf(a), f = fundedOf(start);
    const next = a.earned && f !== FUNDED[FUNDED.length - 1] ? FUNDED[FUNDED.indexOf(f) + 1] : null;
    return `<div style="${LABEL}">${f.name}, house money${a.tier === "wide" ? ", hardcore" : ""}</div>
<h1 style="${H1}; margin-top: 14px">${usd(a.equityMicro)}</h1>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${usd(start)}</div><div style="margin-top: 6px; ${NOTE}">started with</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(stop)}</div><div style="margin-top: 6px; ${NOTE}">lowest allowed <span style="color: #A8402D">(${signed(stop - a.equityMicro)})</span></div></div>
<div style="${CELL}"><div style="${STAT}">${usd(up)}</div><div style="margin-top: 6px; ${NOTE}">next goal <span style="color: #2F6B4F">(${signed(Math.max(0, up - a.equityMicro))})</span></div></div>
<div style="${CELL}"><div style="${STAT}">${usd(a.paidMicro || 0)}</div><div style="margin-top: 6px; ${NOTE}">paid out so far</div></div>
</div>
<p style="margin: 24px 0 0; max-width: 560px; font-size: 17px">no cap on profit. closed ${RULES.stepPct}% or more up, it is a win${next ? `, and the ${next.name} evaluation starts, free` : ""}. anything less is a loss, and its profit still pays out.</p>
<p style="margin: 14px 0 0; max-width: 560px; ${NOTE}">at ${usd(up)} the lowest allowed rises to ${usd(stop + step)} and the ${daysOf(a)} days start again. profit pays out when the account ends: at the lowest allowed value, when its time runs out, or when you quit it on the bot's page. 80% goes to your wallet. 20% stays with the house.</p>`;
  }
  if (a?.passed && a.seat) return `<h1 style="${H1}">evaluation passed.</h1>${waits || `<p style="${SUB}">the ${size} account is ready. starting it moves ${size} of house money into the bot's account.</p>`}
<button type="button" data-act="useseat" style="${BTN}; margin-top: 24px">start the funded account</button>`;
  if (a?.passed) return `<h1 style="${H1}">${esc(s.bot?.name || "the bot")} earned ${rank.name}.</h1><p style="${SUB}">it passed the ${rank.name} evaluation.${short ? "" : ` starting it moves ${usd(rank.stack * 1e6)} of house money into the bot's account. it costs nothing.`}</p>${waits}
<button type="button" data-act="fund" style="${BTN}; margin-top: 24px">start the funded account</button>`;
  if (a?.stage === "challenge" && a.seat) return `<h1 style="${H1}">the ${rank.name} evaluation is running.</h1><p style="${SUB}">${size} on paper. make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%. pass it and the account is funded with house money. lose it and the buy-in is spent.</p>${waits}`;
  if (a?.stage === "challenge") return `<h1 style="${H1}">the ${rank.name} evaluation is running.</h1><p style="${SUB}">earned free. ${usd(a.startMicro)} on paper. make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%. pass it and the account is funded with house money.</p>${waits}`;
  if (s.pendingSeat) return `<h1 style="${H1}">an evaluation is paid for.</h1><p style="${SUB}">this wallet paid for an evaluation that the bot has not started yet. it runs on paper. pass it and the house funds the account.</p>
<button type="button" data-act="useseat" style="${BTN}; margin-top: 24px">start the evaluation</button>`;
  return `<h1 style="${H1}">trade our money. you keep 80% of the profit.</h1><p style="${SUB}">every funded account starts with an evaluation on paper. pass it and your bot trades real house money. a loss is ours, and profit has no cap.</p>${s.user ? "" : `<a href="#" data-act="signin" style="${BTN}; margin-top: 24px">sign in</a>`}`;
}

// The buy an ai picked for its person: /app/funded?bot=<bot id>&rank=funded-2&tier=steady
function picked(s: State) {
  const q = new URLSearchParams(location.search);
  const r = FUNDED[Number((q.get("rank") || "").replace("funded-", "")) - 1];
  const tier = q.get("tier") as Tier;
  return r && tier in FEE && /^funded-[1-5]$/.test(q.get("rank") || "") ? { r, tier, ai: !!q.get("bot"), other: !!q.get("bot") && !!s.bot && q.get("bot") !== s.bot.id } : null;
}

function seats(s: State): string {
  const a = s.acct;
  // Nothing can be bought until both the bot's account and the house are read: then only what fits shows a button, and
  // every cell keeps its size, so nothing moves when they arrive.
  const known = !!a && s.house !== undefined;
  const busy = !!a && (!!a.seat || !!a.passed || a.stage === "funded" || a.stage === "challenge" || !!a.wind);
  const want = picked(s);
  const box = "display: flex; flex-direction: column; justify-content: center; min-height: 40px";
  const buy = (stack: number, tier: Tier) => {
    const fee = (stack * FEE[tier]) / 100;
    const mine = want && !want.other && want.r.stack === stack && want.tier === tier;
    // Hardcore seats share a part of the house's money. A size that no longer fits is not offered.
    const full = tier === "hardcore" && !!s.house && (s.house.hardcoreMicro ?? Infinity) < stack * 1e6;
    return !known || busy || full || shortOf(s, stack * 1e6) ? `<span style="font-family: ${MONO}; font-size: 13px">${dollars(fee)}</span>`
      : `<span><button type="button" data-act="seat" data-stack="${stack}" data-tier="${stored(tier)}" data-fee="${fee}" style="${mine ? BTN : BTN2}; min-height: 36px; padding: 0 14px; font-size: 13px; white-space: nowrap">buy the evaluation ${dollars(fee)}</button></span>`;
  };
  const cell = "padding: 12px";
  const line = !want ? "" : want.other ? "this link was made for another bot. the evaluations below are for this one."
    : `${want.ai ? "your ai" : "you"} picked ${want.r.name}, ${want.tier}, for ${dollars((want.r.stack * FEE[want.tier]) / 100)}.${!s.user ? " sign in to buy it." : !known ? "" : busy ? " this bot already holds one, so it cannot take another now." : " buy it below."}`;
  const step = (n: number, text: string) => `<li style="display: flex; gap: 20px; align-items: baseline; padding: 14px 0; border-top: 1px solid #D9D3C9"><span style="flex: 0 0 20px; ${LABEL}">${n}</span><span>${text}</span></li>`;
  const short = !!s.house && shortOf(s, FUNDED[FUNDED.length - 1].stack * 1e6);
  return `${head("01", "buy an evaluation")}
<ol style="margin: 18px 0 0; padding: 0; max-width: 640px; list-style: none; font-size: 18px; line-height: 1.4">
${step(1, "your bot trades it on paper, at the rank's size.")}
${step(2, `make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}% and the house funds the account with real money.`)}
${step(3, "lose first and the buy-in is spent. you never lose more than that.")}
</ol>
${line ? `<p style="margin: 20px 0 0; max-width: 640px; font-size: 17px; font-weight: 500">${esc(line)}</p>` : ""}
<div style="margin-top: 20px; overflow-x: auto"><table style="width: 100%; min-width: 560px; border-collapse: collapse; font-size: 15px">
<thead><tr style="${LABEL}; text-align: left"><th style="padding: 0 12px 10px 0; font-weight: 400">rank</th><th style="padding: 0 12px 10px; font-weight: 400">house money once passed</th><th style="padding: 0 12px 10px; font-weight: 400">steady</th><th style="padding: 0 0 10px 12px; font-weight: 400">hardcore</th></tr></thead>
<tbody>${FUNDED.map((r, i) => `<tr style="border-top: 1px solid ${i ? "#D9D3C9" : "#1E1B22"}">
<th scope="row" style="padding: 12px 12px 12px 0; text-align: left; font-weight: 500"><span style="display: inline-flex; align-items: center; gap: 10px; min-height: 40px; white-space: nowrap"><span aria-hidden="true" style="width: 10px; height: 14px; background: ${GRAD}"></span>${r.name}</span></th>
<td style="${cell}; font-family: ${MONO}; font-size: 13px"><div style="${box}">${dollars(r.stack)}${shortOf(s, r.stack * 1e6) ? `<div style="margin-top: 2px; font-size: 11px; color: #67636B">not funded yet</div>` : ""}</div></td>
<td style="${cell}"><div style="${box}">${buy(r.stack, "steady")}</div></td>
<td style="padding: 12px 0 12px 12px"><div style="${box}">${buy(r.stack, "hardcore")}</div></td></tr>`).join("")}</tbody></table></div>
<p style="margin: 14px 0 0; min-height: 2.8em; line-height: 1.4; max-width: 640px; ${NOTE}">${short ? houseLine(s.house!.usdcMicro) : ""}</p>
<div style="margin-top: 20px; display: flex; flex-wrap: wrap; gap: 16px 32px">
<p style="flex: 1 1 260px; margin: 0; ${NOTE}"><span style="color: #1E1B22">steady.</span> ${coinsOpen ? "the top 100 coins by market cap, tokenized stocks and the perps" : "perps on phoenix"}, leverage up to ${RULES.steadyX}x. up to ${RULES.days} days. buy-in: ${FEE.steady}% of the account.</p>
<p style="flex: 1 1 260px; margin: 0; ${NOTE}"><span style="color: #1E1B22">hardcore.</span> ${coinsOpen ? "steady, plus the top 50 solana memes on coingecko, each up to 10% of the account" : "the same perps"}. leverage up to ${RULES.maxX}x. up to ${RULES.hardcoreDays} days. buy-in: ${FEE.hardcore}% of the account.</p>
</div>
<p style="margin: 16px 0 0; max-width: 640px; ${NOTE}">${busy ? "one evaluation at a time. this bot already has one. " : ""}a bought account does not climb. the free way: clear the free ranks for the ${FUNDED[0].name} evaluation, then close each funded rank ${RULES.stepPct}% or more up to earn the next.</p>`;
}

function wallet(s: State): string {
  const w = s.user?.address || "";
  const h = s.house;
  return `${head("02", "your wallet and the house")}
<div style="margin-top: 20px; display: flex; flex-wrap: wrap; gap: 24px 48px">
<div style="flex: 1 1 320px; min-width: 0"><div style="${LABEL}">your wallet</div>
<div style="margin-top: 6px; ${STAT}">${s.mine ? usd(s.mine.usdcMicro) : "..."}</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px"><span style="flex: 1 1 220px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${w ? esc(w) : "sign in to see it"}</span>${w ? `<button type="button" data-copy="${esc(w)}" style="${BTN2}; min-height: 32px; padding: 0 12px; font-size: 13px">copy</button>` : ""}</div>
<p style="margin: 8px 0 0; ${NOTE}">seats are paid from here and profit is paid here. to add money, send usdc on solana to this address, plus a little sol for the network. usdc sent on another network will not arrive.${w ? ` or <a href="#" data-act="card" style="color: #1E1B22">buy usdc with a card</a>.` : ""}</p></div>
<div style="flex: 1 1 320px; min-width: 0"><div style="${LABEL}">the house account</div>
<div style="margin-top: 6px; ${STAT}">${h ? usd(h.usdcMicro) : "..."}</div>
${h?.out ? `<div style="margin-top: 6px; font-family: ${MONO}; font-size: 12px">in use: ${usd(h.out.startMicro)} in ${h.out.accounts - h.out.closing} funded account${h.out.accounts - h.out.closing === 1 ? "" : "s"}, worth ${usd(h.out.equityMicro)} now${h.out.closing ? `. ${h.out.closing} closing` : ""}</div>` : ""}
<p style="margin: 8px 0 0; ${NOTE}">an account is funded from here. if it holds less than the account needs, funding waits until it is topped up.${h?.address ? ` <span style="font-family: ${MONO}; font-size: 11px; overflow-wrap: anywhere">${esc(h.address)}</span>` : ""}</p></div>
</div>`;
}

// How the bot proves it is the bot: a secret link, or its own key. The bot's own page leaves this out.
function key(s: State) {
  const box = "margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9";
  if (s.bot?.signer) return `<div style="${box}">
<p style="flex: 1 1 320px; min-width: 0; margin: 0; ${NOTE}">the bot signs every request with its key, and nothing else can trade it. going back to a link turns the key off.</p>
<button type="button" data-act="newlink" ${s.busy ? "disabled" : ""} style="${BTN2}">go back to a link</button>
</div>`;
  return `<p style="margin: 12px 0 0; max-width: 720px; ${NOTE}">this bot uses its link now. to hold its own key, the bot makes a solana key and gives you its address to paste here. from then on it signs every request and its link stops working. this needs an ai that can run code.</p>
<div style="${box}">
<input id="signer" type="text" autocomplete="off" spellcheck="false" placeholder="the bot's solana address" aria-label="the bot's solana address" style="flex: 1 1 320px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<button type="button" data-act="setsigner" ${s.busy ? "disabled" : ""} style="${BTN2}">use its key</button>
</div>`;
}

function own(s: State): string {
  const signer = s.bot?.signer;
  const o = s.own;
  return `${head("03", "a bot with its own money")}
<p style="margin: 14px 0 0; max-width: 640px; font-size: 17px">a bot that holds its own key can also trade its own money through this app. it is not ranked, it has no stop, and nobody else can move it: every order is signed by the bot's key.</p>
${signer ? `<div style="margin-top: 20px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${o ? usd(o.usdcMicro) : "..."}</div><div style="margin-top: 6px; ${NOTE}">usdc in its wallet</div></div>
<div style="${CELL}"><div style="${STAT}">${o ? usd(o.perpsMicro) : "..."}</div><div style="margin-top: 6px; ${NOTE}">on phoenix</div></div>
</div>
<p style="margin: 16px 0 0; ${NOTE}; overflow-wrap: anywhere">its wallet: <span style="font-family: ${MONO}; font-size: 12px">${esc(signer)}</span>. the bot's instructions tell it how.</p>`
    : ""}
${s.bot ? key(s) : ""}`;
}

export function funded(s: State): string {
  const gap = `margin-top: 88px`;
  return page(header(s, "funded") + `
<section aria-label="funded account" style="margin-top: 0; padding-top: 24px">${where(s)}${s.busy ? `<p style="margin: 14px 0 0; ${NOTE}">working. a payment can take a minute and may ask your wallet to approve.</p>` : ""}</section>
<section style="${gap}">${seats(s)}</section>${s.user ? `
<section style="${gap}">${wallet(s)}</section>
<section style="${gap}">${own(s)}</section>` : ""}`);
}
