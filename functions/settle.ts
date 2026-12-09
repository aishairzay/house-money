// The scheduled checks' queued job: one account's turn, or the turns of a list of accounts (the platform lets a check
// queue only 10 jobs, so accounts share them). It runs as the api's own principal, so the same rules hold. Throwing
// leaves the job to the queue to run again; a job that keeps failing is what the platform reports.
import { settleMany } from "./api";
export default async function settle(args: any, ctx: any) {
  return settleMany(ctx, Array.isArray(args?.botIds) ? args.botIds.map(String) : [String(args?.botId || "")]);
}
