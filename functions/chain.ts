// Calls the chain function (the engine's wallet). See chain-src/chain.ts.
import chainFn from "../chain-src/chain";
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
export const chainQuery = async (ctx: any, path: string, name: string, args: Record<string, any> = {}): Promise<any> => (await call(ctx, { op: "query", path, name, args })).value ?? null;
// What an address is worth on Phoenix, in millionths of a dollar.
export const perpsValue = async (ctx: any, addr: string): Promise<any> => (addr ? chainQuery(ctx, "perpsval/x", "usd", { addr }) : null);
export const chainGet = async (ctx: any, path: string): Promise<any> => (await call(ctx, { op: "get", path })).doc ?? null;

// Live reads of one account: the USDC it holds and its Phoenix value (both in millionths), and its address.
export async function desk(ctx: any, acct: string) {
  const q = (name: string) => chainQuery(ctx, `desk/${acct}`, name);
  const [usdc, address] = await Promise.all([q("usdc"), q("address")]);
  const perps = await perpsValue(ctx, String(address ?? ""));
  return { usdcMicro: Number(usdc ?? 0), perpsMicro: Number(perps ?? 0), address: String(address ?? "") };
}

// Phoenix's own sign-up for a new account, paid by the engine wallet. Returns "" when it landed.
export const phoenixSignup = async (ctx: any, authority: string): Promise<string> => (await call(ctx, { op: "phoenixSignup", authority })).error || "";
