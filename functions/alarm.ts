// Fails on purpose. The engine queues this when something went wrong that a person or the app's agent should look
// at: the platform counts a failing function and shows it to the agent. The full note is in the `alarms` collection.
export default async function alarm(args: any) {
  throw new Error(`house money alarm (${args?.kind || "unknown"}): ${String(args?.text || "").slice(0, 300)}. see alarms/${args?.id || ""}`);
}
