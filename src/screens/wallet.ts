// The person's own wallet: what it holds, how to add usdc, and sending usdc out. Nothing else happens here.
import type { State } from "../types";
import { page, header, usd, esc, BTN, BTN2, MONO } from "../ui";

const LABEL = `font-family: ${MONO}; font-size: 12px; color: #67636B`;
const NOTE = "font-size: 13px; color: #67636B";
const INPUT = `box-sizing: border-box; min-height: 44px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 13px ${MONO}`;
const BOX = "flex: 1 1 340px; min-width: 0; padding: 28px; border: 1px solid #1E1B22";

export function wallet(s: State): string {
  const w = s.user?.address || "";
  return page(header(s, "wallet") + `<section aria-label="wallet" style="margin-top: 0; padding: 24px 0 0">
<div style="${LABEL}">your wallet</div>
<h1 style="margin: 14px 0 0; font-size: clamp(40px, 6vw, 72px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">${s.mine ? usd(s.mine.usdcMicro) : "..."}</h1>
<p style="margin: 10px 0 0; font-size: 15px; color: #67636B">usdc on solana. lives and evaluations are paid from here, and profit from house money is paid here.</p>
</section>
<div style="display: flex; flex-wrap: wrap; gap: 24px; margin-top: 40px">
<div style="${BOX}">
<h2 style="margin: 0; font-size: 22px; font-weight: 400; letter-spacing: -0.01em">add usdc</h2>
<p style="margin: 10px 0 0; font-size: 15px">send usdc on solana to this address, from an exchange or another wallet.</p>
<div style="margin-top: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px"><span style="flex: 1 1 220px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere">${w ? esc(w) : "sign in to see it"}</span>${w ? `<button type="button" data-copy="${esc(w)}" style="${BTN2}">copy</button>` : ""}</div>
<p style="margin: 16px 0 0; ${NOTE}">usdc sent on another network will not arrive.${w ? ` or <a href="#" data-act="card" style="color: #1E1B22">buy usdc with a card</a>.` : ""}</p>
</div>
<div style="${BOX}">
<h2 style="margin: 0; font-size: 22px; font-weight: 400; letter-spacing: -0.01em">send usdc out</h2>
<p style="margin: 10px 0 0; font-size: 15px">to any solana address. it cannot be undone, so check the address.</p>
<div style="display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px">
<input id="sendto" type="text" autocomplete="off" spellcheck="false" placeholder="solana address" aria-label="the address to send to" style="flex: 1 1 100%; min-width: 0; ${INPUT}">
<input id="sendamt" type="text" inputmode="decimal" autocomplete="off" placeholder="amount in usdc" aria-label="amount in usdc" style="flex: 1 1 140px; min-width: 0; ${INPUT}">
<button type="button" data-act="send" ${s.busy ? "disabled" : ""} style="${BTN}">${s.sendAsk ? "press again to send" : "send"}</button>
</div>
${s.sendAsk ? `<p style="margin: 12px 0 0; font-size: 15px">${esc(s.sendAsk)}</p>` : ""}
</div>
</div>`);
}
