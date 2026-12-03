// Walks the money rules on the simulator app with two local keys: a person's wallet and the engine.
// Usage: node scripts/sim.mjs <person key file> <engine key file>
import fs from "node:fs";
import { init, createWalletClient } from "@bounded-sh/server";
const APP = "66083f57734a8e03028f0c5b";
const key = (f) => fs.readFileSync(f, "utf8").trim();
await init({ appId: APP });
const person = await createWalletClient({ keypair: key(process.argv[2]) });
const engine = await createWalletClient({ keypair: key(process.argv[3]) });
const at = () => Math.floor(Date.now() / 1000);
const seat = "s" + at();
const SOL = "71Si24E4uc3oCaPbPZTozC1ptSNNqygjjebxSmErSsC2";
const step = async (label, who, path, doc) => {
  try {
    const r = await who.set(path, doc);
    const row = await who.get(path).catch(() => null);
    const ok = row ? (row._error_message ? "HOOK FAILED: " + row._error_message : row._hook_completed === row._transaction_hash ? "landed" : "pending") : "no row (passthrough)";
    console.log(label.padEnd(34), ok, JSON.stringify(r ?? null).slice(0, 160));
  } catch (e) { console.log(label.padEnd(34), "REFUSED", String(e?.message ?? e).slice(0, 200)); }
};
const desk = async (acct) => { for (const q of ["usdc", "perpsUsd", "address"]) try { console.log("  desk", acct, q, JSON.stringify(await engine.runQuery?.(`desk/${acct}`, q))); } catch (e) { console.log("  desk", q, "error", String(e?.message).slice(0, 120)); } };
console.log("person", person.address, "engine", engine.address, "seat", seat);
await step("seat, wrong fee", person, `seats/${seat}x`, { botId: "111", owner: person.address, stack: 100e6, tier: "standard", fee: 1e6, at: at() });
await step("seat, standard $5", person, `seats/${seat}`, { botId: "111", owner: person.address, stack: 100e6, tier: "standard", fee: 5e6, at: at() });
await step("fund by a stranger", person, `funds/${seat}`, { at: at() });
await step("house topped up by engine wallet", engine, `seats/${seat}h`, { botId: "house", owner: engine.address, stack: 1000e6, tier: "wide", fee: 100e6, at: at() });
await step("fund by engine", engine, `funds/${seat}`, { at: at() });
await desk(seat);
await step("margin in $30", engine, `margin/${seat}/m/1`, { dir: "in", amount: 30e6, at: at() });
await step("long 10 lots", engine, `perps/${seat}/p/1`, { kind: "long", market: SOL, lots: 10, at: at() });
await step("trade by a stranger", person, `perps/${seat}/p/2`, { kind: "long", market: SOL, lots: 10, at: at() });
await step("close", engine, `perps/${seat}/p/3`, { kind: "close", market: SOL, lots: 10, side: 1, at: at() });
await step("margin out", engine, `margin/${seat}/m/2`, { dir: "out", at: at() });
await desk(seat);
await step("payout with no profit", person, `payouts/${seat}/p/1`, { profit: 1e6, at: at() });
await step("own account: margin in", person, `margin/${person.address}/m/1`, { dir: "in", amount: 20e6, at: at() });
await step("own account: long", person, `perps/${person.address}/p/1`, { kind: "long", market: SOL, lots: 5, at: at() });
await step("someone else's own account", engine, `perps/${person.address}/p/2`, { kind: "long", market: SOL, lots: 5, at: at() });
await step("return seat to house", engine, `returns/${seat}/r/1`, { at: at() });
await desk(seat); await desk("house");
process.exit(0);
