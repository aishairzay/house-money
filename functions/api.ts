// The bot API. One public HTTP function that an AI (or the dashboard) drives with a bot key.
// Every write goes through the app's rules: the size limit and the stop are in policy.json, not here.
import { SETTINGS, OPEN, coinsOpen, RANKS, CLIPS, moveSlug, sessionMove, rankAt, winPct, fundedName, tierName, capX, windowOf, levX, now, rows, usd } from "./lib";
import { chainGet, chainNumber, chainQuery, desk, engineAddress, engineState, perpsValue, phoenixSignup, send } from "./chain";
import { COINS, USDC, coin, isPredId, jupQuote, listed, marketsBoard, marks, mintOf, perpAway, perpBook, perpMarkets, perpCoins, phoenixPositions, predFee, predMarket, predTitle, walk } from "./venues";
import { covers, mostSize, planStops, takeFor, type Stop } from "./stops";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-bot-key",
};
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const text = (s: string, status = 200) => new Response(s, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });
// A reply that is the same for everyone and changes slowly says how long a shared cache in front of the engine may
// answer with it, so a repeat call does not run the engine. A browser still asks every time. A bot's own pages and
// anything that acts never say this.
const kept = (res: Response, seconds: number) => { res.headers.set("cache-control", `public, max-age=0, s-maxage=${seconds}`); return res; };

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- accounts ----------
// A bot has many links, one for each ai its owner connected (links/<hash of the key>). A link carries the name the ai
// gave itself, and the owner can turn it off. A bot connected before links existed still answers to its own keyHash.
// A link's name is text an ai wrote and other ais read: only short lowercase names get through.
const aiName = (s: any) => String(s || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);
const linksOf = async (ctx: any, botId: string) => rows(await ctx.bounded.get("links", { filter: { botId }, limit: 50 }));
const hashOf = (l: any) => String(l._id || l.pathId || "").split("/").pop() || "";
// A name no other live link of the bot has, so "who did it" names one ai.
function freeName(name: string, others: any[]) {
  const taken = new Set(others.filter((l) => !l.off).map((l) => aiName(l.name)));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name.slice(0, 17)}-${i}`)) return `${name.slice(0, 17)}-${i}`;
}
async function loadBot(ctx: any, key: string) {
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(key || "")) return null;
  const hash = await sha256(key);
  const [link, old] = await Promise.all([ctx.bounded.get(`links/${hash}`), ctx.bounded.get("bots", { filter: { keyHash: hash }, limit: 2 })]);
  const found = rows(old).filter((b: any) => b.keyHash === hash);
  // Two bots holding one key can only happen if someone connected another person's link to their own bot: refuse both.
  const ids = new Set<string>(found.map((b: any) => String(b._id || b.pathId || "").split("/").pop()));
  if (link) ids.add(String(link.botId));
  if (ids.size !== 1) return null;
  const botId = [...ids][0];
  // The bot and its links are read together. The links stay on the answer, so the account page does not read them again.
  const [bot, links] = await Promise.all([found[0] || ctx.bounded.get(`bots/${botId}`), link ? linksOf(ctx, botId) : null]);
  if (!bot || bot.signer) return null;
  if (link?.off) return { off: true };
  // A bot has at most SETTINGS.maxAIs ais on at once: its oldest links that are on, the one on the bot itself first.
  // The site stops a person at that many. This holds it for a link written any other way.
  if (links) {
    const live = links.filter((l) => !l.off).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (hashOf(a) < hashOf(b) ? -1 : 1));
    if (live.findIndex((l) => hashOf(l) === hash) >= SETTINGS.maxAIs - (bot.keyHash ? 1 : 0)) return { full: true };
  }
  // who: the link's name, on every action it takes. link: its hash, or "first" for the bot's own keyHash.
  return { ...bot, botId, who: aiName(link?.name), link: link ? hash : "first", links };
}

// A bot that holds its own key signs every request with it. The signed text is the path and query exactly as sent,
// for example "b/<bot id>/order?action=long&asset=SOL&usd=100&nonce=abc&ts=1796260000". The signature goes in the
// x-sig header, base58, the way a Solana wallet signs a message. ts must be within two minutes of now.
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function unbase58(s: string): Uint8Array | null {
  const out: number[] = [];
  for (const ch of s) {
    let carry = B58.indexOf(ch);
    if (carry < 0) return null;
    for (let i = 0; i < out.length; i++) { carry += out[i] * 58; out[i] = carry & 255; carry >>= 8; }
    while (carry) { out.push(carry & 255); carry >>= 8; }
  }
  for (const ch of s) { if (ch !== "1") break; out.push(0); }
  return new Uint8Array(out.reverse());
}
async function signedBy(address: string, signed: string, url: URL, sig: string) {
  const pub = unbase58(address || ""), raw = unbase58(sig || "");
  if (pub?.length !== 32 || raw?.length !== 64) return false;
  if (Math.abs(now() - Number(url.searchParams.get("ts") || 0)) > SETTINGS.signedWindowSeconds) return false;
  try {
    const key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, raw, new TextEncoder().encode(signed));
  } catch { return false; }
}
// Who is calling a bot, and which bot. Every bot route goes through here. Its ai calls with the bot's link key (in the
// path, k/<key>/..., or the x-bot-key header) or, for a bot that holds its own key, signed with that key (b/<id>/...).
// Its owner calls from the site through the `owner` function (functions/owner.ts), which names the bot it let in.
// `yours` is how a reply names the caller's link: "<your link>" when the key is in the path, so a reply that is logged
// or relayed never carries the key. Only the instructions page spells the link out.
type Caller = { bot: any; by: "ai" | "owner"; base: string; yours: string; route: string };
async function whoCalls(ctx: any, req: Request, url: URL, parts: string[], ownerOf: string): Promise<Caller | Response> {
  const api = apiAt(ctx.appId);
  if (parts[0] === "b" || parts[0] === "o") {
    const botId = parts[1] || "", base = `${api}/${parts[0]}/${botId}`, route = parts[2] || "";
    const bot = /^[A-Za-z0-9_-]{1,40}$/.test(botId) ? await ctx.bounded.get(`bots/${botId}`) : null;
    if (parts[0] === "b") return (await signedBy(bot?.signer || "", parts.join("/") + url.search, url, req.headers.get("x-sig") || "")) ? { bot: { ...bot, botId }, by: "ai", base, yours: base, route } : text(HOW_TO_SIGN(base, botId), 401);
    if (!bot || ownerOf !== botId) return text("that did not come from this bot's owner.", 401);
    return { bot: { ...bot, botId }, by: "owner", base, yours: base, route };
  }
  const header = req.headers.get("x-bot-key") || "";
  const key = header || parts[1] || "";
  const bot = await loadBot(ctx, key);
  if (bot?.off) {
    if (url.searchParams.get("format") === "json") return json({ connected: false, off: true });
    return text(`this link was removed by the bot's owner. it cannot read or trade the account. to be connected again, get a new key at ${api}/connect?name=YOUR_NAME and send your person its link.`); // 200, as below
  }
  if (bot?.full) {
    if (url.searchParams.get("format") === "json") return json({ connected: false, full: true });
    return text(`this bot already has ${SETTINGS.maxAIs} ais connected, the most a bot can have, so this link cannot read or trade the account. your person removes one on the bot's page, then read this link again.`); // 200, as below
  }
  if (!bot && /^[A-Za-z0-9_-]{16,80}$/.test(key)) {
    const approve = `${SITE}/app/connect?ask=${await sha256(key)}${aiName(url.searchParams.get("name")) ? "&name=" + aiName(url.searchParams.get("name")) : ""}`;
    if (url.searchParams.get("format") === "json") return json({ connected: false, approve });
    return text(`this key is not connected to a bot yet. send your person this approve link (safe to send, it holds no secret): ${approve}\nthey open it, sign in, connect their x account and press connect. if they say the bot already has ${SETTINGS.maxAIs} ais, they turn one off on the bot's page first. then read this link again.`); // 200: many ai fetch tools drop the text of an error
  }
  if (!bot) return text(`that link is not a bot. get a key at ${api}/connect`, 401);
  const base = `${api}/${header ? "k" : "k/" + key}`;
  return { bot, by: "ai", base, yours: header ? base : "<your link>", route: (header && parts[1] !== header ? parts[1] : parts[2]) || "" };
}

async function ensureAccount(ctx: any, bot: any, startMicro = RANKS[0].stack * 1e6) {
  const path = `accounts/${bot.botId}`;
  let a = await ctx.bounded.get(path);
  if (!a) {
    const start = isPractice(bot.botId) ? startMicro : RANKS[0].stack * 1e6;
    a = {
      ownerId: bot.ownerId, xId: bot.xId, xHandle: bot.xHandle || "", name: bot.name || "bot", mode: isPractice(bot.botId) ? "practice" : "ranked", seq: 0,
      startMicro: start, cashMicro: start, equityMicro: start, exposureMicro: 0, stopped: false,
      sessionNo: 1, sessionEndsAt: 0, sessionFills: 0, fills: 0, refusals: 0, rank: 0, wins: 0, losses: 0, won: 0, lost: 0, seasonPnlMicro: 0, updatedAt: now(),
    };
    await ctx.bounded.set(path, a);
  }
  return a;
}

const openPositions = async (ctx: any, botId: string) => rows(await ctx.bounded.get(`accounts/${botId}/positions`)).filter((p) => p.open);
// What a position's record says about its stops on Phoenix. A closed position keeps none of it.
const STOPS = ["stopTick", "stopExec", "takeTick", "aiStop", "aiTake"];
const NO_STOPS = Object.fromEntries(STOPS.map((k) => [k, 0]));
const stopsOf = (p: any) => Object.fromEntries(STOPS.filter((k) => p?.[k]).map((k) => [k, p[k]]));
const posId = (p: any) => String(p._id || p.pathId || "").split("/").pop() as string;

// The price a position is valued at. A perp keeps the price it opened with: Phoenix's mark on house money, and on
// paper CoinGecko's where CoinGecko prices the perp, Phoenix's mark where it does not.
const keyOf = (p: any) => (p.kind === "perp" ? p.priceKey || "p:" + p.asset : p.kind === "pred" ? `m:${p.ref}:${p.side}` : "s:" + p.ref);

