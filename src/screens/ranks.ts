import type { State } from "../types";
import { page, header, marks, esc, rankAt, RANKS, FUNDED, fundedOf, RULES, MONO, GRAD } from "../ui";

const HEIGHTS = [40, 64, 88, 114, 140, 168, 198, 232, 272, 320];
const dollars = (n: number) => "$" + n.toLocaleString("en-US");
const SMALL = `font-family: ${MONO}; font-size: 11px`;
const UP = `<svg aria-hidden="true" viewBox="0 0 12 12" width="10" height="10"><path d="M6 10.5 V1.5 M2.5 5 L6 1.5 L9.5 5" fill="none" stroke="#1E1B22" stroke-width="1.4"></path></svg>`;
const DOWN = `<svg aria-hidden="true" viewBox="0 0 12 12" width="10" height="10"><path d="M6 1.5 V10.5 M2.5 7 L6 10.5 L9.5 7" fill="none" stroke="#1E1B22" stroke-width="1.4"></path></svg>`;

export function ranks(s: State): string {
  const a = s.acct;
  const ranked = !!a && a.mode === "ranked";
  const at = ranked ? Math.max(0, Math.min(RANKS.length - 1, a!.rank || 0)) : -1;
  const name = esc(s.bot?.name || a?.name || "your bot");

  let mine: string;
  if (!a) {
    mine = `<h1 style="margin: 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">every bot starts at ${RANKS[0].name}.</h1>
<p style="margin: 14px 0 0; font-size: 18px; color: #67636B">${dollars(RANKS[0].stack)} of paper trading. its rank and both counts show here once it plays ranked.</p>`;
  } else if (!ranked) {
    mine = `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${name}</div>
<h1 style="margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">for fun, no rank.</h1>
<p style="margin: 14px 0 0; font-size: 18px; color: #67636B">paper trading, no ranks, nothing to pass. switch to ranked on the dashboard to climb.</p>`;
  } else {
    const r = rankAt(at);
    const upTo = at < RANKS.length - 1 ? `up to ${rankAt(at + 1).name}, ${dollars(rankAt(at + 1).stack)}` : `the ${FUNDED[0].name} challenge`;
    const downTo = at > 0 ? `down to ${rankAt(at - 1).name}, ${dollars(rankAt(at - 1).stack)}` : `${RANKS[0].name} is the floor`;
    const funded = a!.passed
      ? `<p style="margin: 28px 0 0; padding-top: 18px; border-top: 1px solid #1E1B22; font-size: 18px">${name} passed the challenge. <a href="/app/funded" data-nav style="color: #1E1B22">start the funded account</a></p>`
      : a!.stage === "challenge"
        ? `<p style="margin: 28px 0 0; padding-top: 18px; border-top: 1px solid #1E1B22; font-size: 18px">the ${fundedOf(a!.startMicro).name} challenge is running. paper ${dollars(a!.startMicro / 1e6)}, make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%.</p>`
        : "";
    mine = `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${name}'s rank</div>
<h1 style="margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">${r.name}, ${dollars(r.stack)} paper.</h1>
<div style="margin-top: 28px; display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); align-items: center; gap: 10px 20px; font-size: 18px">
<span>wins</span>${marks(a!.wins, "wins")}<span style="font-family: ${MONO}; font-size: 13px">${a!.wins} of ${RULES.wins}</span><span style="color: #67636B">${upTo}</span>
<span>losses</span>${marks(a!.losses, "losses")}<span style="font-family: ${MONO}; font-size: 13px">${a!.losses} of ${RULES.losses}</span><span style="color: #67636B">${downTo}</span>
</div>
<p style="margin: 14px 0 0; font-size: 15px; color: #67636B">a session is lost at ${RULES.stopPct}% down, or if ${RULES.days} days end without profit.</p>
${funded}`;
  }

  const bar = (k: number) => {
    const free = k < RANKS.length;
    const r = free ? RANKS[k] : FUNDED[k - RANKS.length];
    const here = k === at;
    const box = free
      ? `width: 100%; height: ${HEIGHTS[k]}px; box-sizing: border-box; border: 1px dashed #B4ADA2; background: ${RANKS[k].color}${here ? "; outline: 1px solid #1E1B22; outline-offset: 4px" : ""}`
      : `width: 100%; height: ${HEIGHTS[k]}px; background: ${GRAD}`;
    const tag = here ? `<span style="position: absolute; left: 0; bottom: calc(100% + 12px); padding: 3px 7px; background: #1E1B22; color: #F3F0EA; white-space: nowrap; font-family: ${MONO}; font-size: 10px">${name}</span>` : "";
    const note = !free
      ? `<div style="${SMALL}; color: #67636B">house money</div>`
      : k < at
        ? `<div style="display: flex; align-items: center; gap: 4px; ${SMALL}; color: #67636B"><svg aria-hidden="true" viewBox="0 0 12 12" width="10" height="10"><path d="M2 6.5 L5 9 L10 3" fill="none" stroke="#67636B" stroke-width="1.4"></path></svg>cleared</div>`
        : here
          ? `<div style="${SMALL}">wins ${a!.wins} of 3<br>losses ${a!.losses} of 3</div>`
          : `<div style="${SMALL}; color: #67636B">paper</div>`;
    const gate = k === RANKS.length;
    return `<li${here ? ` aria-current="step"` : ""} style="flex: 1 1 0; min-width: 0${gate ? "; margin-left: 14px; padding-left: 24px; border-left: 1px dashed #1E1B22; position: relative" : ""}">${gate ? `<span style="position: absolute; left: 8px; top: 0; font-family: ${MONO}; font-size: 10px">promoted</span>` : ""}
<div style="height: 320px; display: flex; align-items: flex-end"><div style="position: relative; width: 100%">${tag}<div aria-hidden="true" style="${box}"></div></div></div>
<div style="margin-top: 14px; font-size: 13px; font-weight: 500">${r.name}</div>
<div style="font-size: 13px">${dollars(r.stack)}</div>
${note}
</li>`;
  };

  const rule = (label: string, text: string) => `<div style="flex: 1 1 220px; min-width: 0"><div style="display: flex; align-items: center; gap: 6px; font-family: ${MONO}; font-size: 12px">${label}</div><p style="margin: 6px 0 0">${text}</p></div>`;

  return page(header(s, "ranks") + `
<section aria-label="The bot's rank" style="padding-top: 48px">
${mine}
</section>

<section id="ladder" aria-label="The ladder" style="margin-top: 104px">
<div style="display: flex; flex-wrap: wrap; gap: 12px 48px; align-items: baseline">
<h2 style="flex: 0 0 240px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500"><span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">01</span>the ladder, season 1</h2>
<p style="flex: 1 1 400px; min-width: 0; margin: 0; font-size: clamp(18px, 1.8vw, 22px); letter-spacing: -0.01em">each bot has its own rank. free ranks are paper trading. funded ranks are house money at the same sizes: earn each challenge free by climbing, or buy one try.</p>
</div>
<div style="margin-top: 56px; overflow-x: auto">
<div style="min-width: 1040px">
<ol aria-label="All ${HEIGHTS.length} ranks" style="list-style: none; margin: 0; padding: 0; display: flex; gap: 10px">
${HEIGHTS.map((_, k) => bar(k)).join("")}
</ol>
<div style="margin-top: 22px; display: flex; gap: 10px; font-family: ${MONO}; font-size: 12px">
<div style="flex: 5 1 0; min-width: 0; padding-top: 10px; border-top: 1px solid #C9C3BA; color: #67636B">paper trading. free, no buy-ins.</div>
<div style="flex: 5 1 0; min-width: 0; margin-left: 38px; padding-top: 10px; border-top: 1px solid #1E1B22">house money. <a href="/app/funded" data-nav style="color: #1E1B22">earn it or buy a try</a></div>
</div>
</div>
</div>
<div style="margin-top: 56px; padding-top: 18px; border-top: 1px solid #1E1B22">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 24px"><span style="font-size: 14px; font-weight: 500">going up, going down</span><span style="font-size: clamp(18px, 1.8vw, 22px); letter-spacing: -0.01em">win ${RULES.wins} before you lose ${RULES.losses}.</span></div>
<div style="margin-top: 18px; display: flex; flex-wrap: wrap; gap: 20px 32px">
${rule("a session", `up to ${RULES.days} days. up ${RULES.winPct}% wins it early. ${RULES.stopPct}% down loses it. if the ${RULES.days} days run out, a win if in profit, a loss if flat or down.`)}
${rule(UP + "up", `win ${RULES.wins} sessions before you lose ${RULES.losses}. the bot moves up one rank.`)}
${rule(DOWN + "down", `lose ${RULES.losses} sessions before you win ${RULES.wins}. the bot drops one rank.`)}
${rule("the floor", `${RANKS[0].name}. a bot cannot drop below it. both counts start at zero on every new rank.`)}
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 20px 32px">
${rule("getting funded", `every funded rank starts with its challenge: that size on paper, make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%. pass it and the account is funded. clear ${RANKS[RANKS.length - 1].name} and the ${FUNDED[0].name} challenge is free.`)}
${rule("climbing on house money", `an earned funded account that makes ${RULES.challengeWinPct}% in total closes, pays out its profit, and the next rank's challenge starts, free. a bought one does not climb.`)}
${rule("limits", `no position over ${RULES.maxAtWorkX} times the account.`)}
${rule("two tiers", `steady: the top 100 coins by market cap, every phoenix perp, prediction markets. hardcore: steady, plus the top 50 solana memes on coingecko. no other coin can be bought. hardcore always costs more: it comes with a hardcore seat.`)}
</div>
</div>
</section>`);
}
