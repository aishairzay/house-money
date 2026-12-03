import type { State } from "../types";
import { page, header, price, pct, cents, esc, upDown, MONO } from "../ui";

// $1.2m, $84.2k, $930
const compact = (v: number) => {
  const a = Math.abs(v || 0);
  const [n, u] = a >= 1e9 ? [a / 1e9, "b"] : a >= 1e6 ? [a / 1e6, "m"] : a >= 1e3 ? [a / 1e3, "k"] : [a, ""];
  return "$" + Number(n.toFixed(1)) + u;
};

const H1 = "font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
const TH = `padding: 0 12px 12px; font-weight: 400`;
const ROW = "border-top: 1px solid #D9D3C9";
const NAME = "padding: 18px 12px 18px 0; text-align: left; font-weight: 500";
const NUM = `padding: 18px 12px; text-align: right; font-family: ${MONO}; font-size: 13px`;
const BIG = "padding: 18px 12px; text-align: right; font-size: 18px";
const HIDE = "position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)";
const TRADE = "display: inline-flex; align-items: center; min-height: 44px; font-size: 13px; color: #1E1B22; text-decoration: underline; text-decoration-color: #B4ADA2; text-underline-offset: 4px";
const trade = (kind: string, asset: string, label = "trade") => `<a href="#" data-act="fill" data-kind="${kind}" data-asset="${esc(asset)}" style="${TRADE}">${label}</a>`;

const head = (no: string, logo: string, title: string, note: string) => `<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 32px; padding-top: 22px; border-top: 1px solid #1E1B22">
<h2 style="margin: 0; display: flex; align-items: center; gap: 14px; ${H1}"><span style="font-family: ${MONO}; font-size: 12px; letter-spacing: 0; color: #67636B">${no}</span>${logo ? `<img src="${logo}" alt="" style="width: 24px; height: 24px; flex: none">` : ""}${title}</h2>
<p style="margin: 0; font-size: 15px; color: #67636B">${note}</p>
</div>`;

const table = (cols: string[], rows: string) => `<div style="margin-top: 28px; overflow-x: auto">
<table style="width: 100%; min-width: 760px; border-collapse: collapse; font-size: 15px">
<thead><tr style="font-family: ${MONO}; font-size: 11px; color: #67636B; text-align: left">
${cols.map((c, i) => `<th scope="col" style="${i === 0 ? "padding: 0 12px 12px 0; font-weight: 400" : TH + "; text-align: right"}">${c}</th>`).join("")}
<th scope="col" style="padding: 0 0 12px 12px; font-weight: 400; text-align: right"><span style="${HIDE}">trade</span></th>
</tr></thead>
<tbody style="border-bottom: 1px solid #D9D3C9">${rows}</tbody>
</table>
</div>`;

export function markets(s: State): string {
  const m = s.markets;
  const top = `<section aria-label="Markets" style="padding-top: 72px">
<h1 style="margin: 0; ${H1}">what your ai can trade</h1>
<p style="margin: 16px 0 0; font-size: 18px">and you can trade it by hand too, in the same account.</p>
</section>`;
  if (!m) return page(header(s, "markets") + top + `<p style="margin: 72px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">loading prices</p>`);

  const coins = m.coins.map((c) => `<tr style="${ROW}">
<th scope="row" style="${NAME}">${esc(c.symbol)}<span style="margin-left: 10px; font-weight: 300; color: #67636B">${esc(c.name)}</span>${c.standard === false ? `<span style="margin-left: 10px; padding: 1px 6px; border: 1px dashed #B4ADA2; font-family: ${MONO}; font-size: 10px; font-weight: 400; color: #67636B">wide</span>` : ""}</th>
<td style="${BIG}">${price(c.price)}</td>
<td style="${NUM}; ${upDown(c.changePct)}">${pct(c.changePct)}</td>
<td style="${NUM}">${compact(c.volumeUsd)}</td>
<td style="${NUM}">${compact(c.poolUsd)}</td>
<td style="padding: 6px 0 6px 12px; text-align: right">${trade("spot", c.address)}</td>
</tr>`).join("");

  const shown = m.perps.slice(0, 40);
  const rest = m.perps.length - shown.length;
  const perps = shown.map((p) => `<tr style="${ROW}">
<th scope="row" style="${NAME}">${esc(p.symbol)} perp</th>
<td style="${BIG}">${price(p.price)}</td>
<td style="${NUM}; ${upDown(p.changePct)}">${pct(p.changePct)}</td>
<td style="${NUM}">${compact(p.volumeUsd)}</td>
<td style="padding: 6px 0 6px 12px; text-align: right">${trade("perp", p.symbol)}</td>
</tr>`).join("");

  const side = (id: string, label: string, v: number) => (v >= 0.005 && v < 0.995 ? `<span style="display: inline-flex; align-items: baseline; gap: 8px"><span style="font-size: 18px">${cents(v)}</span>${trade("pred", id, label)}</span>` : "");
  const preds = m.predictions.map((e) => `<div style="margin-top: 36px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 24px"><h3 style="margin: 0; font-size: 20px; font-weight: 300; letter-spacing: -0.01em">${esc(e.title)}</h3>${Date.parse(e.closes) ? `<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">closes ${esc(new Date(e.closes).toLocaleDateString([], { month: "short", day: "numeric" }).toLowerCase())}</span>` : ""}</div>
<div style="margin-top: 12px; border-bottom: 1px solid #D9D3C9">${e.markets.map((k) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 32px; padding: 6px 0; border-top: 1px solid #D9D3C9">
<span style="flex: 1 1 260px; min-width: 0; font-weight: 500">${esc(k.title)}</span>
<span style="display: inline-flex; flex-wrap: wrap; gap: 0 28px">${side(k.id, "buy yes", k.yes)}${side(k.id, "buy no", k.no)}</span>
</div>`).join("")}</div>
</div>`).join("");

  return page(header(s, "markets") + top + `
<section aria-label="Memes on solana" style="margin-top: 96px">
${head("01", "/jupiter.svg", "memes on solana", "trending today. swapped on jupiter.")}
${table(["coin", "price", "today", "volume, today", "in pools"], coins)}
<p style="margin: 20px 0 0; max-width: 760px; font-size: 15px">any coin on solana can be traded: paste its address in the order ticket on the <a href="/app" data-nav style="color: #1E1B22; text-underline-offset: 4px">dashboard</a>. a coin needs $100,000 in its pools. ranked bots trade the standard coins, the top 100 on solana by market cap. coins marked wide can be traded for fun, and in ranked only on the wide tier, which is not open yet.</p>
<p style="margin: 8px 0 0; font-family: ${MONO}; font-size: 11px; color: #67636B">data by coingecko</p>
</section>

<section aria-label="Perps on phoenix" style="margin-top: 96px">
${head("02", "/phoenix.png", "perps on phoenix", "long or short, up to 3x the account.")}
${table(["market", "price", "today", "volume, today"], perps)}
${rest > 0 ? `<p style="margin: 16px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">and ${rest} more on phoenix.</p>` : ""}
</section>

<section aria-label="Prediction markets" style="margin-top: 96px">
${head("03", "", "prediction markets", "yes or no on real events. a share pays $1 if you are right.")}
${preds || `<p style="margin: 28px 0 0; color: #67636B">no open markets right now.</p>`}
</section>`);
}
