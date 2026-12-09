import type { State, Session, Trade, Profile } from "../types";
import { page, header, ladder, rankChip, stepName, nextStep, lossLine, kindTag, usd, signed, pct, price, cents, span, clock, day, esc, rankAt, fundedOf, RULES, MONO } from "../ui";

const color = (v: number) => (v >= 0 ? "#2F6B4F" : "#A8402D");
const label = (no: string, name: string) => `<h2 style="flex: 0 0 240px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500">${no ? `<span style="font-family: ${MONO}; font-size: 12px; font-weight: 400; color: #67636B; margin-right: 12px">${no}</span>` : ""}${name}</h2>`;
const block = (aria: string, no: string, name: string, inner: string, top = 96) => `<section aria-label="${aria}" style="margin-top: ${top}px; display: flex; flex-wrap: wrap; gap: 24px 48px">${label(no, name)}<div style="flex: 1 1 560px; min-width: 0">${inner}</div></section>`;
const quiet = (text: string) => `<p style="margin: 0; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9; color: #67636B">${text}</p>`;
const moved = (x: Session) => (x.rankAfter > x.rank ? "up" : "down");

// The account through one session, over time, from the session's start. The running session shows first, and the
// arrows step through the others. The scale follows the account, so a small move shows. Two dotted lines mark where
// the session is won and where it is lost; one that is out of view sits at the edge with an arrow.
// A trade's profit is recorded when it closes, so between its open and its close the line moves evenly towards it.
// The owner's page passes `now`: the running session, when it started, the account at current prices (which ends the
// line), its open positions, what it holds from closed trades after fees, the balances this browser has seen (the
// line goes through each of them), and on house money its lowest allowed balance and next goal. A closed trade's
// recorded profit leaves out its fees, so the last point also says what they came to.
// On house money `links` gives a trade's transactions on chain.
let shown = { bot: "", no: 0 };
export const showSession = (no: number) => { shown.no = no; };
type Chartable = { bot: Pick<Profile["bot"], "id" | "accountMicro" | "funded" | "stage" | "rankIndex">; sessions: Session[]; trades: Trade[] };
type Live = { no: number; at: number; startedAt?: number; equityMicro: number; openMicro: number; bookedMicro: number; open: { openedAt?: number; pnlMicro: number }[]; seen: [number, number][]; house?: { low: number; goal: number }; links?: (t: Trade) => string };

// A curve through the points that never goes past them: no balance is drawn that the account did not have.
function curve(P: number[][]) {
  const n = P.length, at = (q: number[]) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  if (n < 3) return P.map((q, i) => `${i ? "L" : "M"}${at(q)}`).join("");
  const dx = P.slice(1).map((q, i) => q[0] - P[i][0]), s = dx.map((d, i) => (P[i + 1][1] - P[i][1]) / d);
  const m = P.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / s[i - 1] + (dx[i] + 2 * dx[i - 1]) / s[i]));
  return `M${at(P[0])}` + dx.map((d, i) => `C${at([P[i][0] + d / 3, P[i][1] + (m[i] * d) / 3])} ${at([P[i + 1][0] - d / 3, P[i + 1][1] - (m[i + 1] * d) / 3])} ${at(P[i + 1])}`).join("");
}

const W = 800, H = 220;

// Pointing anywhere on the graph: a line, a dot on the drawn line and the balance and time there. Close to the start,
// a closed trade or now, that point's own note shows instead. Between two known balances the figure is read off the
// drawn line. A redraw of the page puts the readout back where the pointer rests.
let pointer: { x: number; y: number } | null = null;
export function pointAt(e?: PointerEvent) {
  if (e) pointer = e.type === "pointerleave" ? null : { x: e.clientX, y: e.clientY };
  const el = pointer && (e ? (e.target as Element) : document.elementFromPoint(pointer.x, pointer.y));
  const plot = el?.closest?.<HTMLElement>("[data-pg]");
  document.querySelectorAll("[data-pg].on").forEach((x) => x !== plot && x.classList.remove("on"));
  if (!plot || el!.closest(".pg-pt")) return plot?.classList.remove("on");
  const [t0, took, lo, hi, start, live] = plot.dataset.pg!.split(",").map(Number);
  const box = plot.getBoundingClientRect(), f = Math.min(1, Math.max(0, (pointer!.x - box.left) / box.width));
  const path = plot.querySelector<SVGPathElement>(".pg-line")!;
  let a = 0, b = path.getTotalLength();
  for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (path.getPointAtLength(m).x < f * W) a = m; else b = m; }
  const down = path.getPointAtLength(a).y / H, v = hi - down * (hi - lo), t = t0 + f * took;
  const x = plot.querySelector<HTMLElement>(".pg-x")!, note = x.lastElementChild as HTMLElement;
  x.style.left = `${f * 100}%`;
  (x.firstElementChild as HTMLElement).style.top = `${down * 100}%`;
  note.style.cssText = `${f > 0.5 ? "right" : "left"}: 10px; ${down > 0.6 ? "bottom" : "top"}: 8px`;
  note.innerHTML = `<b>${usd(v)}</b> <span style="color: ${color(v - start)}">${pct(((v - start) / start) * 100)}</span><br>${live && f > 0.995 ? "now" : `${day(t)} · ${clock(t)}`}`;
  plot.classList.add("on");
}

