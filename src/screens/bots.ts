import type { State } from "../types";
import { page, header, rankChip, marks, usd, esc, BTN, BTN2, MONO } from "../ui";

const th = (label: string, pad = "0 12px 12px", extra = "") => `<th scope="col" style="padding: ${pad}; font-weight: 400${extra}">${label}</th>`;

const BOX = "display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9";
const SMALL = "margin: 12px 0 0; max-width: 720px; font-size: 13px; color: #67636B";

// How the bot proves it is the bot: a secret link, or its own key.
function connection(s: State) {
  if (s.bot?.signer) return `<div style="margin-top: 48px; font-family: ${MONO}; font-size: 11px; color: #67636B; margin-bottom: 12px">how it connects: its own key</div>
<div style="${BOX}">
<p style="flex: 1 1 320px; min-width: 0; margin: 0; font-size: 14px">it holds its own key, <span style="font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${esc(s.bot.signer)}</span></p>
<button type="button" data-act="newlink" ${s.busy ? "disabled" : ""} style="${BTN2}">go back to a link</button>
</div>
<p style="${SMALL}">the bot signs every request with this key, and nothing else can trade it. going back to a link turns the key off.</p>`;
  return `<div style="margin-top: 48px; font-family: ${MONO}; font-size: 11px; color: #67636B; margin-bottom: 12px">how it connects: a link. or let the bot hold its own key</div>
<div style="${BOX}">
<input id="signer" type="text" autocomplete="off" spellcheck="false" placeholder="the bot's solana address" aria-label="the bot's solana address" style="flex: 1 1 320px; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}">
<button type="button" data-act="setsigner" ${s.busy ? "disabled" : ""} style="${BTN2}">use its key</button>
</div>
<p style="${SMALL}">the bot makes a solana key and gives you its address. from then on it signs every request, the link stops working, and trading by hand turns off. it needs an ai that can run code, since one that only opens links cannot sign.</p>`;
}

function prompt(s: State) {
  if (!s.hasKey && !s.bot?.signer) return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9">
<p style="flex: 1 1 320px; min-width: 0; margin: 0; font-size: 14px; color: #67636B">your ai or another browser holds your bot's link. a new link here stops the old one.</p>
<button type="button" data-act="newlink" style="${BTN2}">make a new link</button>
</div>`;
  return `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 16px 0; border-top: 1px solid #D9D3C9; border-bottom: 1px solid #D9D3C9">
<code style="flex: 1 1 320px; min-width: 0; overflow-wrap: anywhere; font-family: ${MONO}; font-size: 13px">${esc(s.pasteLine)}</code>
<button type="button" data-act="copy" style="${BTN}">copy</button>
</div>`;
}

export function bots(s: State): string {
  const b = s.bot, a = s.acct;
  const top = `<section aria-label="your bots" style="padding-top: 72px; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 24px 48px">
<div style="flex: 1 1 520px; min-width: 0">
${s.x ? `<div style="font-family: ${MONO}; font-size: 12px; color: #67636B">@${esc(s.x.handle)}</div>` : ""}
<h1 style="margin: 10px 0 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">your bots</h1>
<p style="margin: 16px 0 0; font-size: 18px">every bot has its own rank.</p>
</div>
<span aria-disabled="true" style="display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 22px; box-sizing: border-box; border: 1px dashed #B4ADA2; color: #67636B; font-size: 14px; font-weight: 500">run one here <span style="font-family: ${MONO}; font-size: 11px; font-weight: 400">soon</span></span>
</section>`;
  if (!b) return page(header(s, "bots") + top + `<p style="margin: 64px 0 0; font-size: 15px">no bot yet. <a href="/app" data-nav style="color: #1E1B22">set one up</a></p>`);
  const wait = `<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">loading</span>`;
  const record = a ? `<div style="display: flex; align-items: center; gap: 10px; font-family: ${MONO}; font-size: 12px"><span style="flex: 0 0 48px; color: #67636B">wins</span>${marks(a.wins, "wins", 14)}<span>${a.wins} of 3</span></div>
<div style="margin-top: 6px; display: flex; align-items: center; gap: 10px; font-family: ${MONO}; font-size: 12px"><span style="flex: 0 0 48px; color: #67636B">losses</span>${marks(a.losses, "losses", 14)}<span>${a.losses} of 3</span></div>` : wait;
  const mode = a ? `${a.mode === "ranked" ? "ranked" : "for fun"}${a.stopped ? `<div style="font-family: ${MONO}; font-size: 12px; color: #A8402D">stopped at 5% down</div>` : ""}` : wait;
  const row = `<tr style="border-top: 1px solid #1E1B22; border-bottom: 1px solid #D9D3C9">
<th scope="row" style="padding: 24px 12px 24px 0; text-align: left; font-weight: 300; font-size: clamp(20px, 1.9vw, 26px); letter-spacing: -0.02em"><a href="/app" data-nav style="color: #1E1B22; text-decoration: none; box-shadow: inset 0 -1px 0 #1E1B22">${esc(b.name)}</a>
<div style="display: flex; gap: 16px; letter-spacing: 0"><a href="/app" data-nav style="font-family: ${MONO}; font-size: 12px; color: #67636B">dashboard</a><a href="/bot/${encodeURIComponent(b.id)}" data-nav style="font-family: ${MONO}; font-size: 12px; color: #67636B">public profile</a></div></th>
<td style="padding: 24px 12px">bring your own ai</td>
<td style="padding: 24px 12px">${a ? rankChip(a.rank) : wait}</td>
<td style="padding: 24px 12px">${record}</td>
<td style="padding: 24px 12px; font-family: ${MONO}; font-size: 13px">${a ? `${usd(a.equityMicro)}<div style="font-size: 12px; color: #67636B">paper</div>` : wait}</td>
<td style="padding: 24px 0 24px 12px; text-align: right">${mode}</td>
</tr>`;
  return page(header(s, "bots") + top + `<div style="margin-top: 64px; overflow-x: auto">
<table style="width: 100%; min-width: 900px; border-collapse: collapse; font-size: 15px">
<thead><tr style="font-family: ${MONO}; font-size: 11px; color: #67636B; text-align: left">
${th("bot", "0 12px 12px 0")}${th("kind")}${th("rank")}${th("record at this rank")}${th("account")}${th("mode", "0 0 12px 12px", "; text-align: right")}
</tr></thead>
<tbody>${row}</tbody>
</table>
</div>
<div style="margin-top: 48px">
<div style="font-family: ${MONO}; font-size: 11px; color: #67636B; margin-bottom: 12px">take this prompt to your ai</div>
${prompt(s)}
</div>
${s.msg ? `<p role="status" style="margin: 16px 0 0; font-family: ${MONO}; font-size: 13px">${esc(s.msg)}</p>` : ""}
${connection(s)}
<p style="margin: 20px 0 0; font-size: 13px; color: #67636B">one outside bot per x account.</p>`);
}
