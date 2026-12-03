import { type Day, type Streak, streaks } from "../lib/compute.js";
import { profile, yearly } from "../lib/github.js";
import { card, esc, num, respond } from "../lib/svg.js";

interface Year {
  contributionCalendar: {
    weeks: {
      contributionDays: { date: string; contributionCount: number }[];
    }[];
  };
}

const TZ = "Europe/Zurich";

function fmt(d: string, year: boolean): string {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });
}

/** "3 Mar 2026", "3 Mar - 9 Mar 2026" or "28 Dec 2025 - 2 Jan 2026". */
function range(s: Streak): string {
  if (!s.start || !s.end) return "-";
  if (s.start === s.end) return fmt(s.end, true);
  return `${fmt(s.start, s.start.slice(0, 4) !== s.end.slice(0, 4))} - ${fmt(s.end, true)}`;
}

function column(x: number, label: string, value: string, sub: string): string {
  return `<text x="${x}" y="80" font-size="26" font-weight="600">${esc(value)}</text>
<text x="${x}" y="104" class="small">${esc(label)}</text>
<text x="${x}" y="124" class="small muted" font-size="10">${esc(sub)}</text>`;
}

export function GET(request: Request): Promise<Response> {
  return respond(request, async (t) => {
    const p = await profile();
    const ys = await yearly<Year>(
      p.createdAt,
      "contributionCalendar { weeks { contributionDays { date contributionCount } } }",
    );
    const days: Day[] = ys
      .flatMap((y) =>
        y.contributionCalendar.weeks.flatMap((w) => w.contributionDays),
      )
      .map((d) => ({ date: d.date, count: d.contributionCount }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
    const s = streaks(days, today);
    const body = [
      column(
        20,
        "contributions",
        num(s.total),
        `since ${fmt(p.createdAt.slice(0, 10), true)}`,
      ),
      column(
        170,
        "current streak",
        `${num(s.current.length)} d`,
        range(s.current),
      ),
      column(
        320,
        "longest streak",
        `${num(s.longest.length)} d`,
        range(s.longest),
      ),
    ].join("\n");
    return card(
      { title: "contribution streak", width: 480, height: 150, body },
      t,
    );
  });
}
