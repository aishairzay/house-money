// The house's own stops on a funded account. Every perp carries a stop on Phoenix, which closes the position by itself
// when its price is reached, with nobody watching. They are placed so that if every open perp hit its stop from where
// prices are now, the account would have lost stopSharePct of its room down to the closing line.
import { SETTINGS } from "./lib";
import type { PerpMarket } from "./venues";

export type Stop = { trigger: number; exec: number }; // phoenix ticks
// aiStop and aiTake are the ai's own stop-loss and take-profit for the whole position, as prices (0 for none).
type Perp = { asset: string; side: string; mark: number; valueMicro: number; stopTick?: number; aiStop?: number; aiTake?: number };

// How far every perp may move against the account before its stop, as a share of its price: the same for all of
// them, so the room is spread over all the size at work. Never more than half the price away.
export function stopReach(perps: Perp[], roomMicro: number) {
  const size = perps.reduce((n, p) => n + Math.abs(p.valueMicro), 0);
  return size > 0 ? Math.min(0.5, ((SETTINGS.stopSharePct / 100) * roomMicro) / size) : 0.5;
}

// One perp's stop. Phoenix holds one stop for a position, so it is the house's or the ai's own stop-loss, whichever is
// nearer the price. Phoenix fills it at the execution price or better, or not at all, so the execution price sits past
// the trigger: by the rest of the room when that is wide enough to fill, else by stopGapPct, which can end past the line.
export function stopFor(p: Perp, market: PerpMarket | undefined, reach: number): Stop | null {
  if (!market?.tick || !(p.mark > 0)) return null;
  const gap = Math.max(SETTINGS.stopGapPct / 100, reach / 4), long = p.side === "long", at = p.mark * market.tick;
  let trigger = long ? Math.floor(at * (1 - reach)) : Math.ceil(at * (1 + reach));
  const own = (p.aiStop || 0) > 0 ? (long ? Math.floor(p.aiStop! * market.tick) : Math.ceil(p.aiStop! * market.tick)) : 0;
  if (own && (long ? own > trigger && own < Math.round(at) : own < trigger && own > Math.round(at))) trigger = own;
  const exec = long ? trigger - Math.ceil(at * gap) : trigger + Math.ceil(at * gap);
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
export function planStops(perps: Perp[], roomMicro: number, markets: PerpMarket[]): { stops: { p: any; s: Stop }[]; why: string } {
  const reach = stopReach(perps, roomMicro), stops: { p: any; s: Stop }[] = [];
  if (reach < SETTINGS.stopMinPct / 100) return { stops, why: `the stops would sit ${(reach * 100).toFixed(2)}% from the price, under the ${SETTINGS.stopMinPct}% they need` };
  for (const p of perps) {
    const s = stopFor(p, markets.find((x) => x.symbol === p.asset), reach);
    if (!s) return { stops, why: `a stop for ${p.asset} could not be worked out` };
    stops.push({ p, s });
  }
  return { stops, why: "" };
}
