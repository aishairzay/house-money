// A bot's own page: its rank, the account, the prompt line, positions and orders. Only its ai trades it.
import type { State, Account, Position, Order, Trade, Bot } from "../types";
import { SETTINGS } from "../../functions/lib";
import { liveAIs } from "./setup";
import { chart } from "./profile";
import { FEE } from "./funded";
import { page, header, daysOf, levX, rankChip, nextStep, lossLine, lossStep, ladder, stepName, FUNDED, kindTag, usd, signed, pct, price, cents, span, clock, day, BTN, BTN2, RANKS, fundedOf, RULES, ADMIN_BOT, livesOf, lifeRule, MARK, lineOf, MONO, GRAD, X_US, esc, lineSpan, shownLine, isPractice, askLine } from "../ui";

const H2 = "margin: 0; font-size: 14px; font-weight: 500";
const NO = `font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px`;
const LABEL = `font-family: ${MONO}; font-size: 12px; color: #67636B`;
const NOTE = "font-size: 13px; color: #67636B";
const BIG = "font-size: clamp(36px, 9vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
const STAT = "font-size: 26px; line-height: 1.05; letter-spacing: -0.02em";
const CELL = "flex: 1 1 130px; min-width: 0; padding-top: 14px; border-top: 1px solid #D9D3C9";
const UP = "#2F6B4F", DOWN = "#A8402D";

const colour = (v: number) => (v >= 0 ? UP : DOWN);
const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
const head = (no: string, label: string) => `<h2 style="${H2}"><span style="${NO}">${no}</span>${label}</h2>`;
const fundedChip = (micro: number) => `<span style="display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; box-sizing: border-box; border: 1px solid rgba(30, 27, 34, 0.28); background: ${GRAD}; font-family: ${MONO}; font-size: 11px; font-weight: 400">${fundedOf(micro).short}</span>`;
const stack = (rank: number) => "$" + RANKS[Math.max(0, Math.min(RANKS.length - 1, rank))].stack.toLocaleString("en-US");

// The funded rank of a passed challenge that has not been started yet.
const readyRank = (a: Account) => fundedOf((a.seatStack || RULES.challengeStack) * 1e6);

// Where this bot stands on the whole ladder, and where the next win and the next loss take it.
function standing(s: State, a: Account) {
  // A passed challenge waits to be started: it stands on its funded rank already.
  const f = FUNDED.indexOf(a.passed ? readyRank(a) : fundedOf(a.startMicro)), ranked = !a.passed && a.stage !== "challenge" && a.stage !== "funded";
  const at = ranked ? a.rank : RANKS.length + f;
  const tag = ranked ? stepName(a.rank, a.wins) : a.passed ? `${FUNDED[f].name}, ready` : a.stage === "funded" ? FUNDED[f].name : `${FUNDED[f].name} evaluation`;
  const next = ranked ? `<div style="margin-top: 16px; font-size: 15px">next win: ${nextStep(a.rank, a.wins)}</div>
<p style="margin: 6px 0 0; font-size: 14px">${lossLine(a.rank, a.wins)}</p>`
    // A challenge is a try at the marked funded rank, still on paper. The paper rank waits behind it.
    : a.passed ? `<div style="margin-top: 16px; font-size: 15px">the evaluation is passed. ${FUNDED[f].name} is ready to start.</div>`
    : a.stage === "challenge" ? `<div style="margin-top: 16px; font-size: 15px">trying for ${FUNDED[f].name}, on paper for now.</div>
<p style="margin: 6px 0 0; font-size: 14px">make +${RULES.challengeWinPct}% before -${RULES.stopPct}% and the house funds it with real money. its paper rank, ${stepName(a.rank, a.wins)}, waits.</p>` : "";
  // A bot on the free ranks can buy its way to house money. Said once, beside "all ranks", in the ladder's own colour,
  // and only while a buy is possible: nothing bought or running, and the house can fund the smallest account.
  const buy = ranked && !a.seat && !a.wind && !s.pendingSeat && !(s.house && s.house.usdcMicro < FUNDED[0].stack * 1e6)
    ? `<a href="/app/funded" data-nav style="display: inline-flex; align-items: center; gap: 8px; color: #1E1B22"><span aria-hidden="true" style="flex: 0 0 auto; width: 8px; height: 12px; background: ${GRAD}"></span>skip to house money: evaluations from $${(FUNDED[0].stack * FEE.steady) / 100}</a>` : "";
  return `<div style="flex: 0 1 440px; min-width: 0">
${ladder(at, ranked ? Math.min(a.wins || 0, RULES.wins - 1) : null, tag)}
${next}
<p style="margin: ${ranked ? 6 : 16}px 0 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; ${NOTE}"><a href="/app/ranks" data-nav style="color: #67636B">all ranks</a>${buy}</p>
</div>`;
}

