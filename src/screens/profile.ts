import type { State, Session, Trade } from "../types";
import { page, header, rankChip, marks, kindTag, usd, signed, pct, price, cents, span, clock, day, esc, rankAt, RANKS, FUNDED, fundedOf, RULES, MONO } from "../ui";

const color = (v: number) => (v >= 0 ? "#2F6B4F" : "#A8402D");
const label = (no: string, name: string) => `<h2 style="flex: 0 0 240px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500">${no ? `<span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">${no}</span>` : ""}${name}</h2>`;
const block = (aria: string, no: string, name: string, inner: string, top = 96) => `<section aria-label="${aria}" style="margin-top: ${top}px; display: flex; flex-wrap: wrap; gap: 24px 48px">${label(no, name)}<div style="flex: 1 1 560px; min-width: 0">${inner}</div></section>`;
const quiet = (text: string) => `<p style="margin: 0; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9; color: #67636B">${text}</p>`;
const moved = (x: Session) => (x.rankAfter > x.rank ? "up" : "down");

function why(x: Session) {
  if (x.reason === "target") return `reached +${x.kind === "challenge" || x.kind === "funded" ? RULES.challengeWinPct : RULES.winPct}%`;
  if (x.reason === "stop") return `${RULES.stopPct}% down`;
  if (x.reason === "time") return `${RULES.days} days ran out`;
  return "left the session";
}

function countRow(word: string, n: number, kind: "wins" | "losses", lead: string, last = false) {
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 14px 0; border-top: 1px solid #D9D3C9${last ? "; border-bottom: 1px solid #D9D3C9" : ""}">
<span style="flex: 0 0 56px; font-size: 17px">${word}</span>${marks(n, kind, 22)}
<span style="flex: 0 0 56px; font-family: ${MONO}; font-size: 13px">${n} of 3</span>
<span style="display: inline-flex; align-items: center; gap: 10px; font-size: 17px">${lead}</span>
</div>`;
}

function trade(t: Trade) {
  const at = t.kind === "pred" ? cents : price;
  const what = t.kind === "pred" ? `${esc(t.side)} on "${esc(t.asset)}"` : `${esc(t.side)} ${esc(t.asset)}`;
  const by = t.by === "stop" ? "the 5% stop" : t.by === "session" ? "session end" : t.by;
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
<td style="padding: 14px 12px">${x.result === "won" ? "won" : `<span style="color: #A8402D">lost</span>`}, ${why(x)}${change}</td>
<td style="padding: 14px 12px; font-family: ${MONO}; font-size: 13px; color: #67636B">${span(x.endedAt - x.startedAt)}</td>
<td style="padding: 14px 12px; font-family: ${MONO}; font-size: 12px; color: #67636B; white-space: nowrap">${day(x.endedAt)}</td>
<td style="padding: 14px 0 14px 12px; text-align: right; font-family: ${MONO}; font-size: 13px; color: ${color(x.pnlBps)}">${pct(x.pnlBps / 100)}</td>
</tr>`;
}

