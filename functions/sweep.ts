// Runs every 15 minutes (the cadence is `schedule.every` in policy.json). It asks the public API to judge ranked accounts nobody is calling.
// The API does the work under its own rules, so this function needs no write access of its own.
// It uses the app's own api host: a function cannot reach functions.bounded.sh (the platform answers 522).
export default async function sweep() {
  const r = await fetch(`https://housemoney-api.bounded.page/api/sweep`);
  if (!r.ok) throw new Error(`sweep answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return { ok: true };
}
