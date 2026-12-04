// Runs every minute (`schedule.every` on waiting/$id in policy.json). It asks the public API to queue a check for each
// house-money account holding positions and each account that holds waiting orders. With none, that is two reads.
export default async function waitsweep() {
  const r = await fetch(`https://housemoney-api.bounded.page/api/sweep?for=waiting`);
  if (!r.ok) throw new Error(`the waiting check answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return { ok: true };
}