export function chart(p: Chartable, now?: Live) {
  // Starting a funded account after a pass skips a session number, so the running one is the last with trades if that is later.
  const b = p.bot, running = now ? now.no : Math.max(Math.max(0, ...p.sessions.map((x) => x.no)) + 1, ...p.trades.map((t) => t.sessionNo));
  const nos = [...new Set([...p.trades.map((t) => t.sessionNo), running])].sort((x, y) => x - y);
  if (shown.bot !== b.id || !nos.includes(shown.no)) shown = { bot: b.id, no: running };
  const no = shown.no, idx = nos.indexOf(no), past = p.sessions.find((x) => x.no === no);
  const start = past ? past.startMicro : b.accountMicro;
  const kind = past ? past.kind : b.funded ? "funded" : b.stage === "challenge" ? "challenge" : b.stage === "practice" ? "practice" : "session";
  // A practice round has no target and no rank: only the line where it ends, 10% down.
  const practice = kind === "practice", unit = practice ? "round" : "session";
  const win = kind === "funded" || practice ? null : kind === "challenge" ? RULES.challengeWinPct : RULES.winPcts[past ? past.rank : b.rankIndex];
  const done = p.trades.filter((t) => t.sessionNo === no).sort((x, y) => x.ts - y.ts);
  const live = now && no === now.no ? now : null, flat = !done.length && !live;
  const sum = start + done.reduce((n, t) => n + t.pnlMicro, 0), costs = live ? sum - live.bookedMicro : 0;

  // Time runs from the session's start, or the first thing opened in it when that is not known, to now or the last
  // close. A trade can arrive a moment ahead of this browser's clock, so now is never before the newest one.
  const end = Math.max(live ? live.at : 0, ...done.map((t) => t.ts), ...(live ? live.open.map((o) => o.openedAt || 0) : []));
  const legs = [...done.map((t) => ({ from: t.openedAt || t.ts, to: t.ts, pnl: t.pnlMicro })), ...(live ? live.open.map((o) => ({ from: o.openedAt || end, to: end, pnl: o.pnlMicro })) : [])];
  const t0 = Math.min((past ? past.startedAt : live?.startedAt) || end, end - 1, ...legs.map((l) => l.from)), took = end - t0;
  const steady = (t: number) => start + legs.reduce((n, l) => n + l.pnl * (t >= l.to ? 1 : t <= l.from ? 0 : (t - l.from) / (l.to - l.from)), 0);
  // What is known for sure, as its distance from the even line: nothing at the start, each balance seen (thinned to what
  // the graph can show), and the balance now. Between two of them the distance changes evenly.
  const seen = live ? live.seen.filter(([t]) => t > t0 && t < end).filter(([t], i, all) => i === all.length - 1 || Math.floor(((t - t0) / took) * 300) !== Math.floor(((all[i + 1][0] - t0) / took) * 300)) : [];
  const known = live ? [[t0, 0], ...seen.map(([t, v]) => [t, v - steady(t)]), [end, live.equityMicro - steady(end)]] : [];
  const off = (t: number) => { const i = known.findIndex((k) => k[0] >= t), k = known[i], j = known[i - 1]; return !k ? 0 : !j || k[0] === j[0] ? k[1] : j[1] + ((k[1] - j[1]) * (t - j[0])) / (k[0] - j[0]); };
  const value = (t: number) => steady(t) + off(t);
  const times = [...new Set([t0, ...legs.flatMap((l) => [l.from, l.to]), ...seen.map((k) => k[0]), end])].filter((t) => t >= t0 && t <= end).sort((x, y) => x - y);
  const line = times.map((t) => [t, value(t)]), last = line[line.length - 1][1];

  // The scale: the account's own high and low with room around them, never tighter than 0.4% of the account. A line
  // that is near comes into view; one that is far sits at the edge.
  const all = [{ v: win == null ? (live?.house ? live.house.goal : NaN) : (start * (100 + win)) / 100, c: "#2F6B4F", name: win == null ? "next goal" : `promotion threshold (+${win}%)`, up: true }, { v: win == null && !practice ? (live?.house ? live.house.low : NaN) : (start * (100 - RULES.stopPct)) / 100, c: "#A8402D", name: practice ? "round ends" : win == null ? "lowest allowed" : `demotion threshold (-${RULES.stopPct}%)`, up: false }].filter((m) => !Number.isNaN(m.v));
  const high = Math.max(start, ...line.map((q) => q[1])), low = Math.min(start, ...line.map((q) => q[1])), room = Math.max(high - low, start * 0.004);
  let hi = (high + low) / 2 + room * 0.65, lo = (high + low) / 2 - room * 0.65;
  for (const m of all) { if (m.up && m.v > hi && m.v - hi < room * 0.5) hi = m.v + room * 0.1; if (!m.up && m.v < lo && lo - m.v < room * 0.5) lo = m.v - room * 0.1; }
  const marks = all.map((m) => ({ ...m, out: m.v > hi || m.v < lo }));
  const x = (t: number) => ((t - t0) / took) * W, y = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  const top = (v: number) => ((y(v) / H) * 100).toFixed(2), left = (t: number) => (x(t) / W) * 100;
  const path = curve(line.map(([t, v]) => [x(t), y(v)]));

  // The numbers down the side: the start, the two lines, then the session's high and low where there is room for them.
  const ticks: { at: number; text: string; c: string }[] = [];
  const tick = (at: number, text: string, c: string) => { if (ticks.every((k) => Math.abs(k.at - at) > 7)) ticks.push({ at, text, c }); };
  for (const m of marks) tick(m.out ? (m.up ? 3 : 97) : Number(top(m.v)), `${usd(m.v)}${m.out ? (m.up ? " ↑" : " ↓") : ""}`, m.c);
  tick(Number(top(start)), usd(start), "#67636B");
  if (!flat) { tick(Number(top(high)), usd(high), "#1E1B22"); tick(Number(top(low)), usd(low), "#1E1B22"); }

  // What pointing near a point tells: the start, each closed trade, and now. Each owns the strip nearest to it, at most
  // 14px to either side at any width, so a finger can still land on it.
  const notes = flat ? [] : [{ t: t0, v: line[0][1], d: null as Trade | null }, ...done.map((d) => ({ t: d.ts, v: value(d.ts), d })), ...(live ? [{ t: end, v: last, d: null }] : [])];
  const point = (q: (typeof notes)[number], i: number) => {
    const at = left(q.t), from = i ? (left(notes[i - 1].t) + at) / 2 : 0, to = i < notes.length - 1 ? (at + left(notes[i + 1].t)) / 2 : 100, edge = `max(${from}%, ${at}% - 14px)`;
    const links = q.d && now?.links ? now.links(q.d) : "", side = at > 50 ? `right: calc(100% - var(--at)); margin-right: 10px` : `left: var(--at); margin-left: 10px`;
    // A note opens away from the nearer edge and stays above the notes of the points it covers, so the pointer can reach it.
    return `<div class="pg-pt" style="left: ${edge}; width: calc(min(${to}%, ${at}% + 14px) - ${edge}); --at: min(${at - from}cqw, 14px); z-index: ${at > 50 ? i + 1 : 2 * notes.length - i}">
<i style="top: ${top(q.v)}%"></i>
<div style="${side}; top: ${Number(top(q.v)) > 60 ? "auto; bottom: 8px" : "8px"}"><b>${usd(q.v)}</b>
${q.d ? `<br><span style="color: ${color(q.d.pnlMicro)}">${signed(q.d.pnlMicro)}</span> ${esc(q.d.side)} ${esc(q.d.asset).slice(0, 28)}<br>${day(q.d.ts)} · ${clock(q.d.ts)}${links ? `<br>${links}` : ""}` : i ? `<br>now${live!.openMicro ? `, open positions <span style="color: ${color(live!.openMicro)}">${signed(live!.openMicro)}</span>` : ""}${costs >= 5000 ? `<br>fees so far ${usd(costs)}` : ""}` : `<br>start<br>${day(q.t)} · ${clock(q.t)}`}</div></div>`;
  };
  const arrow = (to: number | undefined, label: string, mark: string) => `<button type="button" data-act="chart" data-no="${to ?? ""}" aria-label="${label}"${to == null ? " disabled" : ""} style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 1px solid #D9D3C9; border-radius: 0; background: transparent; color: #1E1B22; cursor: pointer${to == null ? "; opacity: 0.3; cursor: default" : ""}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${mark}"/></svg></button>`;
  const what = kind === "challenge" ? `${fundedOf(start).name} evaluation` : kind === "funded" ? fundedOf(start).name : rankAt(past ? past.rank : b.rankIndex).name;
  const how = past && practice ? `${past.reason === "stop" ? "hit the stop" : "started again"}, ${pct(past.pnlBps / 100)}` : past ? `${past.result === "won" ? "won" : past.result === "draw" ? "a draw" : "lost"}, ${pct(past.pnlBps / 100)}` : "running now";
  const edge = (m: (typeof marks)[number]) => (m.out ? (m.up ? 0.75 : H - 0.75) : y(m.v)).toFixed(2);
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px">
<div style="display: flex; gap: 8px">${arrow(nos[idx - 1], `the ${unit} before`, "M14 8H2M7 3L2 8l5 5")}${arrow(nos[idx + 1], `the ${unit} after`, "M2 8h12M9 3l5 5-5 5")}</div>
<div style="font-size: 18px">${unit} ${no} <span style="font-size: 13px; color: #67636B">${practice ? how : `${what} · ${how}`}</span></div></div>
<div style="display: flex; margin-top: 16px">
<div aria-hidden="true" style="position: relative; flex: 0 0 84px; font-family: ${MONO}; font-size: 11px">${ticks.map((k) => `<span style="position: absolute; right: 10px; top: ${k.at}%; transform: translateY(-50%); white-space: nowrap; color: ${k.c}">${k.text}</span>`).join("")}</div>
<div${flat ? "" : ` data-pg="${[t0, took, lo, hi, start, live ? 1 : 0].join(",")}"`} style="position: relative; flex: 1 1 0; min-width: 0; container-type: inline-size">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${unit} ${no}: the account from ${usd(start)} to ${usd(last)} over ${done.length} closed trades${live ? " and now" : ""}" style="display: block; width: 100%; height: 220px">
<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7B79A"/><stop offset="1" stop-color="#A8CBEC"/></linearGradient></defs>
<path d="${path}L${W},${y(start).toFixed(1)}L0,${y(start).toFixed(1)}Z" fill="url(#pg)" opacity="0.5"/>
<line x1="0" x2="${W}" y1="${y(start).toFixed(1)}" y2="${y(start).toFixed(1)}" stroke="#B4ADA2" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
${marks.map((m) => `<line x1="0" x2="${W}" y1="${edge(m)}" y2="${edge(m)}" stroke="${m.c}" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"${m.out ? ` opacity="0.5"` : ""}/>`).join("")}
<path class="pg-line" d="${path}" fill="none" stroke="#1E1B22" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
</svg>${flat ? `<span style="position: absolute; left: 8px; top: ${top(start)}%; transform: translateY(6px); font-family: ${MONO}; font-size: 11px; color: #67636B">no closed trades yet</span>` : ""}${marks.map((m) => `<span style="position: absolute; left: 8px; top: ${m.out ? (m.up ? 0 : 100) : top(m.v)}%; transform: translateY(${m.up ? "6px" : "calc(-100% - 6px)"}); font-family: ${MONO}; font-size: 11px; color: ${m.c}; pointer-events: none">${m.name}</span>`).join("")}${notes.map(point).join("")}${live ? `<span class="pg-now" style="top: ${top(last)}%"></span><span class="pg-tag" style="position: absolute; right: 12px; top: ${top(last)}%; transform: translateY(${Number(top(last)) < 22 ? "10px" : "calc(-100% - 10px)"}); padding: 2px 6px; background: #1E1B22; color: #F3F0EA; font-family: ${MONO}; font-size: 11px; pointer-events: none">${usd(last)}</span>` : ""}${flat ? "" : `<div class="pg-x"><i></i><div></div></div>`}
</div></div>
<div style="display: flex; justify-content: space-between; margin-left: 84px; padding-top: 10px; border-top: 1px solid #D9D3C9; font-family: ${MONO}; font-size: 12px; color: #67636B">${flat ? "&nbsp;" : `<span>${day(t0)} · ${clock(t0)}</span><span>${live ? "now" : `${day(end)} · ${clock(end)}`}</span>`}</div>`;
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