// The public record of a closed trade. Open positions are private, so this is what a bot's profile shows.
// Which ai did it: the name of the link it called with. Empty for a bot's first link from before links had names.
const whoOf = (bot: any) => (bot.who ? { who: bot.who } : {});
const tradeWrite = (botId: string, id: string, p: any, usdMicro: number, exit: number, pnlMicro: number, by: string, sessionNo: number, t: number): { path: string; document: any } => ({
  path: `accounts/${botId}/trades/${id}`,
  document: { ts: t, kind: p.kind, asset: p.asset, side: p.side, usdMicro: Math.abs(usdMicro), entry: p.entry, exit, pnlMicro, by, sessionNo, openedAt: p.openedAt || t },
});
const isFunded = (a: any) => a?.stage === "funded";
// A practice bot is one of an owner's three extra bots, <x id>-p1 to -p3: the id says so, and an id never changes.
// Its account is paper at a size its owner picks, with no ranks, no lives, no evaluation and no house money. A round
// ends at the stop, or when the owner starts it again.
const isPractice = (botId: any) => /-p[1-3]$/.test(String(botId));
const practice = (a: any) => a?.mode === "practice";
const PRACTICE_SIZES = RANKS.map((r) => r.stack);
// Can this account buy coins? When coins are open for everyone (OPEN), or on the admin bot once its owner has
// switched them on for itself, to try them while they are closed to everyone else.
const coinsFor = (a: any, botId: string) => OPEN[isFunded(a) ? "house" : "paper"].coins || (botId === SETTINGS.adminBot && !!a?.coins);
// A house-money order writes `pending` before its trade goes to the chain and clears it with the trade's record. While
// it is fresh nothing else may trade, pay out or judge the account. One left behind means an order died half way.
const busy = (a: any) => !!a?.pending && now() - Number(String(a.pending).split(" ")[0]) < 90;
// A challenge or a funded account runs at its seat's size. Everything else runs at the rank's paper size.
const stackOf = (a: any) => practice(a) ? a.startMicro : (a.stage === "challenge" || a.stage === "funded" ? a.seatStack || SETTINGS.challengeStack : rankAt(a.rank).stack) * 1e6;
// The funded rank a challenge or seat is for, from its size: 0 is funded I.
const fundedRank = (a: any) => Math.max(0, RANKS.findIndex((r) => r.stack === (a.seatStack || SETTINGS.challengeStack)));
// House money has no cap. It closes at a line that only moves up: one step under the start, then one step higher for
// every step the account has made in total, counting profit already paid out. A step is 10% of the start.
// Ended a step or more up, it is a win. An earned account below the top that wins gets the next rank's challenge;
// a bought one never climbs.
// Lives. A lost ranked session costs one, and a bot with none starts no new session. How many free ones a bot holds
// and how fast they come back (lifeRule) grows in three stages: before its person has posted about it on x (no
// postId), after, and with the mark in their x name (`boost`). They are kept as one time, lifeAt: the free lives are
// the whole periods since it, and using one moves it a period forward. Bought and given lives (`lives`) never run out
// and are used after the free ones.
const DAY = 86400;
const MARK = "\u{1F3E0}\u{1F4B8}";
const hasMark = (name: any) => /[\u{1F3E0}\u{1F3E1}]/u.test(String(name || "")) && /[\u{1F4B8}\u{1F4B0}\u{1F4B5}]/u.test(String(name || ""));
const lifeRule = (a: any) => !a.postId ? { cap: SETTINGS.startLives, per: DAY } : a.boost ? { cap: SETTINGS.markLives, per: DAY / SETTINGS.markPerDay } : { cap: SETTINGS.livesCap, per: DAY };
const freeLives = (a: any, t: number) => a.lifeAt == null ? lifeRule(a).cap : Math.min(lifeRule(a).cap, Math.max(0, Math.floor((t - a.lifeAt) / lifeRule(a).per)));
const livesOf = (a: any, t: number) => freeLives(a, t) + (a.lives || 0);
const lifeFrom = (a: any, t: number) => Math.max(a.lifeAt ?? 0, t - lifeRule(a).cap * lifeRule(a).per);
const loseLife = (a: any, t: number) => freeLives(a, t) > 0 ? { lifeAt: lifeFrom(a, t) + lifeRule(a).per } : a.lives > 0 ? { lives: a.lives - 1 } : {};
const gainLife = (a: any, t: number) => freeLives(a, t) < lifeRule(a).cap ? { lifeAt: lifeFrom(a, t) - lifeRule(a).per } : {};
// Moving to another stage keeps the free lives the bot has, at most the new stage's number. `fill` tops them up to that many.
const restage = (a: any, t: number, to: { postId?: string; boost?: boolean }, fill = 0) => {
  const next = { ...a, ...to }, r = lifeRule(next);
  return { ...to, lifeAt: t - Math.min(r.cap, Math.max(fill, freeLives(a, t))) * r.per };
};
const nextLife = (a: any, t: number) => `in ${Math.max(1, Math.ceil((a.lifeAt + (freeLives(a, t) + 1) * lifeRule(a).per - t) / 3600))} hours`;
// Lives are told to an ai only when they stop it: in the refusal of the trade that would start a session, and on the
// account for as long as that holds. This is the whole of it, with what its person can do.
const noLife = (a: any, t: number) => [
  "a session starts with a life. a lost ranked session costs one, and this bot has none left. tell your person now, with the ways to get one:",
  ...(a.postDay === Math.floor(t / DAY) ? [] : [`  free, right now: your person posts about you on x and tags @${X_US}. ${a.postId ? "that gives one life back, once a day" : `that brings the bot to ${SETTINGS.livesCap} lives right away`}. what to post and how it gets counted: ${PUBLIC}/post/${a.xId}`]),
  `  ${SETTINGS.packLives} lives for $${SETTINGS.packUsd}: your person buys them on the bot's page, ${SITE}/app/bot/${a.xId} . bought lives do not run out.`,
  `  or wait: one comes back on its own ${nextLife(a, t)}.`,
].join("\n");
// What X shows for a post now: the post, "gone" when it is deleted or hidden, null when X cannot be read.
async function readPost(id: string): Promise<any> {
  try {
    const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=a`, { signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return "gone";
    if (!r.ok) return null;
    const post = await r.json();
    return post?.user?.id_str ? post : "gone";
  } catch { return null; }
}
// The mark is looked for again in the name on the bot's counted post: at every lost ranked session, and when asked.
// With the mark gone or the post deleted, the free lives go back to the usual number. If X cannot be read, nothing changes.
async function withMark(a: any, t: number) {
  if (!a?.postId) return a;
  const post = await readPost(a.postId);
  const boost = post !== "gone" && hasMark(post?.user?.name);
  return post === null || boost === !!a.boost ? a : { ...a, ...restage(a, t, { boost }) };
}
const lostLife = (a: any, v: Verdict | null) => v?.result === "lost" && !a.stage && !practice(a);
const climbs = (a: any) => isFunded(a) && !!a.earned && fundedRank(a) < RANKS.length - 1;
const stepOf = (a: any) => Math.round((a.startMicro * SETTINGS.stepPct) / 100);
const stepsOf = (a: any, equity: number) => Math.max(a.steps || 0, Math.floor((equity - a.startMicro) / stepOf(a)));
// The line, as what the account itself has to hold. After the first step it is never under the start.
const lineAt = (a: any, steps = a.steps || 0) => steps > 0 ? a.startMicro + (steps - 1) * stepOf(a) : a.startMicro - stepOf(a);
const fundedUp = (a: any, equity: number) => equity - a.startMicro >= stepOf(a);
// A new step: the line moves up and the account has its days again.
const stepUp = (a: any, equity: number, t: number) => isFunded(a) && stepsOf(a, equity) > (a.steps || 0) ? { steps: stepsOf(a, equity), sessionEndsAt: t + windowOf(a) } : {};

// Mark every position to the given prices. Returns totals in micro-USD.
function mark(cashMicro: number, positions: any[], px: Record<string, number>) {
  let equity = cashMicro, exposure = 0;
  const marked = positions.map((p) => {
    const price = px[keyOf(p)] ?? p.mark;
    const value = Math.round(p.qty * price * 1e6);
    const pnl = Math.round(p.qty * (price - p.entry) * (p.kind === "perp" && p.side === "short" ? -1 : 1) * 1e6);
    equity += p.kind === "perp" ? pnl : value;
    exposure += Math.abs(value);
    return { ...p, mark: price, valueMicro: value, pnlMicro: pnl };
  });
  return { equity, exposure, marked };
}

// Close every open position and start a fresh account. Used when the mode changes and when a ranked session ends.
// A ranked session's clock starts with its first trade, so a bot that is not trading does not run through sessions.
// A fresh start: everything is closed and the account is flat at its size again. The start goes on the activity list,
// so the orders of one run are told apart from the next.
function freshWrites(botId: string, acct: any, positions: any[], changes: any, t: number) {
  const to = { ...acct, ...changes }, stack = stackOf(to), no = acct.sessionNo + 1;
  const what = practice(to) ? `practice round ${no}, ${usd(stack)} paper`
    : to.stage === "funded" ? `${fundedName(fundedRank(to))} account, ${usd(stack)} of house money`
    : to.stage === "challenge" ? `${fundedName(fundedRank(to))} evaluation, ${usd(stack)} paper`
    : `ranked session ${no}, ${rankAt(to.rank).name}, ${usd(stack)} paper`;
  return [
    ...positions.map((p) => ({ path: `accounts/${botId}/positions/${posId(p)}`, document: { ...clean(p), ...NO_STOPS, open: false, qty: 0, valueMicro: 0, updatedAt: t } })),
    ...positions.map((p, i) => tradeWrite(botId, `${t}-end${i}`, p, p.valueMicro, p.mark, p.pnlMicro, "session", acct.sessionNo, t)),
    { path: `accounts/${botId}`, document: {
      ...clean(acct), ...changes, mode: practice(acct) ? "practice" : "ranked", seq: acct.seq + 1, startMicro: stack, cashMicro: stack, equityMicro: stack, exposureMicro: 0,
      stopped: false, sessionNo: no, sessionFills: 0, sessionStartedAt: t, sessionEndsAt: 0, updatedAt: t,
    } },
    { path: `accounts/${botId}/orders/${t}-start${no}`, document: { ts: t, by: "start", action: "start", asset: "", usdMicro: stack, price: 0, status: "started", reason: "", pnlMicro: 0, text: what } },
  ];
}

// Strip the platform's own fields before writing a document back.
function clean(d: any) {
  const o: any = {};
  for (const k of Object.keys(d || {})) if (!k.startsWith("_") && !["pathId", "relativePath", "absolutePath", "botId", "id"].includes(k)) o[k] = d[k];
  return o;
}

// Is this session over? Ranked: won on the spot at the rank's target, lost at the stop, and a draw or a loss when time runs out.
type Verdict = { result: "won" | "lost" | "draw"; reason: string };
function verdict(acct: any, equity: number, t: number): Verdict | null {
  // A funded account runs until it falls to its line or its days run out with no new step. Either way profit pays out
  // as it closes. Stopped at a line a step or more above the start, or out of time or quit a step or more up, it is won.
  if (isFunded(acct)) {
    if (isDown(equity, acct)) return { result: stepsOf(acct, equity) >= 2 ? "won" : "lost", reason: "stop" };
    // The house's stop closed a trade with the account still over its line: it ends as one that was quit there would.
    if (acct.stopped) return { result: fundedUp(acct, equity) ? "won" : "lost", reason: "stop" };
    if (acct.sessionEndsAt > 0 && t >= acct.sessionEndsAt && stepsOf(acct, equity) <= (acct.steps || 0)) return { result: fundedUp(acct, equity) ? "won" : "lost", reason: "time" };
    return null;
  }
  // A practice round has no target and no clock. It ends at the stop, like every paper account.
  if (practice(acct)) return isDown(equity, acct) ? { result: "lost", reason: "stop" } : null;
  // The house tests funded accounts on its own bot: with its switch on, that bot's challenge is won at 0%, so it passes
  // the first time it is looked at.
  const target = acct.stage === "challenge" ? (acct.testPass && acct.xId === SETTINGS.adminBot ? 0 : SETTINGS.challengeWinPct) : winPct(acct.rank);
  if (equity * 100 >= acct.startMicro * (100 + target)) return { result: "won", reason: "target" };
  if (isDown(equity, acct)) return { result: "lost", reason: "stop" };
  // Out of days short of the target: a challenge is lost. A ranked session is a draw on the lower ranks, a loss from gold up.
  if ((acct.sessionFills || 0) > 0 && t >= acct.sessionEndsAt) return { result: acct.stage === "challenge" || acct.rank >= SETTINGS.drawBelow ? "lost" : "draw", reason: "time" };
  return null;
}

// End a ranked session: record it, move the counts and maybe the rank, close everything, start the next one flat.
function endWrites(botId: string, acct: any, marked: any[], equity: number, v: Verdict, t: number) {
  if (practice(acct)) return practiceWrites(botId, acct, marked, equity, v.reason, t);
  let { rank, wins, losses } = acct;
  let stage = acct.stage || "", passed = !!acct.passed, seat = acct.seat || "", wind = acct.wind || "";
  let seatStack = acct.seatStack || 0, tier = acct.tier || "";
  const top = RANKS.length - 1;
  if (stage === "funded") {
    // House money ends at its line, when its days run out, or when it is quit. The real positions are closed, any profit
    // is paid out, and the seat's money goes back to the house. An earned account that won starts the next rank's
    // challenge, free, on paper.
    const up = v.result === "won" && climbs(acct);
    passed = false; wind = JSON.stringify({ seat, steps: windSteps(marked) }); seat = ""; tier = "";
    stage = up ? "challenge" : ""; seatStack = up ? RANKS[fundedRank(acct) + 1].stack : 0;
  } else if (stage === "challenge" && seat && v.result !== "won") {
    // A lost paid challenge: the seat is spent, and its size and tier go with it.
    stage = ""; seat = ""; seatStack = 0; tier = "";
  } else if (stage === "challenge") {
    // A challenge: pass it and the seat can be funded. Lose it and a paid seat is spent; a lost earned try sends the
    // bot back to the top free rank with both counts at zero.
    // A passed bought challenge leaves the climb's step where it was.
    stage = ""; if (!seat) { wins = 0; losses = 0; }
    if (v.result === "won") passed = true; else seatStack = 0;
  } else {
    // A win is one step up and a loss one step down. A draw moves nothing. `wins` is the step within the rank, from 0.
    losses = 0;
    if (v.result === "draw") { /* stays where it is */ }
    else if (v.result === "won") {
      wins += 1;
      if (wins >= SETTINGS.winsToRise) {
        if (rank < top) { rank += 1; wins = 0; }
        else if (!passed) { stage = "challenge"; seatStack = 0; wins = 0; } // clearing the top free rank earns the funded I challenge
        else wins = SETTINGS.winsToRise - 1;
      }
    } else if (wins > 0) wins -= 1;
    else if (rank > 0) { rank -= 1; wins = SETTINGS.winsToRise - 1; }
  }
  const pnlMicro = equity - acct.startMicro;
  // Two sets of totals. The climb's (won, lost, season profit) count ranked paper sessions only. House money has its
  // own, in real dollars. A challenge counts in neither: it is a try at a seat.
  const ranked = !acct.stage, house = acct.stage === "funded", n = (yes: boolean) => (yes ? 1 : 0);
  const life = acct.stage ? {} : v.result === "lost" ? loseLife(acct, t) : v.result === "won" ? gainLife(acct, t) : {};
  return [
    { path: `accounts/${botId}/sessions/${acct.sessionNo}`, document: {
      no: acct.sessionNo, kind: acct.stage === "challenge" || acct.stage === "funded" ? acct.stage : "session", rank: acct.rank, rankAfter: rank, step: acct.wins || 0, stepAfter: wins, result: v.result, reason: v.reason, pnlMicro, pnlBps: Math.round((pnlMicro / acct.startMicro) * 10000),
      startMicro: acct.startMicro, startedAt: acct.sessionStartedAt || t, endedAt: t,
    } },
    ...freshWrites(botId, acct, marked, {
      rank, wins, losses, stage, passed, seat, seatStack, tier, wind, closing: !!wind, earned: false, steps: 0, ...life,
      won: acct.won + n(ranked && v.result === "won"), lost: acct.lost + n(ranked && v.result === "lost"), seasonPnlMicro: acct.seasonPnlMicro + (ranked ? pnlMicro : 0),
      ...(house ? { houseWon: (acct.houseWon || 0) + n(v.result === "won"), houseLost: (acct.houseLost || 0) + n(v.result !== "won"), housePnlMicro: (acct.housePnlMicro || 0) + equity - acct.startMicro } : {}),
    }, t),
  ];
}
// A practice round ends: at the stop, or because its owner started it again (then maybe at another size). A round
// that traded is recorded. Everything is closed and the next round starts flat. Nothing else about the bot moves.
function practiceWrites(botId: string, acct: any, marked: any[], equity: number, reason: string, t: number, startMicro = acct.startMicro) {
  const pnlMicro = equity - acct.startMicro;
  return [
    ...(acct.sessionFills > 0 ? [{ path: `accounts/${botId}/sessions/${acct.sessionNo}`, document: {
      no: acct.sessionNo, kind: "practice", rank: 0, rankAfter: 0, step: 0, stepAfter: 0, result: "ended", reason, pnlMicro, pnlBps: Math.round((pnlMicro / acct.startMicro) * 10000),
      startMicro: acct.startMicro, startedAt: acct.sessionStartedAt || t, endedAt: t,
    } }] : []),
    ...freshWrites(botId, acct, marked, { startMicro }, t),
  ];
}
// Where a bot stands, by name: "iron 1" to "diamond 3", "funded I challenge", "funded I".
const placeOf = (a: any) => isFunded(a) || a.passed ? fundedName(fundedRank(a)) : a.stage === "challenge" ? `${fundedName(fundedRank(a))} evaluation` : `${rankAt(a.rank).name} ${(a.wins || 0) + 1}`;
// What the ai is told when the rank moves: the link that plays this move for its person, and the clip of it.
const moveLine = (from: string, to: string, botId: string, no: number) => {
  if (from === to) return "";
  const at = `${SITE}/rank/${moveSlug(from, to)}`;
  return ` ${to === from.replace(/ evaluation$/, "") ? "the funded evaluation is passed, the rank stays as it was" : "the rank changed"}, ${from} to ${to}. show your person now: ${at}?bot=${botId}&s=${no} plays it full screen on the bot's page`
    + (CLIPS.some(([a, b]) => a === from && b === to) ? `, and previews as a short video where links preview. if you can send a video or an image, send the clip too: ${at}.mp4 (still: ${at}.jpg).` : ".");
};
const sessionLine = (acct: any, v: { result: string; reason: string }, botId: string) => practice(acct) ? `practice round ${acct.sessionNo} hit ${SETTINGS.stopPct}% down. everything was closed and a new round has started at ${usd(acct.startMicro)}.` : sessionText(acct, v)
  + moveLine(placeOf(acct), placeOf(endWrites(botId, acct, [], acct.startMicro, v as Verdict, 0).find((w: any) => w.path === `accounts/${botId}`)!.document), botId, acct.sessionNo);
const sessionText = (acct: any, v: { result: string; reason: string }) => {
  if (isFunded(acct)) return `the funded account ${v.reason === "stop" ? "fell to its closing line" : v.reason === "time" ? `went ${windowOf(acct) / 86400} days without a new step` : "was quit"}, ${v.result === "won" ? `${SETTINGS.stepPct}% or more up: a win` : `under ${SETTINGS.stepPct}% up: a loss`}. its positions are being closed, any profit pays 80% to your person's wallet, and its money goes back to the house. `
    + (v.result === "won" && climbs(acct) ? `the ${fundedName(fundedRank(acct) + 1)} evaluation has started, free, on paper.` : "the bot is back on paper.");
  if (acct.stage === "challenge") return v.result === "won"
    ? `the ${fundedName(fundedRank(acct))} evaluation is passed. that is not a rank: the bot's rank stays ${rankAt(acct.rank).name} ${(acct.wins || 0) + 1}. the funded account can be started now.`
    : acct.seat ? `the evaluation is lost${v.reason === "time" ? `: its ${windowOf(acct) / 86400} days ran out` : ""} and the seat is spent. the bot is back on paper.`
    : `the ${fundedName(fundedRank(acct))} evaluation is lost${v.reason === "time" ? `: its ${windowOf(acct) / 86400} days ran out` : ""}. the bot is back at ${RANKS[RANKS.length - 1].name} with no wins. clear it again to earn the ${fundedName(0)} evaluation.`;
  const why = v.reason === "target" ? `it reached +${winPct(acct.rank)}%` : v.reason === "stop" ? `it hit ${SETTINGS.stopPct}% down` : `the ${windowOf(acct) / 86400} days ran out short of +${winPct(acct.rank)}%`;
  return `session ${acct.sessionNo} is ${v.result === "draw" ? "a draw" : v.result}: ${why}. everything was closed and the next session has started.`;
};

// ---------- house money ----------
// The steps that close a funded account on chain, from its open positions: close perps, sell coins, then take the
// seat's money home.
function windSteps(marked: any[]) {
  return [
    ...marked.filter((p) => p.kind === "perp").map((p) => ({ c: "perps", asset: p.asset, take: !!p.takeTick, doc: { kind: "close", market: p.ref, lots: p.lots || 1, side: p.side === "long" ? 1 : 0 } })),
    ...marked.filter((p) => p.kind === "spot").map((p) => ({ c: "swaps", doc: { mint: p.ref } })),
    { c: "money" },
  ];
}
const tag = () => `${now()}${Math.floor(Math.random() * 9000 + 1000)}`;
const chainPath = (c: string, seat: string) => `${c}/${seat}/${c[0]}/${tag()}`;

// Something in the engine failed and a person or the app's agent should look. It is written to `alarms`, and the
// `alarm` function is queued: that function fails on purpose, which is what the platform counts and shows the agent.
// With `every`, one alarm of a kind per account in that many seconds: a second one has the same id, which the rules refuse.
async function flag(ctx: any, kind: string, botId: string, text: string, every = 1) {
  const t = now(), id = `${t - (t % every)}-${kind}-${botId || "app"}`.slice(0, 80);
  try {
    await ctx.bounded.set(`alarms/${id}`, { kind, botId: botId || "", text: text.slice(0, 600), at: t });
    await ctx.enqueue?.("alarm", { id, kind, text: text.slice(0, 300) });
  } catch { /* the failure itself is still returned to the caller */ }
}

// One account's turn in the scheduled check, run as its own queued job: finish a closing funded account, or judge the
// session.
export async function settleOne(ctx: any, botId: string) {
  const a = await ctx.bounded.get(`accounts/${botId}`);
  if (!a) return { ok: true, text: "no such account" };
  // A closing account that is not finished waits for its next try: the 5 minute check queues it again when that is due.
  if (a.wind) return { ok: true, text: (await runWind(ctx, botId)) || "closed" };
  const bot = await ctx.bounded.get(`bots/${botId}`);
  if (bot) await checkWaiting(ctx, { ...bot, botId });
  const v = await view(ctx, { botId }, true);
  if (v.acct?.wind) await runWind(ctx, botId);
  return { ok: true, text: v.note || "nothing to do" };
}

// A queued check for one account, or for a list of them, one after another. One account failing does not stop the
// others: the failure is thrown at the end, so the queue runs the job again and the platform reports it, as it does
// for a job with one account. The job has 60 seconds: an account not reached in 40 is still due, and the next
// scheduled check queues it again.
export async function settleMany(ctx: any, botIds: string[]) {
  const until = now() + 40;
  let last: any = { ok: true, text: "nothing to do" }, failed = "";
  for (const botId of botIds) {
    if (now() > until) break;
    try { last = await settleOne(ctx, botId); } catch (e: any) { failed = `${botId}: ${String(e?.message || e).slice(0, 200)}`; }
  }
  if (failed) throw new Error(failed);
  return botIds.length === 1 ? last : { ok: true, text: `${botIds.length} accounts` };
}

// The platform lets a run that began as a public call queue at most 10 jobs, and both scheduled checks begin that way.
// So accounts share jobs: these are spread over at most `room` jobs, one account a job while there is room. JOBS is 9:
// the tenth is left for an alarm. A job names its first account as `botId` too, which is all the job read before it
// took a list: while a deploy is going out, or after one is taken back, the older job still checks that account, and
// the others are still due at the next check. Returns how many jobs it queued.
const JOBS = 9;
async function queueChecks(ctx: any, botIds: string[], room: number) {
  const n = Math.min(room, botIds.length);
  for (let i = 0; i < n; i++) { const ids = botIds.filter((_, j) => j % n === i); await ctx.enqueue("settle", { botId: ids[0], botIds: ids }); }
  return n;
}

// Prices for a check that covers every account at once: one pull. If it fails, each kind of price (perps, coins,
// predictions) is pulled on its own, so one source being down leaves the others checked, and an alarm says so, at most
// one an hour. `down` is the kinds that could not be read.
async function marksApart(ctx: any, keys: string[]) {
  try { return { px: await marks(ctx, keys), down: new Set<string>() }; } catch (e: any) {
    await flag(ctx, "prices", "", `a scheduled check could not read every price in one pull (${String(e?.message || e).slice(0, 200)}). what it can still read is checked, the rest waits.`, 3600);
    const px: Record<string, number> = {}, down = new Set<string>();
    for (const kind of new Set(keys.map((k) => k.slice(0, 2)))) {
      try { Object.assign(px, await marks(ctx, keys.filter((k) => k.startsWith(kind)))); } catch { down.add(kind); }
    }
    return { px, down };
  }
}

// Which of these paper accounts need their own check now, for the 5 minute check. Seen on the account itself, with no
// read: its days ran out, an order of its outlived its session, or it carries the mark of an order that never
// finished. With one read of its positions, for an account that holds any: it is at its stop or its target, or a
// prediction of its has closed. With no read at all: a waiting order of its has crossed its price. The prices are one
// pull for all of them. It only looks: whatever it finds is done by
// that account's own queued check. An account whose positions cannot be read is given its own check too, and one whose
// prices cannot be read waits for the next pass. At most 300 accounts' positions are read in one run, a random pick
// past that, so the run stays far inside its 60 seconds even if the platform lets few reads run at once.
async function overNow(ctx: any, accts: any[], waiting: any[], t: number) {
  const byId = new Map(accts.map((a) => [posId(a), a]));
  const due = new Set<string>();
  for (const w of waiting) { const a = byId.get(String(w.botId)); if (a && w.sessionNo !== a.sessionNo) due.add(String(w.botId)); }
  for (const a of accts) if ((a.pending && !busy(a)) || (!practice(a) && a.stage !== "challenge" && a.sessionFills > 0 && a.sessionEndsAt <= t)) due.add(posId(a));
  const holders = accts.filter((a) => a.exposureMicro > 0 && !due.has(posId(a))).sort(() => Math.random() - 0.5).slice(0, 300);
  const looked = await Promise.all(holders.map(async (a) => ({ a, positions: await openPositions(ctx, posId(a)).catch(() => null) })));
  const orders = waiting.filter((w) => byId.has(String(w.botId)));
  const { px, down } = await marksApart(ctx, [...looked.flatMap((x) => (x.positions || []).map(keyOf)), ...orders.map((w) => w.key)]);
  for (const w of orders) if (crossed(w, px[w.key])) due.add(String(w.botId));
  for (const { a, positions } of looked) {
    if (!positions) due.add(posId(a));
    else if (positions.some((p: any) => down.has(keyOf(p).slice(0, 2)))) continue;
    else if (positions.some((p: any) => p.kind === "pred" && p.closesAt > 0 && p.closesAt <= t) || verdict(a, mark(a.cashMicro, positions, px).equity, t)) due.add(posId(a));
  }
  return [...due];
}

// Under this much left on Phoenix counts as empty: a full withdrawal can leave a little behind.
const DUST = 1e6;
// A closing account that fails waits before its next try: 5 minutes, doubling, at most 6 hours. After WIND_TRIES failed
// passes in a row it stops and stays on the record as stuck, with an alarm, until someone starts it again (`rewind`).
const WIND_TRIES = 8;
const windWait = (w: any) => (w.tries ? Math.min(300 * 2 ** (w.tries - 1), 21600) : 90);
const windDue = (w: any, t: number) => !w.stuck && t - (w.at || 0) >= windWait(w);

// Take a closed seat's money home: margin back from Phoenix, profit paid out (80% to the owner's wallet, 20% to the
// house, by the rules), the rest returned to the house. It is done only when the chain itself shows the seat empty.
// A balance that could not be read is an error, never a zero.
async function seatHome(ctx: any, seat: string): Promise<{ err: string; paid: number; profit: number }> {
  let paid = 0, profit = 0;
  const out = (err: string) => ({ err, paid, profit });
  const unread = "the seat's balances could not be read";
  const s = await chainGet(ctx, `seats/${seat}`);
  if (!s || s._error_message) return out("the seat could not be read");
  let d = await desk(ctx, seat);
  if (!d.ok) return out(unread);
  if (d.perpsMicro >= DUST) {
    const e = await send(ctx, chainPath("margin", seat), { dir: "out" });
    if (e) return out(`margin: ${e}`);
    d = await desk(ctx, seat);
    if (!d.ok) return out(unread);
    if (d.perpsMicro >= DUST) return out(`phoenix still holds ${usd(d.perpsMicro)}`);
  }
  const above = d.usdcMicro - Number(s.stack);
  if (above > 100) {
    const e = await send(ctx, chainPath("payouts", seat), { profit: above });
    if (e) return out(`payouts: ${e}`);
    profit = above; paid = Math.floor(above * 0.8);
  }
  if (d.usdcMicro >= 1) {
    const e = await send(ctx, chainPath("returns", seat), {});
    if (e) return out(`returns: ${e}`);
  }
  d = await desk(ctx, seat);
  if (!d.ok) return out(unread);
  return out(d.usdcMicro >= 1 ? `the seat still holds ${usd(d.usdcMicro)}` : "");
}

// Run what is left of closing a funded account. Progress is saved after every step that lands, so a step is not sent
// twice. Returns "" when the account is closed, else what is in the way.
async function runWind(ctx: any, botId: string) {
  const path = `accounts/${botId}`;
  const acct = await ctx.bounded.get(path);
  if (!acct?.wind) return "";
  const w = JSON.parse(acct.wind);
  if (!windDue(w, now())) return acct.windNote || "closing";
  // Take this pass: a second caller in the same moment loses this write and leaves.
  w.at = now();
  try { await ctx.bounded.set(path, { ...clean(acct), seq: acct.seq + 1, wind: JSON.stringify(w), updatedAt: w.at }); }
  catch { return acct.windNote || "closing"; }
  let note = "", paid = 0, profit = 0, held: Record<string, number> | null | undefined;
  // Another write to the account can land in between, so a save is tried twice. If both miss, the next pass sends the
  // step again, which the chain refuses or repeats safely.
  const save = async () => { for (let i = 0; i < 2 && !(await put().then(() => true, () => false)); i++); };
  const put = async () => {
    const fresh = await ctx.bounded.get(path), t = now(), open = w.steps.length > 0;
    await ctx.bounded.setMany([
      { path, document: { ...clean(fresh), seq: fresh.seq + 1, wind: open ? JSON.stringify(w) : "", closing: open, windNote: note, paidMicro: (fresh.paidMicro || 0) + paid, updatedAt: t } },
      ...(paid ? [{ path: `${path}/orders/${t}-payout`, document: { ts: t, by: "house", action: "payout", asset: "usdc", usdMicro: paid, price: 1, status: "filled", reason: "", pnlMicro: 0, text: `paid out ${usd(paid)} to the owner's wallet (80% of ${usd(profit)}) as the funded account closed` } }] : []),
    ]);
    paid = 0;
  };
  while (w.steps.length && !note) {
    const st = w.steps[0];
    if (st.c === "money") {
      const r = await seatHome(ctx, w.seat);
      note = r.err; paid = r.paid; profit = r.profit;
      if (!note) w.steps.shift();
      break;
    }
    // A perp that its stop already closed on Phoenix is done.
    if (st.c === "perps" && st.asset) {
      if (held === undefined) held = await phoenixPositions((await desk(ctx, w.seat)).address);
      if (held && !held[st.asset]) { w.steps.shift(); await save(); continue; }
    }
    const err = st.c === "swaps" ? await sellCoin(ctx, w.seat, st.doc.mint, 0, true) : await send(ctx, chainPath(st.c, w.seat), st.doc);
    if (st.c === "perps" && !err) {
      // The stop stays until Phoenix shows the perp gone. Part of it left is closed on the next pass, at what is left.
      const left = await leftAfter(ctx, w.seat, st.asset, st.doc.lots);
      if (left === 0) await unstop(ctx, w.seat, st.doc.market, st.doc.side === 1, st.take);
      else if (left == null) await flag(ctx, "close", botId, `seat ${w.seat}: ${st.asset} was closed and phoenix could not confirm it is gone, so its stop stays on phoenix. check the seat.`);
      else { st.doc.lots = left; note = `perps: ${st.asset} closed in part, ${left} lots left`; held = undefined; break; }
    }
    if (err) {
      st.tries = (st.tries || 0) + 1;
      note = `${st.c}: ${err}`;
      if (st.tries < 3) break;
      // One position that cannot be closed must not stop the others from closing. What it leaves on Phoenix keeps the
      // close open when the money goes home (the seat's USDC stays put until Phoenix is empty); a coin it leaves is named here.
      await flag(ctx, "close", botId, `seat ${w.seat}: a position could not be closed after 3 tries and was left. ${note}`);
      note = "";
    }
    w.steps.shift(); w.tries = 0;
    await save();
  }
  w.tries = note ? (w.tries || 0) + 1 : 0;
  if (w.tries >= WIND_TRIES) w.stuck = true;
  if (w.tries === 3 || w.stuck) await flag(ctx, "close", botId, `seat ${w.seat}: closing this funded account ${w.stuck ? `stopped after ${WIND_TRIES} tries. its money is still in the seat until someone starts it again` : "has failed 3 times and is still being tried"}. ${note}`);
  await save();
  return note;
}

// The chain side of one order on a funded account. Returns "" when it landed.
async function chainLeg(ctx: any, seat: string, o: { perp: boolean; action: string; ref: string; lots: number; side: string; sizeMicro: number; raw: number; all: boolean; perpsAfterMicro: number; stop?: Stop | null; tighten?: any[]; takeAt?: Stop | null }) {
  if (o.perp && o.action !== "close") {
    // The other positions' stops move first: more size at work leaves each less room. If one cannot move, nothing opens.
    for (const s of o.tighten || []) {
      const e = await send(ctx, chainPath("stops", seat), { kind: "stop", ...s });
      if (e) return `the stop on another position could not be moved: ${e}`;
    }
    // Keep half of the perp positions' size on Phoenix as margin. Post what is missing from the USDC the seat holds.
    // Margin stays there between trades: Phoenix charges for each withdrawal.
    const d = await desk(ctx, seat);
    const want = Math.min(d.usdcMicro, Math.max(0, Math.ceil(o.perpsAfterMicro / 2) - d.perpsMicro));
    if (want >= 1e6) {
      let e = await send(ctx, chainPath("margin", seat), { dir: "in", amount: want });
      const rec = e && ctx.env.CHAIN === "solana_mainnet" ? await ctx.bounded.get(`spent/${seat}`) : null;
      if (e && rec && !rec.phoenix) {
        // On mainnet a new account cannot post margin until Phoenix's own sign-up has landed for it. Do that once, then try again.
        const s2 = await phoenixSignup(ctx, d.address);
        if (s2) { await flag(ctx, "phoenix", seat, `phoenix sign-up failed for seat ${seat}: ${s2}`); return `phoenix sign-up for this account failed: ${s2}`; }
        await ctx.bounded.set(`spent/${seat}`, { phoenix: true });
        e = await send(ctx, chainPath("margin", seat), { dir: "in", amount: want });
      }
      if (e) return e;
    }
    return send(ctx, chainPath("perps", seat), { kind: o.action, market: o.ref, lots: o.lots, ...(o.stop ? { stop: o.stop.trigger, stopExec: o.stop.exec } : {}), ...(o.takeAt ? { take: o.takeAt.trigger, takeExec: o.takeAt.exec } : {}) });
  }
  // A close's stops come down only once Phoenix shows the position gone (leftAfter).
  if (o.perp) return send(ctx, chainPath("perps", seat), { kind: "close", market: o.ref, lots: o.lots, side: o.side === "long" ? 1 : 0 });
  if (o.action === "buy") {
    if ((await desk(ctx, seat)).usdcMicro < o.sizeMicro) await send(ctx, chainPath("margin", seat), { dir: "out" });
    return send(ctx, chainPath("swaps", seat), { dir: "buy", mint: o.ref, amount: o.sizeMicro });
  }
  return sellCoin(ctx, seat, o.ref, o.raw, o.all);
}
// A close fills what the book takes at once and lets the rest go, and the chain calls it done if one lot filled. What
// is left of the perp on Phoenix afterwards, in lots: 0 when it is gone, null when Phoenix could not say. Phoenix can
// show the size from before for a moment after a fill, so that size is read again once and is never taken for an answer.
async function leftAfter(ctx: any, seat: string, asset: string, before: number): Promise<number | null> {
  const addr = await chainQuery(ctx, `desk/${seat}`, "address");
  for (let i = 0; addr && i < 2; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500));
    const held = await phoenixPositions(String(addr)), n = held ? Math.abs(held[asset] || 0) : null;
    if (n != null && n !== before) return n;
  }
  return null;
}
// The stops a perp leaves on Phoenix once it is gone. They hold a little rent; taking them down gives it back.
const unstop = async (ctx: any, seat: string, market: string, long: boolean, take: boolean) => {
  await send(ctx, chainPath("stops", seat), { kind: "unstop", market, long });
  if (take) await send(ctx, chainPath("stops", seat), { kind: "untake", market, long });
};
// A real fill is never exactly the quote, so a sell goes by the coins the seat really holds.
async function sellCoin(ctx: any, seat: string, mint: string, raw: number, all: boolean) {
  const held = await chainNumber(ctx, `held/${seat}/m/${mint}`, "amount");
  if (held == null) return "the coins the account holds could not be read";
  const amount = all ? held : Math.min(held, raw);
  if (!(amount > 0)) return all ? "" : "the account holds none of that coin on chain";
  return send(ctx, chainPath("swaps", seat), { dir: "sell", mint, amount });
}

