// The engine's own wallet, as its own small function. It signs every chain write the engine makes: funding a
// seat, a funded account's trades, payouts and returns. policy.json decides what that wallet may do; this only
// signs and sends. Only the api function can call it: both hold the engine key and the call carries its hash.
// Built into functions/chainfn.mjs by `npm run build:chain` (the server SDK has to be bundled for this runtime).
import { init, createWalletClient } from "@bounded-sh/server";

let wallet: any = null;
async function engine(ctx: any) {
  if (!wallet) {
    await init({ appId: ctx.appId });
    wallet = await createWalletClient({ keypair: ctx.env.ENGINE_KEY });
  }
  return wallet;
}
export async function passOf(key: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + key));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

export default async function chain(req: Request, ctx: any) {
  if (req.headers.get("x-engine") !== (await passOf(ctx.env.ENGINE_KEY))) return json({ error: "not for you" }, 401);
  const b: any = await req.json();
  try {
    const w = await engine(ctx);
    if (b.op === "address") return json({ address: w.address });
    if (b.op === "get") return json({ doc: await w.get(b.path).catch(() => null) });
    if (b.op === "query") return json({ value: await w.runQuery(b.path, b.name).catch(() => null) });
    if (b.op === "set") {
      const r: any = await w.set(b.path, b.doc);
      // The simulator stores a row even when the step failed and says so on the row. A real chain refuses instead.
      const seen = r?.observation?.documents?.[0]?.document ?? r?.requestedDocuments?.[0]?.document;
      return json({ error: seen?._error_message ? String(seen._error_message).split("\n")[0].slice(0, 200) : "", tx: seen?._transaction_hash ?? r?.transactionId ?? "" });
    }
    return json({ error: "unknown op" }, 400);
  } catch (e: any) {
    return json({ error: String(e?.message ?? e).split("\n")[0].slice(0, 200) || "the chain refused it" });
  }
}

// Never called. It only makes the build cut these two libraries into their own files: one file may be at most 512 KB.
export const split = () => [import("@solana/web3.js"), import("@solana/kit")];
