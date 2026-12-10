// Runs every minute (`schedule.every` on waiting/$id in policy.json). It asks the public API to queue a check for each
// house-money account holding positions or waiting orders. Paper accounts are the 5 minute check's.
export default async function waitsweep() {
  const r = await fetch(`https://housemoney-api.bounded.page/api/sweep?for=waiting`);
  if (!r.ok) throw new Error(`the waiting check answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return { ok: true };
}