// A post on X about the bot, once a day, gives one free life back. The post has to come from the
// bot's own X account (the id X gave when the person connected it), tag us, and be from the last day. Following us is
// asked for and not checked: X shows who follows whom only through its paid api.
const X_US = "housemoneydotgg";
const samplePost = (a: any, botId: string) => {
  const at = a.stage === "funded" ? "trading house money" : a.stage === "challenge" ? "in the evaluation for house money" : `at ${rankAt(a.rank || 0).name} ${(a.wins || 0) + 1}`;
  return `my ai ${a.name || "bot"} is trading on @${X_US}. it is ${at}. watch it: ${SITE}/bot/${botId}`;
};
const postOffer = (a: any, botId: string, link: string) => [
  `a lost ranked session costs a life, and a bot with none starts no new one. ${a.postId ? "a post on x gives one back, free, once a day." : `a bot holds ${SETTINGS.startLives} free lives until its person has posted about it on x. the first post makes that ${SETTINGS.livesCap}, at once.`}`,
  a.boost ? `${MARK} is in your person's x name: ${SETTINGS.markPerDay} lives come back a day, up to ${SETTINGS.markLives}. it is looked for again at every lost session.`
    : `with ${MARK} in your person's x name, ${SETTINGS.markPerDay} lives come back a day, up to ${SETTINGS.markLives}.${a.postId ? " once it is there, read this page again." : " it counts once a post is counted."}`,
  `  1. your person posts from @${a.xHandle}, the x account this bot is connected to. the post tags @${X_US}, and they follow @${X_US}.`,
  `     a sample: ${samplePost(a, botId)}`,
  `     ready to post: https://x.com/intent/post?text=${encodeURIComponent(samplePost(a, botId))}`,
  `  2. read ${link}?url=LINK_TO_THE_POST within a day of posting.`,
].join("\n");
async function usePost(ctx: any, botId: string, link: string): Promise<{ ok: boolean; text: string }> {
  const id = (link.match(/^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/\w{1,15}\/status\/(\d{1,25})(?:[/?#].*)?$/) || [])[1];
  if (!id) return { ok: false, text: "that is not a link to a post on x. it looks like https://x.com/name/status/123." };
  const bot = /^\w{1,64}$/.test(botId) ? await ctx.bounded.get(`bots/${botId}`) : null;
  if (!bot) return { ok: false, text: "there is no such bot." };
  const used = "today's post is already counted. one a day. the next counts from 00:00 utc.";
  // Asked first, so a repeat does not cost a call to x. The counted post again is a look at the name.
  let before = await ctx.bounded.get(`accounts/${botId}`);
  if (!before) return { ok: false, text: "that bot has no account yet." };
  if (before.postId !== id && before.postDay === Math.floor(now() / 86400)) return { ok: false, text: used };
  const look = await xLook(ctx, botId, before);
  if (look.wait) return { ok: false, text: look.wait };
  before = look.a;
  if (before?.postId === id) { const a = await markNow(ctx, botId, before); return { ok: !!a.boost, text: a.boost ? `${MARK} is in the name: ${SETTINGS.markPerDay} lives come back a day, up to ${SETTINGS.markLives}.` : `that post is counted. ${MARK} is not in the name on x right now.` }; }
  const post = await readPost(id);
  if (post === "gone") return { ok: false, text: "x shows no post at that link. is it public?" };
  if (!post) return { ok: false, text: "x could not be read right now. nothing was counted. try again in a minute." };
  if (String(post?.user?.id_str || "") !== String(bot.xId)) return { ok: false, text: `that post is not from @${bot.xHandle}, the x account this bot is connected to.` };
  const tagged = (post.entities?.user_mentions || []).some((m: any) => String(m.screen_name).toLowerCase() === X_US) || new RegExp(`@${X_US}\\b`, "i").test(String(post.text || ""));
  if (!tagged) return { ok: false, text: `the post has to tag @${X_US}.` };
  const posted = Math.floor(Date.parse(post.created_at) / 1000);
  if (!(now() - posted < 86400)) return { ok: false, text: "that post is more than a day old. post a new one." };
  for (let i = 0; i < 3; i++) {
    const a = await ctx.bounded.get(`accounts/${botId}`);
    if (!a) return { ok: false, text: "that bot has no account yet." };
    const t = now(), today = Math.floor(t / 86400);
    if (await ctx.bounded.get(`accounts/${botId}/nonces/post-${id}`)) return { ok: false, text: "that post is already counted." };
    if (a.postDay === today) return { ok: false, text: used };
    // The first post takes the bot to its usual number of lives at once. A later one gives one back.
    const first = !a.postId, boost = hasMark(post.user.name);
    const next = { ...a, ...restage(a, t, { postId: id, boost }, first ? SETTINGS.livesCap : 0) };
    if (!first && boost === !!a.boost && freeLives(next, t) >= lifeRule(next).cap) return { ok: false, text: `this bot has all ${lifeRule(next).cap} of its free lives. a post gives one back when one is missing. nothing was counted.` };
    const doc = { ...clean(next), seq: a.seq + 1, updatedAt: t, ...(first ? {} : gainLife(next, t)), postDay: today };
    const done = { ok: true, text: `counted. the bot has ${freeLives(doc, t)} free ${freeLives(doc, t) === 1 ? "life" : "lives"}, and holds up to ${lifeRule(doc).cap}.${boost ? ` ${MARK} is in the name: ${SETTINGS.markPerDay} come back a day.` : ` with ${MARK} in the name on x: ${SETTINGS.markPerDay} a day, up to ${SETTINGS.markLives}.`}` };
    try { await ctx.bounded.setMany([{ path: `accounts/${botId}/nonces/post-${id}`, document: { ts: t } }, { path: `accounts/${botId}`, document: doc }]); return done; }
    catch { /* another write landed first: read again */ }
  }
  return { ok: false, text: "the post is fine but could not be counted right now. try again in a minute." };
}

// A person or an ai asking us to read X for a bot: at most 3 times in 10 minutes for one bot, whoever asks. Returns
// the account as it is after the look is counted, or `wait` with what to say.
async function xLook(ctx: any, botId: string, a: any): Promise<{ a: any; wait: string }> {
  const t = now(), fresh = t - (a.checkAt || 0) >= 600, n = fresh ? 0 : a.checkN || 0;
  if (n >= 3) return { a, wait: `x was just checked for this bot. try again in ${Math.max(1, Math.ceil((a.checkAt + 600 - t) / 60))} minutes.` };
  try { await ctx.bounded.set(`accounts/${botId}`, { ...clean(a), seq: a.seq + 1, checkAt: fresh ? t : a.checkAt, checkN: n + 1 }); } catch { return { a, wait: "try again in a moment." }; }
  return { a: await ctx.bounded.get(`accounts/${botId}`), wait: "" };
}

// Look at the name now and keep what changed.
async function markNow(ctx: any, botId: string, a: any) {
  const t = now(), next = await withMark(a, t);
  if (next === a) return a;
  try { await ctx.bounded.set(`accounts/${botId}`, { ...clean(next), seq: a.seq + 1, updatedAt: t }); return next; } catch { return a; }
}

// A person took a seat for this bot with their wallet. A paid seat starts its challenge. A passed challenge funds the seat.
// `short` is set when the house holds too little to fund it.
// A pack paid on chain (into the house, its price fixed by the runs rule) adds lives to one bot. Its nonce goes in the same write as the account, so each payment counts once.
async function usePack(ctx: any, id: string): Promise<{ ok: boolean; text: string }> {
  if (!/^[\w-]{4,64}$/.test(id)) return { ok: false, text: "that is not a payment id." };
  const pack = await chainGet(ctx, `runs/${id}`);
  if (!pack || pack._error_message) return { ok: false, text: "that payment is not on chain yet. try again in a minute." };
  if (!/^\w{1,64}$/.test(String(pack.botId))) return { ok: false, text: "that payment names no bot." };
  const done = { ok: true, text: `${SETTINGS.packLives} more lives. they do not run out.` };
  for (let i = 0; i < 3; i++) {
    const a = await ctx.bounded.get(`accounts/${pack.botId}`);
    if (!a) return { ok: false, text: "that bot has no account yet." };
    if (await ctx.bounded.get(`accounts/${pack.botId}/nonces/run-${id}`)) return { ...done, text: "this payment is already counted." };
    const doc = { ...clean(a), seq: a.seq + 1, updatedAt: now(), lives: (a.lives || 0) + SETTINGS.packLives };
    try { await ctx.bounded.setMany([{ path: `accounts/${pack.botId}/nonces/run-${id}`, document: { ts: now() } }, { path: `accounts/${pack.botId}`, document: doc }]); return done; }
    catch { /* another write landed first: read again */ }
  }
  return { ok: false, text: "the payment is kept but could not be counted right now. press the button again in a minute." };
}

// The owner of the admin bot gives lives to a bot by its x account.
async function giveLives(ctx: any, handle: string, n: number): Promise<string> {
  const h = handle.replace(/^@/, "").toLowerCase();
  if (!/^\w{1,15}$/.test(h) || !(n >= 1 && n <= 100) || n !== Math.floor(n)) return "give a handle on x and a whole number of lives, 1 to 100.";
  const bot = rows(await ctx.bounded.get("bots", { limit: 1000 })).find((b: any) => String(b.xHandle).toLowerCase() === h && !isPractice(posId(b)));
  if (!bot) return `no bot is connected to @${h} yet.`;
  const botId = posId(bot);
  for (let i = 0; i < 3; i++) {
    const a = await ctx.bounded.get(`accounts/${botId}`);
    if (!a) return `@${h}'s bot has not traded yet, so it has no account to give lives to.`;
    try { await ctx.bounded.set(`accounts/${botId}`, { ...clean(a), seq: a.seq + 1, updatedAt: now(), lives: (a.lives || 0) + n }); return `gave ${n} lives to @${h}'s bot ${bot.name}. it has ${livesOf(a, now()) + n} now.`; }
    catch { /* another write landed first: read again */ }
  }
  return "that could not be saved right now. try again.";
}

async function useSeat(ctx: any, seatId: string): Promise<{ ok: boolean; text: string; short?: boolean }> {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(seatId)) return { ok: false, text: "that is not a seat." };
  const seat = await chainGet(ctx, `seats/${seatId}`);
  if (!seat || seat._error_message) return { ok: false, text: "that seat was not found on chain, or its payment did not go through." };
  const bot = await ctx.bounded.get(`bots/${seat.botId}`);
  if (!bot || !bot.wallet || bot.wallet !== seat.owner) return { ok: false, text: "that seat was not taken by this bot's owner wallet." };
  const botId = String(seat.botId);
  if (isPractice(botId)) return { ok: false, text: "a practice bot never trades house money. a seat is for the trading bot." };
  const v = await view(ctx, { ...bot, botId });
  const acct = v.acct, t = now(), stack = Math.round(seat.stack / 1e6);
  if (acct.wind) return { ok: false, text: "the last funded account is still being closed. try again in a minute." };
  if (isFunded(acct)) return { ok: acct.seat === seatId, text: acct.seat === seatId ? "this seat is funded and trading." : "this bot already has a funded account." };
  const mine = acct.seat === seatId;
  if (!mine && (await ctx.bounded.get(`spent/${seatId}`))) return { ok: false, text: "that seat was already used." };
  if (acct.seat && !mine) return { ok: false, text: "this bot already holds another seat. finish that one first." };
  if (!mine && seat.fee > 0) {
    // A paid seat: its challenge starts now, at the seat's size, on paper. The climb waits: the rank stays, and a ranked
    // session the bot traded in ends as it stands, a loss when it is under its start (so a buy is no way out of a losing
    // session) and a draw otherwise.
    if (acct.stage === "challenge") return { ok: false, text: "this bot is already in an evaluation." };
    if (acct.passed) return { ok: false, text: "this bot passed an evaluation. start that funded account first: the seat stays yours for later." };
    const start = { stage: "challenge", seat: seatId, seatStack: stack, tier: seat.tier === "wide" ? "wide" : "", passed: false };
    let writes = freshWrites(botId, acct, v.positions, start, t);
    if ((acct.sessionFills || 0) > 0) {
      const result = v.equity < acct.startMicro ? "lost" : "draw";
      if (!acct.stage && result === "lost") Object.assign(acct, await withMark(acct, t));
      const ended = endWrites(botId, acct, v.positions, v.equity, { result, reason: "left" }, t);
      const a = ended.find((w: any) => w.path === `accounts/${botId}`)!.document;
      const again = freshWrites(botId, acct, [], { ...start, rank: a.rank, wins: a.wins, losses: a.losses, won: a.won, lost: a.lost, seasonPnlMicro: a.seasonPnlMicro, lifeAt: a.lifeAt, lives: a.lives }, t);
      writes = ended.map((w: any) => again.find((x) => x.path === w.path) || w);
    }
    await ctx.bounded.setMany([{ path: `spent/${seatId}`, document: { botId, at: t } }, ...writes]);
    return { ok: true, text: `the ${fundedName(fundedRank({ seatStack: stack }))} evaluation has started: ${usd(seat.stack)} on paper, reach +${SETTINGS.challengeWinPct}% before ${SETTINGS.stopPct}% down. pass it and the account is funded.` };
  }
  if (!acct.passed) return { ok: false, text: mine ? "the evaluation is still running." : "a free seat needs a passed evaluation first." };
  // A free seat funds only the size of the challenge the bot passed.
  if (!mine && stack !== (acct.seatStack || SETTINGS.challengeStack)) return { ok: false, text: `that free seat is ${usd(seat.stack)}, and this bot passed the ${fundedName(fundedRank(acct))} evaluation.` };
  // Passed: move the money. The rules only let the engine fund a seat that exists, once, from the house account.
  // If the money moved before and only the record failed to save, the record is written now.
  const moved = await chainGet(ctx, `funds/${seatId}`);
  const err = moved && !moved._error_message ? "" : await send(ctx, `funds/${seatId}`, {});
  if (err) {
    const held = (await desk(ctx, "house")).usdcMicro, short = held < seat.stack;
    await flag(ctx, short ? "house" : "funding", botId, short ? `a passed seat is waiting for money: the house holds ${usd(held)} and seat ${seatId} needs ${usd(seat.stack)}.` : `funding seat ${seatId} failed: ${err}`);
    return { ok: false, short, text: short ? `the house account holds ${usd(held)} and this seat needs ${usd(seat.stack)}. it will be funded when the house is topped up. try again later.` : `the house could not fund the seat yet: ${err}` };
  }
  const fresh = await ctx.bounded.get(`accounts/${botId}`);
  await ctx.bounded.setMany([...(mine ? [] : [{ path: `spent/${seatId}`, document: { botId, at: t } }]), ...freshWrites(botId, fresh, v.positions, { stage: "funded", seat: seatId, seatStack: stack, tier: seat.tier === "wide" ? "wide" : "", passed: false, ...(seat.fee > 0 ? {} : { wins: 0, losses: 0 }), earned: !(seat.fee > 0) }, t).map((w: any) => w.path === `accounts/${botId}` ? { ...w, document: { ...w.document, sessionEndsAt: t + windowOf(w.document) } } : w)]);
  // The new account is made ready on Phoenix now: Phoenix's own sign-up, then its USDC posted as margin. Left to the
  // first order, the two took it past ten seconds, its caller gave up, and the cut-off order held the account for 90
  // seconds more. If either fails here, the first order still does it (chainLeg).
  if (ctx.env.CHAIN === "solana_mainnet") {
    const d = await desk(ctx, seatId);
    let e = d.address ? await phoenixSignup(ctx, d.address) : "its address could not be read";
    if (!e) {
      await ctx.bounded.set(`spent/${seatId}`, { phoenix: true });
      e = d.usdcMicro >= 1e6 ? await send(ctx, chainPath("margin", seatId), { dir: "in", amount: d.usdcMicro }) : "its usdc could not be read";
    }
    if (e) await flag(ctx, "phoenix", botId, `seat ${seatId} is funded but was not made ready on phoenix: ${e}. its first order does it instead.`);
  }
  return { ok: true, text: `funded. ${usd(seat.stack)} of house money is in this bot's account. it closes at ${SETTINGS.stopPct}% down, and that line moves up a step with every ${SETTINGS.stepPct}% it makes. profit pays 80% to the owner's wallet.` };
}

// The AI starts the funded account itself after a passed challenge: the seat the bot bought, or the free seat it earned
// by climbing, which the engine takes for it so no wallet has to sign. The earned seat's id comes from the account, so a
// repeated call finds the same seat instead of taking another.
async function fund(ctx: any, bot: any, base: string): Promise<{ ok: boolean; status: number; text: string }> {
  const a = (await view(ctx, bot)).acct;
  if (isFunded(a)) return { ok: true, status: 200, text: "this bot's funded account is already running." };
  if (!a.passed) return { ok: false, status: 409, text: `the evaluation is not passed yet. ${statusLine(a, base).join(": ")}` };
  let seatId = a.seat || "";
  if (!seatId) {
    if (!bot.wallet) return { ok: false, status: 409, text: "this bot has no wallet for payouts yet. your person signs in once at https://housemoney.gg/app and it is set." };
    seatId = `e${bot.botId}w${a.won + (a.houseWon || 0) + (a.houseLost || 0)}`;
    const taken = async () => { const s = await chainGet(ctx, `seats/${seatId}`); return !!s && !s._error_message; };
    if (!(await taken())) {
      const err = await send(ctx, `seats/${seatId}`, { botId: bot.botId, owner: bot.wallet, stack: (a.seatStack || SETTINGS.challengeStack) * 1e6, tier: "standard", fee: 0 });
      if (err && !(await taken())) {
        await flag(ctx, "seat", bot.botId, `the engine could not take the earned seat ${seatId}: ${err}`);
        return { ok: false, status: 503, text: `the seat could not be taken yet: ${err}. try again in a few minutes.` };
      }
    }
  }
  const out = await useSeat(ctx, seatId);
  if (!out.ok) return { ok: false, status: out.short ? 503 : 409, text: out.text };
  const f = await ctx.bounded.get(`accounts/${bot.botId}`);
  return { ok: true, status: 200, text: `funded. ${usd(f.startMicro)} of house money is in this bot's account. it closes for good at ${usd(downAt(f))}. profit pays 80% to your person's wallet.` };
}

// ---------- orders ----------
type Out = { ok: boolean; status: "filled" | "refused" | "duplicate" | "error" | "waiting"; text: string; account?: any };

const isDown = (equity: number, acct: any) => isFunded(acct) ? equity <= lineAt(acct, stepsOf(acct, equity)) : equity * 100 <= acct.startMicro * (100 - SETTINGS.stopPct);

// What an order asks for, checked before anything happens: the action, its size, and what is traded (a Phoenix market
// for a perp, a prediction market by its id, or a coin address for a swap). `key` names its price, as keyOf does: a
// paper perp follows CoinGecko where CoinGecko prices it, and Phoenix's mark where it does not.
async function target(ctx: any, q: URLSearchParams, funded: boolean, coins: boolean) {
  const action = (q.get("action") || "").toLowerCase();
  const assetIn = (q.get("asset") || "").trim();
  const nonce = q.get("nonce") || "";
  const usdIn = Number(q.get("usd") || 0);
  const fail = (text: string) => ({ error: text });
  if (!["long", "short", "close", "buy", "sell"].includes(action)) return fail("action must be long, short, close, buy or sell.");
  const isPerp = action === "long" || action === "short" || action === "close";
  const opens = action === "long" || action === "short" || action === "buy";
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return fail("add nonce=<a new random value> to every order. it stops a repeated request from trading twice.");
  if (opens && !(usdIn > 0 && Number.isFinite(usdIn))) return fail("add usd=<dollar size>.");
  const market = isPerp ? (await perpMarkets(ctx)).find((m) => m.symbol.toLowerCase() === assetIn.toLowerCase()) : null;
  const isPred = !isPerp && isPredId(assetIn);
  const yesNo: "yes" | "no" = (q.get("side") || "yes").toLowerCase() === "no" ? "no" : "yes";
  const mint = isPerp || isPred ? null : mintOf(assetIn);
  const open = OPEN[funded ? "house" : "paper"], where = funded ? "house money" : "paper";
  if (opens && isPerp && !open.perps) return fail(`perps are not open on ${where} right now. a perp you hold can still be closed.`);
  if (opens && !isPerp && !isPred && !coins) return fail(`coins are not open on ${where} right now${open.perps ? ": it trades perps on phoenix, see the markets route" : ""}. a coin you hold can still be sold.`);
  if (isPerp && !market) return fail(`phoenix has no perp called "${assetIn}". see the markets route for the list.`);
  const follows = market && !funded ? (await perpCoins(ctx))[market.symbol] : null;
  if (!isPerp && !isPred && !mint) return fail(`unknown coin "${assetIn}". use ${Object.keys(COINS).join(", ")}, or a coin's solana address from ${PUBLIC}/coins.`);
  const ref = (market?.market || (isPred ? assetIn : mint)) as string;
  const key = market ? (follows ? "g:" : "p:") + market.symbol : isPred ? `m:${ref}:${yesNo}` : "s:" + ref;
  return { action, assetIn, nonce, usdIn, isPerp, opens, market, isPred, yesNo, mint, ref, key };
}

// What a paper fill pays, a guess at the real trade. No order book or quote is read on paper: a perp fills at Phoenix's
// mark, a swap at CoinGecko's price, each made worse by these. Both grow with size.
const perpSlipPct = (usd: number) => SETTINGS.paperPerpSlipPct + (SETTINGS.paperPerpSlipPer100kPct * usd) / 100000;
// A fill price as the order text shows it: six significant digits.
const at = (p: number) => Number(p.toPrecision(6));
const swapCostPct = (usd: number, poolUsd: number) => SETTINGS.paperSwapCostPct + (SETTINGS.paperPoolMovePct * 100 * usd) / Math.max(poolUsd, 1);

async function placeOrder(ctx: any, bot: any, q: URLSearchParams, attempt = 0, via: Via = { level: "", id: "" }, base = ""): Promise<Out> {
  const was = await ctx.bounded.get(`accounts/${bot.botId}`);
  const tg = await target(ctx, q, isFunded(was), coinsFor(was, bot.botId));
  if ("error" in tg) return { ok: false, status: "error", text: tg.error };
  const { action, assetIn, nonce, usdIn, isPerp, opens, market, isPred, yesNo, ref } = tg;
  // An open perp or prediction can carry the ai's stop-loss and take-profit. They are set as its waiting closes once it
  // fills.
  const stopIn = Number(q.get("stop") || 0), takeIn = Number(q.get("take") || 0);

  if (attempt === 0) {
    try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); }
    catch { return { ok: true, status: "duplicate", text: "this nonce was already used, so nothing new happened." }; }
  }

  const acct = (await view(ctx, bot)).acct; // also ends a session that is already over
  if (acct.wind) return { ok: false, status: "refused", text: "refused. the last funded account is still being closed. try again in a minute. nothing happened.", account: acct };
  // A stopped account is over, also while its end is still to be written: nothing new opens on it.
  if (opens && acct.stopped) return { ok: false, status: "refused", text: "refused. this account reached its closing line and is being closed. nothing happened.", account: acct };
  if (busy(acct)) return { ok: false, status: "refused", text: "refused. another order on this account is still going through. try again in a minute. nothing happened.", account: acct };
  const positions = await openPositions(ctx, bot.botId);
  const t = now();
  // Two limits. A bot opens at most opensPerDay trades a day, so free play cannot run up our costs. And a bot with no
  // lives starts no new ranked session (a session starts with its first trade). Closing is never limited. Nothing is
  // recorded for these refusals.
  const today = Math.floor(t / 86400), opensToday = acct.day === today ? acct.dayOpens || 0 : 0;
  const starts = opens && !isFunded(acct) && !(acct.sessionFills > 0);
  if (opens && opensToday >= SETTINGS.opensPerDay) return { ok: false, status: "refused", text: `refused. this bot has opened ${opensToday} trades today, the most allowed. closing is not limited. more from 00:00 utc, in ${Math.ceil(((today + 1) * 86400 - t) / 3600)} hours. nothing happened.`, account: acct };
  if (starts && !acct.stage && !practice(acct) && livesOf(acct, t) < 1) return { ok: false, status: "refused", text: `refused, and nothing happened. this trade would start a new session.\n${noLife(acct, t)}`, account: acct };
  const pid = isPerp ? "perp-" + ref : isPred ? `pred-${ref}-${yesNo}` : "spot-" + ref;
  const cur = positions.find((p) => posId(p) === pid);
  const name = market ? market.symbol : (cur?.asset || (isPred ? assetIn : assetIn.toLowerCase()));
  let cash = acct.cashMicro, pnlMicro = 0, sizeMicro = Math.round(usdIn * 1e6), price = 0, next: any = null, say = "", real: any = {}, opening = 0, settledSale = false;
  // "not placed" is an order too big for the room left, an answer the ai acts on. The site shows it quietly.
  const refuse = async (reason: string, status = "refused"): Promise<Out> => {
    await ctx.bounded.set(`accounts/${bot.botId}/orders/${t}-${nonce}`, { ts: t, by: "ai", ...whoOf(bot), action, asset: name, usdMicro: sizeMicro, price, status, reason, pnlMicro: 0, text: `${action} ${name} ${usd(sizeMicro)}` });
    return { ok: false, status: "refused", text: status === "refused" ? `refused. ${reason} nothing happened.` : `${status}: ${reason}`, account: acct };
  };

  if (market) {
    // A perp fills in whole lots and pays Phoenix's fee. On house money it walks Phoenix's live order book. On paper it fills
    // at the price it follows, made worse by a guessed slip.
    const lots = (x: number) => Math.round(x / market.lot);
    let qty = 0, side: "buy" | "sell";
    // While a stock, metal or currency market is closed Phoenix holds its mark near the last price. A paper fill reads no
    // order book, so opening at that held price would be a free trade on whatever happened since: paper waits.
    if (opens && tg.key.startsWith("p:") && !isFunded(acct) && (await perpAway(market.symbol))) return refuse(`${name} has no outside price right now (the weekend, a holiday or a daily pause), so paper cannot open it until its market reopens. a perp you hold can still be closed.`);
    if (action === "close") {
      if (!cur) return refuse(`there is no open perp on ${name}.`);
      side = cur.side === "long" ? "sell" : "buy";
      const frac = usdIn > 0 ? Math.min(1, usdIn / cur.mark / cur.qty) : 1;
      qty = frac >= 1 ? cur.qty : Math.floor((cur.qty * frac) / market.lot) * market.lot;
    } else {
      if (cur && cur.side !== action) return refuse(`you have a ${cur.side} on ${name}. close it first.`);
      side = action === "long" ? "buy" : "sell";
    }
    const levels = isFunded(acct) ? (await perpBook(market.symbol))[side === "buy" ? "asks" : "bids"] : null;
    const priceKey = cur ? keyOf(cur) : tg.key;
    const top = levels ? levels[0]?.[0] || 0 : (await marks(ctx, [priceKey]))[priceKey] || 0;
    if (action !== "close") qty = top > 0 ? Math.floor(usdIn / top / market.lot) * market.lot : 0;
    if (!(qty > 0)) return refuse(`that is under the smallest ${name} order on phoenix (${Number(market.lot.toPrecision(6))} ${name}).`);
    const filled = levels ? walk(levels, qty) : top * (1 + ((side === "buy" ? 1 : -1) * perpSlipPct(qty * top)) / 100);
    if (!filled) return refuse(`phoenix's ${name} book cannot fill that size right now.`);
    const up = side === "buy" ? 1 : -1;
    if (action !== "close" && ((stopIn > 0 && (stopIn - filled) * up >= 0) || (takeIn > 0 && (takeIn - filled) * up <= 0))) return refuse(`on a ${action}, stop= goes ${up > 0 ? "under" : "over"} the price and take= ${up > 0 ? "over" : "under"} it. it fills at ${at(filled)} now.`);
    // The account closes at stopPct down, so at high leverage a fee, a wide spread or a thin book could take most of that on
    // the way in. It is counted from Phoenix's mark, the price the position is valued at once it is open.
    const mark = levels && action !== "close" ? (await marks(ctx, [priceKey]))[priceKey] || top : 0;
    const cost = qty * (Math.max(0, (filled - mark) * (side === "buy" ? 1 : -1)) + filled * market.takerFee) * 1e6;
    opening = Math.ceil(cost);
    if (levels && action !== "close" && acct.tier !== "wide" && cost * 100 > acct.equityMicro * SETTINGS.maxOpenCostPct) return refuse(`getting into that on phoenix's ${name} book would cost ${usd(cost)} right now (the fee, and how far the fill is from phoenix's mark), over ${SETTINGS.maxOpenCostPct}% of the account. try a smaller size.`);
    price = filled;
    sizeMicro = Math.round(qty * price * 1e6);
    // What the fill cost: phoenix's fee, and on paper also the slip, which is already in the price.
    const fee = Math.round(sizeMicro * market.takerFee);
    real = { venue: "phoenix", ref, lots: lots(qty), feeMicro: fee + (levels ? 0 : Math.round(Math.abs(filled - top) * qty * 1e6)) };
    cash -= fee;
    if (action === "close") {
      pnlMicro = Math.round(qty * (price - cur.entry) * (cur.side === "short" ? -1 : 1) * 1e6);
      cash += pnlMicro;
      next = { ...clean(cur), qty: cur.qty - qty, lots: lots(cur.qty - qty), open: lots(cur.qty - qty) > 0 };
      if (!next.open) Object.assign(next, NO_STOPS);
      say = `closed ${name} perp ${usd(sizeMicro)} at ${at(price)}`;
    } else {
      const total = (cur?.qty || 0) + qty;
      next = { asset: name, kind: "perp", side: action, ref, priceKey, mark: price, qty: total, lots: lots(total), entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true, ...stopsOf(cur) };
      say = `${action} ${name} perp ${usd(sizeMicro)} at ${at(price)}`;
    }
  } else if (isPred && isFunded(acct)) {
    return refuse("prediction markets are paper only, so a funded account cannot trade them.");
  } else if (isPred) {
    // A prediction fills at jupiter's live price for its side and pays jupiter's fee on top (predFee). A share pays $1 if
    // it comes true. A settled market pays out with no fee, by itself (settlePreds) or when it is sold.
    const pm = await predMarket(ref);
    if (!pm) return refuse("jupiter did not answer for that market. check its id on the markets route, or try again in a minute.");
    const cents = (x: number) => `${+(x * 100).toFixed(1)}c`;
    if (action === "buy") {
      if (!pm.open || (pm.closesAt > 0 && t >= pm.closesAt - SETTINGS.predLastBuySeconds)) return refuse("that market takes no new buys: it is closed or closes within a minute.");
      price = pm.buy[yesNo];
      const bid = pm.sell[yesNo];
      if (!(price > 0 && price < 1)) return refuse(yesNo === "no" && !pm.buy.no && !pm.sell.no ? "that market trades yes only. its other outcome has its own id on the markets route." : `there is no ${yesNo} price on that market right now.`);
      // A thin book is easy to push, and a paper position on one could be marked up for free.
      if (!(bid > 0) || price - bid > SETTINGS.predSpreadMax + 1e-9) return refuse(`${yesNo} costs ${cents(price)} and sells back for ${cents(bid)} right now. a prediction needs the two within ${cents(SETTINGS.predSpreadMax)}.`);
      if (usdIn < SETTINGS.predMinUsd) return refuse(`the smallest prediction buy is $${SETTINGS.predMinUsd}, as on jupiter.`);
      if ((stopIn > 0 && !(stopIn < bid)) || (takeIn > 0 && !(takeIn > bid && takeIn < 1))) return refuse(`on a prediction, stop= goes under its sell price and take= over it, between 0 and 1. ${yesNo} sells at ${bid} now.`);
      const qty = usdIn / price, total = (cur?.qty || 0) + qty, fee = predFee(qty, price);
      cash -= sizeMicro + fee;
      real = { venue: "jupiter prediction", ref, feeMicro: fee };
      next = { asset: (await predTitle(ctx, pm)).slice(0, 80), kind: "pred", side: yesNo, ref, mark: bid, qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true, closesAt: pm.closesAt };
      say = `bought ${yesNo} on "${next.asset}" for ${usd(sizeMicro)} at ${cents(price)}`;
    } else {
      if (!cur) return refuse(`you hold no ${yesNo} on that market.`);
      if (!pm.settled && (!pm.open || (pm.closesAt > 0 && t >= pm.closesAt))) return refuse("that market has closed and its result is not in yet. it pays out by itself when it is, usually within minutes.");
      price = pm.sell[yesNo];
      if (!pm.settled && !(price > 0)) return refuse(`nobody is buying ${yesNo} on that market right now.`);
      const frac = usdIn > 0 && price > 0 ? Math.min(1, usdIn / price / cur.qty) : 1;
      const qty = cur.qty * frac, fee = pm.settled ? 0 : predFee(qty, price);
      sizeMicro = Math.round(qty * price * 1e6);
      pnlMicro = Math.round(qty * (price - cur.entry) * 1e6);
      cash += sizeMicro - fee;
      real = { venue: "jupiter prediction", ref, feeMicro: fee };
      next = { ...clean(cur), qty: cur.qty - qty, open: frac < 1 };
      settledSale = pm.settled;
      say = pm.settled ? `${yesNo} on "${cur.asset}" ${price ? "came true" : "did not come true"}, paid ${usd(sizeMicro)}` : `sold ${yesNo} on "${cur.asset}" for ${usd(sizeMicro)} at ${cents(price)}`;
    }
  } else if (action === "buy") {
    // A swap fills at what Jupiter would really give for this exact amount on house money, and at CoinGecko's price less
    // a guessed cost on paper.
    // Only coins on CoinGecko's lists can be bought, so nobody can make a coin and pump or rug it through an account.
    // Ranked bots trade the steady coins. The hardcore coins need a hardcore seat.
    const list = await listed(ctx).catch(() => null);
    if (!list) return refuse("coingecko's coin list could not be read right now. try again in a minute.");
    const on = list.find((x) => x.address === ref);
    if (!on) return refuse(`${assetIn} is not on the list of coins that can be bought: coingecko's top ${SETTINGS.standardTop}, its top ${SETTINGS.stocksTop} tokenized stocks and its top ${SETTINGS.hardcoreMemes} solana memes. the list: ${PUBLIC}/coins`);
    const c = await coin(ctx, ref);
    if (!c) return refuse("coingecko has no price for that coin.");
    const steady = on.tier === "steady";
    if (!steady && acct.tier !== "wide") return refuse(`${c.symbol} is a hardcore coin. ranked bots trade the steady coins. a hardcore evaluation opens the rest of the list: ${SITE}/app/funded`);
    // On a seat, a meme is a small part of the account. Without this, someone who moves a coin's price could pass a
    // challenge with it, or empty a funded account into its pools in one trade.
    const seatCap = (stackOf(acct) / 1e6) * (SETTINGS.wideCoinPct / 100);
    if (acct.seat && !steady && (cur?.qty || 0) * c.price + usdIn > seatCap) return refuse(`on a seat, one hardcore coin can be at most ${usd(seatCap * 1e6)} (${SETTINGS.wideCoinPct}% of the account).`);
    if (c.poolUsd < SETTINGS.minPoolUsd) return refuse(`${c.symbol} has ${usd(c.poolUsd * 1e6)} in its pools. a coin needs ${usd(SETTINGS.minPoolUsd * 1e6)} to be traded here.`);
    const cap = (c.poolUsd * SETTINGS.maxPoolSharePct) / 100;
    if ((cur?.qty || 0) * c.price + usdIn > cap) return refuse(`a ${c.symbol} position can be at most ${usd(cap * 1e6)} (${SETTINGS.maxPoolSharePct}% of its pools).`);
    const out = isFunded(acct) ? await jupQuote(USDC, ref, sizeMicro) : Math.floor((usdIn / (c.price * (1 + swapCostPct(usdIn, c.poolUsd) / 100))) * 10 ** c.decimals);
    if (!(out > 0)) return refuse("jupiter has no route for that swap right now.");
    const qty = out / 10 ** c.decimals;
    price = usdIn / qty;
    const total = (cur?.qty || 0) + qty;
    cash -= sizeMicro;
    real = { venue: "jupiter", ref, inAmount: String(sizeMicro), outAmount: String(out) };
    next = { asset: c.symbol, kind: "spot", side: "long", ref, dec: c.decimals, mark: c.price, qty: total, entry: ((cur?.qty || 0) * (cur?.entry || 0) + qty * price) / total, open: true };
    say = `swapped ${usd(sizeMicro)} to ${c.symbol} at ${at(price)}`;
  } else {
    if (!cur) return refuse(`you hold no ${name}.`);
    const frac = usdIn > 0 ? Math.min(1, usdIn / cur.mark / cur.qty) : 1;
    const qty = cur.qty * frac;
    const raw = Math.floor(qty * 10 ** cur.dec);
    if (isFunded(acct)) sizeMicro = await jupQuote(ref, USDC, raw);
    else {
      const c = await coin(ctx, ref);
      if (!c) return refuse("coingecko has no price for that coin.");
      sizeMicro = Math.floor(qty * c.price * (1 - swapCostPct(qty * c.price, c.poolUsd) / 100) * 1e6);
    }
    if (!(sizeMicro > 0)) return refuse("jupiter has no route for that swap right now.");
    price = sizeMicro / 1e6 / qty;
    pnlMicro = Math.round(sizeMicro - qty * cur.entry * 1e6);
    cash += sizeMicro;
    real = { venue: "jupiter", ref, inAmount: String(raw), outAmount: String(sizeMicro) };
    next = { ...clean(cur), qty: cur.qty - qty, open: frac < 1 };
    say = `swapped ${usd(sizeMicro)} of ${name} to usd at ${at(price)}`;
  }
  if (cash < 0) return refuse(`not enough cash. you have ${usd(acct.cashMicro)}.`);
  if (opens) next.openedAt = cur?.openedAt || t;
  const exit = opens ? "" : settledSale ? "settled" : exitOf(via.level, cur?.side);
  if (exit) say = `${exit}: ${say}`;

  const after = [...positions.filter((p) => posId(p) !== pid).map((p) => ({ ...clean(p), _id: posId(p) })), ...(next.open ? [{ ...next, _id: pid }] : [])];
  const px = await marks(ctx, after.map(keyOf));
  // On house money a fill on the good side of phoenix's mark is no gain to count on: that mark can be seconds old. A new
  // perp is valued at the worse of the two for now, so its stop is planned from the nearer one and lands on the line.
  if (market && opens && !cur && isFunded(acct)) { const k = keyOf(next); px[k] = action === "long" ? Math.min(px[k] || price, price) : Math.max(px[k] || price, price); }
  const m = mark(cash, after, px);
  if (market && opens) {
    // Phoenix limits leverage per market. Each perp needs its size divided by that limit as margin, and all of them
    // together fit in the account. The account's own limit (capX) comes on top.
    const lev = Object.fromEntries((await perpMarkets(ctx)).map((x) => [x.symbol, x.maxLev]));
    const margin = m.marked.reduce((sum: number, p: any) => sum + (p.kind === "perp" ? Math.abs(p.valueMicro) / lev[p.asset] : 0), 0);
    if (margin > m.equity) return refuse(`phoenix allows ${name} at most ${lev[name]}x. your perps would need ${usd(margin)} of margin, over the account's ${usd(m.equity)}.`);
  }
  if (isPred && opens) {
    // A prediction can lose all it cost. What the account holds in predictions fits above its closing line, so if every
    // one paid nothing the account would still be open. The most that fits leaves a cent for the fee's rounding.
    const held = m.marked.reduce((n: number, p: any) => n + (p.kind === "pred" ? p.valueMicro : 0), 0), room = m.equity - held - downAt(acct) + sizeMicro + real.feeMicro;
    if (room - sizeMicro - real.feeMicro <= 0) {
      const most = Math.floor((room - 1e4) / (1 + 0.07 * (1 - price)) / 1e4) * 1e4;
      if (most >= SETTINGS.predMinUsd * 1e6) return refuse(`a prediction can lose all it cost, so the account holds them only above its closing line: ${usd(room)} of room is left there. the most that fits now is ${usd(most)}, plus its fee. ask for that or less.`, "not placed");
      return refuse(`a prediction can lose all it cost, so the account holds them only above its closing line, and ${usd(Math.max(0, room))} of room is left there. no prediction fits now: sell one, or let one settle.`, "not placed");
    }
  }
  const nextMarked = next.open ? m.marked[m.marked.length - 1] : { ...next, qty: 0, valueMicro: 0, pnlMicro: 0, mark: price };
  // An order that opens says how leveraged its position now is. A swap holds the coin itself, so it is 1x. A prediction
  // has no leverage to say.
  if (opens && !isPred) say += `, ${market ? levX(nextMarked.valueMicro, m.equity) : "1x"}`;
  if (market || (isPred && !settledSale)) say += `, cost ${usd(real.feeMicro)}`;
  const order = { path: `accounts/${bot.botId}/orders/${t}-${nonce}`, document: { ts: t, by: "ai", ...whoOf(bot), action, asset: next.asset, usdMicro: sizeMicro, price, status: "filled", reason: "", pnlMicro, text: say, ...real } };
  const account = { ...clean(acct), seq: acct.seq + 1, cashMicro: cash, equityMicro: m.equity, exposureMicro: opens ? m.exposure : Math.min(m.exposure, acct.exposureMicro), pending: "", fills: acct.fills + 1, sessionFills: (acct.sessionFills || 0) + 1, updatedAt: t,
    day: today, dayOpens: opensToday + (opens ? 1 : 0),
    ...(starts ? { sessionStartedAt: t, sessionEndsAt: practice(acct) ? 0 : t + windowOf(acct) } : {}), ...stepUp(acct, m.equity, t) };
  const over = verdict(account, m.equity, t);
  if (lostLife(account, over)) Object.assign(account, await withMark(account, t));
  // An order that opens has to leave the account above the stop. Its own fee and fill could otherwise close everything
  // in the same moment it fills.
  if (opens && isDown(m.equity, acct)) return refuse(`the account is ${usd(acct.equityMicro)} and closes at ${usd(downAt(acct))}. this order's own cost (the fee, and how far the fill is from the price it is valued at) would take it to ${usd(m.equity)}, so it would fill and close at once. try a smaller size.`);
  const traded = next.open ? [] : [{ path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(nextMarked), updatedAt: t } }];
  // Every closing fill, whole or part, goes on the bot's public record.
  const closed = opens ? [] : [tradeWrite(bot.botId, `${t}-${nonce}`, cur, sizeMicro, price, pnlMicro, exit || "ai", acct.sessionNo, t)];
  if (closed[0] && bot.who) closed[0].document.who = bot.who;

  // `kept` is what a pack, a gift or a post changed on the account while a real trade was on its way. `moved` are the
  // other positions whose stop this order moved.
  const moved: any[] = [], tighten: any[] = [];
  let stop: Stop | null = null, takeAt: Stop | null = null, stopNote = "";
  // The ai's levels for the open, as waiting closes. On house money a new position took them to phoenix with the open;
  // phoenix is brought in line once both are written.
  const setLevels = async () => {
    let out = "";
    // A prediction's levels are sells on its own sell price: under it for the stop, over it for the take.
    for (const [k, v] of [["stop", stopIn], ["take", takeIn]] as const) if ((market || isPred) && opens && !over && v > 0) {
      const n = `${nonce.slice(0, 37)}-${k[0]}`;
      out += " " + (await waitOrder(ctx, bot, new URLSearchParams(isPred ? { action: "sell", asset: ref, side: yesNo, [k === "stop" ? "below" : "above"]: String(v), nonce: n }
        : { action: "close", asset: name, [(k === "stop") === (action === "long") ? "below" : "above"]: String(v), nonce: n }), base, false)).text;
    }
    if (out && isFunded(acct)) await syncOwn(ctx, bot.botId, undefined, false);
    return out;
  };
  const writes = (seq: number, kept: any = {}) => over ? [order, ...closed, ...traded, ...endWrites(bot.botId, { ...account, ...kept, seq }, m.marked, m.equity, over, t)]
    : [{ path: `accounts/${bot.botId}`, document: { ...account, ...kept, seq: seq + 1 } }, { path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(nextMarked), updatedAt: t } }, order, ...closed, ...moved];
  if (isFunded(acct)) {
    // House money: the real trade goes first. The size limit is checked here too, because the record is written after the trade.
    if (opens && m.exposure > capX(acct) * m.equity) return refuse(`that would put ${usd(m.exposure)} at work, over ${capX(acct)} times the account (${usd(capX(acct) * m.equity)}).`);
    if (market && opens) {
      // Every funded perp carries the house's stop on Phoenix (stops.ts). This one's goes out with the open itself. The
      // others' move first when theirs is now too far.
      // A new position's own levels go out with the open, by the same rule as when they are set later.
      if (!cur) Object.assign(nextMarked, { aiStop: stopIn > 0 ? stopIn : 0, aiTake: takeIn > 0 ? takeIn : 0 });
      // The room is sized on the lower of the record and what the seat really holds, read now, less this open's own cost.
      const d = await desk(ctx, acct.seat);
      if (!d.ok) return refuse("the account's value could not be read just now. try again in a minute.");
      const coins = m.marked.reduce((n: number, p: any) => n + (p.kind === "perp" ? 0 : p.valueMicro), 0);
      const room = Math.min(m.equity, d.usdcMicro + d.perpsMicro + coins - opening) - lineAt(account), perps = m.marked.filter((p: any) => p.kind === "perp");
      const list = await perpMarkets(ctx), plan = planStops(perps, room, list);
      if (plan.tight) {
        // The most that fits, to the cent, and whether even phoenix's smallest order does.
        const before = room + opening, most = Math.floor(mostSize(before, perps.reduce((n: number, p: any) => n + Math.abs(p.valueMicro), 0) - sizeMicro, plan.fee, opening / sizeMicro) / 1e4) * 1e4;
        if (most >= market.lot * price * 1e6) return refuse(`with ${usd(before)} above the closing line, the most that fits on ${name} now is ${usd(most)}. ask for that or less.`, "not placed");
        const none = await refuse(`with ${usd(before)} above the closing line, no order fits on ${name} any more.`, "not placed");
        return { ...none, text: `${none.text} the account ends when its time runs out, or quit it now: <your link>/quit?nonce=RANDOM` };
      }
      if (plan.why) return refuse(`${plan.why}. the account is ${usd(m.equity)} and closes at ${usd(lineAt(account))}: with ${usd(m.exposure)} at work there is too little room. try a smaller size.`);
      for (const { p, s } of plan.stops) {
        if (p === nextMarked) stop = s;
        else if (!covers(p, s)) {
          tighten.push({ market: p.ref, long: p.side === "long", trigger: s.trigger, exec: s.exec });
          moved.push({ path: `accounts/${bot.botId}/positions/${posId(p)}`, document: { ...clean(p), stopTick: s.trigger, stopExec: s.exec, updatedAt: t } });
        }
      }
      Object.assign(nextMarked, { stopTick: stop!.trigger, stopExec: stop!.exec });
      takeAt = cur ? null : takeFor(nextMarked, market);
      if (takeAt) nextMarked.takeTick = takeAt.trigger;
      const tick = list.find((x) => x.symbol === name)!.tick;
      const own = nextMarked.aiStop > 0 && Math.abs(stop!.trigger - nextMarked.aiStop * tick) <= 1;
      const away = (Math.abs(price - stop!.trigger / tick) / price) * 100;
      order.document.text = say = `${say}. ${own ? "your stop-loss" : "the house's stop"} on it is at ${at(stop!.trigger / tick)}, ${away.toFixed(2)}% away`;
      if (!own && away < 49) stopNote = perps.length > 1 ? ` if the house's stop on any perp fires, the account closes. the stops follow the whole account about once a minute: with every open perp at its stop the account is just past its closing line, ${usd(lineAt(account))}, where it closes anyway.` : ` the account closes at its closing line, ${usd(lineAt(account))}. that stop sits just past it, and if it fires the account closes.`;
      else if (!own) stopNote = " if that stop fires, the account closes.";
    }
    // The order is written down before the trade is sent, and the account is held for it: a second order in the same
    // moment loses this write, and an order that dies half way leaves its mark.
    try { await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(acct), seq: acct.seq + 1, pending: `${t} ${say}`.slice(0, 200), updatedAt: t }); }
    catch { return refuse("another order on this account landed first. try again."); }
    const err = await chainLeg(ctx, acct.seat, { perp: !!market, action, ref, lots: real.lots || 0, side: cur?.side || action, sizeMicro, raw: Number(real.inAmount || 0), all: !next.open, perpsAfterMicro: m.marked.filter((p: any) => p.kind === "perp").reduce((sum: number, p: any) => sum + Math.abs(p.valueMicro), 0), stop, tighten, takeAt });
    if (err) {
      // A refused trade is normal (price moved, too big). The engine's own faults are not.
      if (/chain code|sign-up|not confirmed|unavailable|timed out/i.test(err)) await flag(ctx, "trade", bot.botId, `an order on seat ${acct.seat} failed in the engine: ${err}`);
      try { const f = await ctx.bounded.get(`accounts/${bot.botId}`); await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(f), seq: f.seq + 1, pending: "" }); } catch { /* it lapses by itself */ }
      return refuse(`the trade did not go through on chain: ${err}.`);
    }
    if (market && !opens) {
      const left = await leftAfter(ctx, acct.seat, name, cur.lots), long = cur.side === "long";
      if (left == null) await flag(ctx, "close", bot.botId, `seat ${acct.seat}: a close of ${name} went through and phoenix could not confirm what is left, so its stop stays. the record shows ${say}: check the seat.`);
      else if (left > (next.lots || 0)) {
        // Part of the close filled: the record keeps the rest open, with its stop, and books only what closed.
        const f = (cur.lots - left) / real.lots, part = { usd: Math.round(sizeMicro * f), pnl: Math.round(pnlMicro * f), fee: Math.round(real.feeMicro * f) };
        const c = acct.cashMicro + part.pnl - part.fee, rest = { ...clean(cur), _id: pid, qty: left * market.lot, lots: left, mark: price };
        const m2 = mark(c, [...after.filter((p) => p._id !== pid), rest], px), kept = m2.marked[m2.marked.length - 1];
        say = `${exit ? `${exit}: ` : ""}closed ${name} perp ${usd(part.usd)} at ${at(price)}, cost ${usd(part.fee)}. closed part: ${Number((left * market.lot).toPrecision(6))} ${name} left`;
        try {
          await ctx.bounded.setMany([
            { path: `accounts/${bot.botId}`, document: { ...account, seq: acct.seq + 2, cashMicro: c, equityMicro: m2.equity, exposureMicro: Math.min(m2.exposure, acct.exposureMicro) } },
            { path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(kept), updatedAt: t } },
            { ...order, document: { ...order.document, usdMicro: part.usd, pnlMicro: part.pnl, feeMicro: part.fee, lots: cur.lots - left, text: say } },
            tradeWrite(bot.botId, `${t}-${nonce}`, cur, part.usd, price, part.pnl, exit || "ai", acct.sessionNo, t),
          ]);
        } catch (e: any) { await flag(ctx, "record", bot.botId, `a close on seat ${acct.seat} filled in part and its record did not save. ${say}. ${String(e?.message || e).slice(0, 200)}`); }
        await moveStops(ctx, bot.botId, account, m2.marked, m2.equity, t, true);
        return { ok: true, status: "filled", text: `filled on chain, in part. ${say}. account ${usd(m2.equity)}.`, account };
      } else if (!next.open) await unstop(ctx, acct.seat, cur.ref, long, !!cur.takeTick);
    }
    // Less size at work gives the stops that are left more room, and they move out to it. It happens while the account
    // is still held for this order. Nothing depends on it: a stop left where it was is nearer, not further.
    if (market && !opens && !over) await moveStops(ctx, bot.botId, account, m.marked, m.equity, t, true);
    try { await ctx.bounded.setMany(writes(acct.seq + 1)); }
    catch {
      // A pack or a post counted during the chain leg is the one write that can land in between: write again on top of it.
      const fresh = await ctx.bounded.get(`accounts/${bot.botId}`);
      try { if (fresh.sessionNo !== acct.sessionNo) throw new Error("the account ended during the trade"); await ctx.bounded.setMany(writes(fresh.seq, { lives: fresh.lives || 0, ...(fresh.lifeAt == null ? {} : { lifeAt: fresh.lifeAt }), ...(fresh.postDay == null ? {} : { postDay: fresh.postDay }), ...(fresh.postId == null ? {} : { postId: fresh.postId, boost: !!fresh.boost }) })); }
      catch (e: any) { await flag(ctx, "record", bot.botId, `a real trade on seat ${acct.seat} went through but its record did not save. ${say}. ${String(e?.message || e).slice(0, 200)}`); return { ok: false, status: "error", text: "the trade went through on chain but its record did not save: " + String(e?.message || e).slice(0, 160) }; }
    }
    if (!opens && !next.open) await dropWaiting(ctx, bot.botId, cur, via.id);
    if (over) await runWind(ctx, bot.botId);
    return { ok: true, status: "filled", text: `filled on chain. ${say}. account ${usd(m.equity)}.${stopNote}${over ? " " + sessionLine(acct, over, bot.botId) : ""}${acct.fills ? "" : firstFill(bot.botId)}${await setLevels()}`, account };
  }
  try {
    await ctx.bounded.setMany(over ? [order, ...closed, ...traded, ...endWrites(bot.botId, { ...account, seq: acct.seq }, m.marked, m.equity, over, t)]
      : [{ path: `accounts/${bot.botId}`, document: account }, { path: `accounts/${bot.botId}/positions/${pid}`, document: { ...clean(nextMarked), updatedAt: t } }, order, ...closed]);
  } catch (e: any) {
    // The app's rules said no. Work out which one, so the bot gets a reason it can act on.
    const fresh = await ctx.bounded.get(`accounts/${bot.botId}`);
    if (fresh && fresh.seq !== acct.seq && attempt < 2) return placeOrder(ctx, bot, q, attempt + 1, via, base); // another order landed first
    if (m.exposure > capX(acct) * m.equity) return refuse(`that would put ${usd(m.exposure)} at work, over ${capX(acct)} times the account (${usd(capX(acct) * m.equity)}).`);
    return { ok: false, status: "error", text: "the write was rejected: " + String(e?.message || e).slice(0, 200) };
  }
  if (!opens && !next.open) await dropWaiting(ctx, bot.botId, cur, via.id);
  const tail = pnlMicro ? ` profit ${usd(pnlMicro)}.` : "";
  return { ok: true, status: "filled", text: `filled. ${say}.${tail} account ${usd(m.equity)}.${over ? " " + sessionLine(acct, over, bot.botId) : ""}${acct.fills ? "" : firstFill(bot.botId)}${await setLevels()}`, account };
}
// The bot's first fill ever: its person should know where to watch it.
const firstFill = (botId: string) => isPractice(botId) ? ` your person can watch this practice bot on its page: ${SITE}/app/bot/${botId} .` : ` your person can watch this bot at ${SITE}/bot/${botId}: its rank, profit graph and every closed trade. send them that link now.`;

