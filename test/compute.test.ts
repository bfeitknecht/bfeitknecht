import { describe, expect, test } from "bun:test";
import { clip, hourHistogram, parseAtom, streaks } from "../lib/compute.js";
import { render, splice } from "../scripts/macchina.js";

const day = (date: string, count: number) => ({ date, count });

describe("streaks", () => {
  test("current streak survives an empty today", () => {
    const s = streaks(
      [day("2026-01-01", 1), day("2026-01-02", 2), day("2026-01-03", 0)],
      "2026-01-03",
    );
    expect(s.current).toEqual({
      length: 2,
      start: "2026-01-01",
      end: "2026-01-02",
    });
    expect(s.total).toBe(3);
  });
  test("an empty yesterday breaks the current streak", () => {
    const s = streaks(
      [day("2026-01-01", 1), day("2026-01-02", 0), day("2026-01-03", 0)],
      "2026-01-03",
    );
    expect(s.current.length).toBe(0);
    expect(s.longest).toEqual({
      length: 1,
      start: "2026-01-01",
      end: "2026-01-01",
    });
  });
  test("longest streak and future days", () => {
    const days = [
      day("2026-01-01", 1),
      day("2026-01-02", 1),
      day("2026-01-03", 0),
      day("2026-01-04", 5),
      day("2026-01-05", 9),
    ];
    const s = streaks(days, "2026-01-04");
    expect(s.longest.length).toBe(2);
    expect(s.longest.start).toBe("2026-01-01");
    expect(s.current).toEqual({
      length: 1,
      start: "2026-01-04",
      end: "2026-01-04",
    });
    expect(s.total).toBe(7);
  });
});

test("hourHistogram uses the time zone", () => {
  // 23:30 UTC in winter is 00:30 in Zurich.
  const bins = hourHistogram(
    ["2026-01-10T23:30:00Z", "2026-07-10T12:00:00Z"],
    "Europe/Zurich",
  );
  expect(bins[0]).toBe(1);
  expect(bins[14]).toBe(1);
  expect(bins.reduce((a, b) => a + b, 0)).toBe(2);
});

test("parseAtom reads entries newest first and decodes entities", () => {
  const xml = `<feed>
    <entry><title>Old</title><link rel="alternate" href="https://x/old/"/><published>2026-01-01T00:00:00Z</published></entry>
    <entry><title>Yak &amp; Co.</title><link rel="alternate" type="text/html" href="https://x/yak/"/><published>2026-03-16T00:00:00Z</published></entry>
  </feed>`;
  expect(parseAtom(xml)).toEqual([
    { title: "Yak & Co.", url: "https://x/yak/", published: "2026-03-16" },
    { title: "Old", url: "https://x/old/", published: "2026-01-01" },
  ]);
});

test("clip", () => {
  expect(clip("abc", 5)).toBe("abc");
  expect(clip("abcdef", 4)).toBe("abc…");
});

describe("macchina", () => {
  const block = render(
    { repos: 3, stars: 1234, commits: 10, added: 50, deleted: 20 },
    new Date("2026-11-27T00:00:00Z"),
  );
  test("render", () => {
    expect(block.startsWith("<pre>\n")).toBe(true);
    expect(block).toContain("Uptime ............ 23 years");
    expect(block).toContain("Stars ............. 1,234");
    expect(block).toContain("30 (50++, 20--)");
    expect(block).toContain("Secure &amp; Reliable");
  });
  test("splice replaces only the marked part", () => {
    const readme =
      "a\n<!-- macchina:start -->\nold\n<!-- macchina:end -->\nb\n";
    expect(splice(readme, "new")).toBe(
      "a\n<!-- macchina:start -->\nnew\n<!-- macchina:end -->\nb\n",
    );
    expect(splice(splice(readme, "new"), "new")).toBe(splice(readme, "new"));
  });
});
