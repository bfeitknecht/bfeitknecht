// Render the macchina-style block and write it into README.md between the
// markers. A scheduled GitHub Action runs this script. Usage:
//   GITHUB_TOKEN=... bun run scripts/macchina.ts [--dry-run]

import { readFile, writeFile } from "node:fs/promises";
import { LOGIN, profile, rest, yearly } from "../lib/github.js";

const README = new URL("../README.md", import.meta.url);
const START = "<!-- macchina:start -->";
const END = "<!-- macchina:end -->";
const BORN = 2003;
const WIDTH = 20; // label column, in characters
// Repositories left out of the line count: vendored or generated code inflates them.
const LOC_EXCLUDE = new Set<string>(["macho"]);

type Part = string | { text: string; href: string };

function html(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function row(label: string, parts: Part[]): string {
  const dots = ".".repeat(Math.max(2, WIDTH - label.length - 2));
  const value = parts.map((p) => (typeof p === "string" ? html(p) : `<a href="${html(p.href)}">${html(p.text)}</a>`));
  return `${html(label)} ${dots} ${value.join("")}`;
}

function rule(title: string): string {
  return `<b>${html(title)}</b>\n${"-".repeat(56)}`;
}

const n = (x: number) => x.toLocaleString("en-US");

export interface Live {
  repos: number;
  stars: number;
  commits: number;
  added: number;
  deleted: number;
}

export function render(live: Live, now: Date): string {
  const lines = [
    rule(`${LOGIN}@github`),
    row("OS", ["NixOS, nix-darwin"]),
    row("Uptime", [`${now.getUTCFullYear() - BORN} years`]),
    row("Host", [{ text: "ETH Zürich", href: "https://ethz.ch" }]),
    row("Kernel", ["BSc CS, then MSc Secure & Reliable Systems"]),
    row("Shell", ["nushell"]),
    row("Editor", ["Neovim (", { text: "omnvf", href: "https://github.com/bfeitknecht/omnvf" }, ")"]),
    row("Infra", [{ text: "Talos Linux, Kubernetes, Flux", href: "https://github.com/bfeitknecht/infra" }]),
    row("Languages.Code", ["Haskell, Rust, OCaml, Lean, Typst, Nix"]),
    row("Languages.Real", ["Swiss German, German, English, French"]),
    row("Contact", [
      { text: "io@0xbf.ch", href: "mailto:io@0xbf.ch" },
      ", ",
      { text: "0xbf.ch", href: "https://0xbf.ch" },
      ", ",
      { text: "blog", href: "https://blog.0xbf.ch" },
    ]),
    row("Webring", [
      { text: "<-", href: "https://bruceroettgers.eu" },
      " ",
      { text: "polyring", href: "https://polyring.ch" },
      " ",
      { text: "->", href: "https://xyquadrat.ch" },
    ]),
    "",
    rule("GitHub Stats"),
    row("Repos", [n(live.repos)]),
    row("Stars", [n(live.stars)]),
    row("Commits", [n(live.commits)]),
    row("Lines of Code", [`${n(live.added - live.deleted)} (${n(live.added)}++, ${n(live.deleted)}--)`]),
  ];
  return `<pre>\n${lines.join("\n")}\n</pre>`;
}

interface Contributor {
  author: { login: string } | null;
  weeks: { a: number; d: number }[];
}

/** Lines I added and deleted in one repository. GitHub answers 202 while it computes the numbers. */
async function lines(repo: string): Promise<{ added: number; deleted: number }> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await rest(`/repos/${LOGIN}/${repo}/stats/contributors`);
    if (res.status === 202) {
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    if (res.status === 204) return { added: 0, deleted: 0 }; // empty repository
    if (!res.ok) throw new Error(`${repo}: stats/contributors HTTP ${res.status}`);
    const me = ((await res.json()) as Contributor[]).find((c) => c.author?.login === LOGIN);
    return {
      added: me?.weeks.reduce((s, w) => s + w.a, 0) ?? 0,
      deleted: me?.weeks.reduce((s, w) => s + w.d, 0) ?? 0,
    };
  }
  throw new Error(`${repo}: stats/contributors not ready`);
}

async function live(): Promise<Live> {
  const p = await profile();
  const ys = await yearly<{ totalCommitContributions: number; restrictedContributionsCount: number }>(
    p.createdAt,
    "totalCommitContributions restrictedContributionsCount",
  );
  let added = 0;
  let deleted = 0;
  for (const r of p.repos) {
    if (LOC_EXCLUDE.has(r.name)) continue;
    const l = await lines(r.name);
    added += l.added;
    deleted += l.deleted;
  }
  return {
    repos: p.repos.length,
    stars: p.repos.reduce((s, r) => s + r.stars, 0),
    commits: ys.reduce((s, y) => s + y.totalCommitContributions + y.restrictedContributionsCount, 0),
    added,
    deleted,
  };
}

export function splice(readme: string, block: string): string {
  const i = readme.indexOf(START);
  const j = readme.indexOf(END);
  if (i < 0 || j < i) throw new Error(`README.md needs ${START} and ${END}`);
  return `${readme.slice(0, i + START.length)}\n${block}\n${readme.slice(j)}`;
}

if (import.meta.main) {
  const block = render(await live(), new Date());
  if (process.argv.includes("--dry-run")) {
    console.log(block);
  } else {
    await writeFile(README, splice(await readFile(README, "utf8"), block));
  }
}
