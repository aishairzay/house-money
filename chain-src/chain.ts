// The engine's own wallet, as its own small function. It signs every chain write the engine makes: funding a
// seat, a funded account's trades, payouts and returns. policy.json decides what that wallet may do; this only
// signs and sends. Only the api function can call it: both hold the engine key and the call carries its hash.
// Built into functions/chainfn.mjs by `npm run build:chain` (the server SDK has to be bundled for this runtime).
import { init, createWalletClient } from "@bounded-sh/server";
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { Buffer } from "buffer";

// The signing library is built for browsers and refuses to sign unless the page says it is a secure context. A
// function is not a page and says nothing, so the engine's every signature was refused. It runs on the platform's
// own servers over https: say so.
(globalThis as any).isSecureContext = true;

let wallet: any = null;
async function engine(ctx: any) {
  if (!wallet) {
    // CHAIN is "simulator" while the app runs on the simulator, and "solana_mainnet" once it has moved to mainnet.
    await init({ appId: ctx.appId, ...(ctx.env.CHAIN === "solana_mainnet" ? { chain: ctx.env.CHAIN, rpcUrl: ctx.env.RPC_URL } : {}) } as any);
    wallet = await createWalletClient({ keypair: ctx.env.ENGINE_KEY });
  }
  return wallet;
}
export async function passOf(key: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + key));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Phoenix lets a new account place orders but not post margin until Phoenix's own sign-up lands for it
// (docs.phoenix.trade/sdk/register). Phoenix returns the instructions; the engine wallet pays for the account
// (about 0.03 SOL) and signs as fee payer; Phoenix adds its own signature and sends it. Mainnet only.
const PHOENIX = "https://perp-api.phoenix.trade", PHOENIX_PROGRAM = "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih";
async function post(url: string, body: any) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
async function phoenixSignup(ctx: any, authority: string, dry: boolean) {
  const RPC = ctx.env.RPC_URL;
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(ctx.env.ENGINE_KEY)));
  const me = payer.publicKey.toBase58();
  const built: any = await post(`${PHOENIX}/v1/exchange/build-register-ixs`, { traderAuthority: authority, txFeePayer: me });
  const ixs: any[] = Array.isArray(built?.instructions) ? built.instructions : [];
  if (!ixs.length || ixs.length > 4) throw new Error("phoenix returned no usable sign-up");
  for (const ix of ixs) {
    // Sign nothing that is not Phoenix's own, and nothing that asks anyone but the engine or Phoenix to sign.
    if (ix.programId !== PHOENIX_PROGRAM) throw new Error("phoenix sign-up holds an instruction that is not its own");
    for (const k of ix.keys) if (k.isSigner && k.pubkey !== me && k.pubkey !== built.traderOnboarder) throw new Error("phoenix sign-up names an unexpected signer");
  }
  const bh: any = await post(RPC, { jsonrpc: "2.0", id: 1, method: "getLatestBlockhash", params: [{ commitment: "confirmed" }] });
  const message = new TransactionMessage({
    payerKey: payer.publicKey, recentBlockhash: bh.result.value.blockhash,
    instructions: ixs.map((ix) => new TransactionInstruction({ programId: new PublicKey(ix.programId), keys: ix.keys.map((k: any) => ({ pubkey: new PublicKey(k.pubkey), isSigner: !!k.isSigner, isWritable: !!k.isWritable })), data: Buffer.from(ix.data) })),
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  tx.sign([payer]);
  // dry: everything up to here is built and signed, and nothing is sent. For checking this path without spending.
  if (dry) return `dry run: ${ixs.length} phoenix instructions, ${tx.serialize().length} bytes, signed by ${me}, not sent`;
  await post(`${PHOENIX}/v1/exchange/send-register-ixs`, { transaction: Buffer.from(tx.serialize()).toString("base64"), traderAuthority: authority, txFeePayer: me, maxPositions: 128, traderPdaIndex: 0, traderSubaccountIndex: 0 });
  const sig = bs58(tx.signatures[0]);
  for (let i = 0; i < 20; i++) {
    const st: any = await post(RPC, { jsonrpc: "2.0", id: 1, method: "getSignatureStatuses", params: [[sig]] });
    const v = st?.result?.value?.[0];
    if (v?.err) throw new Error("the phoenix sign-up failed on chain");
    if (v?.confirmationStatus === "confirmed" || v?.confirmationStatus === "finalized") return sig;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("the phoenix sign-up was not confirmed in time");
}
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function bs58(buf: Uint8Array) {
  let n = 0n, out = "";
  for (const b of buf) n = n * 256n + BigInt(b);
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of buf) { if (b) break; out = "1" + out; }
  return out;
}
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

export default async function chain(req: Request, ctx: any) {
  if (req.headers.get("x-engine") !== (await passOf(ctx.env.ENGINE_KEY))) return json({ error: "not for you" }, 401);
  const b: any = await req.json();
  try {
    const w = await engine(ctx);
    if (b.op === "address") return json({ address: w.address });
    if (b.op === "get") return json({ doc: await w.get(b.path).catch(() => null) });
    // A read that fails answers with an error, so "could not be read" is never taken for zero.
    if (b.op === "query") return json({ value: await w.runQuery(b.path, b.name, b.args || {}) });
    if (b.op === "phoenixSignup") return json({ tx: await phoenixSignup(ctx, b.authority, !!b.dry) });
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
