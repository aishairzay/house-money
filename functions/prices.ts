// Background job. Fetches CoinGecko prices through the platform's pay-per-call route and caches them.
// It only runs when no CoinGecko key is set on the app (the key path fetches inline, for free).
import { now } from "./lib";

export default async function prices(args: any, ctx: any) {
  const ids = String(args?.ids || "").split(",").filter((s) => /^[a-z0-9-]{1,60}$/.test(s)).slice(0, 100);
  if (!ids.length) return { ok: false };
  const bucket = Math.floor(Date.now() / 10000);
  const res = await ctx.services.invoke(
    "X402_FETCH",
    {
      url: "https://pro-api.coingecko.com/api/v3/x402/simple/price?ids=" + encodeURIComponent(ids.join(",")) + "&vs_currencies=usd",
      method: "GET",
      maxUsd: 0.02,
    },
    { idempotencyKey: "px-" + bucket + "-" + ids.length },
  );
  const body = res?.result?.body;
  if (!body || typeof body !== "object") return { ok: false };
  const prev = await ctx.bounded.get("prices/latest");
  // map: coingecko id -> [price in usd, unix seconds it was fetched]
  let map: Record<string, [number, number]> = {};
  try { map = prev?.json ? JSON.parse(prev.json) : {}; } catch { map = {}; }
  for (const id of Object.keys(body)) if (typeof body[id]?.usd === "number") map[id] = [body[id].usd, now()];
  await ctx.bounded.set("prices/latest", { json: JSON.stringify(map), ts: now(), source: "coingecko x402" });
  return { ok: true, n: Object.keys(body).length };
}