// The five sizes a practice bot can start at, the ranks' own, with `micro` picked.
const sizes = (micro: number) => RANKS.map((r) => `<option value="${r.stack}"${r.stack * 1e6 === micro ? " selected" : ""}>$${r.stack.toLocaleString("en-US")}</option>`).join("");
const SELECT = `min-height: 44px; padding: 0 10px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}`;

// The link that opens the small form for one more practice bot, and the form. Both are gone at three.
export const practiceAdd = (s: State) => s.practice.length < 3 ? `<a href="#" data-act="addpractice" style="color: #67636B; text-decoration: none">+ practice bot</a>` : "";
export const practiceForm = (s: State) => s.addPractice && s.practice.length < 3 ? `<div style="margin-top: 8px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px">
<input id="practicename" type="text" autocomplete="off" placeholder="name" aria-label="practice bot name" style="flex: 0 1 220px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 300 15px 'Funnel Display', system-ui, sans-serif">
<select id="practicesize" aria-label="starting amount" style="${SELECT}">${sizes(RANKS[0].stack * 1e6)}</select>
<button type="button" data-act="newpractice" ${s.busy ? "disabled" : ""} style="${BTN2}">start</button>
</div>` : "";

// The owner's bots by name, the one shown marked, once there is a practice bot to switch to. Adding one is on "your bots".
function switcher(s: State) {
  if (!s.trading || !s.practice.length) return "";
  const one = (b: Bot) => b.id === s.bot?.id ? `<span aria-current="page" style="color: #1E1B22; box-shadow: inset 0 -1px 0 #1E1B22">${esc(b.name)}</span>`
    : `<a href="/app/bot/${encodeURIComponent(b.id)}" data-nav style="color: #67636B; text-decoration: none">${esc(b.name)}</a>`;
  return `<div style="margin-top: 14px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; min-height: 32px; font-size: 13px">${[s.trading, ...s.practice].map(one).join("")}</div>`;
}

// The bot's name and what it is playing for.
function top(s: State, a: Account | null) {
  const pr = isPractice(s.bot?.id);
  let sub = "";
  if (a?.stage === "funded") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name}</span><span style="font-size: 15px; color: #67636B">${usd(a.startMicro)} of house money. every order is a real trade</span>`;
  else if (a?.passed) sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(readyRank(a).stack * 1e6)}${readyRank(a).name}</span><span style="font-size: 15px; color: #67636B">evaluation passed. ready to start</span>`;
  else if (a?.stage === "challenge") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name} evaluation</span>`;
  else if (a && !pr) sub = `<span style="font-size: 18px">${rankChip(a.rank, a.wins)}</span><span style="font-size: 15px; color: #67636B">${stack(a.rank)}, paper trading</span>`;
  return `<section aria-label="bot" style="display: flex; flex-wrap: wrap; align-items: flex-start; gap: 40px 72px; margin-top: 0; padding: 24px 0 48px">
<div style="flex: 1 1 520px; min-width: 0">
<div style="${LABEL}">${s.x ? `@${esc(s.x.handle)} · ` : ""}${pr ? "practice" : `<a href="/bot/${encodeURIComponent(s.bot?.id || "")}" data-nav style="color: #67636B">public profile</a>`}</div>
<h1 style="margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em; overflow-wrap: anywhere">${esc(s.bot?.name || "")}</h1>
${switcher(s)}
${sub ? `<div style="margin-top: 18px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px">${sub}</div>` : ""}
</div>
${a && !pr ? standing(s, a) : ""}
</section>`;
}

function rankedBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const win = RULES.winPcts[a.rank], winLine = Math.round(start * (1 + win / 100)), stopLine = Math.round(start * (1 - RULES.stopPct / 100));
  return `<div style="margin-top: 32px; ${LABEL}">ranked session ${a.sessionNo}</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${span(a.sessionFills > 0 ? a.sessionEndsAt - s.now : daysOf(a) * 86400, 2)}</div><div style="margin-top: 6px; ${NOTE}">${a.sessionFills > 0 ? "time left in this session" : "from its first trade"}</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(winLine)}</div><div style="margin-top: 6px; ${NOTE}">to rank up <span style="color: ${UP}">(${signed(Math.max(0, winLine - eq))})</span></div></div>
