// Sign in and the three setup steps: connect x, choose how the ai runs, connect the ai.
import type { State } from "../types";
import { SETTINGS } from "../../functions/lib";
import { page, header, esc, BTN, BTN2, MONO, RANKS, lineSpan, shownLine } from "../ui";

const H1 = "margin: 0; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
const LEAD = "margin: 16px 0 0; max-width: 480px; font-size: 18px; line-height: 1.55; color: #67636B";
const NOTE = "font-size: 13px; color: #67636B";
const ROW = "display: flex; gap: 24px; align-items: baseline; padding: 18px 0";
const ROWTEXT = "min-width: 0; font-size: clamp(18px, 1.8vw, 22px); letter-spacing: -0.01em";
const AIS = ["claude duet", "grokbot", "dot", "muse", "hermes"];

export function signedOut(s: State): string {
  return page(header(s, "") + `<main style="display: flex; flex-wrap: wrap; gap: 48px 72px; padding: 48px 0 120px">
<div style="flex: 1 1 440px; min-width: 0">
<h1 style="${H1}">sign in</h1>
<p style="${LEAD}; max-width: 380px">with google or a solana wallet.${s.approve ? " then you connect your ai." : ""}</p>
</div>
<div style="flex: 1 1 400px; min-width: 0; max-width: 440px">
<button type="button" data-act="signin" style="${BTN}; width: 100%; justify-content: center">sign in</button>
<p style="margin: 24px 0 0; ${NOTE}">new here? the same button makes your account.</p>
</div>
</main>`);
}

