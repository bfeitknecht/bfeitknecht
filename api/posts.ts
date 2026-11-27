import { clip, parseAtom } from "../lib/compute.js";
import { card, esc, respond } from "../lib/svg.js";

const FEED = "https://blog.0xbf.ch/atom.xml";
const COUNT = 4;

export function GET(request: Request): Promise<Response> {
  return respond(request, async (t) => {
    const res = await fetch(FEED);
    if (!res.ok) throw new Error(`${FEED}: HTTP ${res.status}`);
    const posts = parseAtom(await res.text()).slice(0, COUNT);
    const rows = posts
      .map(
        (p, i) =>
          `<text x="20" y="${64 + i * 22}" font-size="13" xml:space="preserve"><tspan class="muted">${esc(p.published)}  </tspan>${esc(clip(p.title, 42))}</text>`,
      )
      .join("\n");
    const body = `<text x="460" y="32" text-anchor="end" class="small muted">blog.0xbf.ch</text>\n${rows}`;
    return card({ title: "latest posts", width: 480, height: 150, body }, t);
  });
}
