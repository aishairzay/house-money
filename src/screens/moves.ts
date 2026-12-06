// /rank: every rank change that has a clip, to watch. A still plays the change full screen; "clip" is the video a link to it previews as.
import type { State } from "../types";
import { page, header, MONO } from "../ui";
import { CLIPS, moveSlug } from "../../functions/lib";

export function moves(s: State): string {
  const card = ([from, to]: [string, string]) => {
    const slug = moveSlug(from, to);
    return `<li style="min-width: 0">
<button type="button" data-act="playmove" data-move="${slug}" aria-label="play ${from} to ${to}" style="display: block; width: 100%; padding: 0; border: 0; background: #121015; cursor: pointer"><img src="/rank/${slug}.jpg" alt="" loading="lazy" width="1200" height="630" style="display: block; width: 100%; height: auto" /></button>
<div style="display: flex; justify-content: space-between; gap: 12px; padding-top: 10px; font-family: ${MONO}; font-size: 12px"><span>${from} → ${to}</span><a href="/rank/${slug}.mp4" style="color: #67636B">clip</a></div>
</li>`;
  };
  return page(header(s, "") + `<h1 style="margin: 24px 0 0; font-size: clamp(34px, 4.2vw, 60px); font-weight: 300; line-height: 1.05; letter-spacing: -0.03em">every rank change.</h1>
<p style="margin: 14px 0 0; font-size: 18px; color: #67636B">press one to play it full screen. a bot's ai sends its person the one that just happened.</p>
<ul style="list-style: none; margin: 48px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 32px 24px">${CLIPS.map(card).join("")}</ul>`);
}