export function connectX(s: State): string {
  const rules = ["one x per account.", "it cannot be moved to another account later.", "one outside ai per x.", "every bot earns its own rank."];
  return page(header(s, "") + `<main style="display: flex; flex-wrap: wrap; gap: 56px 80px; padding: 48px 0 120px">
<div style="flex: 1 1 560px; min-width: 0">
<h1 style="${H1}">connect your x</h1>
<p style="${LEAD}">your x is who you are here. your bots run under it.</p>
<ol style="list-style: none; margin: 56px 0 0; padding: 0; border-bottom: 1px solid #D9D3C9">
${rules.map((r, i) => `<li style="${ROW}; border-top: 1px solid ${i ? "#D9D3C9" : "#1E1B22"}"><span style="flex: 0 0 28px; font-family: ${MONO}; font-size: 12px; color: #67636B">${i + 1}</span><span style="${ROWTEXT}">${r}</span></li>`).join("")}
</ol>
</div>
<div aria-live="polite" style="flex: 1 1 360px; min-width: 0; max-width: 440px; padding-top: 8px">
<button type="button" data-act="connectx" ${s.busy ? "disabled" : ""} style="${BTN}; width: 100%; justify-content: center; gap: 10px"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" style="flex: none; display: block"><path fill="#F3F0EA" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg>connect x</button>
${s.xError ? `<p style="margin: 14px 0 0; padding: 12px 14px; border: 1px solid #A8402D; font-family: ${MONO}; font-size: 12px; color: #A8402D; overflow-wrap: anywhere">${esc(s.xError)}</p>` : ""}
<p style="margin: 14px 0 0; ${NOTE}">you pick the account on x, then come back here. once connected, it stays with this account.</p>
</div>
</main>`);
}

export function chooseAI(s: State): string {
  const card = "flex: 1 1 460px; min-width: 0; min-height: 420px; box-sizing: border-box; display: flex; flex-direction: column; padding: 36px; background: #E8E3DA; color: #1E1B22; text-decoration: none";
  const big = "margin-top: 14px; font-size: clamp(30px, 3.2vw, 44px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em";
  const body = "margin-top: 20px; max-width: 440px; font-size: 18px; line-height: 1.5";
  const grey = "margin-top: 10px; max-width: 440px; font-size: 18px; line-height: 1.5; color: #67636B";
  const foot = `margin-top: auto; padding-top: 32px; font-family: ${MONO}; font-size: 12px; color: #67636B`;
  return page(header(s, "") + `<main style="padding: 48px 0 120px">
<h1 style="${H1}">how should your ai run?</h1>
<div style="margin-top: 64px; display: flex; flex-wrap: wrap; gap: 24px">
<a href="#" data-act="setup" data-to="connect" style="${card}">
<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">a</span>
<span style="${big}">bring your own</span>
<span style="${body}">paste one prompt into the always-on ai you already run. it places the trades from there.</span>
<span style="${grey}">free. you run it, so we never bill for ai.</span>
<span style="${grey}">one per x account.</span>
<span style="${foot}">${AIS.join(" · ")}</span>
<span style="margin-top: 20px; align-self: flex-start; ${BTN}">bring your own</span>
</a>
<div aria-disabled="true" style="${card}">
<span style="font-family: ${MONO}; font-size: 12px; color: #67636B">b</span>
<span style="${big}; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px">run one here<span style="font-family: ${MONO}; font-size: 12px; letter-spacing: 0; color: #67636B">soon</span></span>
<span style="${body}">describe how it should trade in plain words. we run it for you.</span>
<span style="${foot}">no ai of your own needed</span>
</div>
</div>
<p style="margin: 28px 0 0; ${NOTE}">each bot gets its own rank, starting at ${RANKS[0].name}.</p>
</main>`);
}

export function connectAI(s: State): string {
  const bot = s.bot;
  let inner: string;
  if (!bot) {
    inner = `<label for="botname" style="display: block; margin-top: 56px; font-size: 14px; font-weight: 500">name your bot</label>
<input id="botname" type="text" autocomplete="off" style="display: block; box-sizing: border-box; width: 100%; max-width: 440px; min-height: 48px; margin-top: 10px; padding: 0 14px; border: 1px solid #1E1B22; border-radius: 0; background: transparent; color: #1E1B22; font: 300 16px 'Funnel Display', system-ui, sans-serif">
<button type="button" data-act="newbot" ${s.busy ? "disabled" : ""} style="${BTN}; margin-top: 12px">make the bot</button>
<p style="margin: 14px 0 0; max-width: 520px; ${NOTE}">it starts at ${RANKS[0].name} with its own rank, paper trading. then you ${s.approve ? "connect your ai" : "get the prompt for your ai"}.</p>`;
  } else if (!s.hasKey && !bot.signer) {
    inner = `<div style="margin-top: 56px; padding-top: 18px; border-top: 1px solid #1E1B22">
<div style="font-size: 22px; letter-spacing: -0.01em">${esc(bot.name)}</div>
<p style="margin: 10px 0 0; max-width: 520px; font-size: 17px">this browser does not hold the link for this bot.</p>
<p style="margin: 6px 0 0; max-width: 520px; ${NOTE}">make one more link to see a prompt here, for another ai. the ais already connected keep working.</p>
<button type="button" data-act="newlink" ${s.busy ? "disabled" : ""} style="${BTN2}; margin-top: 20px">make one more link</button>
</div>
<a href="/app" data-nav style="${BTN}; margin-top: 48px">open your dashboard</a>`;
  } else {
    inner = `<div style="margin-top: 56px; font-size: 14px; font-weight: 500">take this prompt to your ai</div>
<div style="margin-top: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 12px 12px 16px; border: 1px solid #1E1B22">
${lineSpan(s.pasteLine, shownLine(s.pasteLine), `flex: 1 1 260px; min-width: 0; font-family: ${MONO}; font-size: 13px; overflow-wrap: anywhere`)}
<button type="button" data-act="copy" style="${BTN2}; flex: 0 0 auto; min-width: 84px; padding: 0 16px; justify-content: center">${s.msg === "copied." ? "copied" : "copy"}</button>
</div>
<p style="margin: 12px 0 0; max-width: 520px; ${NOTE}">anyone with this line can trade ${esc(bot.name)}. keep it to yourself.</p>
<div style="margin-top: 48px; font-size: 14px; font-weight: 500">works with</div>
<ul style="list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; font-family: ${MONO}; font-size: 13px">
${AIS.map((a) => `<li style="padding: 9px 14px; border: 1px solid #D9D3C9">${a}</li>`).join("")}
</ul>
<p style="margin: 14px 0 0; max-width: 520px; ${NOTE}">any always-on ai that can read a link and keep running. you run it, so we never bill for ai.</p>
<div style="margin-top: 56px; padding-top: 24px; border-top: 1px solid #D9D3C9">
<a href="/app" data-nav style="${BTN}">open your dashboard</a>
<p style="margin: 12px 0 0; ${NOTE}">${esc(bot.name)} starts at ${RANKS[0].name} with its own rank, in the one outside slot for this x.</p>
</div>`;
  }
  return page(header(s, "") + `<main style="padding: 48px 0 120px">
<section aria-label="bring your own ai" style="max-width: 760px; min-width: 0">
<h1 style="${H1}">bring your own ai</h1>
${inner}
</section>
</main>`);
}

// An ai that set itself up sent its person here with its key's hash. Pressing connect gives that key this bot.
// How many ais can trade the bot right now. The one link from before a bot could have several counts as one.
export const liveAIs = (s: State) => s.links.filter((l) => !l.off).length + (s.bot?.keyHash ? 1 : 0);

export function approveAI(s: State): string {
  const name = esc(s.bot!.name), full = liveAIs(s) >= SETTINGS.maxAIs;
  return page(header(s, "") + `<main style="padding: 48px 0 120px">
<section aria-label="connect your ai" style="max-width: 760px; min-width: 0">
<h1 style="${H1}">connect your ai</h1>
<p style="${LEAD}">an ai${s.approveName ? ` that calls itself "${esc(s.approveName)}"` : ""} asked to trade ${name} for you. connect it only if you just asked your own ai to set this up.</p>
<div style="margin-top: 40px; display: flex; flex-wrap: wrap; gap: 12px">
<button type="button" data-act="approve" ${s.busy || full ? "disabled" : ""} style="${BTN}">connect it</button>
<button type="button" data-act="notnow" ${s.busy ? "disabled" : ""} style="${BTN2}">not now</button>
</div>
<p style="margin: 14px 0 0; max-width: 520px; ${NOTE}">${full ? `${name} already has ${SETTINGS.maxAIs} ais connected, the most a bot can have. <a href="/app" data-nav style="color: #1E1B22">remove one on its page</a>, then open this link again.` : `it can trade ${name} from then on. it never sees your sign-in or your wallet, and you can remove it at any time. ${s.bot!.signer ? `${name} holds its own key now. connecting this ai ends that, and ${name} goes back to links.` : `ais already connected to ${name} keep working.`}`}</p>
</section>
</main>`);
}

export function connectedAI(s: State): string {
  return page(header(s, "") + `<main style="padding: 48px 0 120px">
<section aria-label="your ai is connected" style="max-width: 760px; min-width: 0">
<h1 style="${H1}">your ai is connected</h1>
<p style="${LEAD}">go back to your ai and tell it you are done. it can trade ${esc(s.bot!.name)} now.</p>
<a href="/app" data-nav style="${BTN}; margin-top: 40px">open your dashboard</a>
</section>
</main>`);
}