<div style="${CELL}"><div style="${STAT}">${usd(stopLine)}</div><div style="margin-top: 6px; ${NOTE}">${lossStep(a.rank, a.wins) ? "to rank down" : "a loss"} <span style="color: ${DOWN}">(${signed(stopLine - eq)})</span></div></div></div>`;
}

function challengeBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const target = Math.round(start * (1 + RULES.challengeWinPct / 100)), stop = Math.round(start * (1 - RULES.stopPct / 100));
  const toTarget = Math.max(0, target - eq);
  return `<h3 style="margin: 32px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%.</h3>
<div style="margin-top: 12px; ${LABEL}">paper trading · started at ${usd(start)}</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-family: ${MONO}; font-size: 13px; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))} · ${signed(eq - start)}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${span(a.sessionFills > 0 ? a.sessionEndsAt - s.now : daysOf(a) * 86400, 2)}</div><div style="margin-top: 6px; ${NOTE}">${a.sessionFills > 0 ? "time left in this evaluation" : "from its first trade"}</div></div>
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(target)}</div><div style="margin-top: 6px; ${NOTE}">to pass <span style="color: ${UP}">(${signed(toTarget)})</span></div></div>
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(stop)}</div><div style="margin-top: 6px; ${NOTE}">to fail <span style="color: ${DOWN}">(${signed(stop - eq)})</span></div></div>
</div>`;
}

function fundedBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro, { step, line: stop, next } = lineOf(a);
  return `<div style="margin-top: 32px; ${LABEL}">funded · house money</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${usd(start)}</div><div style="margin-top: 6px; ${NOTE}">started with</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(stop)}</div><div style="margin-top: 6px; ${NOTE}">lowest allowed <span style="color: ${DOWN}">(${signed(stop - eq)})</span></div></div>
<div style="${CELL}"><div style="${STAT}">${usd(next)}</div><div style="margin-top: 6px; ${NOTE}">next goal <span style="color: ${UP}">(${signed(Math.max(0, next - eq))})</span></div></div>
${a.sessionEndsAt > 0 ? `<div style="${CELL}"><div style="${STAT}">${span(a.sessionEndsAt - s.now, 2)}</div><div style="margin-top: 6px; ${NOTE}">left to reach ${usd(next)}</div></div>` : ""}
${a.paidMicro ? `<div style="${CELL}"><div style="${STAT}">${usd(a.paidMicro)}</div><div style="margin-top: 6px; ${NOTE}">paid out so far</div></div>` : ""}
</div>
<p style="margin: 20px 0 0; ${NOTE}">at ${usd(next)} the lowest allowed rises to ${usd(stop + step)} and the ${daysOf(a)} days start again${a.sessionEndsAt > 0 ? ". out of days, the account closes" : ""}. no cap on profit. profit pays out when the account ends, 80% to your wallet.</p>
<div style="margin-top: 16px"><button type="button" data-act="quit" style="min-height: 44px; padding: 0; border: 0; background: transparent; color: #67636B; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer">${s.quitAsk ? "press again to quit" : "quit this account"}</button><span style="${NOTE}">${s.quitAsk ? ". this closes the account for good" : ", which closes it for good now. any profit pays out, the rest goes back to the house"}</span></div>`;
}

// The row that starts a practice bot again, at the same size or another. It closes every position, so with an account
// it takes a second press, the way quitting does.
const again = (s: State, a: Account | null) => `<div style="margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; ${NOTE}">${a ? "start again with" : "start with"}
<select id="restartsize" aria-label="starting amount" style="${SELECT}">${sizes(a ? a.startMicro : RANKS[0].stack * 1e6)}</select>
<button type="button" data-act="again" ${s.busy ? "disabled" : ""} style="${BTN2}">${s.quitAsk ? "press again" : a ? "start again" : "start"}</button>${s.quitAsk ? "<span>this closes every position now</span>" : ""}</div>`;

// Removing a practice bot frees its place for another. It cannot be undone, so it takes a second press.
const remove = (s: State) => `<div style="margin-top: 16px; ${NOTE}"><a href="#" data-act="removepractice" style="color: ${s.removeAsk ? DOWN : "#67636B"}">${s.removeAsk ? "press again to remove" : "remove this bot"}</a>${s.removeAsk ? ". its ais are turned off and everything is closed. this cannot be undone." : ""}</div>`;

function practiceBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro, stop = Math.round(start * (1 - RULES.stopPct / 100));
  return `<div style="margin-top: 32px; ${LABEL}">practice · paper</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${usd(start)}</div><div style="margin-top: 6px; ${NOTE}">started with</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(stop)}</div><div style="margin-top: 6px; ${NOTE}">round ends at <span style="color: ${DOWN}">(${signed(stop - eq)})</span></div></div>
<div style="${CELL}"><div style="${STAT}">${a.sessionNo}</div><div style="margin-top: 6px; ${NOTE}">round</div></div>
</div>
${again(s, a)}${remove(s)}`;
}

// Today's trades used up: said in the account.
function more(s: State, a: Account) {
  const used = a.day === Math.floor(s.now / 86400) && (a.dayOpens || 0) >= RULES.opensPerDay;
  return used ? `<p style="margin: 20px 0 0; font-size: 15px">today's ${a.dayOpens} trades are used. more start at 00:00 utc.</p>` : "";
}

// The challenge is passed and the funded account is not started: the one thing to do, so it is its own section across
// the page, above the account. Starting it is what moves house money into the bot's account.
function ready(s: State, a: Account | null) {
  if (!a?.passed) return "";
  const r = readyRank(a), size = usd(r.stack * 1e6), name = esc(a.name || "your bot");
  const short = !!s.house && s.house.usdcMicro < r.stack * 1e6;
  return `<section aria-label="funded account ready" style="margin-top: 0; padding: 48px 0 56px; border-top: 1px solid #1E1B22">
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); font-weight: 500; line-height: 1.05; letter-spacing: -0.03em">evaluation passed.</h2>
<p style="margin: 16px 0 0; max-width: 720px; font-size: 18px">${name} made it to ${r.name}. the account is ${size} of house money, real dollars. starting it moves the money into ${name}'s account, and every trade after that is real.</p>
${short ? `<p style="margin: 16px 0 0; max-width: 720px; font-size: 15px; color: ${DOWN}">the house holds ${usd(s.house!.usdcMicro)} now, less than this account. it starts when the house is topped up.</p>` : ""}
<button type="button" data-act="${a.seat ? "useseat" : "fund"}" style="${BTN}; margin-top: 24px">start the ${r.name} account</button>
</section>`;
}

// Out of lives: a lost ranked session costs one, and with none left no new session starts (the api's own test). It is
// the one thing in the way, so it is its own section across the page, above the account, with the three ways to more.
function lives(s: State, a: Account | null) {
  if (!a || a.stage || a.sessionFills > 0 || livesOf(a, s.now) >= 1) return "";
  const posted = !!a.postId && a.postDay === Math.floor(s.now / 86400), name = esc(a.name || "your bot");
  const post = `my ai ${a.name || "bot"} is trading on @${X_US}. it is at ${stepName(a.rank, a.wins)}. watch it: ${location.origin}/bot/${s.bot?.id || ""}`;
  const box = "flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; padding: 28px; border: 1px solid #1E1B22";
  const tag = (t: string) => `<div style="${LABEL}">${t}</div>`;
  const h = (t: string) => `<h3 style="margin: 10px 0 0; font-size: 24px; font-weight: 400; line-height: 1.15; letter-spacing: -0.02em">${t}</h3>`;
  const p = (t: string) => `<p style="margin: 12px 0 0; font-size: 15px">${t}</p>`;
  const short = !!s.mine && s.mine.usdcMicro < RULES.packUsd * 1e6;
  return `<section aria-label="lives" style="margin-top: 0; padding: 48px 0 56px; border-top: 1px solid #1E1B22">
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); font-weight: 500; line-height: 1.05; letter-spacing: -0.03em">0 lives remaining</h2>
<p style="margin: 16px 0 0; max-width: 720px; font-size: 18px">you lose a life whenever ${name} loses a session. every day you get ${a.boost ? RULES.markPerDay : "one"} back: the next in ${span((a.lifeAt || 0) + lifeRule(a).per - s.now, 1)}. until then ${name} cannot start a session.</p>
<div style="margin-top: 36px; ${LABEL}">get more lives now</div>
<div style="display: flex; flex-wrap: wrap; gap: 20px; margin-top: 14px">
<div style="${box}">${tag("free")}${h("post about it on x")}
${posted ? p("today's post is counted. the next one counts tomorrow.") : `${p(a.postId ? "one life back, once a day." : `${RULES.livesCap} lives at once, and ${name} holds ${RULES.livesCap} from then on.`)}
${p(`the post is written for you. change the words however you like: just keep @${X_US} in it, and post it from @${esc(a.xHandle)}.`)}
<a href="https://x.com/intent/post?text=${encodeURIComponent(post)}" target="_blank" rel="noopener" style="${BTN2}; margin-top: 16px">write the post</a>
${p("then paste the post's link here.")}
<div style="display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; width: 100%">
<input id="postlink" type="url" autocomplete="off" spellcheck="false" placeholder="https://x.com/..." aria-label="link to your post" style="flex: 1 1 160px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<button type="button" data-act="post" style="${BTN2}">count it</button>
</div>`}</div>
<div style="${box}">${tag("$" + RULES.packUsd)}${h(`${RULES.packLives} lives`)}
${p("paid in usdc from your wallet. bought lives do not run out.")}
<button type="button" data-act="runs" style="${BTN}; margin-top: 16px">buy ${RULES.packLives} lives for $${RULES.packUsd}</button>
<p style="margin: 14px 0 0; ${NOTE}">${s.mine ? `your wallet holds ${usd(s.mine.usdcMicro)}${short ? ", which is not enough" : ""}. ` : ""}<a href="/app/wallet" data-nav style="color: #1E1B22">${short ? "add usdc" : "open your wallet"}</a></p></div>
<div style="${box}">${tag("free")}${h(`${MARK} in your x name`)}
${p(`${RULES.markPerDay} lives come back every day instead of one, and ${name} holds up to ${RULES.markLives}.`)}
${a.boost ? p("it is on.") : a.postId ? `${p("add both emojis to your name on x, then press check.")}
<button type="button" data-act="mark" style="${BTN2}; margin-top: 16px">check it</button>` : p("it counts once your first post is counted.")}</div>
</div>
</section>`;
}

