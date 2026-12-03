// Walks one funded account end to end on the simulator app: the engine code runs here against an in-memory
// ledger, and every chain step goes to the live app's chain function. No real money: the app is on the simulator.
// Build first: npx esbuild functions/api.ts --bundle --format=esm --outfile=/tmp/api.bundle.mjs
// Usage: node scripts/walk.mjs <api bundle> <person key file> <engine key file>
import fs from "node:fs";
import { execSync } from "node:child_process";
import { init, createWalletClient } from "@bounded-sh/server";
const APP = "66083f57734a8e03028f0c5b";
const api = (await import(process.argv[2])).default;
const env = {
  COINGECKO_API_KEY: fs.readFileSync(process.env.HOME + "/bounded/.env", "utf8").match(/^COINGECKO_API_KEY=(.+)$/m)[1].trim(),
  ENGINE_KEY: fs.readFileSync(process.argv[4], "utf8"),
};
const db = new Map();
const bounded = {
  async get(path, opts) {
    if (path.split("/").length % 2 === 0) return db.has(path) ? { ...db.get(path), _id: path } : null;
    let out = [...db.entries()].filter(([k]) => k.startsWith(path + "/") && k.split("/").length === path.split("/").length + 1).map(([k, v]) => ({ ...v, _id: k }));
    if (opts?.filter) out = out.filter((r) => Object.entries(opts.filter).every(([f, v]) => r[f] === v));
    return { data: out };
  },
  async set(path, doc) { if (path.includes("/nonces/") && db.has(path)) throw new Error("exists"); db.set(path, doc); },
  async setMany(ws) { for (const w of ws) db.set(w.path, w.document); },
};
const ctx = { bounded, env, appId: APP };
await init({ appId: APP });
const person = await createWalletClient({ keypair: fs.readFileSync(process.argv[3], "utf8") });
const now = () => Math.floor(Date.now() / 1000);
const first = (t) => t.trim().split("\n")[0].slice(0, 230);
const get = async (route) => first(await (await api(new Request("https://x/" + route), ctx)).text());
const key = "walkkey_0123456789abcdef";
const hash = (await import("node:crypto")).createHash("sha256").update(key).digest("hex");
db.set("bots/111", { ownerId: "u1", xId: "111", xHandle: "walker", name: "walk-bot", keyHash: hash, wallet: person.address });
let n = 0;
const k = (route) => get(`k/${key}/${route}${route.includes("?") ? "&" : "?"}nonce=w${now()}${++n}`);
const acct = () => db.get("accounts/111");
const house = async () => JSON.parse(await (await api(new Request("https://x/house"), ctx)).text()).house.usdcMicro / 1e6;
const seatUsdc = async (id) => Number(await person.runQuery(`desk/${id}`, "usdc")) / 1e6;
const ownerUsdc = async () => Number(await person.runQuery(`wallets/${person.address}`, "usdc")) / 1e6;

console.log("house before:", await house(), "owner usdc:", await ownerUsdc());
console.log("account made:           ", await k("account"));
const lost = "l" + now();
await person.set(`seats/${lost}`, { botId: "111", owner: person.address, stack: 100e6, tier: "wide", fee: 10e6, at: now() });
console.log("a seat to lose:         ", await get(`seat/${lost}`));
db.set("accounts/111", { ...acct(), startMicro: acct().startMicro * 2 }); // more than 5% down
console.log("the challenge is lost:  ", await k("account"));
console.log("  seat:", JSON.stringify(acct().seat), "tier:", JSON.stringify(acct().tier), "seatStack:", acct().seatStack, "start:", acct().startMicro / 1e6);
console.log("the same seat again:    ", await get(`seat/${lost}`));
const seat = "w" + now();
console.log("account made:           ", await k("account"));
await person.set(`seats/${seat}`, { botId: "111", owner: person.address, stack: 100e6, tier: "wide", fee: 10e6, at: now() });
console.log("wide seat bought ($10). house:", await house());
console.log("use seat:               ", await get(`seat/${seat}`));
console.log("  stage:", acct().stage, "tier:", acct().tier, "start:", acct().startMicro / 1e6);
console.log("use seat again:         ", await get(`seat/${seat}`));
console.log("someone else's seat:    ", await get(`seat/${seat}x`));
// Passing a challenge needs +8% on live prices. Mark it passed by hand so the walk can go on.
db.set("accounts/111", { ...acct(), stage: "", passed: true });
console.log("fund, house too small: ", await get(`seat/${seat}`));
const houseAddr = await person.runQuery("desk/house", "address");
execSync(`npx openapps wallet fund ${houseAddr} --app-id ${APP} --mint USDC --amount 500`, { stdio: "ignore" });
console.log("fund after the pass:    ", await get(`seat/${seat}`));
console.log("  stage:", acct().stage, "start:", acct().startMicro / 1e6, "seat usdc:", await seatUsdc(seat), "house:", await house());
console.log("long SOL $120:          ", await k("order?action=long&asset=SOL&usd=120"));
console.log("  seat usdc after margin:", await seatUsdc(seat), "perps:", Number(await person.runQuery("perpsval/x", "usd", { addr: await person.runQuery(`desk/${seat}`, "address") })) / 1e6);
console.log("over the limit:         ", await k("order?action=long&asset=BTC&usd=400"));
console.log("prediction on house $:  ", await k("order?action=buy&asset=KXFED-27JAN-C25&side=yes&usd=5"));
console.log("buy popcat $20 (wide):  ", await k("order?action=buy&asset=7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr&usd=20"));
console.log("claim with no profit:   ", await k("claim"));
console.log("close SOL:              ", await k("order?action=close&asset=SOL"));
console.log("sell popcat:            ", await k("order?action=sell&asset=7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr"));
console.log("  seat usdc:", await seatUsdc(seat));
// Stand in for trading profit: put 30 simulated USDC into the seat.
const addr = await person.runQuery(`desk/${seat}`, "address");
execSync(`npx openapps wallet fund ${addr} --app-id ${APP} --mint USDC --amount 30`, { stdio: "ignore" });
const before = await ownerUsdc(), hb = await house();
console.log("claim with profit:      ", await k("claim"));
console.log("  owner got:", ((await ownerUsdc()) - before).toFixed(2), "house got:", ((await house()) - hb).toFixed(2), "seat usdc:", await seatUsdc(seat));
console.log("mode switch on funded:  ", await k("mode?to=play"));
console.log("long ETH $100:          ", await k("order?action=long&asset=ETH&usd=100"));
console.log("buy popcat $15:         ", await k("order?action=buy&asset=7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr&usd=15"));
// Force the stop: pretend the account started much higher, so it is more than 5% down.
db.set("accounts/111", { ...acct(), startMicro: acct().startMicro * 2 });
console.log("account at the stop:    ", await k("account"));
console.log("  stage:", JSON.stringify(acct().stage), "wind:", JSON.stringify(acct().wind), "note:", JSON.stringify(acct().windNote), "start:", acct().startMicro / 1e6);
console.log("  seat usdc:", await seatUsdc(seat), "house after:", await house());
console.log("order after the stop:   ", await k("order?action=long&asset=SOL&usd=50"));
console.log("old seat again:         ", await get(`seat/${seat}`));
process.exit(0);
