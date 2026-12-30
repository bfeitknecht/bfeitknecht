import { hourHistogram } from "../lib/compute.js";
import { graphql, LOGIN, profile, type Repo } from "../lib/github.js";
import { card, esc, num, respond } from "../lib/svg.js";

const TZ = "Europe/Zurich";

type Commits = Record<
  string,
  {
    defaultBranchRef: {
      target: { history?: { nodes: { authoredDate: string }[] } };
    } | null;
  } | null
>;

/**
 * Author dates of my last 100 commits on the default branch of every owned
 * repository. The batches run in parallel: one query for all repositories
 * takes longer than GitHub's image proxy waits.
 */
async function authorDates(id: string, repos: Repo[]): Promise<string[]> {
  const size = 5;
  const batches = Array.from(
    { length: Math.ceil(repos.length / size) },
    (_, i) => repos.slice(i * size, (i + 1) * size),
  );
  const pages = await Promise.all(
    batches.map((batch) => {
      const fields = batch.map(
        (r, i) =>
          `r${i}: repository(owner: $login, name: ${JSON.stringify(r.name)}) {
            defaultBranchRef { target { ... on Commit {
              history(first: 100, author: { id: $id }) { nodes { authoredDate } }
            } } }
          }`,
      );
      return graphql<Commits>(
        `query($login: String!, $id: ID!) { ${fields.join("\n")} }`,
        { login: LOGIN, id },
      );
    }),
  );
  return pages
    .flatMap((page) => Object.values(page))
    .flatMap((r) => r?.defaultBranchRef?.target.history?.nodes ?? [])
    .map((c) => c.authoredDate);
}

/** A bar with 4px rounded top corners, anchored on the baseline. */
function bar(x: number, base: number, w: number, h: number): string {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  const y = base - h;
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

export function GET(request: Request): Promise<Response> {
  return respond(request, async (t) => {
    const p = await profile();
    const bins = hourHistogram(await authorDates(p.id, p.repos), TZ);
    const max = Math.max(1, ...bins);
    const peak = bins.indexOf(max);
    const left = 20;
    const base = 118;
    const height = 66;
    const step = 440 / 24;
    const w = step - 2; // 2px surface gap between bars
    const bars = bins
      .map((n, h) => {
        const d = bar(left + h * step, base, w, (n / max) * height);
        const label = `${String(h).padStart(2, "0")}:00 ${num(n)} commits`;
        // The hit target is the full column, larger than the bar.
        return `<g><title>${esc(label)}</title><rect x="${left + h * step}" y="${base - height}" width="${step}" height="${height}" fill="transparent"/>${d ? `<path d="${d}" fill="${t.accent}"/>` : ""}</g>`;
      })
      .join("");
    const ticks = [0, 6, 12, 18, 23]
      .map(
        (h) =>
          `<text x="${left + h * step + w / 2}" y="136" text-anchor="middle" class="muted" font-size="10">${h}h</text>`,
      )
      .join("");
    const body = `<text x="460" y="32" text-anchor="end" class="small muted">peak ${peak}h, ${TZ}</text>
<line x1="${left}" x2="460" y1="${base + 0.5}" y2="${base + 0.5}" stroke="${t.border}"/>
${bars}
${ticks}`;
    return card({ title: "commits by hour", width: 480, height: 150, body }, t);
  });
}
