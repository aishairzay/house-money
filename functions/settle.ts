// One account's turn in the scheduled check, as a queued job. It runs as the api's own principal, so the same rules
// hold. Throwing leaves the job to the queue to run again; a job that keeps failing is what the platform reports.
import { settleOne } from "./api";
export default async function settle(args: any, ctx: any) {
  return settleOne(ctx, String(args?.botId || ""));
}
