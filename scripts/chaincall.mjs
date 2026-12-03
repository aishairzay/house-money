// Calls the chain function directly with the engine key on this machine. For checking it by hand.
// Usage: node scripts/chaincall.mjs <engine key file> '<json body>'
import fs from "node:fs";
import crypto from "node:crypto";
const key = fs.readFileSync(process.argv[2], "utf8");
const pass = crypto.createHash("sha256").update("chain:" + key).digest("hex");
for (const base of ["https://housemoney-api.bounded.page/chain", "https://functions.bounded.sh/apps/66083f57734a8e03028f0c5b/chain"]) {
  const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json", "x-engine": pass }, body: process.argv[3] });
  console.log(base, r.status, (await r.text()).slice(0, 400));
}
