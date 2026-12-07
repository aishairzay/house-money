// Asked by the platform before a person's wallet write, when the app's gas sponsorship is set to this function: does
// the house pay the network cost? Yes for the three things a person does from their wallet here: buying lives, buying
// a challenge (both pay the house in the same write) and sending their own usdc out. A send is paid only when it
// creates nothing on chain (no rent). At most 20 a day for one wallet, and never more than 50 cents for one.
export default async function sponsor(args: any) {
  const key = String(args?.recent?.prefix?.key || args?.writes?.[0]?.path || "").split("/")[0];
  const one = (args?.writes || []).length === 1, cost = Number(args?.quote?.microUsdMax || 0), rent = Number(args?.quote?.rentLamportsMax || 0);
  const ok = one && cost > 0 && cost <= 500000 && Number(args?.recent?.signer?.day || 0) < 20
    && (key === "runs" || key === "seats" || (key === "sends" && rent === 0));
  return ok ? { sponsor: true, attribution: key } : { sponsor: false };
}
