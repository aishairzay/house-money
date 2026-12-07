// Calls the chain function (the engine's wallet). See chain-src/chain.ts.
import chainFn from "../chain-src/chain";
import { phoenixValue } from "./venues";
const URL_ = "https://housemoney-api.bounded.page/chain";
const at = () => Math.floor(Date.now() / 1000);

// The chain code runs inside this function: a function that was itself reached over the web cannot make another
// web call to its own app (the platform answers 522), which is what the scheduled check would need.
async function call(ctx: any, body: Record<string, any>): Promise<any> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + ctx.env.ENGINE_KEY));
  const pass = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    const r = await chainFn(new Request(URL_, { method: "POST", headers: { "content-type": "application/json", "x-engine": pass }, body: JSON.stringify(body) }), ctx);
    if (!r.ok) return { error: `the chain code answered ${r.status}: ${(await r.text()).slice(0, 200)}` };
    return await r.json();
  } catch (e: any) {
    return { error: `the chain code failed: ${String(e?.message || e).slice(0, 200)}` };
  }
}

// One chain write, signed by the engine. Returns "" when it landed, else the reason in plain words.
export const send = async (ctx: any, path: string, doc: Record<string, any>): Promise<string> => (await call(ctx, { op: "set", path, doc: { ...doc, at: at() } })).error || "";
// The engine wallet's address, or why it could not be read.
export const engineState = async (ctx: any): Promise<{ address?: string; error?: string }> => call(ctx, { op: "address" });
export const engineAddress = async (ctx: any): Promise<string> => (await call(ctx, { op: "address" })).address || "";
const read = (ctx: any, path: string, name: string, args: Record<string, any> = {}): Promise<any> => call(ctx, { op: "query", path, name, args });
export const chainQuery = async (ctx: any, path: string, name: string, args: Record<string, any> = {}): Promise<any> => (await read(ctx, path, name, args)).value ?? null;
// A live amount. The chain answers 0 when there is nothing there, so null means the read itself failed.
export const chainNumber = async (ctx: any, path: string, name: string, args: Record<string, any> = {}): Promise<number | null> => { const r = await read(ctx, path, name, args); return r.error || r.value == null ? null : Number(r.value); };
// What an address is worth on Phoenix, in millionths of a dollar.
export const perpsValue = async (ctx: any, addr: string): Promise<any> => (addr ? chainQuery(ctx, "perpsval/x", "usd", { addr }) : null);
export const chainGet = async (ctx: any, path: string): Promise<any> => (await call(ctx, { op: "get", path })).doc ?? null;

// Live reads of one account: the USDC it holds and its Phoenix value (both in millionths), and its address.
// ok is false when a read failed: the amounts are then not zeros to act on.
export async function desk(ctx: any, acct: string) {
  const [usdc, address] = await Promise.all([chainNumber(ctx, `desk/${acct}`, "usdc"), chainQuery(ctx, `desk/${acct}`, "address")]);
  let perps = address ? await chainNumber(ctx, "perpsval/x", "usd", { addr: String(address) }) : null;
  // perpsval answers 0, not an error, when Phoenix is down or turns the engine away. A seat's 0 is taken only when
  // Phoenix's own answer agrees (under a dollar there); anything else is a failed read. The house trades nothing there.
  if (perps === 0 && acct !== "house") { const v = await phoenixValue(String(address)); perps = v != null && v < 1e6 ? v : null; }
  return { ok: usdc != null && perps != null, usdcMicro: usdc ?? 0, perpsMicro: perps ?? 0, address: String(address ?? "") };
}

// Phoenix's own sign-up for a new account, paid by the engine wallet. Returns "" when it landed.
export const phoenixSignup = async (ctx: any, authority: string): Promise<string> => (await call(ctx, { op: "phoenixSignup", authority })).error || "";
