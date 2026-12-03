// Pure functions. They have no I/O, so the tests cover them directly.

export interface Day {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface Streak {
  length: number;
  start: string | null;
  end: string | null;
}

export interface Streaks {
  total: number;
  current: Streak;
  longest: Streak;
}

/**
 * Compute contribution streaks. `days` must hold every calendar day in
 * order, as GitHub's contribution calendar does. A day with no
 * contributions yet today does not break the current streak.
 */
export function streaks(days: Day[], today: string): Streaks {
  const past = days.filter((d) => d.date <= today);
  let total = 0;
  let longest: Streak = { length: 0, start: null, end: null };
  let run: Streak = { length: 0, start: null, end: null };
  for (const d of past) {
    total += d.count;
    if (d.count > 0) {
      run = { length: run.length + 1, start: run.start ?? d.date, end: d.date };
      if (run.length > longest.length) longest = run;
    } else {
      run = { length: 0, start: null, end: null };
    }
  }
  let i = past.length - 1;
  if (i >= 0 && past[i]?.date === today && past[i]?.count === 0) i--;
  let current: Streak = { length: 0, start: null, end: null };
  for (; i >= 0; i--) {
    const d = past[i];
    if (!d || d.count === 0) break;
    current = {
      length: current.length + 1,
      start: d.date,
      end: current.end ?? d.date,
    };
  }
  return { total, current, longest };
}

/** Count timestamps per hour of the day (0 to 23) in the given time zone. */
export function hourHistogram(
  timestamps: string[],
  timeZone: string,
): number[] {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  const bins = Array.from({ length: 24 }, () => 0);
  for (const ts of timestamps) {
    const h = Number(fmt.format(new Date(ts)));
    bins[h] = (bins[h] ?? 0) + 1;
  }
  return bins;
}

export interface Post {
  title: string;
  url: string;
  published: string; // YYYY-MM-DD
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
    .trim();
}

/**
 * Read the entries of an Atom feed, newest first. A small regex reader is
 * sufficient for a feed whose generator I control (syndicate).
 */
export function parseAtom(xml: string): Post[] {
  const posts: Post[] = [];
  for (const [, entry = ""] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const title = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1];
    const url =
      entry.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/)?.[1] ??
      entry.match(/<link[^>]*href="([^"]+)"/)?.[1];
    const date =
      entry.match(/<published>([^<]+)<\/published>/)?.[1] ??
      entry.match(/<updated>([^<]+)<\/updated>/)?.[1];
    if (title && url && date)
      posts.push({
        title: decode(title),
        url: decode(url),
        published: date.trim().slice(0, 10),
      });
  }
  return posts.sort((a, b) => b.published.localeCompare(a.published));
}

/** Shorten a string to `max` characters, with an ellipsis. */
export function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
