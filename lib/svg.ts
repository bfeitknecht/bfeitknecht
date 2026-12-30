// SVG card frame, themes and HTTP response helpers.

export interface Theme {
  bg: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
}

// Colors of GitHub's own light and dark themes, so the cards fit the page.
export const THEMES = {
  light: {
    bg: "#ffffff",
    border: "#d0d7de",
    text: "#1f2328",
    muted: "#59636e",
    accent: "#0969da",
  },
  dark: {
    bg: "#0d1117",
    border: "#3d444d",
    text: "#f0f6fc",
    muted: "#9198a1",
    accent: "#4493f8",
  },
} satisfies Record<string, Theme>;

export const FONT =
  "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

export function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function num(n: number): string {
  return n.toLocaleString("en-US");
}

/**
 * One "label ...... value" row, as in the README's macchina block.
 * `chars` is the full row width in monospace characters.
 */
export function leader(
  x: number,
  y: number,
  label: string,
  value: string,
  chars: number,
): string {
  const dots = ".".repeat(Math.max(2, chars - label.length - value.length - 2));
  return `<text x="${x}" y="${y}" font-size="13" xml:space="preserve"><tspan class="muted">${esc(label)} ${dots} </tspan>${esc(value)}</text>`;
}

export interface Card {
  title: string;
  width: number;
  height: number;
  body: string;
}

export function card(c: Card, t: Theme): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}" role="img" aria-label="${esc(c.title)}">
<title>${esc(c.title)}</title>
<style>text { font-family: ${FONT}; fill: ${t.text}; } .muted { fill: ${t.muted}; } .title { font-size: 15px; font-weight: 600; fill: ${t.accent}; } .small { font-size: 12px; }</style>
<rect x="0.5" y="0.5" width="${c.width - 1}" height="${c.height - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
<text x="20" y="32" class="title">${esc(c.title)}</text>
${c.body}
</svg>`;
}

export function theme(request: Request): Theme {
  return new URL(request.url).searchParams.get("theme") === "dark"
    ? THEMES.dark
    : THEMES.light;
}

/**
 * Render a card and wrap it in a response. The Vercel CDN keeps it for 6
 * hours, then serves the old card while it renders a new one (for 30 days).
 * On error the response is an uncached error card, so a GitHub API
 * failure does not stick in the cache.
 */
export async function respond(
  request: Request,
  render: (t: Theme) => Promise<string>,
): Promise<Response> {
  const t = theme(request);
  try {
    return new Response(await render(t), {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control":
          "public, max-age=3600, s-maxage=21600, stale-while-revalidate=2592000",
      },
    });
  } catch (err) {
    console.error(err);
    const body = `<text x="20" y="62" class="muted small">could not load data</text>`;
    return new Response(
      card({ title: "error", width: 300, height: 85, body }, t),
      {
        status: 500,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
