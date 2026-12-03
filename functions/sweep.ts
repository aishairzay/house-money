// Runs every minute. It asks the public API to judge ranked accounts nobody is calling.
// The API does the work under its own rules, so this function needs no write access of its own.
export default async function sweep(_args: any, ctx: any) {
  const r = await fetch(`https://functions.bounded.sh/apps/${ctx.appId}/api/sweep`);
  return { ok: r.ok, status: r.status };
}
