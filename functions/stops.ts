// The house's own stops on a funded account. Every perp carries a stop on Phoenix, which closes the position by itself
// when its price is reached, with nobody watching. They sit just past where the account reaches its line: stopPastPct of
// the price further than the point where every open perp, closed from where prices are now with fees paid, leaves the
// account at its line. The minute check closes an account at its line; the stop is for a fall faster than that, and
// ends the account too. What is lost past the line is the house's loss.
import { SETTINGS } from "./lib";
import type { PerpMarket } from "./venues";

export type Stop = { trigger: number; exec: number }; // phoenix ticks
// aiStop and aiTake are the ai's own stop-loss and take-profit for the whole position, as prices (0 for none).
type Perp = { asset: string; side: string; mark: number; valueMicro: number; stopTick?: number; aiStop?: number; aiTake?: number };

// How far past its trigger a stop may fill: stopGapPct, or a quarter of the way to the trigger when that is wider.
const gapOf = (reach: number) => Math.max(SETTINGS.stopGapPct / 100, reach / 4);
// What a stop loses when it fills at its trigger, as a share of its position's size now: the move to the trigger and
// the closing fee on what is left, which on a short has grown by that move.
const lossShare = (reach: number, fee: number) => reach * (1 + fee) + fee;

// How far every perp may move against the account before its stop, as a share of its price: the same for all of
// them, and as far as the room goes, so the room is spread over all the size at work. fee is the highest closing fee
// among them. Never more than half the price away.
export function stopReach(perps: Perp[], roomMicro: number, fee: number) {
  const size = perps.reduce((n, p) => n + Math.abs(p.valueMicro), 0);
  return size > 0 ? Math.min(0.5, (roomMicro / size - fee) / (1 + fee)) : 0.5;
}

// The most size an open can add when its stops are to fit: roomMicro is the room before it, otherMicro the perp size
// already at work, openShare what getting in costs as a share of the size (the fee, and the fill's distance from the mark).
export const mostSize = (roomMicro: number, otherMicro: number, fee: number, openShare: number) => {
  const k = lossShare(SETTINGS.stopMinPct / 100, fee);
  return (roomMicro - k * otherMicro) / (k + openShare);
};

// One perp's stop. Phoenix holds one stop for a position, so it is the house's or the ai's own stop-loss, whichever is
// nearer the price. Phoenix fills it at the execution price or better, or not at all, so the execution price sits past
// the trigger by gapOf. `reach` is the way to the line; the house's trigger sits stopPastPct past it.
export function stopFor(p: Perp, market: PerpMarket | undefined, reach: number): Stop | null {
  if (!market?.tick || !(p.mark > 0)) return null;
  const long = p.side === "long", at = p.mark * market.tick, gap = Math.max(1, Math.floor(at * gapOf(reach)));
  const far = reach + SETTINGS.stopPastPct / 100;
  let trigger = long ? Math.ceil(at * (1 - far)) : Math.floor(at * (1 + far));
  const own = (p.aiStop || 0) > 0 ? (long ? Math.floor(p.aiStop! * market.tick) : Math.ceil(p.aiStop! * market.tick)) : 0;
  if (own && (long ? own > trigger && own < Math.round(at) : own < trigger && own > Math.round(at))) trigger = own;
  const exec = long ? trigger - gap : trigger + gap;
  return trigger >= 1 && exec >= 1 && (long ? trigger < Math.round(at) : trigger > Math.round(at)) ? { trigger, exec } : null;
}

// The ai's take-profit on Phoenix: at its price, filled no worse than stopGapPct past it.
export function takeFor(p: Perp, market: PerpMarket | undefined): Stop | null {
  if (!market?.tick || !((p.aiTake || 0) > 0)) return null;
  const long = p.side === "long", at = p.mark * market.tick, off = Math.ceil((at * SETTINGS.stopGapPct) / 100);
  const trigger = long ? Math.floor(p.aiTake! * market.tick) : Math.ceil(p.aiTake! * market.tick);
  const exec = long ? trigger - off : trigger + off;
  return exec >= 1 && (long ? trigger > at : trigger < at) ? { trigger, exec } : null;
}

// Is the stop this position already has at least as near the price as `s`?
export const covers = (p: Perp, s: Stop) => (p.stopTick || 0) > 0 && (p.side === "long" ? p.stopTick! >= s.trigger : p.stopTick! <= s.trigger);

// The stops a set of perps needs for the room it has: the ones to place, or why it cannot be done.
// tight is true when the room is too small for the size, rather than a stop that could not be worked out.
export function planStops(perps: Perp[], roomMicro: number, markets: PerpMarket[]): { stops: { p: any; s: Stop }[]; why: string; tight: boolean; fee: number } {
  const fee = Math.max(0, ...perps.map((p) => markets.find((x) => x.symbol === p.asset)?.takerFee || 0));
  const reach = stopReach(perps, roomMicro, fee), stops: { p: any; s: Stop }[] = [];
  if (reach < SETTINGS.stopMinPct / 100) return { stops, why: `the stops would sit ${Math.max(0, reach * 100).toFixed(2)}% from the price, under the ${SETTINGS.stopMinPct}% they need`, tight: true, fee };
  for (const p of perps) {
    const s = stopFor(p, markets.find((x) => x.symbol === p.asset), reach);
    if (!s) return { stops, why: `a stop for ${p.asset} could not be worked out`, tight: false, fee };
    stops.push({ p, s });
  }
  return { stops, why: "", tight: false, fee };
}
