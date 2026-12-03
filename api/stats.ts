import { profile, yearly } from "../lib/github.js";
import { card, leader, num, respond } from "../lib/svg.js";

interface Year {
  totalCommitContributions: number;
  restrictedContributionsCount: number;
  totalIssueContributions: number;
  contributionCalendar: { totalContributions: number };
}

export function GET(request: Request): Promise<Response> {
  return respond(request, async (t) => {
    const p = await profile();
    const ys = await yearly<Year>(
      p.createdAt,
      "totalCommitContributions restrictedContributionsCount totalIssueContributions contributionCalendar { totalContributions }",
    );
    const sum = (f: (y: Year) => number) => ys.reduce((a, y) => a + f(y), 0);
    const stars = p.repos.reduce((a, r) => a + r.stars, 0);
    // Private contributions are only visible as one restricted count; add them to commits.
    const commits = sum(
      (y) => y.totalCommitContributions + y.restrictedContributionsCount,
    );
    const left: [string, number][] = [
      ["Stars", stars],
      ["Commits", commits],
      ["Merged PRs", p.mergedPullRequests],
    ];
    const right: [string, number][] = [
      ["Issues", sum((y) => y.totalIssueContributions)],
      ["Contributions", sum((y) => y.contributionCalendar.totalContributions)],
      ["Repos", p.repos.length],
    ];
    const rows = [
      ...left.map(([l, v], i) => leader(20, 70 + i * 30, l, num(v), 26)),
      ...right.map(([l, v], i) => leader(250, 70 + i * 30, l, num(v), 26)),
    ];
    return card(
      { title: "github stats", width: 480, height: 150, body: rows.join("\n") },
      t,
    );
  });
}
