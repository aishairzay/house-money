// The dashboard for the person's one bot: its rank, the account, the prompt line, trading by hand, positions and orders.
import type { State, Account, Position, Order, Session } from "../types";
import { page, header, rankChip, marks, kindTag, usd, signed, pct, price, cents, span, clock, BTN, BTN2, RANKS, FUNDED, fundedOf, RULES, MONO, GRAD, esc } from "../ui";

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

// Wins and losses at this rank, each with where it leads.
function counts(a: Account) {
  const up = a.rank >= RANKS.length - 1 ? (a.passed ? `${RANKS[RANKS.length - 1].name} is the top for now` : `the ${FUNDED[0].name} challenge`) : "up to " + RANKS[a.rank + 1].name;
  const down = a.rank <= 0 ? `${RANKS[0].name} is the floor` : "down to " + RANKS[a.rank - 1].name;
  const row = (label: string, n: number, kind: "wins" | "losses", lead: string, top: number) => `<div style="margin-top: ${top}px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px">
<span style="flex: 0 0 52px; font-size: 14px">${label}</span>
<span role="img" aria-label="${n} of ${RULES.wins} ${kind}">${marks(n, kind, 22)}</span>
<span style="${STAT}; letter-spacing: -0.03em">${n} of ${RULES.wins}</span>
<span style="${NOTE}">${lead}</span>
</div>`;
  return `<div style="flex: 0 1 420px; min-width: 0; padding-top: 18px; border-top: 1px solid #1E1B22">
<div style="font-size: 14px; font-weight: 500">win ${RULES.wins} before you lose ${RULES.losses}</div>
${row("wins", a.wins, "wins", up, 14)}${row("losses", a.losses, "losses", down, 12)}
<p style="margin: 12px 0 0; font-size: 14px; color: #67636B">a session is lost at ${RULES.stopPct}% down, or if ${RULES.days} days end without profit.</p>
</div>`;
}

// The bot's name and what it is playing for.
function top(s: State, a: Account | null) {
  let sub = "";
  if (a?.stage === "funded") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name}</span><span style="font-size: 15px; color: #67636B">${usd(a.startMicro)} of house money. every order is a real trade</span>`;
  else if (a?.stage === "challenge") sub = `<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 18px">${fundedChip(a.startMicro)}${fundedOf(a.startMicro).name} challenge</span>`;
  else if (a?.mode === "ranked") sub = `<span style="font-size: 18px">${rankChip(a.rank)}</span><span style="font-size: 15px; color: #67636B">${stack(a.rank)}, paper trading</span>`;
  else if (a) sub = `<span style="font-size: 15px; color: #67636B">for fun, paper trading, no ranks</span>`;
  const ranked = a && a.mode === "ranked" && a.stage !== "challenge" && a.stage !== "funded";
  return `<section aria-label="bot" style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 40px 72px; padding: 56px 0 72px">
<div style="flex: 1 1 520px; min-width: 0">
${s.x ? `<div style="${LABEL}">@${esc(s.x.handle)}</div>` : ""}
<h1 style="margin: 14px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em; overflow-wrap: anywhere">${esc(s.bot?.name || "")}</h1>
${sub ? `<div style="margin-top: 18px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px">${sub}</div>` : ""}
</div>
${a && ranked ? counts(a) : ""}
</section>`;
}

// One compact line for the newest finished session.
function latest(x: Session) {
  const target = x.kind === "challenge" || x.kind === "funded" ? RULES.challengeWinPct : RULES.winPct;
  const why = x.reason === "target" ? `reached +${target}%` : x.reason === "stop" ? `hit ${RULES.stopPct}% down` : x.reason === "left" ? "left ranked" : x.result === "won" ? `in profit when ${RULES.days} days ended` : `${RULES.days} days ended without profit`;
  const name = x.kind === "challenge" ? `${fundedOf(x.startMicro).name} challenge` : x.kind === "funded" ? fundedOf(x.startMicro).name : `session ${x.no}`;
  const move = x.rankAfter !== x.rank ? `<span>${x.rankAfter > x.rank ? "up to" : "down to"} ${RANKS[Math.max(0, Math.min(RANKS.length - 1, x.rankAfter))].name}</span>` : "";
  return `<div style="margin-top: 32px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; padding: 12px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9; font-family: ${MONO}; font-size: 12px">
<span style="color: #67636B">last</span><span>${name} <span style="color: ${x.result === "won" ? UP : DOWN}">${x.result}</span></span><span style="color: #67636B">${why}</span><span style="color: ${colour(x.pnlBps)}">${pct(x.pnlBps / 100)} ${signed(x.pnlMicro)}</span>${move}
</div>`;
}

function rankedBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const winLine = Math.round(start * (1 + RULES.winPct / 100)), stopLine = Math.round(start * (1 - RULES.stopPct / 100));
  const toWin = Math.max(0, winLine - eq), aboveStop = eq - stopLine;
  return `<div style="margin-top: 32px; ${LABEL}">ranked session ${a.sessionNo}</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}"><div style="${STAT}">${span(a.sessionEndsAt - s.now)}</div><div style="margin-top: 6px; ${NOTE}">left</div></div>
<div style="${CELL}"><div style="${STAT}">${usd(toWin)}</div><div style="margin-top: 6px; ${NOTE}">to go to <span style="color: ${UP}">+${RULES.winPct}%</span>, ${usd(winLine)}, wins it early</div></div>
<div style="${CELL}"><div style="${STAT}">${pctOf(aboveStop, start).toFixed(1)}% <span style="font-size: 15px; letter-spacing: 0; color: #67636B">${usd(aboveStop)}</span></div><div style="margin-top: 6px; ${NOTE}">above the <span style="color: ${DOWN}">${RULES.stopPct}% down</span> line, ${usd(stopLine)}</div></div>
</div>
<p style="margin: 20px 0 0; ${NOTE}">up ${RULES.winPct}% wins it early. ${RULES.stopPct}% down loses it. ${RULES.days} days at most.</p>`;
}