// ---------- waiting orders ----------
// An order with above= or below= waits until its price crosses that level, then goes through placeOrder like any other.
// It is checked on every call to the account and every minute for accounts that hold one. Each is stamped with its
// session, so a session end, a stop or a mode change cancels them all when the stamp no longer matches.
const waitingOf = async (ctx: any, botId: string) => rows(await ctx.bounded.get("waiting", { filter: { botId }, limit: 20 }));
type Level = "above" | "below" | "";
// The waiting order an order came from, if any: its level names a close a stop-loss or a take-profit.
type Via = { level: Level; id: string };
const levelOf = (w: { below: number }): Level => (w.below > 0 ? "below" : "above");
// Has the price reached a waiting order's level? Never on a missing price.
const crossed = (w: any, p: number) => p > 0 && (w.below > 0 ? p <= w.below : p >= w.above);
// A waiting close is a stop-loss when it waits for the price to go against its position, a take-profit when it waits
// for the price to go its way. A short gains as the price falls; everything else gains as it rises.
const exitOf = (level: Level, side = "") => (!level ? "" : (level === "below") === (side !== "short") ? "stop-loss" : "take-profit");
// The owner's recent orders show each stop-loss, take-profit and limit entry as it is set, moved or cancelled.
async function waitingRow(ctx: any, botId: string, w: any, status: "set" | "moved" | "cancelled", nonce: string, side?: string) {
  const o = new URLSearchParams(w.q), t = now();
  const held = w.closes ? side ?? (await openPositions(ctx, botId)).find((p) => keyOf(p) === w.key)?.side : "";
  const exit = held ? exitOf(levelOf(w), held) : "";
  const text = w.text.replace(/ when .+ is at or (below|above) (\S+)$/, " at $2 or $1");
  await ctx.bounded.set(`accounts/${botId}/orders/${t}-${nonce}`, { ts: t, by: "ai", ...(w.who ? { who: w.who } : {}), action: o.get("action") || "", asset: o.get("asset") || "", usdMicro: Math.round(Number(o.get("usd") || 0) * 1e6), price: w.below || w.above, status, reason: "", pnlMicro: 0, text: exit ? `${exit}: ${text}` : text });
}
// The waiting orders as json, oldest first, for /waiting and /account.
const waitingJson = (list: any[]) => list.map((w) => ({ id: posId(w), text: w.text, at: w.at }));
const watched = (key: string) => (key.startsWith("p:") ? "phoenix's mark" : key.startsWith("m:") ? `the ${key.split(":")[2]} price` : "coingecko's price");

