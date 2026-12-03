// GitHub API access. The login is fixed: these endpoints serve only this
// profile, so nobody can use the token for other accounts.

export const LOGIN = "bfeitknecht";

function token(): string {
  const value = process.env.GITHUB_TOKEN;
  if (!value) throw new Error("GITHUB_TOKEN is not set");
  return value;
}

function headers(): Record<string, string> {
  return {
    Authorization: `bearer ${token()}`,
    "Content-Type": "application/json",
    "User-Agent": `${LOGIN}-profile`,
  };
}

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL: HTTP ${res.status}`);
  const body = (await res.json()) as {
    data?: T;
    errors?: { message: string }[];
  };
  if (body.errors?.length)
    throw new Error(body.errors.map((e) => e.message).join("; "));
  if (!body.data) throw new Error("GitHub GraphQL: no data");
  return body.data;
}

export async function rest(path: string): Promise<Response> {
  return fetch(`https://api.github.com${path}`, { headers: headers() });
}

export interface Repo {
  name: string;
  stars: number;
  isPrivate: boolean;
}

export interface Profile {
  id: string;
  createdAt: string;
  followers: number;
  mergedPullRequests: number;
  repos: Repo[];
}

interface ProfilePage {
  user: {
    id: string;
    createdAt: string;
    followers: { totalCount: number };
    pullRequests: { totalCount: number };
    repositories: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: { name: string; stargazerCount: number; isPrivate: boolean }[];
    };
  };
}

/** Profile data and all owned repositories that are not forks. */
export async function profile(): Promise<Profile> {
  const query = `query($login: String!, $after: String) {
    user(login: $login) {
      id
      createdAt
      followers { totalCount }
      pullRequests(states: MERGED) { totalCount }
      repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false) {
        pageInfo { hasNextPage endCursor }
        nodes { name stargazerCount isPrivate }
      }
    }
  }`;
  const repos: Repo[] = [];
  let after: string | null = null;
  let page: ProfilePage;
  do {
    page = await graphql<ProfilePage>(query, { login: LOGIN, after });
    const conn = page.user.repositories;
    for (const n of conn.nodes)
      repos.push({
        name: n.name,
        stars: n.stargazerCount,
        isPrivate: n.isPrivate,
      });
    after = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
  } while (after);
  return {
    id: page.user.id,
    createdAt: page.user.createdAt,
    followers: page.user.followers.totalCount,
    mergedPullRequests: page.user.pullRequests.totalCount,
    repos,
  };
}

/** Years from the account creation to now, oldest first. */
export function years(createdAt: string, now: Date = new Date()): number[] {
  const out: number[] = [];
  for (
    let y = new Date(createdAt).getUTCFullYear();
    y <= now.getUTCFullYear();
    y++
  )
    out.push(y);
  return out;
}

/**
 * Query one contributionsCollection per year. GitHub limits a collection
 * to one year, so all-time numbers need one alias per year.
 */
export async function yearly<T>(
  createdAt: string,
  fields: string,
): Promise<T[]> {
  const ys = years(createdAt);
  const parts = ys.map(
    (y) =>
      `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { ${fields} }`,
  );
  const query = `query($login: String!) { user(login: $login) { ${parts.join("\n")} } }`;
  const data = await graphql<{ user: Record<string, T | undefined> }>(query, {
    login: LOGIN,
  });
  return ys.map((y) => {
    const c = data.user[`y${y}`];
    if (!c) throw new Error(`GitHub GraphQL: no contributions for ${y}`);
    return c;
  });
}