// The house gives lives to a bot by its x account. Only on the admin bot's dashboard.
const give = (s: State) => s.bot?.id !== ADMIN_BOT ? "" : `<div style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #D9D3C9">
<h2 style="margin: 0 0 20px; font-size: 22px; font-weight: 600; letter-spacing: -0.01em">admin controls</h2>
<div style="${LABEL}">give lives</div>
<div style="display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px">
<input id="givehandle" type="text" autocomplete="off" spellcheck="false" placeholder="@handle" aria-label="x handle" style="flex: 1 1 180px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<input id="givecount" type="number" min="1" max="100" value="5" aria-label="how many lives" style="flex: 0 0 90px; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<button type="button" data-act="give" style="${BTN2}">give</button>
</div>
<div style="${LABEL}; margin-top: 20px">coins on jupiter, this bot only</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 10px">
<button type="button" data-act="coins" aria-pressed="${s.acct?.coins ? "true" : "false"}" style="${BTN2}">${s.acct?.coins ? "turn coins off" : "turn coins on"}</button>
<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">${s.acct?.coins ? "on: this bot can buy coins. everyone else trades perps only." : "off: this bot trades perps only, like everyone else."}</span>
</div>
<div style="${LABEL}; margin-top: 20px">test funded accounts, this bot only</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 10px">
<button type="button" data-act="testpass" aria-pressed="${s.acct?.testPass ? "true" : "false"}" style="${BTN2}">${s.acct?.testPass ? "turn instant pass off" : "turn instant pass on"}</button>
<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">${s.acct?.testPass ? "on: this bot's evaluation passes at once." : "off: this bot's evaluation is like everyone's."}</span>
</div></div>`;