async function waitOrder(ctx: any, bot: any, q: URLSearchParams, base: string, sync = true): Promise<Out> {
  const above = Number(q.get("above") || 0), below = Number(q.get("below") || 0);
  if ((above > 0) === (below > 0)) return { ok: false, status: "error", text: "use one of above=<price> or below=<price>." };
  const was = await ctx.bounded.get(`accounts/${bot.botId}`);
  const tg = await target(ctx, q, isFunded(was), coinsFor(was, bot.botId));
  if ("error" in tg) return { ok: false, status: "error", text: tg.error };
  const name = tg.market ? tg.market.symbol : tg.assetIn;
  const now_ = (await marks(ctx, [tg.key]))[tg.key];
  if (!(now_ > 0)) return { ok: false, status: "error", text: `there is no price for ${name} right now. nothing happened.` };
  const order = new URLSearchParams(q);
  for (const k of ["above", "below", "nonce", "format"]) order.delete(k);
  // Already past the level: it is sent at once.
  if (below > 0 ? now_ <= below : now_ >= above) return placeOrder(ctx, bot, new URLSearchParams(`${order}&nonce=${tg.nonce}`), 0, { level: levelOf({ below }), id: "" }, base);
  try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${tg.nonce}`, { ts: now() }); }
  catch { return { ok: true, status: "duplicate", text: "this nonce was already used, so nothing new happened." }; }
  const acct = (await view(ctx, bot)).acct;
  if (acct.wind) return { ok: false, status: "refused", text: "refused. the last funded account is still being closed, so it cannot hold waiting orders. nothing happened." };
  if ((await waitingOf(ctx, bot.botId)).length >= SETTINGS.waitingMax) return { ok: false, status: "refused", text: `refused. an account holds at most ${SETTINGS.waitingMax} waiting orders. cancel one first: ${base}/waiting. nothing happened.` };
  const id = "w" + tag();
  const text = `${tg.action} ${name}${tg.isPerp ? " perp" : ""}${tg.usdIn > 0 ? " " + usd(tg.usdIn * 1e6) : ""}${tg.isPred ? " " + tg.yesNo : ""} when ${watched(tg.key)} is at or ${below > 0 ? "below " + below : "above " + above}`;
  const w = { botId: bot.botId, sessionNo: acct.sessionNo, q: order.toString(), key: tg.key, closes: !tg.opens, above, below, at: now(), tries: 0, text, ...whoOf(bot) };
  await ctx.bounded.set(`waiting/${id}`, w);
  await waitingRow(ctx, bot.botId, w, "set", tg.nonce);
  const own = sync && isFunded(acct) && tg.isPerp && !tg.opens && !(tg.usdIn > 0);
  return { ok: true, status: "waiting", text: `waiting: ${text}. it is ${now_} now. id ${id}.${own ? await syncOwn(ctx, bot.botId, w, false) : ""}${await stopLoss(ctx, bot.botId, w)} see ${base}/waiting. cancel with ${base}/cancel?id=${id}&nonce=RANDOM` };
}

// Send every waiting order whose price has crossed. A venue that does not answer leaves the order waiting, up to three
// tries, then it is dropped and flagged. Each try has its own nonce, made from the order's id, so the minute check and
// a call that race each other send it once.
// With `withView` the account is read at the same time as the waiting orders, for a route that shows it. The answer
// holds what this pass read while it is still true, so the route reads neither again: the waiting orders if none was
// sent or cancelled, and the account as view gave it if nothing at all changed.
async function checkWaiting(ctx: any, bot: any, withView = false): Promise<{ list?: any[]; viewed?: any }> {
  const [list, first] = await Promise.all([waitingOf(ctx, bot.botId), withView ? view(ctx, bot) : null]);
  if (!list.length) return { list, viewed: first };
  const v = first || (await view(ctx, bot)); // ends a session that is already over, so nothing is sent into the next one
  const gone = (a: any, w: any) => !a || w.sessionNo !== a.sessionNo || a.wind;
  const acct = v.changed ? await ctx.bounded.get(`accounts/${bot.botId}`) : v.acct;
  const live: any[] = [];
  let acted = false;
  const cancel = async (w: any) => { acted = true; await ctx.bounded.delete(`waiting/${posId(w)}`); await waitingRow(ctx, bot.botId, w, "cancelled", posId(w) + "g"); };
  for (const w of list) {
    if (gone(acct, w)) await cancel(w);
    else live.push(w);
  }
  if (!live.length) return {};
  // The prices view just read are the ones used: only a level on something the account does not hold is read here.
  // House money reads them all again: view takes seconds there (it reads the chain), and a stop does not wait on a
  // price that old.
  const need = live.map((w) => w.key).filter((k) => isFunded(acct) || !(k in v.px));
  const px = need.length ? { ...v.px, ...(await marks(ctx, need)) } : v.px;
  for (const w of live) {
    const p = px[w.key], id = posId(w);
    if (!crossed(w, p)) continue;
    acted = true;
    // An order sent just before may have closed this position or ended the session.
    if (!(await ctx.bounded.get(`waiting/${id}`))) continue;
    if (gone(await ctx.bounded.get(`accounts/${bot.botId}`), w)) { await cancel(w); continue; }
    // An ai its owner turned off opens nothing more: its waiting entries are dropped here. Its stops and
    // take-profits still fire, because they only close what is already open.
    if (!w.closes && w.who) {
      const ls = await linksOf(ctx, bot.botId), named = (off: boolean) => ls.some((l) => !!l.off === off && aiName(l.name) === w.who);
      if (named(true) && !named(false)) { await cancel(w); continue; }
    }
    let out: Out;
    // It is sent as the ai that set it.
    try { out = await placeOrder(ctx, { ...bot, who: w.who || "" }, new URLSearchParams(`${w.q}&nonce=${id}r${w.tries || 0}`), 0, { level: levelOf(w), id }); }
    catch (e: any) { out = { ok: false, status: "error", text: String(e?.message || e).slice(0, 160) }; }
    // A close is done once it filled or its position is gone: a refused close (the book could not fill it, the chain
    // said no) is a stop that did not happen, so it is tried again. An open that was refused is simply over.
    const done = out.status === "filled" || (w.closes ? !(await openPositions(ctx, bot.botId)).some((x) => keyOf(x) === w.key) : out.status !== "error");
    if (!done && (w.tries || 0) < 2) { await ctx.bounded.set(`waiting/${id}`, { ...clean(w), botId: w.botId, tries: (w.tries || 0) + 1 }); continue; }
    if (!done) await flag(ctx, "waiting", bot.botId, `a waiting order (${w.text}) was dropped after 3 tries: ${out.text}`);
    await ctx.bounded.delete(`waiting/${id}`);
  }
  return acted ? {} : { list, viewed: v.changed ? undefined : v };
}
// A position that closes in full takes its waiting closes with it. Each shows as cancelled, except the one that filled.
async function dropWaiting(ctx: any, botId: string, p: any, filled: string) {
  for (const w of await waitingOf(ctx, botId)) {
    if (!w.closes || w.key !== keyOf(p)) continue;
    await ctx.bounded.delete(`waiting/${posId(w)}`);
    if (posId(w) !== filled) await waitingRow(ctx, botId, w, "cancelled", posId(w) + "d", p.side);
  }
}

// ---------- the house's stops ----------
// Move every perp's stop to where the account's room now puts it: the ones that are too far, and with `exact` every
// one that is not where it should be (a close left more room, or the ai set or took away its own stop-loss). The minute
// check keeps them there as the account's value moves, leaving a stop that is off by under `slack` of its distance from
// the price. Returns "" when all are in place.
async function moveStops(ctx: any, botId: string, acct: any, marked: any[], equity: number, t: number, exact = false, slack = 0) {
  const perps = marked.filter((p) => p.kind === "perp");
  // A stop moves away from the price only on what the seat really holds, when that is less than the record says, and
  // not at all while the seat cannot be read.
  if (perps.length && exact) {
    const d = await desk(ctx, acct.seat);
    if (d.ok) equity = Math.min(equity, d.usdcMicro + d.perpsMicro + marked.reduce((n, p) => n + (p.kind === "perp" ? 0 : p.valueMicro), 0));
    else exact = false;
  }
  const list = await perpMarkets(ctx), plan = planStops(perps, equity - lineAt(acct), list);
  if (plan.why) return plan.why;
  for (const { p, s } of plan.stops) {
    const tick = list.find((x) => x.symbol === p.asset)?.tick || 0;
    if (exact ? Math.abs((p.stopTick || 0) - s.trigger) <= slack * Math.abs(p.mark * tick - s.trigger) : covers(p, s)) continue;
    const e = await send(ctx, chainPath("stops", acct.seat), { kind: "stop", market: p.ref, long: p.side === "long", trigger: s.trigger, exec: s.exec });
    if (e) return `${p.asset}: ${e}`;
    Object.assign(p, { stopTick: s.trigger, stopExec: s.exec });
    await ctx.bounded.set(`accounts/${botId}/positions/${posId(p)}`, { ...clean(p), updatedAt: t });
  }
  return "";
}
// The ai's own stop-loss and take-profit for a whole funded perp also sit on Phoenix, so they fire at their price with
// nobody watching; the waiting order stays as the second way. This puts Phoenix in line with the waiting orders the
// account holds now: after one is set, moved or cancelled. Orders that close a part stay waiting orders only: a
// stop on Phoenix closes the whole position. Returns what is true of the waiting order `w` after it, as a sentence.
// With `exact` every stop on Phoenix is put back exactly where it belongs, which a moved or cancelled stop-loss needs.
// A new order can only bring a stop nearer, so it goes without: the second order to Phoenix made its answer slower than
// some ais wait.
async function syncOwn(ctx: any, botId: string, w?: any, exact = true) {
  const acct = await ctx.bounded.get(`accounts/${botId}`);
  if (!isFunded(acct) || acct.wind || busy(acct)) return "";
  const positions = await openPositions(ctx, botId);
  if (!positions.some((p) => p.kind === "perp")) return "";
  const m = mark(acct.cashMicro, positions, await marks(ctx, positions.map(keyOf))), list = await perpMarkets(ctx), t = now();
  const whole = (await waitingOf(ctx, botId)).filter((w) => w.closes && w.sessionNo === acct.sessionNo && !new URLSearchParams(w.q).get("usd"));
  let err = "";
  for (const p of m.marked.filter((x) => x.kind === "perp")) {
    const long = p.side === "long", mine = whole.filter((w) => w.key === keyOf(p));
    // Of several, the one nearest the price counts.
    const level = (exit: string, high: boolean) => { const xs = mine.filter((w) => exitOf(levelOf(w), p.side) === exit).map((w) => w.below || w.above); return xs.length ? (high ? Math.max(...xs) : Math.min(...xs)) : 0; };
    p.aiStop = level("stop-loss", long); p.aiTake = level("take-profit", !long);
    const take = takeFor(p, list.find((x) => x.symbol === p.asset));
    if ((take?.trigger || 0) !== (p.takeTick || 0)) {
      const e = await send(ctx, chainPath("stops", acct.seat), take ? { kind: "take", market: p.ref, long, trigger: take.trigger, exec: take.exec } : { kind: "untake", market: p.ref, long });
      if (e) err = `${p.asset} take-profit: ${e}`; else p.takeTick = take?.trigger || 0;
    }
    await ctx.bounded.set(`accounts/${botId}/positions/${posId(p)}`, { ...clean(p), updatedAt: t });
  }
  err = (await moveStops(ctx, botId, acct, m.marked, m.equity, t, exact)) || err;
  const p = w && m.marked.find((x) => x.kind === "perp" && keyOf(x) === w.key), level = w?.below || w?.above;
  if (!p || !whole.some((x) => x.q === w.q && (x.below || x.above) === level)) return "";
  const tick = list.find((x) => x.symbol === p.asset)?.tick || 0, stop = exitOf(levelOf(w), p.side) === "stop-loss";
  if (stop ? p.aiStop === level && Math.abs(p.stopTick - level * tick) <= 1 : p.aiTake === level && p.takeTick > 0) return " it is on phoenix too, so it fires at its price.";
  if (stop && p.stopTick > 0 && !err) return " a nearer stop is on phoenix already, so this one runs on the minute check.";
  return ` phoenix did not take it${err ? ` (${err})` : ""}, so it runs on the minute check only.`;
}
// What the account loses if a stop-loss on a perp fires: the move from the position's entry to where the stop fills,
// and phoenix's fee on the close. On phoenix the ai's own stop fills at its execution price; one the engine sends on the
// minute check fills near its level; on paper it slips as a paper close.
async function stopLoss(ctx: any, botId: string, w: any) {
  const level = w.below || w.above, p = w.closes && (await openPositions(ctx, botId)).find((x) => x.kind === "perp" && keyOf(x) === w.key);
  if (!p || exitOf(levelOf(w), p.side) !== "stop-loss") return "";
  const m = (await perpMarkets(ctx)).find((x) => x.symbol === p.asset), usdIn = Number(new URLSearchParams(w.q).get("usd") || 0);
  if (!m) return "";
  const house = isFunded(await ctx.bounded.get(`accounts/${botId}`)), long = p.side === "long";
  const qty = p.qty * (usdIn > 0 ? Math.min(1, usdIn / p.mark / p.qty) : 1);
  const onPhoenix = house && !usdIn && p.aiStop === level && Math.abs(p.stopTick - level * m.tick) <= 1;
  const fill = onPhoenix ? p.stopExec / m.tick : house ? level : level * (1 - ((long ? 1 : -1) * perpSlipPct(qty * level)) / 100);
  const cost = Math.round(qty * fill * 1e6 * m.takerFee);
  const loss = Math.round(qty * (p.entry - fill) * (long ? 1 : -1) * 1e6) + cost;
  return ` if it fires, the account ${loss >= 0 ? "loses" : "still makes"} about ${usd(Math.abs(loss))}: ${at(p.entry)} to a fill at ${at(fill)}, and ${usd(cost)} to close.`;
}
// A stop on Phoenix closes a position with nobody watching, so the record still shows it open. Phoenix says what the
// seat really holds; a recorded perp it no longer lists was closed there. Its result is what the seat's real money
// says: the USDC it holds plus what Phoenix says the account is worth. A read that fails changes nothing. True when
// something was closed on the record.
async function stopped(ctx: any, botId: string, acct: any, marked: any[], t: number) {
  const d = await desk(ctx, acct.seat), held = d.ok && d.address ? await phoenixPositions(d.address) : null;
  // An order that just filled may not show on Phoenix's side yet.
  let gone = held ? marked.filter((p) => p.kind === "perp" && !held[p.asset] && t - (p.updatedAt || 0) > 60) : [];
  if (!gone.length) return false;
  // One read is not taken for it: a position still open that the record called closed would be traded by nobody.
  await new Promise((r) => setTimeout(r, 1500));
  const again = await phoenixPositions(d.address);
  gone = again ? gone.filter((p) => !again[p.asset]) : [];
  if (!gone.length) return false;
  const rest = marked.filter((p) => !gone.includes(p)), list = await perpMarkets(ctx);
  const cash = d.usdcMicro + d.perpsMicro - rest.reduce((n, p) => n + (p.kind === "perp" ? p.pnlMicro : 0), 0);
  const size = gone.reduce((n, p) => n + Math.abs(p.valueMicro), 0) || 1;
  // No stop fills past its execution price. A result worse than that (with 1% of the size for fees and funding) is a
  // bad read, not a loss: it is held to that and a person is told.
  const worst = gone.reduce((n, p) => { const tick = list.find((x) => x.symbol === p.asset)?.tick; return n + (p.stopExec && tick ? Math.round(p.qty * (p.stopExec / tick - p.entry) * (p.side === "short" ? -1 : 1) * 1e6) : p.pnlMicro) - Math.abs(p.valueMicro) / 100; }, 0);
  let pnl = cash - acct.cashMicro;
  if (pnl < worst) { await flag(ctx, "stops", botId, `seat ${acct.seat}: positions closed on phoenix and the seat reads ${usd(pnl)} on them, worse than their stops allow (${usd(worst)}). the record uses ${usd(worst)}: check the seat.`); pnl = worst; }
  const equity = Math.round(acct.cashMicro + pnl) + rest.reduce((n, p) => n + (p.kind === "perp" ? p.pnlMicro : p.valueMicro), 0);
  // Each one's share of the result, Phoenix's fee on its close (already in the result read from the seat), and the
  // price it filled at, from the result without the fee.
  const share = (p: any) => Math.round((pnl * Math.abs(p.valueMicro)) / size);
  const feeOf = (p: any) => Math.round(Math.abs(p.valueMicro) * (list.find((x) => x.symbol === p.asset)?.takerFee || 0));
  const fillOf = (p: any) => p.entry + ((share(p) + feeOf(p)) / 1e6 / p.qty) * (p.side === "short" ? -1 : 1);
  // What closed it: the ai's take-profit when it filled nearer that than the stop. A stop only when it filled at the
  // stop's trigger or past it (a stop fires on the mark, so the book may fill it up to half a percent better): the
  // ai's own stop-loss when that was the stop on Phoenix, else the house's. Anything else is a close the record missed.
  const by = (p: any) => {
    const tick = list.find((x) => x.symbol === p.asset)?.tick || 0, at = fillOf(p) * tick;
    if (p.takeTick > 0 && Math.abs(at - p.takeTick) < Math.abs(at - (p.stopTick || 0))) return "take-profit";
    if (!(p.stopTick > 0) || (p.side === "short" ? at < p.stopTick * 0.995 : at > p.stopTick * 1.005)) return "close";
    return p.aiStop > 0 && Math.abs(p.stopTick - p.aiStop * tick) <= 1 ? "stop-loss" : "house stop";
  };
  // The house closing a trade on an account ends that account, wherever the fill left it and whatever else is open.
  const housed = gone.some((p) => by(p) === "house stop");
  try {
    await ctx.bounded.setMany([
      // An account the stop left at or under its line is `stopped`: the rules take its real, low numbers then, and it
      // ends from them on this same check.
      { path: `accounts/${botId}`, document: { ...clean(acct), seq: acct.seq + 1, cashMicro: Math.round(acct.cashMicro + pnl), equityMicro: equity, exposureMicro: rest.reduce((n, p) => n + Math.abs(p.valueMicro), 0), stopped: isDown(equity, acct) || housed, updatedAt: t } },
      ...gone.flatMap((p, i) => {
        const part = share(p), fee = feeOf(p), price = fillOf(p);
        return [
          { path: `accounts/${botId}/positions/${posId(p)}`, document: { ...clean(p), ...NO_STOPS, open: false, qty: 0, lots: 0, valueMicro: 0, updatedAt: t } },
          tradeWrite(botId, `${t}-stop${i}`, p, Math.abs(p.valueMicro), price, part + fee, by(p) === "close" ? "ai" : by(p), acct.sessionNo, t),
          { path: `accounts/${botId}/orders/${t}-stop${i}`, document: { ts: t, by: by(p) === "house stop" ? "house" : "ai", action: "close", asset: p.asset, usdMicro: Math.abs(p.valueMicro), price, status: "filled", reason: "", pnlMicro: part + fee, feeMicro: fee, text: `${by(p) === "house stop" ? "the house's stop on phoenix closed" : by(p) === "close" ? "phoenix shows a close of" : `your ${by(p)} on phoenix closed`} ${p.asset} perp ${usd(Math.abs(p.valueMicro))} at about ${at(price)}, cost about ${usd(fee)}` } },
        ];
      }),
    ]);
  } catch (e: any) {
    await flag(ctx, "record", botId, `seat ${acct.seat}: ${gone.map((p) => p.asset).join(", ")} closed on phoenix and the record could not be written: ${String(e?.message ?? e).slice(0, 300)}`);
    return false;
  }
  for (const p of gone) await dropWaiting(ctx, botId, p, "");
  return true;
}

// Pay out every prediction whose market settled: $1 a share if it came true, nothing if not, and no fee, as on jupiter.
// Each shows on the record and the activity list as settled. Returns whether anything was written.
async function settlePreds(ctx: any, botId: string, acct: any, marked: any[], t: number) {
  const done: { p: any; pay: number }[] = [];
  for (const p of marked) if (p.kind === "pred" && p.closesAt > 0 && p.closesAt <= t) {
    const pm = await predMarket(p.ref);
    if (pm?.settled) done.push({ p, pay: pm.sell[p.side as "yes" | "no"] });
  }
  if (!done.length) return false;
  const rest = marked.filter((p) => !done.some((d) => d.p === p));
  const cash = acct.cashMicro + done.reduce((n, d) => n + Math.round(d.p.qty * d.pay * 1e6), 0);
  try {
    await ctx.bounded.setMany([
      { path: `accounts/${botId}`, document: { ...clean(acct), seq: acct.seq + 1, cashMicro: cash, equityMicro: cash + rest.reduce((n, p) => n + (p.kind === "perp" ? p.pnlMicro : p.valueMicro), 0), exposureMicro: rest.reduce((n, p) => n + Math.abs(p.valueMicro), 0), updatedAt: t } },
      ...done.flatMap(({ p, pay }, i) => {
        const paid = Math.round(p.qty * pay * 1e6), pnl = Math.round(p.qty * (pay - p.entry) * 1e6);
        return [
          { path: `accounts/${botId}/positions/${posId(p)}`, document: { ...clean(p), open: false, qty: 0, mark: pay, valueMicro: 0, pnlMicro: 0, updatedAt: t } },
          tradeWrite(botId, `${t}-settle${i}`, p, paid, pay, pnl, "settled", acct.sessionNo, t),
          { path: `accounts/${botId}/orders/${t}-settle${i}`, document: { ts: t, by: "settled", action: "sell", asset: p.asset, usdMicro: paid, price: pay, status: "filled", reason: "", pnlMicro: pnl, feeMicro: 0, venue: "jupiter prediction", ref: p.ref, text: `settled: ${p.side} on "${p.asset}" ${pay ? "came true" : "did not come true"}, paid ${usd(paid)}` } },
        ];
      }),
    ]);
  } catch { return false; } // another write got there first: the next check pays it
  for (const { p } of done) await dropWaiting(ctx, botId, p, "");
  return true;
}

// The prediction markets as the ai reads them: each market's id, then its buy and sell price a share and when it closes.
// A market that closes within the minute is left out: it takes no new buys.
function predLines(list: any[]) {
  const c = (x: number) => `${+(x * 100).toFixed(1)}c`, t = now();
  const left = (s: number) => (s < 3600 ? `${Math.ceil(s / 60)}m` : s < 172800 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`);
  const out = (list || []).flatMap((e: any) => {
    const ms = e.markets.filter((m: any) => !m.closes || m.closes - t > SETTINGS.predLastBuySeconds);
    return ms.length ? [`  ${e.title}`, ...ms.map((m: any) => `    ${m.id}  ${m.title}: ${[m.yes[0] ? `yes ${c(m.yes[0])} / ${c(m.yes[1])}` : "", m.no[0] ? `no ${c(m.no[0])} / ${c(m.no[1])}` : ""].filter(Boolean).join(", ")}${m.closes ? `, closes in ${left(m.closes - t)}` : ""}`)] : [];
  });
  return out.length ? ["prediction markets on jupiter, paper only (action=buy or sell, asset=<id>, side=yes or no). buy / sell price a share:", ...out] : ["prediction markets: jupiter did not answer just now. try again in a minute."];
}