function challengeBlock(s: State, a: Account) {
  const start = a.startMicro, eq = a.equityMicro;
  const target = Math.round(start * (1 + RULES.challengeWinPct / 100)), stop = Math.round(start * (1 - RULES.stopPct / 100));
  const toTarget = Math.max(0, target - eq);
  return `<h3 style="margin: 32px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">make ${RULES.challengeWinPct}% before you lose ${RULES.stopPct}%.</h3>
<div style="margin-top: 12px; ${LABEL}">paper trading · started at ${usd(start)} · no time limit</div>
<div style="margin-top: 28px; ${LABEL}">account, paper</div>
<div style="margin-top: 4px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(eq)}</div>
<div style="font-family: ${MONO}; font-size: 13px; color: ${colour(eq - start)}">${pct(pctOf(eq - start, start))} · ${signed(eq - start)}</div>
</div>
<div style="margin-top: 28px; display: flex; flex-wrap: wrap; gap: 24px 32px">
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(toTarget)}</div><div style="margin-top: 6px; ${NOTE}">to the target <span style="color: ${UP}">+${RULES.challengeWinPct}% · ${usd(target)}</span>, ${pctOf(toTarget, start).toFixed(1)}% more</div></div>
<div style="${CELL}; border-top-color: #1E1B22"><div style="${STAT}">${usd(eq - stop)}</div><div style="margin-top: 6px; ${NOTE}">above the stop <span style="color: ${DOWN}">-${RULES.stopPct}% · ${usd(stop)}</span></div></div>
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

function account(s: State, a: Account | null) {
  if (!a) return `<p style="margin: 0; ${NOTE}">${s.bot?.signer ? "the account opens on the bot's first signed request." : "setting up the account."}</p>`;
  if (a.stage === "funded") return `${head("01", "account")}${fundedBlock(a)}`;
  const closing = a.wind ? `<p style="margin: 20px 0 0; font-size: 15px">the funded account hit ${RULES.stopPct}% down. it is being closed and its money goes back to the house.</p>` : "";
  const last = closing + (a.passed ? `<p style="margin: 20px 0 0; font-size: 15px">challenge passed. <a href="/app/funded" data-nav style="color: #1E1B22">start the funded account</a></p>` : "") + (s.sessions[0] ? latest(s.sessions[0]) : "");
  if (a.stage === "challenge") return `${head("01", "account")}${last}${challengeBlock(s, a)}`;
  const leaving = a.mode === "ranked" && a.sessionFills > 0;
  const modes = `<div role="group" aria-label="mode" style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 0 28px; border-bottom: 1px solid #D9D3C9">
<button type="button" data-act="mode" data-to="ranked" style="${tab(a.mode === "ranked")}">ranked</button>
<button type="button" data-act="mode" data-to="play" style="${tab(a.mode === "play")}">for fun</button>
${leaving ? `<span style="${NOTE}">leaving now counts this session as a loss.</span>` : ""}
${a.mode === "ranked" && a.rank > 0 ? `<button type="button" data-act="stepdown" style="margin-left: auto; min-height: 44px; padding: 0; border: 0; background: transparent; color: #67636B; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer">step down a rank</button>` : ""}
</div>`;
  let body: string;
  if (a.mode === "ranked") body = rankedBlock(s, a);
  else if (a.stopped) body = `<div style="margin-top: 32px; ${LABEL}">for fun · paper</div>
<div style="margin-top: 10px; ${BIG}">${usd(a.equityMicro)}</div>
<p style="margin: 18px 0 0; max-width: 460px; font-size: 17px">this account closed itself at ${RULES.stopPct}% down. switch mode to start again.</p>`;
  else body = `<div style="margin-top: 32px; ${LABEL}">for fun · paper</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 20px">
<div style="${BIG}">${usd(a.equityMicro)}</div>
<div style="font-size: 22px; letter-spacing: -0.01em; color: ${colour(a.equityMicro - a.startMicro)}">${pct(pctOf(a.equityMicro - a.startMicro, a.startMicro))}</div>
</div>
<p style="margin: 18px 0 0; max-width: 460px; font-size: 17px">paper, no ranks, nothing to pass. it never touches the bot's rank.</p>
<button type="button" data-act="mode" data-to="ranked" style="${BTN2}; margin-top: 24px">play ranked</button>`;
  return `${head("01", "account")}${modes}${a.mode === "ranked" ? last : ""}${body}`;
}

function prompt(s: State) {
  if (s.bot?.signer) return `<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1px solid #1E1B22">
<span style="flex: 1 1 200px; min-width: 0; font-family: ${MONO}; font-size: 12px; overflow-wrap: anywhere">${esc(s.pasteLine)}</span>
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; padding: 0 16px">copy</button>
</div>
<p style="margin: 8px 0 0; ${NOTE}">this bot holds its own key, ${esc(s.bot.signer.slice(0, 4))}...${esc(s.bot.signer.slice(-4))}. only the bot can trade it or switch its mode, so trading by hand is off here. <a href="/app/bots" data-nav style="color: #1E1B22">change this</a></p>`;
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

function ticket(s: State) {
  const k = s.ticket;
  const sel = (id: string, opts: string[]) => `<select id="${id}" style="${FIELD}">${opts.map((o) => `<option value="${o}">${o}</option>`).join("")}</select>`;
  let fields: string;
  if (k === "perp") fields = `<label style="${FIELDLABEL}">action${sel("o-action", ["long", "short", "close"])}</label>
<label style="${FIELDLABEL}">market, phoenix<input id="o-asset" type="text" autocomplete="off" placeholder="SOL" style="${FIELD}"></label>`;
  else if (k === "spot") fields = `<label style="${FIELDLABEL}">action${sel("o-action", ["buy", "sell"])}</label>
<label style="${FIELDLABEL}">coin, swapped on jupiter<input id="o-asset" type="text" autocomplete="off" placeholder="wif, or a coin address from markets" style="${FIELD}"></label>`;
  else fields = `<label style="${FIELDLABEL}">action${sel("o-action", ["buy", "sell"])}</label>
<label style="${FIELDLABEL}">side${sel("o-side", ["yes", "no"])}</label>
<label style="${FIELDLABEL}">market<input id="o-asset" type="text" autocomplete="off" placeholder="market id from the markets screen" style="${FIELD}"></label>
<a href="/app/markets" data-nav style="display: inline-flex; align-items: center; min-height: 44px; ${NOTE}">find one on the markets screen</a>`;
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
<label style="${FIELDLABEL}">size, usd<input id="o-usd" type="text" inputmode="decimal" autocomplete="off" placeholder="$500" style="${FIELD}; font: 400 15px ${MONO}"></label>
<button type="button" data-act="order" ${off ? "disabled" : ""} style="${BTN}; margin-top: 22px; width: 100%; justify-content: center${off ? "; opacity: 0.5; cursor: default" : ""}">place order</button>
<p style="margin: 12px 0 0; font-size: 12px; color: #67636B">no position over ${RULES.maxAtWorkX} times the account.</p>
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
  const limits = a ? `<p style="margin: 20px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">money at work ${usd(a.exposureMicro)} of ${usd(a.equityMicro * RULES.maxAtWorkX)} allowed</p>` : "";
  const positions = s.positions.length
    ? s.positions.map((p, i) => positionRow(p, i === s.positions.length - 1)).join("")
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">no open positions.</p>`;
  const orders = s.orders.length
    ? `<ol style="list-style: none; margin: 0; padding: 0">${s.orders.map((o, i) => orderRow(o, i === s.orders.length - 1)).join("")}</ol>`
    : `<p style="margin: 0; padding: 16px 0; ${NOTE}">no orders yet.</p>`;
  return page(header(s, "dashboard") + msg + top(s, a) + `<div style="display: flex; flex-wrap: wrap; gap: 72px; padding-top: 48px; border-top: 1px solid #D9D3C9">
<section aria-label="account" style="flex: 1 1 620px; min-width: 0">${account(s, a)}</section>
<aside aria-label="your ai and trading by hand" style="flex: 0 1 360px; min-width: 0">
${head("02", "your ai")}
${prompt(s)}
${trading && !s.bot?.signer ? ticket(s) : ""}
${limits}
</aside>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 72px; margin-top: 104px">
<section aria-label="open positions" style="flex: 1 1 440px; min-width: 0">
${head("03", "open positions")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${positions}</div>
</section>
<section aria-label="recent orders" style="flex: 1 1 560px; min-width: 0">
${head("04", "recent orders")}
<div style="margin-top: 16px; border-top: 1px solid #1E1B22">${orders}</div>
</section>
</div>`);
}