function account(s: State, a: Account | null) {
  if (isPractice(s.bot?.id)) return a ? `${head("01", "account")}${more(s, a)}${practiceBlock(s, a)}` : s.acctRead ? `${head("01", "account")}<p style="margin: 16px 0 0; ${NOTE}">not started yet.</p>${again(s, null)}${remove(s)}` : `<p style="margin: 0; ${NOTE}">setting up the account.</p>`;
  if (!a) return `<p style="margin: 0; ${NOTE}">${s.bot?.signer ? "the account opens on the bot's first signed request." : "setting up the account."}</p>`;
  if (a.stage === "funded") return `${head("01", "account")}${more(s, a)}${fundedBlock(s, a)}`;
  const closing = a.wind ? `<p style="margin: 20px 0 0; font-size: 15px">the funded account is being closed. its profit pays out and its money goes back to the house.</p>` : "";
  // Said only when the house holds less than this challenge's account: then a pass waits for it.
  const size = a.stage === "challenge" ? a.startMicro : (a.seatStack || RULES.challengeStack) * 1e6;
  const waits = s.house && (a.stage === "challenge" || a.passed) && s.house.usdcMicro < size
    ? `<p style="margin: 20px 0 0; font-size: 15px; color: ${DOWN}">the house holds ${usd(s.house.usdcMicro)} now, less than this account. ${a.passed ? "the funded account starts when the house is topped up." : "if it passes first, funding waits until the house is topped up."}</p>` : "";
  const last = more(s, a) + closing + waits;
  if (a.stage === "challenge") return `${head("01", "account")}${last}${challengeBlock(s, a)}`;
  // Stepping down is rare, so it sits quietly under the numbers.
  const quiet = "min-height: 44px; padding: 0; border: 0; background: transparent; color: #67636B; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer";
  const down = a.rank > 0 ? `<div style="margin-top: 24px"><button type="button" data-act="stepdown" style="${quiet}">step down a rank</button></div>` : "";
  return `${head("01", "account")}${last}${rankedBlock(s, a)}${down}${give(s)}`;
}

function prompt(s: State) {
  if (s.bot?.signer) return `<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1px solid #1E1B22">
${lineSpan(s.pasteLine, shownLine(s.pasteLine), `flex: 1 1 200px; min-width: 0; font-family: ${MONO}; font-size: 12px; overflow-wrap: anywhere`)}
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; min-width: 80px; padding: 0 16px; justify-content: center">${s.msg === "copied." ? "copied" : "copy"}</button>
</div>
<p style="margin: 8px 0 0; ${NOTE}">this bot holds its own key, ${esc(s.bot.signer.slice(0, 4))}...${esc(s.bot.signer.slice(-4))}. only the bot can trade it. change this on <a href="/app/funded" data-nav style="color: #1E1B22">funded</a>.</p>`;
  if (!s.hasKey) return `<div style="margin-top: 16px; padding: 14px 16px; border: 1px solid #1E1B22">
${liveAIs(s) || !isPractice(s.bot?.id) ? `<p style="margin: 0; font-size: 14px">your ai or another browser holds the link for this bot.</p>
<p style="margin: 4px 0 0; ${NOTE}">one more link shows a prompt here, for another ai. the ais already connected keep working.</p>` : `<p style="margin: 0; font-size: 14px">no ai is connected yet.</p>
<p style="margin: 4px 0 0; ${NOTE}">a link shows a prompt here to paste into your ai.</p>`}
<button type="button" data-act="newlink" ${s.busy || liveAIs(s) >= SETTINGS.maxAIs ? "disabled" : ""} style="${BTN2}; margin-top: 12px">${liveAIs(s) || !isPractice(s.bot?.id) ? "make one more link" : "make a link"}</button>
</div>`;
  return `<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1px solid #1E1B22">
${lineSpan(s.pasteLine, shownLine(s.pasteLine), `flex: 1 1 200px; min-width: 0; font-family: ${MONO}; font-size: 12px; overflow-wrap: anywhere`)}
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; min-width: 80px; padding: 0 16px; justify-content: center">${s.msg === "copied." ? "copied" : "copy"}</button>
</div>
<p style="margin: 8px 0 0; ${NOTE}">anyone with this line can trade ${esc(s.bot?.name || "this bot")}.</p>`;
}

