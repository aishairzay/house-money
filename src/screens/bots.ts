// The dashboard: choose a bot. Each bot shows where it stands and a few numbers; everything else is on the bot's own page.
import type { State, Account } from "../types";
import { page, header, rankChip, fundedOf, usd, pct, clock, day, esc, BTN2, MONO } from "../ui";
import { practiceAdd, practiceForm } from "./dashboard";

const LABEL = `font-family: ${MONO}; font-size: 11px; color: #67636B`;
const NUM = `margin-top: 6px; font-family: ${MONO}; font-size: 14px`;

// Where the bot stands, in a few words.
function where(a: Account) {
  const what = a.stage === "funded" ? `${fundedOf(a.startMicro).name}, house money`
    : a.stage === "challenge" ? `${fundedOf(a.startMicro).name} evaluation`
    : rankChip(a.rank, a.wins);
  return `${what}${a.passed ? ` <span style="color: #1E1B22; font-weight: 500">· evaluation passed</span>` : ""}`;
}

const when = (ts: number, now: number) => (now - ts < 86400 ? clock(ts) : day(ts));

export function bots(s: State): string {
  const b = s.bot, a = s.acct;
  const top = `<section aria-label="your bots" style="margin-top: 0; padding-top: 24px">
${s.x ? `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">@${esc(s.x.handle)}</div>` : ""}
<h1 style="margin: 10px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">your bots</h1>
</section>`;
  if (!b) return page(header(s, "dashboard") + top);
  const wait = `<span style="color: #67636B">...</span>`;
  const change = a && a.startMicro ? ((a.equityMicro - a.startMicro) / a.startMicro) * 100 : 0;
  const last = s.orders.find((o) => o.by !== "start");
  const row = `<a href="/app/bot/${encodeURIComponent(b.id)}" data-nav style="display: flex; flex-wrap: wrap; align-items: center; gap: 20px 40px; padding: 28px 0; border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9; color: #1E1B22; text-decoration: none">
<div style="flex: 1 1 260px; min-width: 0">
<div style="font-size: clamp(24px, 2.4vw, 32px); font-weight: 300; letter-spacing: -0.02em; overflow-wrap: anywhere">${esc(b.name)}</div>
<div style="margin-top: 8px; font-size: 14px; color: #67636B">${a ? where(a) : "setting up"}</div>
</div>
<div style="flex: 0 1 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 16px 32px">
<div style="flex: 0 0 auto"><div style="${LABEL}">account${a?.stage === "funded" ? "" : ", paper"}</div><div style="${NUM}">${a ? `${usd(a.equityMicro)} <span style="color: ${change >= 0 ? "#2F6B4F" : "#A8402D"}">${pct(change)}</span>` : wait}</div></div>
<div style="flex: 0 0 auto"><div style="${LABEL}">open positions</div><div style="${NUM}">${a ? s.positions.length : wait}</div></div>
<div style="flex: 0 0 auto"><div style="${LABEL}">last order</div><div style="${NUM}">${last ? when(last.ts, s.now) : a ? "none yet" : wait}</div></div>
<span aria-hidden="true" style="flex: 0 0 auto; font-size: 22px">&rarr;</span>
</div>
</a>`;
  const copy = s.pasteLine && (s.hasKey || b.signer) ? `<button type="button" data-act="copy" style="${BTN2}">${s.practice.length ? `copy the prompt for ${esc(b.name)}` : "copy the prompt for your ai"}</button>` : "";
  // Practice bots: a name and a way in. Their numbers are on their own pages.
  const practice = s.practice.map((p) => `<a href="/app/bot/${encodeURIComponent(p.id)}" data-nav style="display: flex; align-items: center; gap: 20px; padding: 18px 0; border-bottom: 1px solid #D9D3C9; color: #1E1B22; text-decoration: none">
<div style="flex: 1 1 auto; min-width: 0; font-size: 20px; font-weight: 300; letter-spacing: -0.01em; overflow-wrap: anywhere">${esc(p.name)}</div>
<div style="${LABEL}">practice, paper</div>
<span aria-hidden="true" style="flex: 0 0 auto; font-size: 22px">&rarr;</span>
</a>`).join("");
  return page(header(s, "dashboard") + top + `<div style="margin-top: 40px">${row}${practice}</div>
<div style="margin-top: 16px; font-size: 13px">${practiceAdd(s)}</div>${practiceForm(s)}
<div style="margin-top: 32px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px">
${copy}
<a href="/app/funded" data-nav style="${BTN2}">get house money</a>
<span aria-disabled="true" style="display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 22px; box-sizing: border-box; border: 1px dashed #B4ADA2; color: #67636B; font-size: 14px; font-weight: 500">run one here <span style="font-family: ${MONO}; font-size: 11px; font-weight: 400">soon</span></span>
${s.msg === "copied." ? `<span role="status" style="font-family: ${MONO}; font-size: 12px; color: #67636B">copied.</span>` : ""}
</div>`);
}
