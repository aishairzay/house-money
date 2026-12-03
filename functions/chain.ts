// Calls the chain function (the engine's wallet). See chain-src/chain.ts.
const URL_ = "https://housemoney-api.bounded.page/chain";
const at = () => Math.floor(Date.now() / 1000);

async function call(ctx: any, body: Record<string, any>): Promise<any> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + ctx.env.ENGINE_KEY));
  const pass = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "x-engine": pass }, body: JSON.stringify(body) });
  if (!r.ok) return { error: `the chain function answered ${r.status}` };
  return r.json();
}

// One chain write, signed by the engine. Returns "" when it landed, else the reason in plain words.
export const send = async (ctx: any, path: string, doc: Record<string, any>): Promise<string> => (await call(ctx, { op: "set", path, doc: { ...doc, at: at() } })).error || "";
export const engineAddress = async (ctx: any): Promise<string> => (await call(ctx, { op: "address" })).address || "";
export const chainQuery = async (ctx: any, path: string, name: string): Promise<any> => (await call(ctx, { op: "query", path, name })).value ?? null;
export const chainGet = async (ctx: any, path: string): Promise<any> => (await call(ctx, { op: "get", path })).doc ?? null;

// Live reads of one account: the USDC it holds and its Phoenix value (both in millionths), and its address.
export async function desk(ctx: any, acct: string) {
  const q = (name: string) => chainQuery(ctx, `desk/${acct}`, name);
  const [usdc, perps, address] = await Promise.all([q("usdc"), q("perpsUsd"), q("address")]);
  return { usdcMicro: Number(usdc ?? 0), perpsMicro: Number(perps ?? 0), address: String(address ?? "") };
}

// Phoenix's own sign-up for a new account, paid by the engine wallet. Returns "" when it landed.
export const phoenixSignup = async (ctx: any, authority: string): Promise<string> => (await call(ctx, { op: "phoenixSignup", authority })).error || "";