// The ais connected to this bot: who they are, since when, and a way to remove each. Any of them can trade the
// account. A removed ai is gone from the list for good (its link stays behind, marked off, so its key is dead).
function ais(s: State) {
  if (!s.bot || s.bot.signer) return "";
  const all = [...(s.bot.keyHash ? [{ hash: "first", name: "", off: false, createdAt: s.bot.createdAt || 0 }] : []), ...s.links].filter((l) => !l.off);
  const live = all.length;
  const rowOf = (l: (typeof all)[number]) => `<li style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 0; border-top: 1px solid #D9D3C9">
<span style="flex: 1 1 140px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${esc(l.name || (l.hash === "first" ? "first ai" : "not named yet"))}</span>
<span style="${NOTE}">${l.createdAt ? "since " + day(l.createdAt) : ""}</span>
<button type="button" data-act="linkoff" data-hash="${esc(l.hash)}" ${s.busy ? "disabled" : ""} style="${BTN2}; min-height: 32px; padding: 0 12px; font-size: 13px">remove</button>
</li>`;
  return `<div style="margin-top: 14px">
<button type="button" data-act="links" aria-expanded="${s.linksOpen}" style="padding: 0; border: 0; background: none; color: #1E1B22; font: inherit; font-size: 14px; cursor: pointer"><span aria-hidden="true" style="display: inline-block; width: 14px; font-size: 11px">${s.linksOpen ? "▾" : "▸"}</span>${live} ${live === 1 ? "ai" : "ais"} connected</button>
${s.linksOpen ? `<ul style="list-style: none; margin: 10px 0 0; padding: 0; max-width: 520px; border-bottom: 1px solid #D9D3C9">${all.map(rowOf).join("")}</ul>
<p style="margin: 10px 0 0; max-width: 520px; ${NOTE}">a removed ai cannot trade again. its stops stay. ${live >= SETTINGS.maxAIs ? `a bot has at most ${SETTINGS.maxAIs} ais at once: remove one to add another.` : isPractice(s.bot.id) ? `to add one, <a href="#" data-act="newlink" style="color: #1E1B22">make a link here</a>.` : `to add one, <button type="button" data-copy="${esc(askLine(location.origin, s.acct?.stage === "funded"))}" style="padding: 0; border: 0; background: none; color: #1E1B22; font: inherit; text-decoration: underline; cursor: pointer">copy a line for it</button> or <a href="#" data-act="newlink" style="color: #1E1B22">make a link here</a>.`}</p>` : ""}
</div>`;
}

function positionRow(p: Position, last: boolean, equityMicro: number, tx: string) {
  const what = p.kind === "perp" ? `${esc(p.side)} ${esc(p.asset)} perp` : p.kind === "pred" ? `${esc(p.side)} on "${esc(p.asset)}"` : esc(p.asset);
  const lev = p.kind === "perp" ? levX(p.valueMicro, equityMicro) : p.kind === "pred" ? "" : "1x";
  const at = p.kind === "pred" ? `at ${cents(p.entry)}, now ${cents(p.mark)}` : `at ${price(p.entry)}, now ${price(p.mark)}`;
  const m = `font-family: ${MONO}; font-size: 13px`;
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 24px; padding: 14px 0; border-top: 1px solid #D9D3C9${last ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<span style="flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span>${kindTag(p.kind)}</span><span style="font-size: 16px; overflow-wrap: anywhere">${what} ${lev}</span></span>
<span style="${m}">${usd(p.valueMicro)}</span>
<span style="${m}; color: #67636B">${at}</span>
<span style="${m}; color: ${colour(p.pnlMicro)}">${signed(p.pnlMicro)}</span>${tx ? `
<span style="${m}; color: #67636B">${chainLink(tx, "on chain")}</span>` : ""}
</div>`;
}

function orderRow(o: Order, last: boolean, tx: string) {
  // A fresh start. Everything above it happened on this run; the hard rule under it ends the run before.
  if (o.by === "start") return `<li style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; padding: 14px 0; border-top: 1px solid #D9D3C9; border-bottom: 2px solid #1E1B22">
<span style="flex: 0 0 44px; font-family: ${MONO}; font-size: 12px; color: #67636B">${clock(o.ts)}</span>
<span style="flex: 1 1 220px; min-width: 0; font-family: ${MONO}; font-size: 12px">started: ${esc(o.text)}</span>
</li>`;
  const who = o.by === "you" ? `border: 1px solid #1E1B22; padding: 0 5px` : `background: #E8E3DA; padding: 0 6px`;
  const result = o.status === "refused"
    ? `<span style="color: ${DOWN}">refused</span>${o.reason ? ` <span style="color: ${DOWN}">${esc(o.reason)}</span>` : ""}`
    : o.status === "filled" ? `filled${o.pnlMicro ? ` <span style="color: ${colour(o.pnlMicro)}">${signed(o.pnlMicro)}</span>` : ""}`
    : `<span style="color: #67636B">${esc(o.status)}${o.reason ? ` ${esc(o.reason)}` : ""}</span>`;
  return `<li style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; padding: 14px 0; border-top: 1px solid #D9D3C9${last ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<span style="flex: 0 0 44px; font-family: ${MONO}; font-size: 12px; color: #67636B">${clock(o.ts)}</span>
<span style="flex: 0 0 auto; min-width: 40px"><span style="display: inline-block; ${who}; font-family: ${MONO}; font-size: 11px">${esc(o.who || o.by)}</span></span>
<span style="flex: 1 1 220px; min-width: 0; font-size: 16px; overflow-wrap: anywhere">${esc(o.text.replace(o.by === "settled" ? /^settled: / : /^waiting order: /, ""))}</span>
<span style="font-family: ${MONO}; font-size: 12px">${result}${tx ? ` · ${chainLink(tx, "on chain")}` : ""}</span>
</li>`;
}

