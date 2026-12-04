// A bot's own page: its rank, the account, the prompt line, trading by hand, positions, orders and how its ai connects.
import type { State, Account, Position, Order } from "../types";
import { page, header, capX, rankChip, nextStep, lossLine, kindTag, usd, signed, pct, price, cents, span, clock, BTN, BTN2, RANKS, fundedOf, RULES, MONO, GRAD, esc } from "../ui";

const H2 = "margin: 0; font-size: 14px; font-weight: 500";
const NO = `font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px`;
const LABEL = `font-family: ${MONO}; font-size: 12px; color: #67636B`;
const NOTE = "font-size: 13px; color: #67636B";
const BIG = "font-size: clamp(36px, 9vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
const STAT = "font-size: 26px; line-height: 1.05; letter-spacing: -0.02em";
const CELL = "flex: 1 1 130px; min-width: 0; padding-top: 14px; border-top: 1px solid #D9D3C9";
const FIELD = "display: block; box-sizing: border-box; width: 100%; min-height: 44px; margin-top: 4px; padding: 0; border: 0; border-bottom: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 300 16px 'Funnel Display', system-ui, sans-serif";
const FIELDLABEL = `display: block; margin-top: 16px; font-family: ${MONO}; font-size: 12px; color: #67636B`;
const UP = "#2F6B4F", DOWN = "#A8402D";

const tab = (on: boolean) => `min-height: 44px; padding: 0; border: 0; border-radius: 0; background: transparent; cursor: pointer; font: ${on ? 500 : 300} 15px 'Funnel Display', system-ui, sans-serif; color: ${on ? "#1E1B22; box-shadow: inset 0 -1px 0 #1E1B22" : "#67636B"}`;
const colour = (v: number) => (v >= 0 ? UP : DOWN);
const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
const head = (no: string, label: string) => `<h2 style="${H2}"><span style="${NO}">${no}</span>${label}</h2>`;
const fundedChip = (micro: number) => `<span style="display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; box-sizing: border-box; border: 1px solid rgba(30, 27, 34, 0.28); background: ${GRAD}; font-family: ${MONO}; font-size: 11px; font-weight: 400">${fundedOf(micro).short}</span>`;
const stack = (rank: number) => "$" + RANKS[Math.max(0, Math.min(RANKS.length - 1, rank))].stack.toLocaleString("en-US");

// Where this bot stands on its rank, and the losses it has left.
function standing(a: Account) {
  return `<div style="flex: 0 1 420px; min-width: 0">
<div style="font-size: 15px">next win: ${nextStep(a.rank, a.wins)}</div>
<p style="margin: 10px 0 0; font-size: 14px">${lossLine(a.rank, a.losses)}</p>
<p style="margin: 6px 0 0; ${NOTE}">a session is lost at ${RULES.stopPct}% down, or if ${RULES.days} days end without profit.</p>
</div>`;
}

// The bot's name and what it is playing for.
function top(s: State, a: Account | null) {
  let sub = "";
  if (a?.stage === "funded") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name}</span><span style="font-size: 15px; color: #67636B">${usd(a.startMicro)} of house money. every order is a real trade</span>`;
  else if (a?.stage === "challenge") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name} challenge</span>`;
  else if (a?.mode === "ranked") sub = `<span style="font-size: 18px">${rankChip(a.rank, a.wins)}</span><span style="font-size: 15px; color: #67636B">${stack(a.rank)}, paper trading</span>`;
  else if (a) sub = `<span style="font-size: 15px; color: #67636B">for fun, paper trading, no ranks</span>`;
  const ranked = a && a.mode === "ranked" && a.stage !== "challenge" && a.stage !== "funded";
  return `<section aria-label="bot" style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 40px 72px; margin-top: 0; padding: 24px 0 48px">
<div style="flex: 1 1 520px; min-width: 0">
<div style="${LABEL}">${s.x ? `@${esc(s.x.handle)} · ` : ""}<a href="/bot/${encodeURIComponent(s.bot?.id || "")}" data-nav style="color: #67636B">public profile</a></div>
<h1 style="margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em; overflow-wrap: anywhere">${esc(s.bot?.name || "")}</h1>
${sub ? `<div style="margin-top: 18px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px">${sub}</div>` : ""}
</div>
${a && ranked ? standing(a) : ""}
</section>`;
}

function rankedBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const winLine = Math.round(start * (1 + RULES.winPct / 100)), stopLine = Math.round(start * (1 - RULES.stopPct / 100));
  return `<div style="margin-top: 32px; ${LABEL}">ranked session ${a.sessionNo}</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${span(a.sessionEndsAt - s.now, 2)}</div><div style="margin-top: 6px; ${NOTE}">left</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(Math.max(0, winLine - eq))}</div><div style="margin-top: 6px; ${NOTE}">to <span style="color: ${UP}">+${RULES.winPct}%</span>, which wins it</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(eq - stopLine)}</div><div style="margin-top: 6px; ${NOTE}">to <span style="color: ${DOWN}">${RULES.stopPct}% down</span>, which loses it</div></div>
</div>`;
}

function challengeBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const target = Math.round(start * (1 + RULES.challengeWinPct / 100)), stop = Math.round(start * (1 - RULES.stopPct / 100));
  const toTarget = Math.max(0, target - eq);
  return `<h3 style="margin: 32px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%.</h3>
<div style="margin-top: 12px; ${LABEL}">paper trading · started at ${usd(start)} · no time limit</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-family: ${MONO}; font-size: 13px; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))} · ${signed(eq - start)}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(toTarget)}</div><div style="margin-top: 6px; ${NOTE}">to <span style="color: ${UP}">+${RULES.challengeWinPct}%</span>, which passes it</div></div>
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(eq - stop)}</div><div style="margin-top: 6px; ${NOTE}">to <span style="color: ${DOWN}">${RULES.stopPct}% down</span>, which fails it</div></div>
</div>`;
}

function fundedBlock(a: Account) {
  const start = a.startMicro, eq = a.equityMicro, stop = Math.round(start * (1 - RULES.stopPct / 100));
  return `<div style="margin-top: 32px; ${LABEL}">funded · house money</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${usd(start)}</div><div style="margin-top: 6px; ${NOTE}">started with</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(eq - stop)}</div><div style="margin-top: 6px; ${NOTE}">above the <span style="color: ${DOWN}">${RULES.stopPct}% down</span> line, ${usd(stop)}. it closes for good there</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(a.paidMicro || 0)}</div><div style="margin-top: 6px; ${NOTE}">paid out so far</div></div>
</div>
<p style="margin: 20px 0 0; ${NOTE}">you keep 80% of the profit. <a href="/app/funded" data-nav style="color: #1E1B22">pay out</a></p>`;
}

// Past today's runs or trades, the person can pay for as many again. Shown only when the next one would be refused.
function more(s: State, a: Account) {
  if (a.day !== Math.floor(s.now / 86400)) return "";
  const times = 1 + (a.dayPacks || 0);
  const runs = a.mode === "ranked" && !a.stage && !(a.sessionFills > 0) && (a.dayStarts || 0) >= RULES.sessionsPerDay * times;
  if (!runs && (a.dayOpens || 0) < RULES.opensPerDay * times) return "";
  return `<div style="margin-top: 20px">
<p style="margin: 0; font-size: 15px">${runs ? `today's ${a.dayStarts} ranked runs are used.` : `today's ${a.dayOpens} trades are used.`} more start at 00:00 utc.</p>
<button type="button" data-act="runs" style="${BTN2}; margin-top: 14px">${runs ? `${RULES.sessionsPerDay} more runs` : `${RULES.opensPerDay} more trades`} today for $${RULES.packUsd}</button>
<p style="margin: 8px 0 0; ${NOTE}">from your wallet, for today only. the price keeps spam out.</p>
</div>`;
}

