// Calls one tool on the openapps MCP server. Usage: node scripts/mcpcall.mjs <tool> '<json arguments>'
import { spawn } from "node:child_process";
const [tool, args = "{}"] = process.argv.slice(2);
const p = spawn("npx", ["openapps", "mcp"], { stdio: ["pipe", "pipe", "ignore"] });
const send = (m) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
let buf = "";
p.stdout.on("data", (d) => {
  buf += d;
  for (const line of buf.split("\n").slice(0, -1)) {
    const m = JSON.parse(line);
    if (m.id === 2) { console.log(m.result?.content?.[0]?.text ?? JSON.stringify(m)); process.exit(0); }
  }
  buf = buf.slice(buf.lastIndexOf("\n") + 1);
});
send({ id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "mcpcall", version: "0" } } });
send({ method: "notifications/initialized" });
send({ id: 2, method: "tools/call", params: { name: tool, arguments: JSON.parse(args) } });
