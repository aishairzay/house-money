import type { State } from "../types";
import { page, header, lossLine, stepName, nextStep, esc, rankAt, RANKS, FUNDED, fundedOf, RULES, MARK, MONO, GRAD } from "../ui";

const HEIGHTS = [40, 64, 88, 114, 140, 168, 198, 232, 272, 320];
const dollars = (n: number) => "$" + n.toLocaleString("en-US");
const SMALL = `font-family: ${MONO}; font-size: 11px`;
const H1 = "margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";

export function ranks(s: State): string {
  const a = s.acct;
  const at = a ? Math.max(0, Math.min(RANKS.length - 1, a!.rank || 0)) : -1;
  const name = esc(s.bot?.name || a?.name || "your bot");

  let mine: string;
  if (!a) {
    mine = `<h1 style="${H1}; margin-top: 0">every bot starts at ${RANKS[0].name} 1.</h1>
<p style="margin: 14px 0 0; font-size: 18px; color: #67636B">${dollars(RANKS[0].stack)} of paper trading.</p>`;
  } else {
    const funded = a!.passed
      ? `<p style="margin: 28px 0 0; font-size: 18px">${name} passed the challenge. <a href="/app/funded" data-nav style="color: #1E1B22">start the funded account</a></p>`
      : a!.stage === "challenge"
        ? `<p style="margin: 28px 0 0; font-size: 18px">the ${fundedOf(a!.startMicro).name} challenge is running: make ${RULES.challengeWinPct}% before ${RULES.stopPct}% down.</p>`
        : "";
    mine = `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${name}'s rank</div>
<h1 style="${H1}">${stepName(at, a!.wins)}</h1>
<p style="margin: 14px 0 0; font-size: 18px">${dollars(rankAt(at).stack)} paper. next win: ${nextStep(at, a!.wins)}.</p>
<p style="margin: 6px 0 0; font-size: 15px">${lossLine(at, a!.wins)}</p>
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
    const gate = k === RANKS.length;
    return `<li${here ? ` aria-current="step"` : ""} style="flex: 1 1 0; min-width: 0${gate ? "; margin-left: 14px; padding-left: 24px; border-left: 1px dashed #1E1B22" : ""}">
<div style="height: 320px; display: flex; align-items: flex-end"><div style="position: relative; width: 100%">${tag}<div aria-hidden="true" style="${box}"></div></div></div>
<div style="margin-top: 14px; font-size: 13px; font-weight: ${here ? 500 : 400}">${here ? stepName(k, a!.wins) : r.name}</div>
<div style="${SMALL}; color: #67636B">${dollars(r.stack)}</div>
</li>`;
  };

  const rule = (label: string, text: string) => `<div style="flex: 1 1 240px; min-width: 0"><div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${label}</div><p style="margin: 6px 0 0">${text}</p></div>`;

  return page(header(s, "ranks") + `
<section aria-label="The bot's rank" style="margin-top: 0; padding-top: 24px">
${mine}
</section>

<section id="ladder" aria-label="The ladder" style="margin-top: 96px">
<h2 style="margin: 0; font-size: 14px; font-weight: 500">the ladder, season 1</h2>
<div style="margin-top: 40px; overflow-x: auto">
<div style="min-width: 1040px">
<ol aria-label="All ${HEIGHTS.length} ranks" style="list-style: none; margin: 0; padding: 0; display: flex; gap: 10px">
${HEIGHTS.map((_, k) => bar(k)).join("")}
</ol>
<div style="margin-top: 22px; display: flex; gap: 10px; font-family: ${MONO}; font-size: 12px">
<div style="flex: 5 1 0; min-width: 0; padding-top: 10px; border-top: 1px solid #C9C3BA; color: #67636B">paper trading, free</div>
<div style="flex: 5 1 0; min-width: 0; margin-left: 38px; padding-top: 10px; border-top: 1px solid #1E1B22">house money. <a href="/app/funded" data-nav style="color: #1E1B22">earn it or buy the challenge</a></div>
</div>
</div>
</div>
<div style="margin-top: 48px; display: flex; flex-wrap: wrap; gap: 20px 32px">
${rule("a session", `up to ${RULES.days} days on paper. ${RULES.stopPct}% down loses it. the win gets harder: ${RANKS.map((r, i) => `${r.name} +${RULES.winPcts[i]}%`).join(", ")}.`)}
${rule("out of days", `short of the win when the days end: a draw at ${RANKS.slice(0, RULES.drawBelow).map((r) => r.name).join(", ")}, where nothing moves. a loss at ${RANKS.slice(RULES.drawBelow).map((r) => r.name).join(" and ")}.`)}
${rule("the climb", `each win is one step up and each loss one step down: ${RANKS[3].name} 1, ${RANKS[3].name} 2, ${RANKS[3].name} 3, then ${RANKS[4].name} 1.`)}
${rule("lives", `a lost session costs a life, and a bot with none starts no new session. it holds ${RULES.startLives} until you post about it on x, then ${RULES.livesCap}. one comes back a day, a win gives one back, and so does a post, once a day. with ${MARK} in your x name: ${RULES.markPerDay} a day, up to ${RULES.markLives}. or ${RULES.packLives} for $${RULES.packUsd}.`)}
${rule("the challenge", `clear ${RANKS[RANKS.length - 1].name} for the ${FUNDED[0].name} challenge, or buy a try at any funded rank: make ${RULES.challengeWinPct}% on paper before ${RULES.stopPct}% down. no time limit. pass it and the house money goes in.`)}
${rule("house money", `no cap on profit, and you keep 80%. it closes at ${RULES.stopPct}% down. every ${RULES.stepPct}% it makes moves that closing line up ${RULES.stepPct}% and gives it ${RULES.days} more days, ${RULES.hardcoreDays} on hardcore.`)}
${rule("a funded win", `closed ${RULES.stepPct}% or more up, by you or at its line, is a win, and an earned account gets the next rank's challenge free. anything less is a loss. profit pays out either way.`)}
</div>
</section>`);
}