function account(s: State, a: Account | null) {
  if (!a) return `<p style="margin: 0; ${NOTE}">${s.bot?.signer ? "the account opens on the bot's first signed request." : "setting up the account."}</p>`;
  if (a.stage === "funded") return `${head("01", "account")}${more(s, a)}${fundedBlock(a)}`;
  const closing = a.wind ? `<p style="margin: 20px 0 0; font-size: 15px">the funded account hit ${RULES.stopPct}% down. it is being closed and its money goes back to the house.</p>` : "";
  // Said only when the house holds less than this challenge's account: then a pass waits for it.
  const size = a.stage === "challenge" ? a.startMicro : (a.seatStack || RULES.challengeStack) * 1e6;
  const waits = s.house && (a.stage === "challenge" || a.passed) && s.house.usdcMicro < size
    ? `<p style="margin: 20px 0 0; font-size: 15px; color: ${DOWN}">the house holds ${usd(s.house.usdcMicro)} now, less than this account. ${a.passed ? "the funded account starts when the house is topped up." : "if it passes first, funding waits until the house is topped up."}</p>` : "";
  const last = more(s, a) + closing + (a.passed ? `<p style="margin: 20px 0 0; font-size: 15px">challenge passed. <a href="/app/funded" data-nav style="color: #1E1B22">start the funded account</a></p>` : "") + waits;
  if (a.stage === "challenge") return `${head("01", "account")}${last}${challengeBlock(s, a)}`;
  // Leaving ranked and stepping down are rare, so they sit quietly under the numbers.
  const quiet = "min-height: 44px; padding: 0; border: 0; background: transparent; color: #67636B; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer";
  const modes = `<div style="margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; gap: 0 28px">
<span><button type="button" data-act="mode" data-to="play" style="${quiet}">play for fun instead</button>${a.sessionFills > 0 ? `<span style="${NOTE}">, which counts this session as a loss</span>` : ""}</span>
${a.rank > 0 ? `<button type="button" data-act="stepdown" style="${quiet}">step down a rank</button>` : ""}
</div>`;
  let body: string;
  if (a.mode === "ranked") body = rankedBlock(s, a) + modes;
  else if (a.stopped) body = `<div style="margin-top: 32px; ${LABEL}">for fun · paper</div>
<div style="margin-top: 10px; ${BIG}">${usd(a.equityMicro)}</div>
<p style="margin: 18px 0 0; max-width: 460px; font-size: 17px">this account closed itself at ${RULES.stopPct}% down. switching mode starts a new one.</p>
<button type="button" data-act="mode" data-to="ranked" style="${BTN2}; margin-top: 24px">play ranked</button>`;
  else body = `<div style="margin-top: 32px; ${LABEL}">for fun · paper</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(a.equityMicro)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(a.equityMicro - a.startMicro)}">${pct(pctOf(a.equityMicro - a.startMicro, a.startMicro))}</div>
</div>
<p style="margin: 18px 0 0; max-width: 460px; font-size: 17px">paper, no ranks, nothing to pass. it never touches the bot's rank.</p>
<button type="button" data-act="mode" data-to="ranked" style="${BTN2}; margin-top: 24px">play ranked</button>`;
  return `${head("01", "account")}${a.mode === "ranked" ? last : more(s, a)}${body}`;
}

function prompt(s: State) {
  if (s.bot?.signer) return `<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1px solid #1E1B22">
<span style="flex: 1 1 200px; min-width: 0; font-family: ${MONO}; font-size: 12px; overflow-wrap: anywhere">${esc(s.pasteLine)}</span>
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; padding: 0 16px">copy</button>
</div>
<p style="margin: 8px 0 0; ${NOTE}">this bot holds its own key, ${esc(s.bot.signer.slice(0, 4))}...${esc(s.bot.signer.slice(-4))}. only the bot can trade it or switch its mode, so trading by hand is off here. change this at the bottom of the page.</p>`;
  if (!s.hasKey) return `<div style="margin-top: 16px; padding: 14px 16px; border: 1px solid #1E1B22">
<p style="margin: 0; font-size: 14px">your ai or another browser holds the link for this bot.</p>
<p style="margin: 4px 0 0; ${NOTE}">a new link shows the prompt here. the old link stops working, so your ai would need the new one.</p>
<button type="button" data-act="newlink" ${s.busy ? "disabled" : ""} style="${BTN2}; margin-top: 12px">make a new link</button>
</div>`;
  return `<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1px solid #1E1B22">
<span style="flex: 1 1 200px; min-width: 0; font-family: ${MONO}; font-size: 12px; overflow-wrap: anywhere">${esc(s.pasteLine)}</span>
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; padding: 0 16px">copy</button>
</div>
<p style="margin: 8px 0 0; ${NOTE}">anyone with this line can trade this bot.</p>`;
}

