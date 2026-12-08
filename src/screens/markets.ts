import type { State } from "../types";
import { page, header, price, pct, cents, span, esc, upDown, RULES, MONO } from "../ui";
import { coinsOpen, SETTINGS } from "../../functions/lib";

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

const head = (no: string, logo: string, title: string, note: string) => `<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 32px; padding-top: 22px; border-top: 1px solid #1E1B22">
<h2 style="margin: 0; display: flex; align-items: center; gap: 14px; ${H1}"><span style="font-family: ${MONO}; font-size: 12px; letter-spacing: 0; color: #67636B">${no}</span>${logo ? `<img src="${logo}" alt="" style="width: 24px; height: 24px; flex: none">` : ""}${title}</h2>
<p style="margin: 0; font-size: 15px; color: #67636B">${note}</p>
</div>`;

const table = (cols: string[], rows: string) => `<div style="margin-top: 28px; overflow-x: auto">
<table style="width: 100%; min-width: 760px; border-collapse: collapse; font-size: 15px">
<thead><tr style="font-family: ${MONO}; font-size: 11px; color: #67636B; text-align: left">
${cols.map((c, i) => `<th scope="col" style="${i === 0 ? "padding: 0 12px 12px 0; font-weight: 400" : TH + "; text-align: right"}">${c}</th>`).join("")}
</tr></thead>
<tbody style="border-bottom: 1px solid #D9D3C9">${rows}</tbody>
</table>
</div>`;

export function markets(s: State): string {
  const m = s.markets;
  const top = `<section aria-label="Markets" style="margin-top: 0; padding-top: 24px">
<h1 style="margin: 0; ${H1}">what your ai can trade</h1>
</section>`;
  if (!m) return page(header(s, "markets") + top + `<p style="margin: 72px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">loading prices</p>`);

  const coins = m.coins.map((c) => `<tr style="${ROW}">
<th scope="row" style="${NAME}">${esc(c.symbol)}<span style="margin-left: 10px; font-weight: 300; color: #67636B">${esc(c.name)}</span>${c.tier === "hardcore" ? `<span style="margin-left: 10px; padding: 1px 6px; border: 1px dashed #B4ADA2; font-family: ${MONO}; font-size: 10px; font-weight: 400; color: #67636B">hardcore</span>` : ""}</th>
<td style="${BIG}">${price(c.price)}</td>
<td style="${NUM}; ${upDown(c.changePct)}">${pct(c.changePct)}</td>
<td style="${NUM}">${compact(c.marketCapUsd)}</td>
</tr>`).join("");

  const shown = m.perps.slice(0, 40);
  const rest = m.perps.length - shown.length;
  const perps = shown.map((p) => `<tr style="${ROW}">
<th scope="row" style="${NAME}">${esc(p.symbol)} perp${p.paper ? "" : `<span style="margin-left: 10px; font-family: ${MONO}; font-size: 10px; font-weight: 400; color: #67636B">house money only</span>`}</th>
<td style="${BIG}">${price(p.price)}</td>
<td style="${NUM}; ${upDown(p.changePct)}">${pct(p.changePct)}</td>
<td style="${NUM}">${compact(p.volumeUsd)}</td>
</tr>`).join("");

  // A prediction shows while the ai could buy it: a real price, within 5c of its sell price, and more than a minute
  // before its market closes.
  const open = ([buy, sell]: number[]) => buy >= 0.005 && buy < 0.995 && sell > 0 && buy - sell <= SETTINGS.predSpreadMax + 1e-9;
  const side = (label: string, v: number[]) => (open(v) ? `<span style="display: inline-flex; align-items: baseline; gap: 8px"><span style="font-family: ${MONO}; font-size: 12px; color: #67636B">${label}</span><span style="font-size: 18px">${cents(v[0])}</span></span>` : "");
  const preds = m.predictions
    .map((e) => ({ ...e, markets: e.markets.filter((k) => (!k.closes || k.closes - s.now > SETTINGS.predLastBuySeconds) && (open(k.yes) || open(k.no))) }))
    .filter((e) => e.markets.length)
    .map((e) => {
      const closes = Math.min(...e.markets.map((k) => k.closes || Infinity));
      return `<div style="margin-top: 36px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 24px"><h3 style="margin: 0; font-size: 20px; font-weight: 300; letter-spacing: -0.01em">${esc(e.title)}</h3>${closes < Infinity ? `<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">closes in ${span(closes - s.now, 2)}</span>` : ""}</div>
<div style="margin-top: 12px; border-bottom: 1px solid #D9D3C9">${e.markets.map((k) => `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 32px; padding: 14px 0; border-top: 1px solid #D9D3C9">
<span style="flex: 1 1 260px; min-width: 0; font-weight: 500">${esc(k.title)}</span>
<span style="display: inline-flex; flex-wrap: wrap; gap: 0 28px">${side("yes", k.yes)}${side("no", k.no)}</span>
</div>`).join("")}</div>
</div>`;
    })
    .join("");

  // Sections are numbered in the order shown. Coins show only while they can be bought somewhere.
  let n = 0;
  const no = () => String(++n).padStart(2, "0");
  return page(header(s, "markets") + top + (!coinsOpen ? "" : `
<section aria-label="Memes on solana" style="margin-top: 96px">
${head(no(), "/solana.svg", "memes, stocks and tokens on solana", "the top ones on coingecko. swapped on jupiter.")}
${table(["coin", "price", "today", "market cap"], coins)}
<p style="margin: 20px 0 0; max-width: 760px; font-size: 15px">only these coins can be bought, so nobody can make a coin and rug an account with it. steady: the top 100 coins by market cap and the top tokenized stocks that live on solana. hardcore: the top 50 solana memes, on a hardcore seat. a coin also needs $100,000 in its pools.</p>
<p style="margin: 8px 0 0; font-family: ${MONO}; font-size: 11px; color: #67636B">data by coingecko</p>
</section>
`) + `
<section aria-label="Perps on phoenix" style="margin-top: 96px">
${head(no(), "/phoenix.png", "perps on phoenix", `long or short, up to phoenix's limit for each market and ${RULES.maxX}x the account in all. a steady evaluation and steady house money: ${RULES.steadyX}x.`)}
${table(["market", "price", "today", "volume, today"], perps)}
${rest > 0 ? `<p style="margin: 16px 0 0; font-family: ${MONO}; font-size: 12px; color: #67636B">and ${rest} more on phoenix.</p>` : ""}
</section>

<section aria-label="Prediction markets" style="margin-top: 96px">
${head(no(), "/jupiter.svg", "predictions on jupiter", "yes or no on real events. on paper trading only, for now. a share pays $1 if it comes true.")}
${preds || `<p style="margin: 28px 0 0; color: #67636B">no open markets right now.</p>`}
</section>`);
}