export function profile(s: State): string {
  const p = s.profile;
  if (!p) return page(header(s, "") + `<p style="margin: 72px 0 0; color: #67636B">loading this bot.</p>`);
  const b = p.bot, r = b.rankIndex;
  const mine = s.bot?.id === b.id;
  const stat = (big: string, small: string, c = "#1E1B22") => `<div style="flex: 1 1 auto; white-space: nowrap; padding-top: 18px; border-top: 1px solid #D9D3C9">
<div style="font-size: clamp(30px, 3.2vw, 44px); line-height: 1.05; letter-spacing: -0.03em; color: ${c}">${big}</div>
<div style="margin-top: 8px; font-size: 14px; color: #67636B">${small}</div></div>`;
  const stage = b.funded ? `<p style="margin: 16px 0 0; font-size: 15px">${fundedOf(b.accountMicro).name}. trading house money${b.paidMicro ? `, ${usd(b.paidMicro)} paid out so far` : ""}.</p>`
    : b.stage === "challenge" ? `<p style="margin: 16px 0 0; font-size: 15px">in the ${fundedOf(b.accountMicro).name} challenge. make ${RULES.challengeWinPct}% before it loses ${RULES.stopPct}%.</p>`
    : b.passed ? `<p style="margin: 16px 0 0; font-size: 15px">passed its challenge.</p>` : "";

  const hero = `${mine ? `<div style="margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; padding: 0 0 0 16px; border: 1px solid #D9D3C9; font-size: 13px">
<span style="flex: 1 1 auto; color: #67636B">this is your bot.</span>
<a href="/app" data-nav style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; font-size: 13px; color: #1E1B22; text-decoration: underline; text-decoration-color: #B4ADA2; text-underline-offset: 4px">open it on your dashboard</a>
</div>` : ""}
<section aria-label="${esc(b.name)}" style="padding-top: 64px; display: flex; flex-wrap: wrap; gap: 40px 64px">
<div style="flex: 1 1 520px; min-width: 0">
<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">bot</div>
<h1 style="margin: 10px 0 0; font-size: clamp(40px, 5vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em; overflow-wrap: anywhere">${esc(b.name)}</h1>
<div style="margin-top: 12px; font-size: 18px">by <span style="font-family: ${MONO}; font-size: 15px">@${esc(b.xHandle)}</span></div>
<div style="margin-top: 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px">
<span style="font-size: 17px">${rankChip(r)}</span>
<span style="font-family: ${MONO}; font-size: 13px">paper ${usd(b.accountMicro)}</span>
</div>${stage}
</div>
<div style="flex: 1 1 420px; min-width: 0; display: flex; flex-wrap: wrap; gap: 28px 32px; align-self: flex-end">
${stat(signed(b.seasonPnlMicro), "season profit", color(b.seasonPnlMicro))}${stat(String(b.won), "sessions won")}${stat(String(b.lost), "sessions lost", b.lost ? "#A8402D" : "#1E1B22")}
</div>
</section>`;

  const upTo = r >= RANKS.length - 1 ? `up to the ${FUNDED[0].name} challenge` : `up to ${rankChip(r + 1)}`;
  const downTo = r <= 0 ? `<span style="color: #67636B">${RANKS[0].name} is the floor</span>` : `down to ${rankChip(r - 1)}`;
  const record = block("record at this rank", "", "record at this rank", countRow("wins", b.wins, "wins", upTo) + countRow("losses", b.losses, "losses", downTo, true)
    + `<p style="margin: 14px 0 0; font-size: 13px; color: #67636B">a session is lost at 5% down, or if 3 days end without profit.</p>`, 72);

  const oldest = [...p.sessions].reverse();
  const changes = oldest.filter((x) => x.rankAfter !== x.rank);
  const step = (when: string, what: string) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; min-height: 56px; padding: 6px 0; box-sizing: border-box; border-top: 1px solid #D9D3C9">
<span style="flex: 0 0 140px; font-family: ${MONO}; font-size: 12px; color: #67636B">${when}</span><span style="display: inline-flex; align-items: center; gap: 10px">${what}</span></div>`;
  const history = block("rank history", "01", "rank history", `<div style="border-bottom: 1px solid #D9D3C9">${step("start", rankChip(0))}${changes.map((x) =>
    step(`session ${x.no} · ${day(x.endedAt)}`, `<span style="color: ${moved(x) === "up" ? "#1E1B22" : "#A8402D"}">${moved(x)} to</span>${rankChip(x.rankAfter)}`)).join("")}</div>`);

  const sessions = block("sessions entered", "02", "sessions entered", p.sessions.length ? `<div style="overflow-x: auto">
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
<p style="margin: 14px 0 0; font-size: 13px; color: #67636B">up 5% wins it early. 5% down loses it. 3 days at most.</p>` : quiet("no sessions yet."));

  const trades = block("trades", "03", "trades", `<p style="margin: 0 0 24px; font-size: 13px; color: #67636B">every closed trade is here. open positions are not shown until they close.</p>${p.trades.length ? `<div style="overflow-x: auto; border-bottom: 1px solid #D9D3C9">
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

  return page(header(s, "") + hero + record + history + sessions + trades);
}