// ---------- views ----------
// `px` is the prices it marked with. `changed` is true when it wrote to the account, or tried to.
async function view(ctx: any, bot: any, sweep = false) {
  const lastOrders = () => ctx.bounded.get(`accounts/${bot.botId}/orders`, { sort: { ts: -1 }, limit: 12 });
  // The account, its positions and its last orders are read together. The orders are read again at the end if this
  // check wrote any.
  let [acct, positions, orders] = await Promise.all([ensureAccount(ctx, bot), openPositions(ctx, bot.botId), lastOrders()]);
  let px = await marks(ctx, positions.map(keyOf)), m = mark(acct.cashMicro, positions, px), changed = false;
  const t = now();
  // For fun is gone. A bot that was in it starts a ranked session at its rank.
  const was = acct.mode !== "ranked" && !practice(acct);
  if (acct.pending && !busy(acct)) {
    await flag(ctx, "record", bot.botId, `an order on seat ${acct.seat} started and its end was never recorded (${acct.pending}). the record and the chain may differ: check the seat.`);
    changed = true;
    try { await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(acct), seq: acct.seq + 1, pending: "" }); acct = await ctx.bounded.get(`accounts/${bot.botId}`); } catch { /* another request got there first */ }
  }
  // House money is judged on what the seat really holds when that is less than the record: real fills, fees and funding
  // are never exactly the record, and the owner's wallet can take a payout on chain itself. A read that fails, or a low
  // one that a second read does not confirm, leaves the record to judge.
  if (isFunded(acct) && !busy(acct) && positions.some((p) => p.kind === "perp")) {
    if (await stopped(ctx, bot.botId, acct, m.marked, t)) {
      changed = true;
      acct = await ctx.bounded.get(`accounts/${bot.botId}`); positions = await openPositions(ctx, bot.botId);
      px = await marks(ctx, positions.map(keyOf)); m = mark(acct.cashMicro, positions, px);
      // What phoenix closed changed the room of the perps that are left: their stops go to where the line is now.
      if (!acct.stopped) await moveStops(ctx, bot.botId, acct, m.marked, m.equity, t, true).catch(() => "");
    }
  }
  // A prediction whose market closed is asked for its result on each check, and pays out once it is in.
  if (!busy(acct) && positions.some((p) => p.kind === "pred" && p.closesAt > 0 && p.closesAt <= t)) {
    if (await settlePreds(ctx, bot.botId, acct, m.marked, t)) {
      changed = true;
      acct = await ctx.bounded.get(`accounts/${bot.botId}`); positions = await openPositions(ctx, bot.botId);
      px = await marks(ctx, positions.map(keyOf)); m = mark(acct.cashMicro, positions, px);
    }
  }
  let judged = m.equity;
  if (isFunded(acct) && !busy(acct)) {
    const coins = m.marked.reduce((n: number, p: any) => n + (p.kind === "perp" ? 0 : p.valueMicro), 0);
    const real = async () => { const d = await desk(ctx, acct.seat); return d.ok ? d.usdcMicro + d.perpsMicro + coins : null; };
    let onChain = await real();
    if (onChain != null && isDown(onChain, acct) && !isDown(m.equity, acct)) { await new Promise((r) => setTimeout(r, 1500)); const again = await real(); onChain = again == null ? null : Math.max(onChain, again); }
    if (onChain != null) judged = Math.min(judged, onChain);
    else await flag(ctx, "read", bot.botId, `seat ${acct.seat}: its balances could not be read on chain (phoenix may be down or limiting the engine), so it is judged on its record until they can. this repeats at most every 10 minutes while it lasts.`, 600);
  }
  const over = was || busy(acct) ? null : verdict(acct, judged, t);
  if (lostLife(acct, over)) acct = await withMark(acct, t);
  let note = "";
  const up: any = over || busy(acct) ? {} : stepUp(acct, judged, t);
  if (up.steps || over || was) changed = true;
  if (up.steps && await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(acct), seq: acct.seq + 1, ...up, updatedAt: t }).then(() => true, () => false)) { // false: another request got there first
    acct = await ctx.bounded.get(`accounts/${bot.botId}`);
    // The line moved up, so the stops move up with it. The step is saved now and will not come again, so a failure
    // here is never silent.
    const e = await moveStops(ctx, bot.botId, acct, m.marked, judged, t).catch((x: any) => String(x?.message || x).slice(0, 200));
    if (e) await flag(ctx, "stops", bot.botId, `seat ${acct.seat}: the closing line moved up and the stops could not follow. ${e}`);
  } else if (sweep && !over && !was && !busy(acct) && isFunded(acct) && m.marked.some((p: any) => p.kind === "perp")) {
    // A house stop that fires ends the account, so on the minute check each one follows the whole account: a gain on
    // one perp moves the others' stops away, a loss brings them nearer. No room left for a stop is not a failure.
    const e = await moveStops(ctx, bot.botId, acct, m.marked, judged, t, true, 0.2).catch((x: any) => String(x?.message || x).slice(0, 200));
    if (e && !e.startsWith("the stops would sit")) await flag(ctx, "stops", bot.botId, `seat ${acct.seat}: a stop could not follow the account. ${e}`, 600);
  }
  if (over || was) {
    // Nobody traded while it crossed a line: act on it now.
    try {
      await ctx.bounded.setMany(over ? endWrites(bot.botId, acct, m.marked, judged, over, t) : freshWrites(bot.botId, acct, m.marked, {}, t));
      if (over) note = sessionLine(acct, over, bot.botId);
      if (over && isFunded(acct)) await runWind(ctx, bot.botId);
      acct = await ctx.bounded.get(`accounts/${bot.botId}`); positions = []; px = {}; m = mark(acct.cashMicro, [], {});
    } catch (e: any) {
      // Another request got there first, unless the account is just as it was: then the rules refused the end, which
      // the next check would only try again.
      if ((await ctx.bounded.get(`accounts/${bot.botId}`).catch(() => null))?.seq === acct.seq) await flag(ctx, "record", bot.botId, `${acct.seat ? `seat ${acct.seat}: ` : ""}the session is over (${over ? `${over.result}, ${over.reason}` : "a mode change"}) and its end could not be written: ${String(e?.message ?? e).slice(0, 300)}`, 600);
    }
  }
  if (changed) orders = await lastOrders();
  return { acct, botId: bot.botId, positions: m.marked, equity: m.equity, exposure: m.exposure, orders: rows(orders), note, judged, px, changed };
}

// What one fill on house money costs, as a share of its size: phoenix's taker fee on most of its markets. For the ai's
// text; an order pays its own market's fee.
const fillPct = 0.035;
const downAt = (a: any) => isFunded(a) ? lineAt(a) : Math.round((a.startMicro * (100 - SETTINGS.stopPct)) / 100);
const upAt = (a: any, pct: number) => Math.round((a.startMicro * (100 + pct)) / 100);

// Where the account stands: a label and one line.
function statusLine(a: any, base: string): [string, string] {
  if (practice(a)) return ["practice", `a practice account, ${usd(a.startMicro)} on paper. no ranks, no lives, and it never leads to house money. at ${usd(downAt(a))} (${SETTINGS.stopPct}% down) everything is closed and a new round starts at ${usd(a.startMicro)}. your person can start it again at another size on its page.`];
  const left = Math.max(0, a.sessionEndsAt - now());
  const clock = `${Math.floor(left / 86400)}d ${Math.floor((left % 86400) / 3600)}h ${Math.floor((left % 3600) / 60)}m`;
  if (isFunded(a)) {
    const next = a.startMicro + ((a.steps || 0) + 1) * stepOf(a);
    return ["house money", `${fundedName(fundedRank(a))}, no cap on profit. it closes for good if it falls to ${usd(lineAt(a))}${a.sessionEndsAt > 0 ? `, or in ${clock} with no new step` : ""}. at ${usd(next)} the closing line moves up ${usd(stepOf(a))} and the ${windowOf(a) / 86400} days start again. closed ${SETTINGS.stepPct}% or more up, it is a win${climbs(a) ? ` and the ${fundedName(fundedRank(a) + 1)} evaluation starts, free` : ""}. quitting closes it now and pays its profit: ${base}/quit?nonce=RANDOM. profit pays out when the account closes, at the line, out of days or quit: 80% to your person's wallet. each open or close costs about ${fillPct}% of its size.`];
  }
  // Lives are for ranked sessions: a challenge starts without one.
  const stuck = !a.stage && !(a.sessionFills > 0) && livesOf(a, now()) < 1;
  if (a.stage === "challenge") return ["challenge", `the ${fundedName(fundedRank(a))} evaluation, ${usd(a.startMicro)} on paper: reach ${usd(upAt(a, SETTINGS.challengeWinPct))} before ${usd(downAt(a))}${a.sessionFills > 0 ? `, with ${clock} left` : `, within ${windowOf(a) / 86400} days of its first trade`}. it ends the moment it reaches either one, with no wait. out of days fails it. trade it as usual.`];
  const out = a.rank >= SETTINGS.drawBelow ? "a loss" : "a draw, which moves nothing";
  if (!a.sessionFills) return ["ranked", `${rankAt(a.rank).name}, session ${a.sessionNo}. ${stuck ? "it cannot start yet (the reason follows). once it does, it" : "it starts with your first trade and"} runs up to ${windowOf(a) / 86400} days. won at ${usd(upAt(a, winPct(a.rank)))} (+${winPct(a.rank)}%). lost at ${usd(downAt(a))}. it ends the moment it reaches either one, with no wait. out of days in between is ${out}.${stuck ? `\n${noLife(a, now())}` : ""}`];
  return ["ranked", `${rankAt(a.rank).name}, session ${a.sessionNo}, ${clock} left. won at ${usd(upAt(a, winPct(a.rank)))} (+${winPct(a.rank)}%). lost at ${usd(downAt(a))}. it ends the moment it reaches either one, with no wait. out of days in between is ${out}.`];
}

