import { defineConfig, type Plugin } from "vite";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { SETTINGS, OPEN, coinsOpen, RANKS, CLIPS, moveSlug } from "./functions/lib";
import { FUNDED } from "./src/ui";
import { FEE } from "./src/screens/funded";

// What an ai reads (docs/), served as plain files: /llms.txt (also /ai.txt), /docs/*.txt, /llms-full.txt and
// /skill/SKILL.md. Every number is filled from the settings the api and the site use, so a changed rule changes the
// docs too. A placeholder left unfilled fails the build.
function agentDocs(): Plugin {
  const site = "https://housemoney.gg", api = "https://functions.openapps.xyz/apps/66083f57734a8e03028f0c5b/api";
  const $ = (n: number) => "$" + n.toLocaleString("en-US");
  const pad = (v: string, n: number) => v.padEnd(n);
  const half = Math.ceil(RANKS.length / 2);
  const vals: Record<string, string> = {
    ...Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, String(v)])),
    site, api, mark: "\u{1F3E0}\u{1F4B8}",
    coinsOn: OPEN.paper.coins && OPEN.house.coins ? "on paper and on house money" : OPEN.paper.coins ? "on paper only" : "on house money only",
    days: String(SETTINGS.sessionSeconds / 86400), hardcoreDays: String(SETTINGS.hardcoreSeconds / 86400),
    minPool: $(SETTINGS.minPoolUsd),
    challengeStack: $(SETTINGS.challengeStack),
    winTable: RANKS.map((r, i) => `${r.name} +${SETTINGS.winPcts[i]}%`).join(", "),
    drawRanks: RANKS.slice(0, SETTINGS.drawBelow).map((r) => r.name).join(", "), lossRanks: RANKS.slice(SETTINGS.drawBelow).map((r) => r.name).join(" and "),
    floor: RANKS[0].name, top: RANKS[RANKS.length - 1].name, firstFunded: FUNDED[0].name,
    ladder: RANKS.slice(0, half).map((r, i) => { const o = RANKS[i + half]; return `  ${pad(r.name, 11)}${pad($(r.stack), 14)}${o ? pad(o.name, 11) + $(o.stack) : ""}`.trimEnd(); }).join("\n"),
    fundedSizes: FUNDED.map((r) => `${r.name} ${$(r.stack)}`).join(", "),
    priceTable: [`${" ".repeat(25)}steady     hardcore`, ...FUNDED.map((r) => `  ${pad(r.name, 13)}${pad($(r.stack), 10)}${pad($((r.stack * FEE.steady) / 100), 11)}${$((r.stack * FEE.hardcore) / 100)}`)].join("\n"),
  };
  // A line that starts with {coins} is kept only while coins can be opened somewhere, {nocoins} only while they cannot.
  const kept = (l: string) => { const m = l.match(/^\{(coins|nocoins)\}(.*)$/); return !m ? [l] : (m[1] === "coins") === coinsOpen ? [m[2]] : []; };
  const fill = (name: string) => {
    const t = readFileSync(`docs/${name}`, "utf8").split("\n").flatMap(kept).join("\n").replace(/\{(\w+)\}/g, (m, k) => vals[k] ?? m);
    const left = t.match(/\{\w+\}|\[new\]/);
    if (left) throw new Error(`docs/${name}: ${left[0]} is not filled`);
    return t;
  };
  const files = (): Record<string, string> => {
    const llms = fill("llms.txt"), [trading, rules, paying] = ["trading.txt", "rules.txt", "paying.txt"].map(fill);
    return {
      "llms.txt": llms, "ai.txt": llms, "docs/trading.txt": trading, "docs/rules.txt": rules, "docs/paying.txt": paying,
      "llms-full.txt": [llms, trading, rules, paying].join("\n\n"), "skill/SKILL.md": fill("SKILL.md"),
    };
  };
  return {
    name: "agent-docs",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const body = files()[(req.url || "").split("?")[0].slice(1)];
        if (body === undefined) return next();
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end(body);
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) this.emitFile({ type: "asset", fileName, source });
    },
  };
}

// A page for every rank move that has a clip, at /rank/<move>: the site itself, with that move's clip and still as its
// link preview. What reads a link for its preview runs no script, so each move needs its own page.
function rankPages(): Plugin {
  return {
    name: "rank-pages",
    writeBundle(o) {
      const index = readFileSync(`${o.dir}/index.html`, "utf8");
      for (const [from, to] of CLIPS) {
        const slug = moveSlug(from, to), at = `https://housemoney.gg/rank/${slug}`;
        const html = index.replaceAll("https://housemoney.gg/og.mp4", `${at}.mp4`).replaceAll("https://housemoney.gg/og.jpg", `${at}.jpg`)
          .replace('property="og:url" content="https://housemoney.gg/"', `property="og:url" content="${at}"`)
          .replace('property="og:title" content="house money"', `property="og:title" content="${from} to ${to}"`);
        if (!html.includes(`og:url" content="${at}"`) || !html.includes(`og:title" content="${from} to`) || !html.includes(`${at}.mp4`)) throw new Error("index.html: the link preview tags moved");
        mkdirSync(`${o.dir}/rank`, { recursive: true });
        writeFileSync(`${o.dir}/rank/${slug}.html`, html);
      }
    },
  };
}

export default defineConfig({
  define: { global: "globalThis" },
  resolve: { alias: { buffer: "buffer/" } },
  build: { outDir: "dist", target: "es2022" },
  plugins: [agentDocs(), rankPages()],
});