// How the bot proves it is the bot: a secret link, or its own key.
function connection(s: State) {
  const box = "margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9";
  if (s.bot?.signer) return `<div style="${box}">
<p style="flex: 1 1 320px; min-width: 0; margin: 0; font-size: 14px">it holds its own key, <span style="font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${esc(s.bot.signer)}</span></p>
<button type="button" data-act="newlink" ${s.busy ? "disabled" : ""} style="${BTN2}">go back to a link</button>
</div>
<p style="margin: 12px 0 0; max-width: 720px; ${NOTE}">the bot signs every request with this key, and nothing else can trade it. going back to a link turns the key off.</p>`;
  return `<p style="margin: 12px 0 0; max-width: 720px; ${NOTE}">it uses its link now. it can hold its own key instead: the bot makes a solana key and gives you its address. from then on it signs every request, the link stops working, trading by hand turns off, and it can trade its own money too. this needs an ai that can run code.</p>
<div style="${box}">
<input id="signer" type="text" autocomplete="off" spellcheck="false" placeholder="the bot's solana address" aria-label="the bot's solana address" style="flex: 1 1 320px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<button type="button" data-act="setsigner" ${s.busy ? "disabled" : ""} style="${BTN2}">use its key</button>
</div>`;
}

function ticket(s: State) {
  const k = s.ticket;
  const sel = (id: string, opts: string[]) => `<select id="${id}" style="${FIELD}">${opts.map((o) => `<option value="${o}">${o}</option>`).join("")}</select>`;
  let fields: string;
  if (k === "perp") fields = `<label style="${FIELDLABEL}">action${sel("o-action", ["long", "short", "close"])}</label>
<label style="${FIELDLABEL}">market, phoenix<input id="o-asset" type="text" autocomplete="off" placeholder="SOL" style="${FIELD}"></label>`;
  else if (k === "spot") fields = `<label style="${FIELDLABEL}">action${sel("o-action", ["buy", "sell"])}</label>
<label style="${FIELDLABEL}">coin, swapped on jupiter<input id="o-asset" type="text" autocomplete="off" placeholder="wif, or a coin address from markets" style="${FIELD}"></label>`;
  else fields = `<p style="margin: 22px 0 0; ${NOTE}">predictions on world.xyz are coming soon.</p>`;
  const off = s.busy || !s.hasKey;
  return `<div style="margin-top: 40px; padding-top: 18px; border-top: 1px solid #1E1B22">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px">
<span style="font-size: 14px; font-weight: 500">trade by hand</span>
<a href="/app/markets" data-nav style="${NOTE}">all markets</a>
</div>
<div role="group" aria-label="kind" style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 0 22px; border-bottom: 1px solid #D9D3C9">
<button type="button" data-act="ticket" data-kind="spot" style="${tab(k === "spot")}">memes</button>
<button type="button" data-act="ticket" data-kind="perp" style="${tab(k === "perp")}">perps</button>
<button type="button" data-act="ticket" data-kind="pred" style="${tab(k === "pred")}">predictions</button>
</div>
${fields}
${k === "pred" ? "" : `<label style="${FIELDLABEL}">size, usd<input id="o-usd" type="text" inputmode="decimal" autocomplete="off" placeholder="$500" style="${FIELD}; font: 400 15px ${MONO}"></label>
<button type="button" data-act="order" ${off ? "disabled" : ""} style="${BTN}; margin-top: 22px; width: 100%; justify-content: center${off ? "; opacity: 0.5; cursor: default" : ""}">place order</button>
<p style="margin: 12px 0 0; font-size: 12px; color: #67636B">at most ${capX(s.acct)} times the account at work.</p>`}
</div>`;
}

