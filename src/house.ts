// The house mark: the left half is paper (dashed), the right half is house money (solid, the gradient).
// One drawing for the nav, the favicons and app icons (scripts/brand.mjs) and the link video.

type Pt = [number, number];
export type HouseOptions = {
  look: "dark" | "light"; // dark: on the ink tile. light: on the paper ground.
  tile?: "round" | "square"; // no tile: the bare mark, cropped to the house
  small?: boolean; // bigger house, thicker lines, fewer dashes: for 16 to 48 px
  stroke?: number; // line width in the 512 grid
  build?: boolean; // adds the parts the build-in animation needs (see .hb in style.css)
  id?: string; // prefix for ids, unique per page
};

const INK = "#1E1B22";
const PAPER = "#F3F0EA";
const DASH = "#99938A";

const shapes = {
  normal: { peak: 136, eave: 240, ground: 384, half: 118, stroke: 11, dash: 13, gap: 10 },
  small: { peak: 94, eave: 231, ground: 421, half: 156, stroke: 40, dash: 46, gap: 34 },
};

const f = (n: number) => +n.toFixed(2);
const pts = (p: Pt[]) => p.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");

// The dashes along a path, a half dash at each end of each side so every corner gets one bent dash.
function dashes(path: Pt[], dash: number, gap: number): Pt[][] {
  const pieces: Pt[][] = [];
  let open: Pt[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / (dash + gap)));
    const k = len / (n * (dash + gap));
    const at = (t: number): Pt => [a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len];
    open.push(a, at((dash / 2) * k));
    pieces.push(open);
    for (let j = 0; j < n - 1; j++) {
      const s = (dash / 2 + gap + j * (dash + gap)) * k;
      pieces.push([at(s), at(s + dash * k)]);
    }
    open = [at(len - (dash / 2) * k)];
  }
  open.push(path[path.length - 1]);
  pieces.push(open);
  return pieces;
}

export function house(o: HouseOptions): string {
  const g = o.small ? shapes.small : shapes.normal;
  const sw = o.stroke ?? g.stroke;
  const id = o.id || "h";
  const [cx, l, r] = [256, 256 - g.half, 256 + g.half];
  const P: Pt = [cx, g.peak], C: Pt = [cx, g.ground];
  const left: Pt[] = [C, [l, g.ground], [l, g.eave], P];
  const right: Pt[] = [C, [r, g.ground], [r, g.eave], P];
  const dark = o.look === "dark";
  const box = o.tile ? "0 0 512 512" : `${cx - 132} ${(g.peak + g.ground) / 2 - 132} 264 264`;
  const b = o.build;
  const tile = o.tile ? `<rect width="512" height="512" ${o.tile === "round" ? 'rx="114"' : ""} fill="${dark ? INK : PAPER}"/>` : "";
  const pieces = dashes(left, o.stroke ? sw * 1.15 : g.dash, o.stroke ? sw * 0.85 : g.gap)
    .map((p, i) => `<polyline points="${pts(p)}"${b ? ` class="d" style="--i: ${i}"` : ""}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"${b ? ' class="hb"' : ""}>
<defs><linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="${cx}" y1="${g.peak}" x2="${r}" y2="${g.ground}"><stop offset="0" stop-color="#F7B79A"/><stop offset="1" stop-color="#A8CBEC"/></linearGradient>
<clipPath id="${id}-c"><polygon points="${pts(right)}"/></clipPath></defs>
${tile}<polygon points="${pts(left)}" fill="${dark ? "#36333A" : "#DCD6CB"}"${b ? ' class="p"' : ""}/>
<g clip-path="url(#${id}-c)"><rect x="${cx}" y="${g.peak}" width="${g.half}" height="${g.ground - g.peak}" fill="url(#${id}-g)"${b ? ' class="m"' : ""}/></g>
<g fill="none" stroke="${DASH}" stroke-width="${sw}" stroke-linejoin="miter">${pieces}</g>
<polyline points="${pts(right)}" fill="none" stroke="${dark ? PAPER : INK}" stroke-width="${sw}" stroke-linejoin="miter"${b ? ' pathLength="1" class="o"' : ""}/>
</svg>`;
}