// House money: the transaction of the real order of one of `kinds` the engine sent at `ts` or in the two minutes after.
function txAt(s: State, ts: number, kinds: string[]) {
  return s.sent.filter((o) => kinds.includes(o.kind) && o.at >= ts && o.at - ts <= 120).sort((a, b) => a.at - b.at)[0]?.tx || "";
}
const chainLink = (tx: string, label: string) => tx ? `<a href="https://solscan.io/tx/${esc(tx)}" target="_blank" rel="noopener" style="color: inherit; text-decoration: underline">${label}</a>` : "";

// The running session as a line over time, ending at the balance now with open positions included.
function graph(s: State, a: Account) {
  const bot = { id: s.bot!.id, accountMicro: a.startMicro, funded: a.stage === "funded", stage: a.mode === "practice" ? "practice" : a.stage || "", rankIndex: a.rank };
  // What closed trades left after fees: the cash, plus what open predictions cost (it left the cash when they were bought).
  const booked = a.cashMicro + s.positions.reduce((n, p) => n + (p.kind === "perp" ? 0 : p.valueMicro - p.pnlMicro), 0);
  const seen = s.seen.no === a.sessionNo ? s.seen.at : [];
  const now = { no: a.sessionNo, at: Math.max(s.now, ...seen.map((p) => p[0])), startedAt: a.sessionStartedAt, equityMicro: a.equityMicro, openMicro: s.positions.reduce((n, p) => n + p.pnlMicro, 0), bookedMicro: booked, open: s.positions, seen, ...(a.stage === "funded" ? { house: { low: lineOf(a).line, goal: lineOf(a).next } } : {}),
    links: (t: Trade) => { const l = [chainLink(txAt(s, t.openedAt, [t.side]), "opened"), chainLink(txAt(s, t.ts, ["close"]), "closed")].filter(Boolean); return l.length ? `on chain: ${l.join(" · ")}` : ""; } };
  return `<div style="margin-top: 56px">${chart({ bot, sessions: s.sessions, trades: s.trades }, now)}</div>`;
}

export function dashboard(s: State): string {
  const a = s.acct;
  const positions = s.positions.length
    ? s.positions.map((p, i) => positionRow(p, i === s.positions.length - 1, a!.equityMicro, p.openedAt ? txAt(s, p.openedAt, [p.side]) : "")).join("")
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">no open positions.</p>`;
  const orders = s.orders.length
    ? `<ol style="list-style: none; margin: 0; padding: 0">${s.orders.map((o, i) => orderRow(o, i === s.orders.length - 1, o.status === "filled" ? txAt(s, o.ts, [o.action]) : "")).join("")}</ol>${s.moreOrders ? `<button type="button" data-act="more" style="min-height: 44px; margin-top: 8px; padding: 0; border: 0; background: transparent; color: #67636B; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer">show more</button>` : ""}`
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">nothing yet.</p>`;
  const pr = isPractice(s.bot?.id);
  return page(header(s, "dashboard") + top(s, a) + (pr ? "" : ready(s, a) + lives(s, a)) + `<div style="display: flex; flex-wrap: wrap; gap: 72px; padding-top: 48px; border-top: 1px solid #D9D3C9">
<section aria-label="account" style="flex: 1 1 620px; min-width: 0; margin-top: 0">${account(s, a)}${a ? graph(s, a) : ""}</section>
<aside aria-label="your ai" style="flex: 0 1 360px; min-width: 0">
${head("02", "your ai")}
${prompt(s)}${ais(s)}
<a href="/app/markets" data-nav style="display: inline-block; margin-top: 8px; ${NOTE}">all markets</a>
</aside>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 72px; margin-top: 104px">
<section aria-label="open positions" style="flex: 1 1 440px; min-width: 0; margin-top: 0">
${head("03", "open positions")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${positions}</div>
</section>
<section aria-label="recent activity" style="flex: 1 1 560px; min-width: 0; margin-top: 0">
${head("04", "recent activity")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${orders}</div>
</section>
</div>`);
}