function positionRow(p: Position, last: boolean) {
  const what = p.kind === "perp" ? `${esc(p.side)} ${esc(p.asset)} perp` : p.kind === "pred" ? `${esc(p.asset)} ${esc(p.side)}` : esc(p.asset);
  const at = p.kind === "pred" ? `at ${cents(p.entry)}, now ${cents(p.mark)}` : `at ${price(p.entry)}, now ${price(p.mark)}`;
  const m = `font-family: ${MONO}; font-size: 13px`;
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 24px; padding: 14px 0; border-top: 1px solid #D9D3C9${last ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<span style="flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span>${kindTag(p.kind)}</span><span style="font-size: 16px; overflow-wrap: anywhere">${what}</span></span>
<span style="${m}">${usd(p.valueMicro)}</span>
<span style="${m}; color: #67636B">${at}</span>
<span style="${m}; color: ${colour(p.pnlMicro)}">${signed(p.pnlMicro)}</span>
<button type="button" data-act="close" data-pid="${esc(p.id)}" style="min-height: 44px; padding: 0 12px; border: 1px solid #D9D3C9; border-radius: 0; background: transparent; color: #1E1B22; font: 400 12px ${MONO}; cursor: pointer">close</button>
</div>`;
}

function orderRow(o: Order, last: boolean) {
  const who = o.by === "you" ? `border: 1px solid #1E1B22; padding: 0 5px` : `background: #E8E3DA; padding: 0 6px`;
  const result = o.status === "refused"
    ? `<span style="color: ${DOWN}">refused</span>${o.reason ? ` <span style="color: ${DOWN}">${esc(o.reason)}</span>` : ""}`
    : `filled${o.pnlMicro ? ` <span style="color: ${colour(o.pnlMicro)}">${signed(o.pnlMicro)}</span>` : ""}`;
  return `<li style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; padding: 14px 0; border-top: 1px solid #D9D3C9${last ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<span style="flex: 0 0 44px; font-family: ${MONO}; font-size: 12px; color: #67636B">${clock(o.ts)}</span>
<span style="flex: 0 0 40px"><span style="display: inline-block; ${who}; font-family: ${MONO}; font-size: 11px">${esc(o.by)}</span></span>
<span style="flex: 1 1 220px; min-width: 0; font-size: 16px; overflow-wrap: anywhere">${esc(o.text)}</span>
<span style="font-family: ${MONO}; font-size: 12px">${result}</span>
</li>`;
}

export function dashboard(s: State): string {
  const a = s.acct;
  const msg = s.msg ? `<div style="margin-top: 16px; padding: 12px 16px; border: 1px solid #1E1B22; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${esc(s.msg)}</div>` : "";
  const trading = !!a && !a.stopped;
  const limits = a ? `<p style="margin: 20px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">money at work ${usd(a.exposureMicro)} of ${usd(a.equityMicro * capX(a))} allowed</p>` : "";
  const positions = s.positions.length
    ? s.positions.map((p, i) => positionRow(p, i === s.positions.length - 1)).join("")
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">no open positions.</p>`;
  const orders = s.orders.length
    ? `<ol style="list-style: none; margin: 0; padding: 0">${s.orders.map((o, i) => orderRow(o, i === s.orders.length - 1)).join("")}</ol>`
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">no orders yet.</p>`;
  return page(header(s, "dashboard") + msg + top(s, a) + `<div style="display: flex; flex-wrap: wrap; gap: 72px; padding-top: 48px; border-top: 1px solid #D9D3C9">
<section aria-label="account" style="flex: 1 1 620px; min-width: 0; margin-top: 0">${account(s, a)}</section>
<aside aria-label="your ai and trading by hand" style="flex: 0 1 360px; min-width: 0">
${head("02", "your ai")}
${prompt(s)}
${trading && !s.bot?.signer ? ticket(s) : ""}
${limits}
</aside>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 72px; margin-top: 104px">
<section aria-label="open positions" style="flex: 1 1 440px; min-width: 0; margin-top: 0">
${head("03", "open positions")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${positions}</div>
</section>
<section aria-label="recent orders" style="flex: 1 1 560px; min-width: 0; margin-top: 0">
${head("04", "recent orders")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${orders}</div>
</section>
</div>
<section aria-label="how your ai connects" style="margin-top: 104px">
${head("05", "how your ai connects")}
${connection(s)}
</section>`);
}
