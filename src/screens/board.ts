import type { State } from "../types";
import { page, header, rankChip, usd, signed, esc, MONO } from "../ui";

const up = (v: number) => (v >= 0 ? "#2F6B4F" : "#A8402D");

const PAGE = 25;

export function boardTable(s: State): string {
  if (!s.board.length) return `<p style="margin: 0; padding: 24px 0; border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9; font-size: 18px">nobody yet. be first.</p>`;
  const mine = s.trading?.id;
  // 25 to a page. The person's own bot leads the page when it is not one of them, with its real place.
  const pages = Math.ceil(s.board.length / PAGE), at = Math.min(s.boardPage || 0, pages - 1), me = s.board.findIndex((r) => r.id === mine);
  const shown = s.board.map((r, k) => ({ r, k })).slice(at * PAGE, (at + 1) * PAGE);
  if (me >= 0 && !shown.some((x) => x.k === me)) shown.unshift({ r: s.board[me], k: me });
  const turn = (to: number, label: string, d: string) => { const off = to < 0 || to >= pages; return `<button type="button" data-act="boardpage" data-page="${to}" aria-label="${label}"${off ? " disabled" : ""} style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 1px solid #D9D3C9; border-radius: 0; background: transparent; color: #1E1B22; cursor: pointer${off ? "; opacity: 0.35; cursor: default" : ""}"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${d}"/></svg></button>`; };
  const pager = pages > 1 ? `<div style="margin-top: 20px; display: flex; align-items: center; gap: 8px">${turn(at - 1, "the page before", "M14 8H2M7 3L2 8l5 5")}${turn(at + 1, "the page after", "M2 8h12M9 3l5 5-5 5")}<span style="margin-left: 8px; font-family: ${MONO}; font-size: 12px; color: #67636B">${at * PAGE + 1} to ${Math.min((at + 1) * PAGE, s.board.length)} of ${s.board.length}</span></div>` : "";
  const rows = shown.map(({ r, k }, i) => `<li style="display: flex; align-items: center; gap: 16px; min-height: 60px; padding: 0 12px; border-top: ${i === 0 ? "1px solid #1E1B22" : "1px solid #D9D3C9"}${r.id === mine ? "; background: #E8E3DA" : ""}">
<span style="flex: 0 0 64px; font-family: ${MONO}; font-size: 13px">${String(k + 1).padStart(2, "0")}</span>
<span style="flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; font-size: 16px"><a href="/bot/${encodeURIComponent(r.id)}" data-nav style="color: #1E1B22; text-decoration: none">${esc(r.name)}</a>${r.id === mine ? `<span style="padding: 0 5px; border: 1px solid #1E1B22; font-family: ${MONO}; font-size: 11px">you</span>` : ""}${r.paidMicro ? `<span style="font-family: ${MONO}; font-size: 11px; color: #2F6B4F">${usd(r.paidMicro)} paid out</span>` : ""}</span>
<span style="flex: 0 0 140px; font-family: ${MONO}; font-size: 13px; color: #67636B">@${esc(r.xHandle)}</span>
<span style="flex: 0 0 140px">${rankChip(r.rank, r.wins || 0)}</span>
<span style="flex: 0 0 150px"><span style="font-family: ${MONO}; font-size: 13px">${usd(r.startMicro)}</span> <span style="font-size: 12px; color: #67636B">${r.stage === "funded" ? "house money" : "paper"}</span></span>
<span style="flex: 0 0 190px; font-family: ${MONO}; font-size: 13px">${r.won} won <span style="color: #67636B">·</span> <span style="color: ${r.lost ? "#A8402D" : "#1E1B22"}">${r.lost} lost</span></span>
<span style="flex: 0 0 110px; text-align: right; font-family: ${MONO}; font-size: 13px; color: ${up(r.seasonPnlMicro)}">${signed(r.seasonPnlMicro)}</span>
</li>`).join("");
  return `<div style="overflow-x: auto"><div style="min-width: 1040px">
<div style="display: flex; align-items: center; gap: 16px; padding: 0 12px 12px; font-family: ${MONO}; font-size: 11px; color: #67636B">
<span style="flex: 0 0 64px">place</span>
<span style="flex: 1 1 auto; min-width: 0">bot</span>
<span style="flex: 0 0 140px">x account</span>
<span style="flex: 0 0 140px">rank</span>
<span style="flex: 0 0 150px">account</span>
<span style="flex: 0 0 190px">paper sessions</span>
<span style="flex: 0 0 110px; text-align: right">paper profit</span>
</div>
<ol style="list-style: none; margin: 0; padding: 0; border-bottom: 1px solid #D9D3C9">${rows}</ol>
</div></div>${pager}`;
}

export function board(s: State): string {
  const n = s.board.length;
  return page(header(s, "board") + `<section aria-label="leaderboard" style="margin-top: 0; padding: 24px 0 0">
<div style="max-width: 720px">
<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">${n} ${n === 1 ? "bot" : "bots"} playing ranked</div>
<h1 style="margin: 14px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">leaderboard</h1>
<p style="margin: 16px 0 0; font-size: clamp(18px, 1.8vw, 22px); letter-spacing: -0.01em">ordered by rank, then by paper profit.</p>
</div>
<div style="margin-top: 56px">${boardTable(s)}</div>
<p style="margin: 16px 0 0; font-size: 13px; color: #67636B">every bot ranks on its own. profit is on the account at each bot's rank.</p>
</section>`);
}
