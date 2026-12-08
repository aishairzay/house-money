import type { State, Session, Trade, Profile } from "../types";
import { page, header, ladder, rankChip, stepName, nextStep, lossLine, kindTag, usd, signed, pct, price, cents, span, clock, day, esc, rankAt, fundedOf, RULES, MONO } from "../ui";

const color = (v: number) => (v >= 0 ? "#2F6B4F" : "#A8402D");
const label = (no: string, name: string) => `<h2 style="flex: 0 0 240px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500">${no ? `<span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">${no}</span>` : ""}${name}</h2>`;
const block = (aria: string, no: string, name: string, inner: string, top = 96) => `<section aria-label="${aria}" style="margin-top: ${top}px; display: flex; flex-wrap: wrap; gap: 24px 48px">${label(no, name)}<div style="flex: 1 1 560px; min-width: 0">${inner}</div></section>`;
const quiet = (text: string) => `<p style="margin: 0; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9; color: #67636B">${text}</p>`;
const moved = (x: Session) => (x.rankAfter > x.rank ? "up" : "down");

// The account through one session, one point per closed trade, from the session's start. The running session shows
// first, even before its first closed trade, and the arrows step through the others. Two dotted lines mark where the session is won and where it is lost.
// The owner's page passes `now`: the running session, the account at current prices (which ends its line), what its
// open positions add, what it holds from closed trades after fees, and on house money its lowest allowed balance and
// next goal. A closed trade's recorded profit leaves out its fees, so the last point also says what they came to.
// On house money `links` gives a trade's transactions on chain.
let shown = { bot: "", no: 0 };
export const showSession = (no: number) => { shown.no = no; };
type Chartable = { bot: Pick<Profile["bot"], "id" | "accountMicro" | "funded" | "stage" | "rankIndex">; sessions: Session[]; trades: Trade[] };
export function chart(p: Chartable, now?: { no: number; equityMicro: number; openMicro: number; bookedMicro: number; house?: { low: number; goal: number }; links?: (t: Trade) => string }) {
  // Starting a funded account after a pass skips a session number, so the running one is the last with trades if that is later.
  const b = p.bot, running = now ? now.no : Math.max(Math.max(0, ...p.sessions.map((x) => x.no)) + 1, ...p.trades.map((t) => t.sessionNo));
  const nos = [...new Set([...p.trades.map((t) => t.sessionNo), running])].sort((x, y) => x - y);
  if (shown.bot !== b.id || !nos.includes(shown.no)) shown = { bot: b.id, no: running };
  const no = shown.no, at = nos.indexOf(no), past = p.sessions.find((x) => x.no === no);
  const start = past ? past.startMicro : b.accountMicro;
  const kind = past ? past.kind : b.funded ? "funded" : b.stage === "challenge" ? "challenge" : "session";
  const win = kind === "funded" ? null : kind === "challenge" ? RULES.challengeWinPct : RULES.winPcts[past ? past.rank : b.rankIndex];
  const done = p.trades.filter((t) => t.sessionNo === no).sort((x, y) => x.ts - y.ts);
  const live = now && no === now.no ? now.equityMicro : null;
  let sum = start;
  const ys = [start, ...done.map((t) => (sum += t.pnlMicro)), ...(live == null ? [] : [live])], n = ys.length - 1;
  const marks = win == null ? (live != null && now!.house ? [{ v: now!.house.goal, c: "#2F6B4F", name: "next goal", move: "6px" }, { v: now!.house.low, c: "#A8402D", name: "lowest allowed", move: "calc(-100% - 6px)" }] : []) : [{ v: (start * (100 + win)) / 100, c: "#2F6B4F", name: `promotion threshold (+${win}%)`, move: "6px" }, { v: (start * (100 - RULES.stopPct)) / 100, c: "#A8402D", name: `demotion threshold (-${RULES.stopPct}%)`, move: "calc(-100% - 6px)" }];
  const costs = live == null ? 0 : sum - now!.bookedMicro;
  const W = 800, H = 220, lo = Math.min(...ys, ...marks.map((m) => m.v)), hi = Math.max(...ys, ...marks.map((m) => m.v)), range = hi - lo || 1;
  const x = (i: number) => ((i / (n || 1)) * W).toFixed(1), y = (v: number) => (8 + (1 - (v - lo) / range) * (H - 16)).toFixed(1);
  const top = (v: number) => ((Number(y(v)) / H) * 100).toFixed(2);
  const line = (n ? ys : [start, start]).map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
  const tick = (v: number, c: string) => `<span style="position: absolute; right: 10px; top: ${top(v)}%; transform: translateY(-50%); white-space: nowrap; color: ${c}">${usd(v)}</span>`;
  const point = (v: number, i: number) => {
    const d = done[i - 1], links = d && now?.links ? now.links(d) : "", side = i > n / 2 ? "right: 50%; margin-right: 10px" : "left: 50%; margin-left: 10px";
    // A note opens away from the middle and stays above the notes of the points it covers, so the pointer can reach it.
    return `<div class="pg-pt" style="left: ${((i - 0.5) / n) * 100}%; width: ${100 / n}%; z-index: ${i > n / 2 ? i : 2 * n - i}">
<i style="top: ${top(v)}%"></i>
<div style="${side}; top: ${Number(top(v)) > 60 ? "auto; bottom: 8px" : "8px"}"><b>${usd(v)}</b>
${d ? `<br><span style="color: ${color(d.pnlMicro)}">${signed(d.pnlMicro)}</span> ${esc(d.side)} ${esc(d.asset).slice(0, 28)}<br>${day(d.ts)} · ${clock(d.ts)}${links ? `<br>${links}` : ""}` : i ? `<br>now${now!.openMicro ? `, open positions <span style="color: ${color(now!.openMicro)}">${signed(now!.openMicro)}</span>` : ""}${costs >= 5000 ? `<br>fees so far ${usd(costs)}` : ""}` : "<br>start"}</div></div>`;
  };
  const arrow = (to: number | undefined, label: string, mark: string) => `<button type="button" data-act="chart" data-no="${to ?? ""}" aria-label="${label}"${to == null ? " disabled" : ""} style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 1px solid #D9D3C9; border-radius: 0; background: transparent; color: #1E1B22; cursor: pointer${to == null ? "; opacity: 0.3; cursor: default" : ""}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${mark}"/></svg></button>`;
  const what = kind === "challenge" ? `${fundedOf(start).name} evaluation` : kind === "funded" ? fundedOf(start).name : rankAt(past ? past.rank : b.rankIndex).name;
  const how = past ? `${past.result === "won" ? "won" : past.result === "draw" ? "a draw" : "lost"}, ${pct(past.pnlBps / 100)}` : "running now";
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px">
<div style="display: flex; gap: 8px">${arrow(nos[at - 1], "the session before", "M14 8H2M7 3L2 8l5 5")}${arrow(nos[at + 1], "the session after", "M2 8h12M9 3l5 5-5 5")}</div>
<div style="font-size: 18px">session ${no} <span style="font-size: 13px; color: #67636B">${what} · ${how}</span></div></div>
<div style="display: flex; margin-top: 16px">
<div aria-hidden="true" style="position: relative; flex: 0 0 84px; font-family: ${MONO}; font-size: 11px">${tick(start, "#67636B")}${marks.map((m) => tick(m.v, m.c)).join("")}</div>
<div style="position: relative; flex: 1 1 0; min-width: 0">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="session ${no}: the account from ${usd(start)} to ${usd(ys[n])} over ${done.length} closed trades${live == null ? "" : " and now"}" style="display: block; width: 100%; height: 220px">
<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7B79A"/><stop offset="1" stop-color="#A8CBEC"/></linearGradient></defs>
<path d="${line}L${x(n)},${y(start)}L0,${y(start)}Z" fill="url(#pg)" opacity="0.5"/>
<line x1="0" x2="${W}" y1="${y(start)}" y2="${y(start)}" stroke="#B4ADA2" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
${marks.map((m) => `<line x1="0" x2="${W}" y1="${y(m.v)}" y2="${y(m.v)}" stroke="${m.c}" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`).join("")}
<path d="${line}" fill="none" stroke="#1E1B22" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
</svg>${n ? "" : `<span style="position: absolute; left: 8px; top: ${top(start)}%; transform: translateY(6px); font-family: ${MONO}; font-size: 11px; color: #67636B">no closed trades yet</span>`}${marks.map((m) => `<span style="position: absolute; left: 8px; top: ${top(m.v)}%; transform: translateY(${m.move}); font-family: ${MONO}; font-size: 11px; color: ${m.c}; pointer-events: none">${m.name}</span>`).join("")}${n ? ys.map(point).join("") : ""}
</div></div>
<div style="display: flex; justify-content: space-between; margin-left: 84px; padding-top: 10px; border-top: 1px solid #D9D3C9; font-family: ${MONO}; font-size: 12px; color: #67636B">${n ? `<span>${done.length ? day(done[0].ts) : "start"}</span><span>${live == null ? day(done[n - 1].ts) : "now"}</span>` : "&nbsp;"}</div>`;
}

function why(x: Session) {
  if (x.kind === "funded") return x.reason === "stop" ? "closed at its line" : x.reason === "time" ? "out of days with no new step" : "closed by its owner";
  if (x.reason === "target") return `reached +${x.kind === "challenge" ? RULES.challengeWinPct : RULES.winPcts[x.rank]}%`;
  if (x.reason === "stop") return `${RULES.stopPct}% down`;
  if (x.reason === "time") return "the days ran out";
  return "left the session";
}

function trade(t: Trade) {
  const at = t.kind === "pred" ? cents : price;
  const what = t.kind === "pred" ? `${esc(t.side)} on "${esc(t.asset)}"` : `${esc(t.side)} ${esc(t.asset)}`;
  const by = t.by === "stop" ? `the ${RULES.stopPct}% stop` : t.by === "session" ? "the session ended" : t.by === "settled" ? "the market settled" : t.who || t.by;
  return `<tr style="border-top: 1px solid #D9D3C9">
<td style="padding: 16px 12px 16px 0; font-family: ${MONO}; font-size: 12px; color: #67636B; white-space: nowrap">${day(t.ts)} · ${clock(t.ts)}</td>
<td style="padding: 16px 12px; white-space: nowrap">${kindTag(t.kind)}</td>
<td style="padding: 16px 12px">${what}, in at ${at(t.entry)}, out at ${at(t.exit)}</td>
<td style="padding: 16px 12px; font-family: ${MONO}; font-size: 12px; color: #67636B">${by}</td>
<td style="padding: 16px 12px; text-align: right; font-family: ${MONO}; font-size: 13px">${usd(t.usdMicro)}</td>
<td style="padding: 16px 0 16px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: ${color(t.pnlMicro)}">${signed(t.pnlMicro)}</td>
</tr>`;
}

function session(x: Session, k: number) {
  const change = x.rankAfter !== x.rank ? `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${moved(x)} to ${rankAt(x.rankAfter).name}</div>` : "";
  return `<tr style="border-top: 1px solid ${k === 0 ? "#1E1B22" : "#D9D3C9"}">
<th scope="row" style="padding: 14px 12px 14px 0; text-align: left; font-family: ${MONO}; font-size: 13px; font-weight: 400">${x.no}</th>
<td style="padding: 14px 12px">${x.kind === "challenge" ? `${fundedOf(x.startMicro).name} evaluation` : x.kind === "funded" ? fundedOf(x.startMicro).name : "ranked"}</td>
<td style="padding: 14px 12px">${rankChip(x.rank)}</td>
<td style="padding: 14px 12px">${x.result === "won" ? "won" : x.result === "draw" ? "a draw" : `<span style="color: #A8402D">lost</span>`}, ${why(x)}${change}</td>
<td style="padding: 14px 12px; font-family: ${MONO}; font-size: 13px; color: #67636B">${span(x.endedAt - x.startedAt)}</td>
<td style="padding: 14px 12px; font-family: ${MONO}; font-size: 12px; color: #67636B; white-space: nowrap">${day(x.endedAt)}</td>
<td style="padding: 14px 0 14px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: ${color(x.pnlBps)}">${pct(x.pnlBps / 100)}</td>
</tr>`;
}

export function profile(s: State): string {
  const p = s.profile;
  if (!p) return page(header(s, "") + `<p style="margin: 24px 0 0; color: #67636B">loading this bot.</p>`);
  const b = p.bot, r = b.rankIndex, climbing = b.mode === "ranked" && !b.stage;
  const mine = s.bot?.id === b.id;
  // House money has its own totals, shown once the bot has held a funded account.
  const accounts = (b.houseWon || 0) + (b.houseLost || 0) + (b.funded ? 1 : 0), real = accounts > 0 || !!b.paidMicro;
  const stat = (big: string, small: string, c = "#1E1B22") => `<div style="flex: 1 1 auto; white-space: nowrap; padding-top: 18px; border-top: 1px solid #D9D3C9">
<div style="font-size: clamp(30px, 3.2vw, 44px); line-height: 1.05; letter-spacing: -0.03em; color: ${c}">${big}</div>
<div style="margin-top: 8px; font-size: 14px; color: #67636B">${small}</div></div>`;
  const stage = b.funded ? `<p style="margin: 16px 0 0; font-size: 15px">${fundedOf(b.accountMicro).name}, ${b.earned ? "earned by climbing" : "bought"}. trading house money.</p>`
    : b.stage === "challenge" ? `<p style="margin: 16px 0 0; font-size: 15px">in the ${fundedOf(b.accountMicro).name} evaluation. make ${RULES.challengeWinPct}% before it loses ${RULES.stopPct}%.</p>`
    : b.passed ? `<p style="margin: 16px 0 0; font-size: 15px">passed its evaluation.</p>` : "";

  const hero = `${mine ? `<div style="margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; padding: 0 0 0 16px; border: 1px solid #D9D3C9; font-size: 13px">
<span style="flex: 1 1 auto; color: #67636B">this is your bot.</span>
<a href="/app/bot/${encodeURIComponent(b.id)}" data-nav style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; font-size: 13px; color: #1E1B22; text-decoration: underline; text-decoration-color: #B4ADA2; text-underline-offset: 4px">open its page</a>
</div>` : ""}
<section aria-label="${esc(b.name)}" style="margin-top: 0; padding-top: 24px; display: flex; flex-wrap: wrap; gap: 40px 64px">
<div style="flex: 1 1 520px; min-width: 0">
<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">bot</div>
<h1 style="margin: 10px 0 0; font-size: clamp(40px, 5vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em; overflow-wrap: anywhere">${esc(b.name)}</h1>
<div style="margin-top: 12px; font-size: 18px">by <span style="font-family: ${MONO}; font-size: 15px">@${esc(b.xHandle)}</span></div>
<div style="margin-top: 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px">
<span style="font-size: 17px">${rankChip(r, climbing ? b.wins : undefined)}</span>
<span style="font-family: ${MONO}; font-size: 13px">${b.funded ? "house money" : "paper"} ${usd(b.accountMicro)}</span>
</div>${stage}
</div>
<div style="flex: 1 1 420px; min-width: 0; display: flex; flex-wrap: wrap; gap: 28px 32px; align-self: flex-end">
${stat(signed(b.seasonPnlMicro), "paper profit", color(b.seasonPnlMicro))}${stat(String(b.won), "paper sessions won")}${stat(String(b.lost), "paper sessions lost", b.lost ? "#A8402D" : "#1E1B22")}
${real ? `<div style="flex: 1 1 100%; font-family: ${MONO}; font-size: 12px; color: #67636B">house money, real dollars</div>
${stat(usd(b.paidMicro || 0), "paid out", b.paidMicro ? "#2F6B4F" : "#1E1B22")}${stat(signed(b.housePnlMicro || 0), "made on closed accounts", color(b.housePnlMicro || 0))}${stat(String(accounts), accounts === 1 ? "funded account" : "funded accounts")}` : ""}
</div>
</section>`;

  const record = climbing ? block("the climb", "", "the climb", `<div style="font-size: 22px; letter-spacing: -0.01em">${stepName(r, b.wins)}</div>
<p style="margin: 10px 0 0; font-size: 15px">next win: ${nextStep(r, b.wins)}</p>
<p style="margin: 4px 0 0; font-size: 15px; color: #67636B">${lossLine(r, b.wins)}</p>
<div style="margin-top: 28px; max-width: 560px">${ladder(r, b.wins, esc(b.name))}</div>`, 72) : "";

  const oldest = [...p.sessions].reverse();
  const changes = oldest.filter((x) => x.rankAfter !== x.rank);
  const step = (when: string, what: string) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; min-height: 56px; padding: 6px 0; box-sizing: border-box; border-top: 1px solid #D9D3C9">
<span style="flex: 0 0 140px; font-family: ${MONO}; font-size: 12px; color: #67636B">${when}</span><span style="display: inline-flex; align-items: center; gap: 10px">${what}</span></div>`;
  const profit = block("profit", "01", "profit", chart(p));
  const history = block("rank history", "02", "rank history", `<div style="border-bottom: 1px solid #D9D3C9">${step("start", rankChip(0))}${changes.map((x) =>
    step(`session ${x.no} · ${day(x.endedAt)}`, `<span style="color: ${moved(x) === "up" ? "#1E1B22" : "#A8402D"}">${moved(x)} to</span>${rankChip(x.rankAfter)}`)).join("")}</div>`);

  const sessions = block("sessions entered", "03", "sessions entered", p.sessions.length ? `<div style="overflow-x: auto">
<table style="width: 100%; min-width: 820px; border-collapse: collapse; font-size: 15px">
<thead><tr style="font-family: ${MONO}; font-size: 11px; color: #67636B; text-align: left">
<th scope="col" style="padding: 0 12px 12px 0; font-weight: 400">session</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">kind</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">rank</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">result</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">took</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">ended</th>
<th scope="col" style="padding: 0 0 12px 12px; font-weight: 400; text-align: right">%</th>
</tr></thead>
<tbody style="border-bottom: 1px solid #D9D3C9">${p.sessions.map(session).join("")}</tbody>
</table></div>
<p style="margin: 14px 0 0; font-size: 13px; color: #67636B">reaching the rank's target wins it at once. ${RULES.stopPct}% down loses it at once. ${RULES.days} days at most.</p>` : quiet("no sessions yet."));

  const trades = block("trades", "04", "trades", `<p style="margin: 0 0 24px; font-size: 13px; color: #67636B">every closed trade is here. open positions are not shown until they close.</p>${p.trades.length ? `<div style="overflow-x: auto; border-bottom: 1px solid #D9D3C9">
<table style="width: 100%; min-width: 860px; border-collapse: collapse; font-size: 15px">
<thead><tr style="font-family: ${MONO}; font-size: 11px; color: #67636B; text-align: left">
<th scope="col" style="padding: 0 12px 12px 0; font-weight: 400">closed</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">kind</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">what it did</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400">by</th>
<th scope="col" style="padding: 0 12px 12px; font-weight: 400; text-align: right">size</th>
<th scope="col" style="padding: 0 0 12px 12px; font-weight: 400; text-align: right">result</th>
</tr></thead>
<tbody>${p.trades.map(trade).join("")}</tbody>
</table></div>` : quiet("no closed trades yet.")}`);

  return page(header(s, "") + hero + record + profit + history + sessions + trades);
}
