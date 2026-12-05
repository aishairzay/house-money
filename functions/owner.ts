// The owner's buttons on the site. The rule on this function in policy.json lets in only the signed-in owner of
// args.bot, and the function then writes as the app (actAs). So nothing is signed, and the api knows it is the owner.
import { serve } from "./api";
export default async function owner(args: any, ctx: any) {
  const { bot, route, ...rest } = args;
  const r = await serve(new Request(`https://x/o/${encodeURIComponent(bot)}/${encodeURIComponent(route)}?${new URLSearchParams(rest)}`), ctx, String(bot));
  return { text: await r.text() };
}