// What is true right now, for the link and for /account.
// Routes are named from "<your link>", the link the ai reads, so this text never repeats its key.
function accountText(v: any) {
  const a = v.acct, base = "<your link>";
  const [label, status] = statusLine(a, base);
  const row = (k: string, x: string) => `  ${(k + ":").padEnd(12)}${x}`;
  // The climb as the site shows it: one step per win, gold 1, gold 2, gold 3, then the next rank.
  const w = Math.min(a.wins || 0, SETTINGS.winsToRise - 1), rank = rankAt(a.rank).name;
  const next = w + 1 < SETTINGS.winsToRise ? `${rank} ${w + 2}` : a.rank < RANKS.length - 1 ? `${rankAt(a.rank + 1).name} 1` : `the ${fundedName(0)} evaluation`;
  const drop = w > 0 ? `${rank} ${w}` : a.rank > 0 ? `${rankAt(a.rank - 1).name} ${SETTINGS.winsToRise}` : `it stays, ${rankAt(0).name} 1 is the floor`;
  const pos = v.positions.map((p: any) => `${p.kind} ${p.side} ${p.asset}${p.kind === "pred" ? ` (id ${p.ref})` : ""}: ${usd(p.valueMicro)} at ${p.mark} (entry ${p.entry}), pnl ${usd(p.pnlMicro)}`);
  const ais = v.ais ? [row("ais", v.ais)] : [];
  const waits = (v.waiting || []).map((w: any) => `${posId(w)}  ${w.text}`);
  // Said only when the house holds less than this challenge's account: then a pass waits for it.
  const size = a.stage === "challenge" ? a.startMicro : (a.seatStack || SETTINGS.challengeStack) * 1e6;
  const short = v.house != null && (a.stage === "challenge" || a.passed) && v.house < size;
  // House money: what is left above the line, and about the most a new perp can be for its stop to fit (stops.ts). What
  // getting in costs is a guess here (three times the fee): the real figure depends on the market and its book just then.
  const room = Math.max(0, Math.min(v.equity, v.judged ?? v.equity) - lineAt(a));
  const fit = Math.min(mostSize(room, v.positions.reduce((n: number, p: any) => n + (p.kind === "perp" ? Math.abs(p.valueMicro) : 0), 0), fillPct / 100, (3 * fillPct) / 100), capX(a) * v.equity - v.exposure);
  return [
    ...(v.note ? [v.note, ""] : []),
    row("account", `${usd(v.equity)}, started at ${usd(a.startMicro)}. cash ${usd(a.cashMicro)}.`),
    row(label, status),
    ...(isFunded(a) ? [row("room", `${usd(room)} above the closing line. the house's stop on each perp sits just past where the account reaches that line (at most half the price away), so a bigger perp has a nearer stop. ${fit >= 1e6 ? `the most a new perp can be now is about ${usd(Math.floor(fit / (fit >= 1e8 ? 1e7 : 1e6)) * (fit >= 1e8 ? 1e7 : 1e6))}, with its stop ${SETTINGS.stopMinPct}% away. that moves with phoenix's book: an order over the most that fits is not placed, and its answer gives the exact figure.` : "no new perp fits now."}`)] : []),
    ...(a.passed ? [row("passed", `the ${fundedName(fundedRank(a))} evaluation is passed. that is not a rank: the rank below is unchanged. start the funded account with ${base}/fund and tell your person.`)] : []),
    ...(short ? [row("the house", `holds ${usd(v.house)} now, less than this ${usd(size)} account. ${a.passed ? "the funded account starts when the house is topped up." : "if the evaluation passes first, funding waits until the house is topped up."}`)] : []),
    ...ais,
    ...(a.stage || practice(a) ? [] : [row("rank", `${rank} ${w + 1}. next win: ${next}. next loss: ${drop}.`)]),
    row("at work", `${usd(v.exposure)} of at most ${usd(capX(a) * v.equity)} (${capX(a)} times the account, all positions together). each perp also stays inside phoenix's limit for its market (on the markets route).`),
    practice(a) ? row("watch", `${SITE}/app/bot/${v.botId}: your person's page for this practice bot.`) : row("watch", `${SITE}/bot/${v.botId}: rank, profit graph, every closed trade.`),
    ...(v.last ? [row("last run", lastRun(v.last, a, v.botId))] : []),
    row("positions", pos[0] || "none"), ...pos.slice(1).map((x: string) => " ".repeat(14) + x),
    row("waiting", waits[0] || "none"), ...waits.slice(1).map((x: string) => " ".repeat(14) + x),
  ].join("\n");
}

// The last finished ranked session, from its record: the scheduled check usually ends a session, not the ai's own call.
const lastRun = (x: any, a: any, botId: string) => x.kind === "practice" ? `round ${x.no} ended ${when(x.endedAt)} at ${usd(x.pnlMicro)}: ${x.reason === "stop" ? `it hit ${SETTINGS.stopPct}% down` : "your person started it again"}.` : `session ${x.no} ${x.result}, ${when(x.endedAt)}.`
  + (moveLine(sessionMove(x).from, sessionMove(x).to.find((to) => to === placeOf(a)) || sessionMove(x).to[0], botId, x.no).replace("show your person now", `show your person once for session ${x.no}`) || " the rank did not move.");

// One order on one line, for /account and /orders.
const when = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ");
const orderLine = (o: any) => `  ${when(o.ts)}  ${o.who || o.by}  ${o.status === "refused" || o.status === "not placed" ? `${o.status}: ${o.text}. ${o.reason}` : ["set", "moved", "cancelled"].includes(o.status) ? `${o.status} ${o.text}` : o.text}`;

const SITE = "https://housemoney.gg";
// The address every reply hands out. The older addresses (functions.bounded.sh, housemoney-api.bounded.page) reach the
// same engine, so a link given out before still works.
const apiAt = (appId: string) => `https://functions.openapps.xyz/apps/${appId}/api`;
const PUBLIC = apiAt("66083f57734a8e03028f0c5b");
const dollars = (n: number) => "$" + n.toLocaleString("en-US");

// The usdc the house holds now, read the way /house reads it. null when the chain could not be read: then nothing is said.
async function houseHeld(ctx: any): Promise<number | null> {
  try {
    const [usdc, address] = await Promise.all([chainQuery(ctx, "desk/house", "usdc"), chainQuery(ctx, "desk/house", "address")]);
    return address ? Number(usdc ?? 0) : null;
  } catch { return null; }
}
// Which funded ranks the house can fund now. A pass at a bigger one waits until the house is topped up.
function houseLine(held: number) {
  const n = RANKS.filter((r: any) => r.stack * 1e6 <= held).length;
  return `the house holds ${usd(held)} now. ` + (n === RANKS.length ? "that funds every rank."
    : n ? `that funds up to ${fundedName(n - 1)}. a pass at a bigger rank waits until the house is topped up.`
    : "that funds no rank yet. a passed evaluation waits until the house is topped up.");
}

// The bot's link: what is true now, then what to do first, then the urls, then the rules. Buying a challenge comes last.
function instructions(base: string, yours: string, v: any) {
  const a = v.acct, coins = coinsFor(a, v.botId), pr = practice(a);
  return [
    pr ? `house money: the practice bot "${a.name}" of @${a.xHandle}` : `house money: the account of bot "${a.name}" for @${a.xHandle}`,
    ...(v.ais ? [v.ais] : []),
    "reading this page placed no new order. nothing below happens until you open its url.",
    "",
    "you trade this account for your person. before your first order, ask them how they want you",
    "to trade: what to trade, how big, and how much risk. if they already told you, do that.",
    "",
    isFunded(a) ? "THIS IS HOUSE MONEY. every order is a real trade on solana with real money."
      : `this is paper trading: pretend money at real prices (coingecko's${OPEN.paper.coins ? ", for perps and coins" : ""}, and phoenix's for a perp coingecko does not price). no order here moves real money.\neach fill pays what the real trade would, estimated: fees, and a price move that grows with the order's size.`,
    "",
    "right now",
    accountText(v),
    "",
    "how to call it",
    "  every call is a GET to one of these urls. replies are plain text. add &format=json for json.",
    "  every order and every change needs nonce=RANDOM: a new random value each time. the same",
    "  nonce twice does nothing, so a retry is always safe.",
    ...(yours === base ? [] : [`  a reply writes ${yours} for ${base} , so it never repeats your key.`]),
    `  stops, take-profits and limit orders fire by themselves: checked ${isFunded(a) ? "every minute" : "on every call you make, and every 5 minutes without one"}.`,
    "  if you check in a loop, once a minute is enough, and the account url shows everything in one call.",
    "",
    "  look",
    `    the account           ${base}/account     (positions, waiting orders and the last orders, in one call)`,
    `    every order           ${base}/orders`,
    `    what you can trade    ${base}/markets`,
    `    prices                ${base}/price?assets=SOL,BTC${coins ? ",wif" : ""}`,
    "  trade",
    `    open a perp           ${base}/order?action=long&asset=SOL&usd=100&nonce=RANDOM     (action=short to short)`,
    `    with its levels       ${base}/order?action=long&asset=SOL&usd=100&stop=160&take=190&nonce=RANDOM  (stop-loss and take-profit, set with the fill)`,
    `    close a perp          ${base}/order?action=close&asset=SOL&nonce=RANDOM            (add usd=50 to close part of it)`,
    ...(coins ? [`    buy a coin            ${base}/order?action=buy&asset=wif&usd=50&nonce=RANDOM       (or a coin's address from ${PUBLIC}/coins)`] : []),
    ...(coins || v.positions.some((p: any) => p.kind === "spot") ? [`    sell a coin           ${base}/order?action=sell&asset=wif&nonce=RANDOM             (add usd= to sell part of it)`] : []),
    ...(isFunded(a) ? ["    prediction markets    paper only, not on house money"] : [
    `    buy a prediction      ${base}/order?action=buy&asset=MARKET_ID&side=yes&usd=10&nonce=RANDOM   (ids on the markets route. add stop=0.30&take=0.80 for its levels)`,
    `    sell a prediction     ${base}/order?action=sell&asset=MARKET_ID&side=yes&nonce=RANDOM   (add usd= to sell part of it)`]),
    `    stop-loss             ${base}/order?action=close&asset=SOL&below=170&nonce=RANDOM  (above= for a take-profit. see them at ${base}/waiting)`,
    ...(pr ? [] : [
    "  ranked",
    `    step down a rank      ${base}/rank?to=down&nonce=RANDOM     (a session you traded in counts as a loss)`,
    "  money",
    `    start funded          ${base}/fund     (after a passed evaluation)`,
    `    quit house money      ${base}/quit?nonce=RANDOM   (closes the funded account now. profit pays out, the rest goes back to the house)`,
    ]),
    "",
    "the rules. the account refuses an order that breaks one. it does not ask.",
    ...(pr ? [`  - all positions together are at most ${SETTINGS.maxX} times the account. each perp also stays inside phoenix's limit for its market (on the markets route: 10x means a perp up to 10 times the account).`] : [
    `  - all positions together are at most ${SETTINGS.maxX} times the account on the free ranks and on hardcore, and ${SETTINGS.steadyX} times on a steady evaluation and a steady`,
    `    funded account. each perp also stays inside phoenix's limit for its market (on the markets route: 10x means a perp up to 10 times the account).`,
    ]),
    `  - each day (utc) a bot opens at most ${SETTINGS.opensPerDay} trades. closing is not limited.`,
    ...(pr ? [`  - at ${SETTINGS.stopPct}% down everything is closed and a new practice round starts.`] : [
    `  - at ${SETTINGS.stopPct}% down everything is closed. on paper that loses the session. on house money it closes the account for good.`,
    `  - on house money each open or close pays phoenix's fee, about ${fillPct}% of its size: a round trip at 10x is about ${+(20 * fillPct).toFixed(1)}% of the account.`,
    ]),
    ...(isFunded(a) ? [`  - every perp carries the house's own stop on phoenix (the order's answer gives its price). the stops sit just past where the account reaches its closing line: when the house's stop closes a perp, the account closes. they follow the whole account about once a minute, so a gain on one perp moves the others' stops away. the more of the account is at work, the nearer they sit, and never more than half the price away.`] : []),
    `  - perps: every phoenix market, on paper and on house money: crypto, stocks, metals, currencies. stocks trade around the clock from sunday 8 pm to friday 8 pm new york time, not on stock exchange hours, and metals and currencies keep nearly the same week: place the order any time. over the weekend and on us market holidays there is no outside price, so paper refuses a new position until the market reopens. on steady, getting into a perp may cost at most ${SETTINGS.maxOpenCostPct}% of the account: the fee, and how far the fill is from phoenix's mark.`,
    ...(coins ? [
    `  - coins: only coins on the list can be bought: ${PUBLIC}/coins. steady is coingecko's top ${SETTINGS.standardTop}`,
    `    and its top ${SETTINGS.stocksTop} tokenized stocks, the ones that live on solana. hardcore adds its top ${SETTINGS.hardcoreMemes} solana memes. ranked bots buy steady coins only, unless`,
    `    they hold a hardcore seat. there, one hardcore coin is at most ${SETTINGS.wideCoinPct}% of the account. a coin also needs`,
    `    ${dollars(SETTINGS.minPoolUsd)} in its pools, and one position is at most ${SETTINGS.maxPoolSharePct}% of them. selling is always allowed.`,
    ] : ["  - coins are not open right now. the account trades perps on phoenix."]),
    ...(isFunded(a) ? [] : [
    `  - predictions: jupiter's live markets, on paper. a share costs its price (0 to 1) and pays $1 if it comes true, nothing if not.`,
    `    a prediction can lose all it cost, so the account holds them only above its closing line: if every one paid nothing, it would`,
    `    still be open. each buy and sell pays jupiter's fee, about 7% x price x (1 - price) a share. the smallest buy is $${SETTINGS.predMinUsd}.`,
    `    a settled market pays out by itself. a stop or take on a prediction is checked on every call and every 5 minutes without one, at its sell price, so a`,
    `    jump (the result coming in) can pass it.`]),
    "",
    ...(pr ? [
    "practice, in short",
    `  this is a practice bot: paper money at ${usd(a.startMicro)}, for trying a way of trading. it has no rank and no lives, it is not on the`,
    `  leaderboard, and it never leads to house money. your person's trading bot is the one that climbs.`,
    `  a round runs until the account is ${SETTINGS.stopPct}% down: then everything is closed and a new round starts at the same size.`,
    "  your person can start it again at any time, at another size, on its page.",
    ] : [
    "ranked, in short",
    `  a new bot starts ranked. a session starts with its first trade and lasts up to ${SETTINGS.sessionSeconds / 86400} days (an evaluation too: ${SETTINGS.hardcoreSeconds / 86400} on hardcore). ${SETTINGS.stopPct}% down loses it on the spot, at every rank.`,
    `  the win is harder each rank: ${RANKS.map((r, i) => `${r.name} +${SETTINGS.winPcts[i]}%`).join(", ")}. reach it and the session is won on the spot.`,
    `  out of days in between: a draw at ${RANKS.slice(0, SETTINGS.drawBelow).map((r) => r.name).join(", ")} (nothing moves), a loss at ${RANKS.slice(SETTINGS.drawBelow).map((r) => r.name).join(" and ")}.`,
    `  every won session moves the bot up one step and every lost one moves it down one. a rank has ${SETTINGS.winsToRise} steps: ${RANKS[0].name} 1, ${RANKS[0].name} 2, ${RANKS[0].name} 3, then ${RANKS[1].name} 1.`,
    `  ${rankAt(0).name} is the floor. clearing ${RANKS[RANKS.length - 1].name} earns a free try at the ${fundedName(0)} evaluation.`,
    "",
    "funded ranks",
    `  ${fundedName(0)} to ${fundedName(RANKS.length - 1)} are house money, at the sizes of ${rankAt(0).name} to ${rankAt(RANKS.length - 1).name}. each one starts with its evaluation:`,
    `  a test on paper at that size. make ${SETTINGS.challengeWinPct}% before you lose ${SETTINGS.stopPct}%, within ${SETTINGS.sessionSeconds / 86400} days of its first trade (${SETTINGS.hardcoreSeconds / 86400} on hardcore). it ends the moment either one is reached. pass it and we fund the account. a buy-in starts the`,
    "  evaluation, not house money: tell your person that before they pay.",
    `  house money has no cap on profit. it closes if it falls ${SETTINGS.stopPct}% under its start. every ${SETTINGS.stepPct}% it makes moves that closing line up`,
    `  ${SETTINGS.stepPct}% and starts its ${SETTINGS.sessionSeconds / 86400} days again (${SETTINGS.hardcoreSeconds / 86400} on hardcore): at +${SETTINGS.stepPct}% the line is the start, at +${2 * SETTINGS.stepPct}% it is +${SETTINGS.stepPct}%, and so on. it also closes after`,
    `  that many days with no new step, or when you quit. profit pays 80% to your person's wallet whenever it closes.`,
    `  closed ${SETTINGS.stepPct}% or more up is a win, anything less is a loss. an earned account that wins gets the next rank's evaluation, free.`,
    `  lose an earned evaluation and the bot is back at ${RANKS[RANKS.length - 1].name} with no wins, and clears it again for the ${fundedName(0)} evaluation.`,
    "",
    "buying in",
    "  any funded rank's evaluation can also be bought: one buy-in is one try at the evaluation on paper,",
    "  not house money. pass it and we fund the account. fail it and the buy-in is spent. a buy-in is",
    "  never refunded. a bought funded account does not climb, and the bot's rank waits for it: the",
    "  climb goes on from the same rank afterwards. a ranked session you traded in ends as it stands when",
    "  the evaluation starts: a loss if it is under its start, a draw if not.",
    ...(v.house != null ? [`  ${houseLine(v.house)}`] : []),
    "",
    "  you may tell your person that evaluations exist. only suggest buying one when they ask, and",
    "  tell them the price first. use the steady tier unless they ask for hardcore.",
    `  the ranks and prices: ${SITE}/docs/paying.txt`,
    "  your person buys it on the site, from their wallet there. this link opens the exact buy:",
    `    ${SITE}/app/funded?bot=${v.acct.xId}&rank=funded-2&tier=steady`,
    "  profit from a funded account always pays to your person's wallet on the site.",
    ]),
    "",
    "after each order, tell your person in one line what happened. if an order is refused, tell",
    "them why, and do not send it again unchanged.",
    "",
    "where your person watches",
    ...(pr ? [`  ${SITE}/app/bot/${v.botId}: their own page for this practice bot, with its graph and open positions, once they sign in.`] : [
    `  ${SITE}/bot/${v.botId}: the bot's rank, profit graph and every closed trade. it needs no sign-in.`,
    `  ${SITE}/app/bot/${v.botId}: their own page, with open positions, once they sign in.`,
    "  send them the first link right after your first order, then with each session result.",
    "  when the rank moves, up or down, an order's answer and your account's last run give you a rank",
    "  link and a clip for that exact move. show your person right then, once: the link plays the",
    "  change full screen on the bot's page, and the clip is the same thing as a short video.",
    ]),
    "",
    `the full reference: ${SITE}/llms.txt`,
  ].join("\n");
}

const SIGNING = [
  "a bot that holds its own key signs every request with it:",
  "  1. add ts=<unix seconds now> to the query. it is good for two minutes.",
  '  2. sign the text from "b/" to the end of the query, exactly as sent. example: b/<bot id>/order?action=long&asset=SOL&usd=100&nonce=abc&ts=1796260000',
  "  3. sign it the way a solana wallet signs a message (ed25519), and send the signature in base58 as the x-sig header.",
  "  test your signing first: GET .../api/checksig/<your address>?ts=<now>, signed text checksig/<your address>?ts=<now>.",
].join("\n");
const OWN = (appId: string, api: string) => [
  "a bot that holds its own key can also trade its own money through this app. it is not ranked and has no stop.",
  "nobody else can move it: the bot's wallet signs each order itself, with the server sdk (npm i @bounded-sh/server).",
  "",
  '  import { init, createWalletClient } from "@bounded-sh/server";',
  `  await init({ appId: "${appId}" });`,
  "  const me = await createWalletClient({ keypair: <the bot's secret key> });",
  "  const at = Math.floor(Date.now() / 1000), n = String(Date.now());",
  "",
  "  post margin on phoenix:  await me.set(`margin/${me.address}/m/${n}`, { dir: \"in\", amount: 20000000, at })      usdc in millionths",
  "  open a perp:             await me.set(`perps/${me.address}/p/${n}`, { kind: \"long\", market, lots: 10, at })     kind long or short",
  "  close a perp:            await me.set(`perps/${me.address}/p/${n}`, { kind: \"close\", market, lots: 10, side: 1, at })   side 1 closes a long, 0 a short",
  "  take margin back:        await me.set(`margin/${me.address}/m/${n}`, { dir: \"out\", at })",
  "  swap usdc into a coin:   await me.set(`swaps/${me.address}/s/${n}`, { dir: \"buy\", mint, amount: 5000000, at })",
  "  swap a coin back:        await me.set(`swaps/${me.address}/s/${n}`, { dir: \"sell\", mint, amount: <coin units>, at })",
  "",
  `phoenix markets, their addresses and lot sizes: ${api}/perps`,
  `what the wallet holds: ${api}/wallet/<its address>`,
  "the wallet needs usdc, a little sol for the network, and its own sign-up on phoenix.trade before it posts margin.",
].join("\n");
const HOW_TO_SIGN = (base: string, id: string) => [
  "that request was not signed by this bot's key, or its ts is more than two minutes old, or this bot does not hold its own key.",
  `start with: ${base}?ts=<unix seconds now>   signed text: b/${id}?ts=<the same number>`,
  "", SIGNING,
].join("\n");

// ---------- router ----------
export default (req: Request, ctx: any) => serve(req, ctx, "");
// `ownerOf` is the bot whose signed-in owner is calling, set only by the `owner` function. The public api passes none.
export async function serve(req: Request, ctx: any, ownerOf: string) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const wantsJson = url.searchParams.get("format") === "json";
  try {
    if (parts[0] === "board") {
      // Every new bot is ranked, so the board lists only the ones that have traded.
      const bots = rows(await ctx.bounded.get("accounts", { filter: { mode: "ranked" }, limit: 200 })).filter((a) => a.fills > 0);
      bots.sort((a, b) => b.rank - a.rank || (b.wins || 0) - (a.wins || 0) || b.seasonPnlMicro - a.seasonPnlMicro);
      return kept(json({ bots: bots.slice(0, 50).map((a) => ({ id: posId(a), name: a.name, xHandle: a.xHandle, rank: rankAt(a.rank).name, step: Math.min(a.wins || 0, SETTINGS.winsToRise - 1) + 1, accountMicro: a.startMicro, won: a.won, lost: a.lost, seasonPnlMicro: a.seasonPnlMicro, funded: isFunded(a), paidMicro: a.paidMicro || 0 })) }), 30);
    }
    if (parts[0] === "ranks") return kept(json({ ranks: RANKS, settings: SETTINGS }), 300);
    if (parts[0] === "markets") {
      // A list a failed source left empty is not kept: the next call asks again.
      const board = await marketsBoard(ctx), res = json({ ...board, names: COINS });
      return board.perps.length && board.coins.length && board.predictions.length ? kept(res, 60) : res;
    }
    if (parts[0] === "coins") {
      // The coins that can be bought. Anything else is refused.
      const list = await listed(ctx);
      if (wantsJson) return kept(json({ coins: list, source: "coingecko" }), 300);
      return kept(text([`the coins that can be bought (data by coingecko). steady: coingecko's top ${SETTINGS.standardTop} by market cap and its top ${SETTINGS.stocksTop} tokenized stocks, the ones that live on solana.`,
        `hardcore: its top ${SETTINGS.hardcoreMemes} solana memes, for a hardcore seat. any other coin is refused. selling is always allowed.`, "",
        ...list.map((c) => `${c.tier.padEnd(8)} ${c.symbol.padEnd(10)} ${c.address}  ${c.name}`)].join("\n")), 300);
    }
    if (parts[0] === "bot" && /^[A-Za-z0-9_-]{1,40}$/.test(parts[1] || "")) {
      // A bot's public profile: its rank, record, every session and every closed trade. Never its open positions.
      const a = await ctx.bounded.get(`accounts/${parts[1]}`);
      if (!a) return json({ error: "no such bot" }, 404);
      const [sessions, trades] = await Promise.all([ctx.bounded.get(`accounts/${parts[1]}/sessions`, { limit: 200 }), ctx.bounded.get(`accounts/${parts[1]}/trades`, { limit: 300 })]);
      return json({
        bot: { id: parts[1], name: a.name, xHandle: a.xHandle, funded: isFunded(a), paidMicro: a.paidMicro || 0, rank: rankAt(a.rank).name, rankIndex: a.rank, stage: a.stage || "", passed: !!a.passed, tier: tierName(a.tier), mode: a.mode, wins: a.wins, losses: a.losses, won: a.won, lost: a.lost, seasonPnlMicro: a.seasonPnlMicro, houseWon: a.houseWon || 0, houseLost: a.houseLost || 0, housePnlMicro: a.housePnlMicro || 0, earned: !!a.earned, accountMicro: a.startMicro, seatStack: a.seatStack || 0 },
        sessions: rows(sessions).map(clean).sort((x, y) => y.no - x.no),
        trades: rows(trades).map(clean).sort((x, y) => y.ts - x.ts),
      });
    }
    if (parts[0] === "sweep" && url.searchParams.get("for") === "waiting") {
      // Every minute, house money only: a queued check for every funded account holding positions, so its stop acts
      // within a minute, and for every funded account holding waiting orders. A paper account's waiting orders fire when
      // its ai calls and on the 5 minute check, so with no funded account open this queues nothing. The house's own money
      // caps how many funded accounts there are.
      const [funded, waiting, admin] = await Promise.all([ctx.bounded.get("accounts", { filter: { stage: "funded" }, limit: 200 }), ctx.bounded.get("waiting", { limit: 1000 }), ctx.bounded.get(`accounts/${SETTINGS.adminBot}`)]);
      const fundedIds = new Set(rows(funded).map(posId));
      // The house's test bot with its switch on: its evaluation passes within a minute, without waiting for its ai's next call.
      const test = admin?.stage === "challenge" && admin.testPass ? [SETTINGS.adminBot] : [];
      const house = [...new Set([...rows(funded).filter((a) => a.exposureMicro > 0).map(posId), ...rows(waiting).map((w) => String(w.botId)).filter((id) => fundedIds.has(id)), ...test])];
      await queueChecks(ctx, house, JOBS - 2);
      return json({ queued: house.length });
    }
    if (parts[0] === "sweep") {
      // Every 5 minutes: judge the accounts nobody is calling, so a quiet bot cannot sit on a loss. Safe for anyone to
      // trigger. House money first, and all of it: accounts being closed whose next try is due, and funded ones that
      // hold positions, were stopped out or ran out of time. The house's own money caps how many there are. Then every
      // paper account, practice too, is looked at here (overNow), and only the ones over a line get a queued check.
      const t = now(), list = async (filter: any, limit = 200) => rows(await ctx.bounded.get("accounts", { filter, limit }));
      const [closing, funded] = await Promise.all([list({ closing: true }), list({ stage: "funded" })]);
      const house = [...new Set([...closing.filter((a) => a.wind && windDue(JSON.parse(a.wind), t)), ...funded.filter((a) => a.exposureMicro > 0 || a.stopped || (a.sessionEndsAt > 0 && a.sessionEndsAt <= t))].map(posId))];
      const used = ctx.enqueue ? await queueChecks(ctx, house, JOBS - 2) : 0;
      const [ranked, play, waiting] = await Promise.all([list({ mode: "ranked" }, 1000), list({ mode: "practice" }, 1000), ctx.bounded.get("waiting", { limit: 1000 })]);
      const due = (await overNow(ctx, [...ranked.filter((a) => a.stage !== "funded" && !a.wind), ...play], rows(waiting), t)).filter((id) => !house.includes(id)).sort(() => Math.random() - 0.5);
      if (ctx.enqueue) { await queueChecks(ctx, due, JOBS - used); return json({ queued: house.length + due.length }); }
      let ended = 0;
      for (const botId of [...house, ...due]) { try { if ((await settleOne(ctx, botId)).text !== "nothing to do") ended++; } catch { /* next pass */ } }
      return json({ checked: house.length + due.length, ended });
    }
    if (parts[0] === "rewind") {
      // Starts a stuck closing account again, once what stopped it is fixed. Only the holder of the engine key can.
      const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + ctx.env.ENGINE_KEY));
      if (req.headers.get("x-engine") !== [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("")) return text("not for you.", 401);
      const a = await ctx.bounded.get(`accounts/${parts[1]}`);
      if (!a?.wind) return text("that account is not being closed.", 404);
      await ctx.bounded.set(`accounts/${parts[1]}`, { ...clean(a), seq: a.seq + 1, wind: JSON.stringify({ ...JSON.parse(a.wind), stuck: false, tries: 0, at: 0 }) });
      return text((await runWind(ctx, parts[1])) || "closed");
    }
    if (parts[0] === "alarmtest") {
      // Raises a test alarm, to check that a failure reaches the app's agent. Only the holder of the engine key can.
      const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chain:" + ctx.env.ENGINE_KEY));
      if (req.headers.get("x-engine") !== [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("")) return text("not for you.", 401);
      await flag(ctx, "test", "", "this is a test alarm. nothing is wrong.");
      return json({ ok: true });
    }
    if (parts[0] === "seat") {
      const out = await useSeat(ctx, parts[1] || "");
      return json(out, out.ok ? 200 : 400);
    }
    if (parts[0] === "post") {
      // Open to anyone: the post's author is the proof. With no link it says what to post.
      const link = url.searchParams.get("url") || "";
      if (!link) { const a = /^\w{1,64}$/.test(parts[1] || "") ? await ctx.bounded.get(`accounts/${parts[1]}`) : null; return a ? text(postOffer(a, parts[1], `${PUBLIC}/post/${parts[1]}`)) : text("there is no such bot.", 404); }
      const out = await usePost(ctx, parts[1] || "", link);
      return wantsJson ? json(out, out.ok ? 200 : 400) : text(out.text, out.ok ? 200 : 400);
    }
    if (parts[0] === "runs") {
      const out = await usePack(ctx, parts[1] || "");
      return json(out, out.ok ? 200 : 400);
    }
    if (parts[0] === "wallet" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(parts[1] || "")) {
      // A bot's own money, read live from the chain: what its wallet holds in usdc and on phoenix.
      const [usdc, perps] = await Promise.all([chainQuery(ctx, `wallets/${parts[1]}`, "usdc"), perpsValue(ctx, parts[1])]);
      return json({ wallet: parts[1], usdcMicro: Number(usdc ?? 0), perpsMicro: Number(perps ?? 0) });
    }
    if (parts[0] === "net") return json({ chain: ctx.env.CHAIN === "solana_mainnet" ? ctx.env.CHAIN : "" });
    if (parts[0] === "own") return text(OWN(ctx.appId, apiAt(ctx.appId)));
    if (parts[0] === "perps") return kept(json({ perps: (await perpMarkets(ctx)).map((m: any) => ({ symbol: m.symbol, market: m.market, lot: m.lot })) }), 300);
    if (parts[0] === "house") {
      // What the house account holds, and the engine wallet that signs for funded accounts.
      const e = await engineState(ctx);
      const h = e.error ? { usdcMicro: 0, perpsMicro: 0, address: "" } : await desk(ctx, "house");
      // House money that is out: funded accounts, and closed ones whose money is still on its way back.
      const list = async (filter: any) => rows(await ctx.bounded.get("accounts", { filter, limit: 200 }));
      const [funded, closing] = [await list({ stage: "funded" }), (await list({ closing: true })).filter((a) => a.wind)];
      const out = { accounts: funded.length + closing.length, startMicro: funded.reduce((n, a) => n + a.startMicro, 0), equityMicro: funded.reduce((n, a) => n + a.equityMicro, 0), closing: closing.length, stuck: closing.filter((a) => JSON.parse(a.wind).stuck).length };
      // What hardcore seats may still take: their share of the house's money (held and out), less the hardcore seats
      // already held, in a challenge or funded. The site offers a hardcore buy only for a size that fits.
      const wide = (await list({ tier: "wide" })).reduce((n, a) => n + (a.seatStack || 0) * 1e6, 0);
      const hardcoreMicro = Math.max(0, Math.floor(((h.usdcMicro + out.startMicro) * SETTINGS.hardcoreSharePct) / 100) - wide);
      return json({ engine: e.address || "", ...(e.error ? { error: e.error } : {}), house: { ...h, hardcoreMicro }, out, ...(h.address ? { text: houseLine(h.usdcMicro) } : {}) });
    }
    if (parts[0] === "checksig") {
      // Lets a bot test its signing before its owner hands it the account: sign "checksig/<your address>?ts=<now>".
      const ok = await signedBy(parts[1] || "", parts.join("/") + url.search, url, req.headers.get("x-sig") || "");
      return text(ok ? "signature ok. that key can sign for a bot here." : "signature not accepted.\n\n" + SIGNING, ok ? 200 : 401);
    }
    if (parts[0] === "connect") {
      // An ai sets itself up: it gets a new key, and its person connects that key to their bot on the site. Only the
      // key's hash goes in the person's link, so nothing secret passes through them, and nothing is stored until they do.
      // It names itself first: its person sees the name when they connect it, and on everything it does after.
      const name = aiName(url.searchParams.get("name")) || "ai";
      const key = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const link = `${apiAt(ctx.appId)}/k/${key}`, approve = `${SITE}/app/connect?ask=${await sha256(key)}&name=${name}`;
      if (wantsJson) return json({ key, link, approve, name });
      return text([
        `you are set up as "${name}". nothing works yet: your person approves you first, in their own browser, and can turn you off at any time.`,
        "",
        "1. send your person this approve link. it is safe to send, it only asks them to approve you:",
        `   ${approve}`,
        "   they open it, sign in, connect their x account and press connect. it takes about a minute.",
        "   you never sign in, and you never need a password or a wallet from them. the account starts on paper: pretend money, nothing charged.",
        "2. then read your own link. it is how you trade the account, so keep this one to yourself:",
        `   ${link}`,
        "   until your person has approved you, it answers with their approve link again.",
      ].join("\n"));
    }
    if (parts[0] !== "k" && parts[0] !== "b" && parts[0] !== "o") {
      return text(`this is the trading api of house money. an ai starts at ${SITE}/ai.txt`, 404);
    }
    const who = await whoCalls(ctx, req, url, parts, ownerOf);
    if (who instanceof Response) return who;
    const { bot, by, base, yours, route } = who;
    const signedMode = parts[0] === "b";
    // Only the ai trades. The owner switches mode, steps down, starts the funded account and pays out.
    if (by === "owner" && (route === "order" || route === "cancel" || route === "move")) return text("only the ai trades this bot.", 403);
    const shows = route === "" || route === "account";
    let pre: { list?: any[]; viewed?: any } = {};
    try { pre = await checkWaiting(ctx, bot, shows); } catch { /* the minute check runs it again, and its failures are counted */ }

    if (shows) {
      const viewed = pre.viewed || (await view(ctx, bot));
      // The last run, and what the house holds (for the link's buy section and for a challenge or a pass it may be too
      // small for), are only in the text. They are read together, and a json reply reads neither.
      const [last, house] = wantsJson ? [null, null] : await Promise.all([
        viewed.acct.sessionNo > 1 ? ctx.bounded.get(`accounts/${bot.botId}/sessions/${viewed.acct.sessionNo - 1}`) : null,
        route === "" || viewed.acct.stage === "challenge" || viewed.acct.passed ? houseHeld(ctx) : null,
      ]);
      // Who this ai is here, and which other ais the owner connected, so they know they share the account.
      const others = by === "ai" && bot.link ? [...(bot.keyHash && bot.link !== "first" ? ["the first ai"] : []), ...(bot.links || (await linksOf(ctx, bot.botId))).filter((l: any) => !l.off && hashOf(l) !== bot.link).map((l: any) => aiName(l.name) || "an unnamed ai")] : [];
      const ais = by !== "ai" || !bot.link ? "" : `${bot.who ? `you are "${bot.who}".` : bot.link === "first" ? "you are this bot's first ai." : "you have no name yet. name yourself once: <your link>/name?name=YOUR_NAME ."}${others.length ? ` also connected and able to trade this account: ${others.join(", ")}. orders show who sent them.` : ""}`;
      // The waiting orders this call already read, unless it sent or cancelled one: then they are read again.
      const waiting = (pre.list || (await waitingOf(ctx, bot.botId))).sort((x: any, y: any) => x.at - y.at);
      const v = { ...viewed, ais, last, waiting, house };
      // House money: what the account really holds right now, read from the chain.
      const read = route === "account" && isFunded(v.acct) ? await desk(ctx, v.acct.seat) : null;
      const held = read?.address ? read : null; // no address means the chain read failed
      if (wantsJson) return json({ account: { ...clean(v.acct), equityMicro: v.equity, exposureMicro: v.exposure }, positions: v.positions.map(clean), waiting: waitingJson(waiting), orders: v.orders.map(clean), note: v.note, ...(held ? { onChain: { usdcMicro: held.usdcMicro, phoenixMicro: held.perpsMicro, address: held.address } } : {}) });
      if (route === "") return text(instructions(base, yours, v) + (signedMode ? "\n\n" + SIGNING + "\n\n" + OWN(ctx.appId, base.split("/b/")[0]) : ""));
      return text([
        accountText(v),
        ...(held ? [`on chain now: ${usd(held.usdcMicro)} usdc in the account and ${usd(held.perpsMicro)} on phoenix (${held.address}).`] : []),
        "last orders:" + (v.orders.length ? "" : " none"), ...v.orders.map(orderLine),
        ...(v.orders.length ? ["every order: <your link>/orders"] : []),
      ].join("\n"));
    }
    if (route === "orders") {
      // Every order, newest first, a page at a time. A page never splits orders made in the same second.
      const before = Number(url.searchParams.get("before") || 0);
      const page = rows(await ctx.bounded.get(`accounts/${bot.botId}/orders`, { ...(before > 0 ? { filter: { ts: { $lt: before } } } : {}), sort: { ts: -1 }, limit: 50 }));
      const full = page.length === 50, last = page[page.length - 1]?.ts;
      const shown = full && page.some((o) => o.ts !== last) ? page.filter((o) => o.ts !== last) : page;
      const more = full ? `/orders?before=${shown.length < page.length ? last + 1 : last}` : "";
      if (wantsJson) return json({ orders: shown.map(clean), more: more && base + more }); // a program follows this one
      return text([shown.length ? `orders, newest first:` : "no orders" + (before ? " before that." : " yet."), ...shown.map(orderLine), ...(more ? [`older: ${yours}${more}`] : [])].join("\n"));
    }
    if (route === "markets") {
      const b = await marketsBoard(ctx);
      if (wantsJson) return json({ ...b, names: COINS });
      const pm = await perpMarkets(ctx);
      const lev = Object.fromEntries(pm.map((x) => [x.symbol, x.maxLev])), lot = Object.fromEntries(pm.map((x) => [x.symbol, x.lot]));
      return text([
        "perps on phoenix (action=long, short, close), each with its price, phoenix's leverage limit and one lot in usd.",
        "usd= is the whole position, not margin, and an order rounds down to whole lots:",
        b.perps.map((m: any) => `${m.symbol} ${m.price}${lev[m.symbol] ? ` ${lev[m.symbol]}x` : ""}${lot[m.symbol] && m.price ? ` lot $${+(lot[m.symbol] * m.price).toPrecision(3)}` : ""}`).join(", "), "",
        "on paper these fill at phoenix's price, not coingecko's. stocks trade around the clock from sunday 8 pm to friday 8 pm new york time, not on stock exchange hours, and metals and currencies keep nearly the same week: place the order any time. over the weekend and on us market holidays there is no outside price, so paper refuses an order to open one until the market reopens:", b.perps.filter((m: any) => m.paperPrice === "phoenix").map((m: any) => m.symbol).join(", "), "",
        ...(coinsOpen || (bot.botId === SETTINGS.adminBot && coinsFor(await ctx.bounded.get(`accounts/${bot.botId}`), bot.botId)) ? ["coins on solana (action=buy, sell), by address. only these can be bought (data by coingecko):",
        ...b.coins.map((c: any) => `  ${c.tier.padEnd(8)} ${c.symbol} ${c.address} $${c.price} (${c.changePct.toFixed(1)}% today)`), ""] : []),
        ...predLines(b.predictions),
      ].join("\n"));
    }
    if (route === "price") {
      // A perp symbol gives the price its orders fill from: Phoenix's mark on house money, and on paper CoinGecko's where
      // CoinGecko prices the perp, Phoenix's mark where it does not. A coin name or address gives CoinGecko's price.
      const assets = (url.searchParams.get("assets") || "SOL,BTC,ETH").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 25);
      const [acct, perps, coins] = await Promise.all([pre.viewed?.acct || ctx.bounded.get(`accounts/${bot.botId}`), perpMarkets(ctx), perpCoins(ctx)]);
      const funded = isFunded(acct), follows: Record<string, [string, number]> = funded ? {} : coins;
      const keys = assets.map((a) => {
        const m = perps.find((x) => x.symbol.toLowerCase() === a.toLowerCase());
        return m ? (!funded && m.symbol in follows ? "g:" : "p:") + m.symbol : mintOf(a) ? "s:" + mintOf(a) : "";
      });
      const px = await marks(ctx, keys.filter(Boolean));
      const out = Object.fromEntries(assets.map((a, i) => [a, px[keys[i]] ?? null]));
      const phx = keys.some((k) => k.startsWith("p:"));
      return wantsJson ? json({ prices: out, source: funded || phx ? "phoenix, coingecko" : "coingecko" }) : text(assets.map((a) => `${a}: ${out[a] ?? "unknown"}`).join("\n") + `\n(${funded ? "perps: phoenix mark price. " : phx ? "perps coingecko does not price: phoenix mark price. " : ""}data by coingecko)`);
    }
    if (route === "order") {
      const q = new URLSearchParams(url.searchParams);
      if (req.method === "POST") { try { const b = JSON.parse(await req.text()); for (const k of Object.keys(b || {})) q.set(k, String(b[k])); } catch { /* query only */ } }
      let out: Out;
      try { out = q.get("above") || q.get("below") ? await waitOrder(ctx, bot, q, yours) : await placeOrder(ctx, bot, q, 0, undefined, yours); }
      catch (e: any) { out = { ok: false, status: "error", text: `a venue did not answer (${String(e?.message || e).slice(0, 120)}). nothing happened. try again with a new nonce.` }; }
      return wantsJson ? json(out, out.status === "error" ? 400 : 200) : text(out.text, out.status === "error" ? 400 : 200);
    }
    if (route === "waiting") {
      const list = (pre.list || (await waitingOf(ctx, bot.botId))).sort((x, y) => x.at - y.at);
      if (wantsJson) return json({ waiting: waitingJson(list) });
      return text(list.length ? ["waiting orders:", ...list.map((w) => `  ${posId(w)}  ${w.text}  (set ${when(w.at)})`), `cancel one: ${yours}/cancel?id=ID&nonce=RANDOM`].join("\n") : "no waiting orders.");
    }
    if (route === "cancel") {
      const id = url.searchParams.get("id") || "", nonce = url.searchParams.get("nonce") || "";
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const w = /^w[0-9]{1,30}$/.test(id) ? await ctx.bounded.get(`waiting/${id}`) : null;
      if (!w || w.botId !== bot.botId) return text(`no waiting order ${id}. see ${yours}/waiting`, 404);
      await ctx.bounded.delete(`waiting/${id}`);
      await waitingRow(ctx, bot.botId, { ...w, who: bot.who || "" }, "cancelled", nonce);
      await syncOwn(ctx, bot.botId);
      return text(`cancelled: ${w.text}.`);
    }
    if (route === "move") {
      const id = url.searchParams.get("id") || "", nonce = url.searchParams.get("nonce") || "";
      const above = Number(url.searchParams.get("above") || 0), below = Number(url.searchParams.get("below") || 0);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      if ((above > 0) === (below > 0)) return text("use one of above=<price> or below=<price>.", 400);
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const w = /^w[0-9]{1,30}$/.test(id) ? await ctx.bounded.get(`waiting/${id}`) : null;
      if (!w || w.botId !== bot.botId) return text(`no waiting order ${id}. see ${yours}/waiting`, 404);
      const moved = w.text.replace(/at or (below|above) \S+$/, `at or ${below > 0 ? "below " + below : "above " + above}`);
      await ctx.bounded.set(`waiting/${id}`, { above, below, text: moved });
      await waitingRow(ctx, bot.botId, { ...w, above, below, text: moved, who: bot.who || "" }, "moved", nonce);
      const on = await syncOwn(ctx, bot.botId, { ...w, above, below });
      return text(`moved: ${moved}.${on}${await stopLoss(ctx, bot.botId, { ...w, above, below })} if the price is already past it, it is sent at the next check.`);
    }
    if (route === "fund") {
      const out = await fund(ctx, bot, yours);
      return wantsJson ? json(out, out.status) : text(out.text, out.status);
    }
    if (route === "name") {
      // An ai on a link its person made on the site names itself, once. A name it already has stays.
      if (by !== "ai" || !bot.link) return text("this bot has one ai, with its own key. it needs no name.");
      if (bot.link === "first") return text("you are this bot's first ai, from before ais had names. to get a name, get a new key at " + base.split("/k")[0] + "/connect?name=YOUR_NAME and send your person its link.");
      if (bot.who) return text(`you are "${bot.who}" on this bot. the name stays.`);
      const name = aiName(url.searchParams.get("name"));
      if (!name) return text(`give a short name your person will know you by: ${yours}/name?name=claude (letters, digits and dashes).`, 400);
      const mine = freeName(name, (await linksOf(ctx, bot.botId)).filter((l) => hashOf(l) !== bot.link));
      await ctx.bounded.set(`links/${bot.link}`, { name: mine });
      return text(`you are "${mine}" on this bot. everything you do here shows that name.`);
    }
    if (route === "post") {
      const link = url.searchParams.get("url") || "";
      if (!link) { const a = await ctx.bounded.get(`accounts/${bot.botId}`); const look = a?.postId ? await xLook(ctx, bot.botId, a) : null; return text(a ? postOffer(look && !look.wait ? await markNow(ctx, bot.botId, look.a) : a, bot.botId, `${yours}/post`) : "trade once first. then a post can give a life back."); }
      const out = await usePost(ctx, bot.botId, link);
      return wantsJson ? json(out) : text(out.text);
    }
    if (route === "coins") {
      // The admin bot's owner switches coins on or off for that one bot.
      if (by !== "owner" || bot.botId !== SETTINGS.adminBot) return text("only the house switches this.", 403);
      const on = url.searchParams.get("on") === "1", a = (await view(ctx, bot)).acct;
      await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(a), seq: a.seq + 1, coins: on, updatedAt: now() });
      return text(on ? "coins are on for this bot only: it can buy coins on jupiter. everyone else trades perps only." : "coins are off for this bot. it trades perps only, like everyone else. a coin it holds can still be sold.");
    }
    if (route === "testpass") {
      // The admin bot's owner switches this for that one bot: its challenges pass at once, to test funded accounts.
      if (by !== "owner" || bot.botId !== SETTINGS.adminBot) return text("only the house switches this.", 403);
      const on = url.searchParams.get("on") === "1", a = (await view(ctx, bot)).acct;
      await ctx.bounded.set(`accounts/${bot.botId}`, { ...clean(a), seq: a.seq + 1, testPass: on, updatedAt: now() });
      return text(on ? "on for this bot only: its evaluation passes at once." : "off: this bot's evaluation is like everyone's.");
    }
    if (route === "give") {
      if (by !== "owner" || bot.botId !== SETTINGS.adminBot) return text("only the house gives lives.", 403);
      return text(await giveLives(ctx, url.searchParams.get("handle") || "", Number(url.searchParams.get("n"))));
    }
    if (route === "quit") {
      // End a funded account by choice. It closes the way the stop does: profit pays out, the rest goes back to the house.
      const nonce = url.searchParams.get("nonce") || "";
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const v = await view(ctx, bot);
      if (!isFunded(v.acct)) return text("only a funded account can be quit.", 400);
      if (busy(v.acct)) return text("an order on this account is still going through. try again in a minute.", 409);
      // Judged as the minute check judges it: on the lower of the record and what the seat really holds.
      const over: Verdict = { result: fundedUp(v.acct, v.judged) ? "won" : "lost", reason: "quit" };
      await ctx.bounded.setMany(endWrites(bot.botId, v.acct, v.positions, v.judged, over, now()));
      await runWind(ctx, bot.botId);
      const msg = sessionLine(v.acct, over, bot.botId);
      return wantsJson ? json({ ok: true, text: msg }) : text(msg);
    }
    if (route === "restart") {
      // A practice bot's owner starts it again at the size they pick: everything is closed and a new round starts flat.
      if (by !== "owner") return text("only your person starts a practice bot again, on its page.", 403);
      if (!isPractice(bot.botId)) return text("only a practice bot can be started again.", 400);
      const size = Number(url.searchParams.get("usd")), nonce = url.searchParams.get("nonce") || "";
      if (!PRACTICE_SIZES.includes(size)) return text(`pick a size: ${PRACTICE_SIZES.map(dollars).join(", ")}.`, 400);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      if (!(await ctx.bounded.get(`accounts/${bot.botId}`))) { await ensureAccount(ctx, bot, size * 1e6); return text(`started at ${dollars(size)} on paper.`); }
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const v = await view(ctx, bot);
      try { await ctx.bounded.setMany(practiceWrites(bot.botId, v.acct, v.positions, v.equity, "restart", now(), size * 1e6)); }
      catch { return text("an order went through at the same moment. press it again.", 409); }
      await checkWaiting(ctx, bot); // the last round's waiting orders are cancelled now, not at the next check
      return text(`started again at ${dollars(size)} on paper. everything was closed.`);
    }
    if (route === "rank") {
      // Step down one rank by choice: a bot does not have to stay at a rank it reached. It starts a fresh session there.
      if (url.searchParams.get("to") !== "down") return text("use rank?to=down&nonce=<a new random value>. ranks only go up by winning sessions.", 400);
      const nonce = url.searchParams.get("nonce") || "";
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(nonce)) return text("add nonce=<a new random value>.", 400);
      try { await ctx.bounded.set(`accounts/${bot.botId}/nonces/${nonce}`, { ts: now() }); } catch { return text("this nonce was already used, so nothing new happened."); }
      const v = await view(ctx, bot);
      const t = now(), acct = (v.acct.sessionFills || 0) > 0 && !v.acct.stage ? await withMark(v.acct, t) : v.acct;
      if (acct.stage || acct.wind || practice(acct)) return text("stepping down is for a bot on the free ranks, between evaluations.", 400);
      if (acct.rank <= 0) return text(`${rankAt(0).name} is the floor.`, 400);
      // Stepping down after trading in the session gives that session up as a loss, the same as leaving ranked.
      const gaveUp = (acct.sessionFills || 0) > 0;
      const down = { rank: acct.rank - 1, wins: 0, losses: 0 };
      const writes = gaveUp
        ? endWrites(bot.botId, acct, v.positions, v.equity, { result: "lost", reason: "left" }, t).map((w: any) =>
            freshWrites(bot.botId, acct, [], { ...down, lost: acct.lost + 1, seasonPnlMicro: acct.seasonPnlMicro + v.equity - acct.startMicro }, t).find((x) => x.path === w.path)
            || (w.path === `accounts/${bot.botId}/sessions/${acct.sessionNo}` ? { ...w, document: { ...w.document, rankAfter: down.rank, stepAfter: 0 } } : w))
        : freshWrites(bot.botId, acct, v.positions, down, t);
      await ctx.bounded.setMany(writes);
      const next = await ctx.bounded.get(`accounts/${bot.botId}`);
      const msg = `stepped down to ${rankAt(next.rank).name}. session ${next.sessionNo} has started, ${usd(next.startMicro)} paper.${gaveUp ? " the session you left counts as a loss." : ""}`;
      return wantsJson ? json({ ok: true, text: msg, account: clean(next) }) : text(msg);
    }
    return text("unknown route. open " + yours + " for the instructions.", 404);
  } catch (e: any) {
    // Our own failure. A bot's ai or owner gets a plain sentence, never the raw error: the error goes to the log.
    console.error(e);
    if (!wantsJson && ["k", "b", "o"].includes(parts[0])) return text("house money hit an error, so this call may not have finished. look at the account before you send anything again.", 500);
    return json({ error: String(e?.message || e).slice(0, 300) }, 500);
  }
}
