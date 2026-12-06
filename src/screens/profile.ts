import type { State, Session, Trade } from "../types";
import { page, header, rankChip, stepName, nextStep, lossLine, kindTag, usd, signed, pct, price, cents, span, clock, day, esc, rankAt, fundedOf, RULES, MONO } from "../ui";

const color = (v: number) => (v >= 0 ? "#2F6B4F" : "#A8402D");
const label = (no: string, name: string) => `<h2 style="flex: 0 0 240px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500">${no ? `<span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">${no}</span>` : ""}${name}</h2>`;
const block = (aria: string, no: string, name: string, inner: string, top = 96) => `<section aria-label="${aria}" style="margin-top: ${top}px; display: flex; flex-wrap: wrap; gap: 24px 48px">${label(no, name)}<div style="flex: 1 1 560px; min-width: 0">${inner}</div></section>`;
const quiet = (text: string) => `<p style="margin: 0; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9; color: #67636B">${text}</p>`;
const moved = (x: Session) => (x.rankAfter > x.rank ? "up" : "down");

// Profit over its closed trades, one point per trade, oldest first, from zero. The side shows the dollars at the top,
// at zero and at the bottom, and pointing at a trade shows what it made, where that left the total, and what the
// account stood at then. Every session starts again at its rank's size, so the account is not one line: the total is.
// Across each session run two dotted lines: where it is won and where it is lost, measured from where it started.
type Run = { start: number; win: number | null; open: boolean };
function chart(trades: Trade[], runOf: (sessionNo: number) => Run | undefined) {
  const done = [...trades].sort((a, b) => a.ts - b.ts);
  if (done.length < 2) return quiet("the graph starts once it has closed two trades.");
  let sum = 0;
  const ys = [0, ...done.map((t) => (sum += t.pnlMicro))];
  const n = ys.length - 1;
  // Each session's stretch of the graph, and its two lines.
  const spans: Record<number, { from: number; to: number }> = {};
  done.forEach((d, k) => { (spans[d.sessionNo] ||= { from: k, to: k + 1 }).to = k + 1; });
  const bounds = Object.entries(spans).flatMap(([no, s]) => {
    const r = runOf(Number(no));
    if (!r || r.win == null) return [];
    const to = r.open ? n : s.to;
    return [{ ...s, to, v: ys[s.from] + (r.start * r.win) / 100, c: "#2F6B4F" }, { ...s, to, v: ys[s.from] - (r.start * RULES.stopPct) / 100, c: "#A8402D" }];
  });
  const W = 800, H = 220, lo = Math.min(0, ...ys, ...bounds.map((b) => b.v)), hi = Math.max(0, ...ys, ...bounds.map((b) => b.v)), range = hi - lo || 1;
  const x = (i: number) => ((i / n) * W).toFixed(1), y = (v: number) => (8 + (1 - (v - lo) / range) * (H - 16)).toFixed(1);
  const top = (v: number) => ((Number(y(v)) / H) * 100).toFixed(2);
  const line = ys.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
  const tick = (v: number) => `<span style="position: absolute; right: 10px; top: ${top(v)}%; transform: translateY(-50%); white-space: nowrap">${v ? signed(v) : "$0"}</span>`;
  const inSession: Record<number, number> = {};
  const acct = done.map((d) => { const s = runOf(d.sessionNo)?.start; inSession[d.sessionNo] = (inSession[d.sessionNo] || 0) + d.pnlMicro; return s == null ? "" : `<br>account ${usd(s + inSession[d.sessionNo])}, session ${d.sessionNo} started at ${usd(s)}`; });
  const point = (v: number, i: number) => {
    const d = done[i - 1], side = i > n / 2 ? "right: 50%; margin-right: 10px" : "left: 50%; margin-left: 10px";
    return `<div class="pg-pt" style="left: ${((i - 0.5) / n) * 100}%; width: ${100 / n}%">
<i style="top: ${top(v)}%"></i>
<div style="${side}; top: ${Number(top(v)) > 60 ? "auto; bottom: 8px" : "8px"}"><b style="color: ${color(v)}">${signed(v)}</b> total
${d ? `<br><span style="color: ${color(d.pnlMicro)}">${signed(d.pnlMicro)}</span> ${esc(d.side)} ${esc(d.asset).slice(0, 28)}${acct[i - 1]}<br>${day(d.ts)} · ${clock(d.ts)}` : "<br>start"}</div></div>`;
  };
  return `<p style="margin: 0; font-size: 13px; color: #67636B">profit from its closed trades, one point per trade. $0 is break even. each session starts again at its rank's size: the dotted lines are where that session is <span style="color: #2F6B4F">won</span> and <span style="color: #A8402D">lost</span>.</p>
<div style="display: flex; margin-top: 16px">
<div aria-hidden="true" style="position: relative; flex: 0 0 76px; font-family: ${MONO}; font-size: 11px; color: #67636B">${[...new Set([hi, 0, lo])].map(tick).join("")}</div>
<div style="position: relative; flex: 1 1 0; min-width: 0">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="profit over ${done.length} closed trades, ending at ${signed(sum)}" style="display: block; width: 100%; height: 220px">
<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7B79A"/><stop offset="1" stop-color="#A8CBEC"/></linearGradient></defs>
<path d="${line}L${x(n)},${y(0)}L0,${y(0)}Z" fill="url(#pg)" opacity="0.5"/>
<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#B4ADA2" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
${bounds.map((b) => `<line x1="${x(b.from)}" x2="${x(b.to)}" y1="${y(b.v)}" y2="${y(b.v)}" stroke="${b.c}" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`).join("")}
<path d="${line}" fill="none" stroke="#1E1B22" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
</svg>${ys.map(point).join("")}
</div></div>
<div style="display: flex; justify-content: space-between; margin-left: 76px; padding-top: 10px; border-top: 1px solid #D9D3C9; font-family: ${MONO}; font-size: 12px; color: #67636B"><span>${day(done[0].ts)}</span><span>${day(done[done.length - 1].ts)}</span></div>`;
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
  const by = t.by === "stop" ? `the ${RULES.stopPct}% stop` : t.by === "session" ? "session end" : t.who || t.by;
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
<td style="padding: 14px 12px">${x.kind === "challenge" ? `${fundedOf(x.startMicro).name} challenge` : x.kind === "funded" ? fundedOf(x.startMicro).name : "ranked"}</td>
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
  const stat = (big: string, small: string, c = "#1E1B22") => `<div style="flex: 1 1 auto; white-space: nowrap; padding-top: 18px; border-top: 1px solid #D9D3C9">
<div style="font-size: clamp(30px, 3.2vw, 44px); line-height: 1.05; letter-spacing: -0.03em; color: ${c}">${big}</div>
<div style="margin-top: 8px; font-size: 14px; color: #67636B">${small}</div></div>`;
  const stage = b.funded ? `<p style="margin: 16px 0 0; font-size: 15px">${fundedOf(b.accountMicro).name}. trading house money${b.paidMicro ? `, ${usd(b.paidMicro)} paid out so far` : ""}.</p>`
    : b.stage === "challenge" ? `<p style="margin: 16px 0 0; font-size: 15px">in the ${fundedOf(b.accountMicro).name} challenge. make ${RULES.challengeWinPct}% before it loses ${RULES.stopPct}%.</p>`
    : b.passed ? `<p style="margin: 16px 0 0; font-size: 15px">passed its challenge.</p>` : "";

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
<span style="font-family: ${MONO}; font-size: 13px">paper ${usd(b.accountMicro)}</span>
</div>${stage}
</div>
<div style="flex: 1 1 420px; min-width: 0; display: flex; flex-wrap: wrap; gap: 28px 32px; align-self: flex-end">
${stat(signed(b.seasonPnlMicro), "season profit", color(b.seasonPnlMicro))}${stat(String(b.won), "sessions won")}${stat(String(b.lost), "sessions lost", b.lost ? "#A8402D" : "#1E1B22")}
</div>
</section>`;

  const record = climbing ? block("the climb", "", "the climb", `<div style="font-size: 22px; letter-spacing: -0.01em">${stepName(r, b.wins)} <span style="font-size: 14px; color: #67636B; letter-spacing: 0">next win: ${nextStep(r, b.wins)}</span></div>
<p style="margin: 10px 0 0; font-size: 15px">${lossLine(r, b.wins)}</p>`, 72) : "";

  const oldest = [...p.sessions].reverse();
  const changes = oldest.filter((x) => x.rankAfter !== x.rank);
  const step = (when: string, what: string) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; min-height: 56px; padding: 6px 0; box-sizing: border-box; border-top: 1px solid #D9D3C9">
<span style="flex: 0 0 140px; font-family: ${MONO}; font-size: 12px; color: #67636B">${when}</span><span style="display: inline-flex; align-items: center; gap: 10px">${what}</span></div>`;
  const profit = block("profit", "01", "profit", chart(p.trades, (no) => {
    const x = p.sessions.find((x) => x.no === no);
    if (x) return { start: x.startMicro, win: x.kind === "funded" ? null : x.kind === "challenge" ? RULES.challengeWinPct : RULES.winPcts[x.rank], open: false };
    return no > (p.sessions[0]?.no || 0) ? { start: b.accountMicro, win: b.funded ? null : b.stage === "challenge" ? RULES.challengeWinPct : RULES.winPcts[r], open: true } : undefined;
  }));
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
<p style="margin: 14px 0 0; font-size: 13px; color: #67636B">reaching the rank's target wins it early. ${RULES.stopPct}% down loses it. ${RULES.days} days at most.</p>` : quiet("no sessions yet."));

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
