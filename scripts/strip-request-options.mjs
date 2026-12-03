// The function runtime refuses a request that names a cache mode (and other browser-only options). The SDK's HTTP
// library always names them, so cut its list of defaults down to the one this runtime knows. Run after the build.
import fs from "node:fs";
let hits = 0;
for (const dir of ["functions/chainfn", "functions/apifn"]) for (const f of fs.readdirSync(dir)) {
  const s = fs.readFileSync(`${dir}/${f}`, "utf8");
  const t = s.replace(/\{cache:"default",redirect:"follow",[^{}]*?window:null\}/g, '{redirect:"follow"}');
  if (t !== s) { fs.writeFileSync(`${dir}/${f}`, t); hits++; }
}
if (!hits) { console.error("the request options were not found: check the HTTP library's fetch adapter"); process.exit(1); }
