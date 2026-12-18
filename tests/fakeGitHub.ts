import { vi } from "vitest";

/** 메모리 안의 가짜 GitHub (Contents API / refs / repos 만) */
export function fakeGitHub() {
  const files = new Map<string, { text: string; sha: string }>(); // key: owner/repo@branch:path
  const branches = new Set(["o/app@main", "o/data@main"]);
  let n = 0;
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  const fromB64 = (s: string) => Buffer.from(s, "base64").toString("utf8");

  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
    calls.push(`${method} ${url.pathname}`);
    let m = /^\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/.exec(url.pathname);
    if (m) {
      const [, owner, repo, rawPath] = m;
      const path = decodeURIComponent(rawPath);
      if (repo === "data" && !auth) return json(404, { message: "Not Found" }); // 비공개
      if (method === "GET") {
        const f = files.get(`${owner}/${repo}@${url.searchParams.get("ref") ?? "main"}:${path}`);
        return f ? json(200, { sha: f.sha, encoding: "base64", content: b64(f.text) }) : json(404, { message: "Not Found" });
      }
      const body = JSON.parse(String(init!.body)) as { content: string; sha?: string; branch?: string };
      if (!auth) return json(401, { message: "Requires authentication" });
      const branch = body.branch ?? "main";
      if (!branches.has(`${owner}/${repo}@${branch}`)) return json(404, { message: "Branch not found" });
      const key = `${owner}/${repo}@${branch}:${path}`;
      const cur = files.get(key);
      if (cur && cur.sha !== body.sha) return json(409, { message: "sha does not match" });
      const sha = `s${++n}`;
      files.set(key, { text: fromB64(body.content), sha });
      return json(200, { content: { sha } });
    }
    m = /^\/repos\/([^/]+)\/([^/]+)\/git\/ref\/heads\/(.+)$/.exec(url.pathname);
    if (m) return branches.has(`${m[1]}/${m[2]}@${decodeURIComponent(m[3])}`) ? json(200, { object: { sha: "c1" } }) : json(404, {});
    m = /^\/repos\/([^/]+)\/([^/]+)\/git\/refs$/.exec(url.pathname);
    if (m) {
      branches.add(`${m[1]}/${m[2]}@${JSON.parse(String(init!.body)).ref.replace("refs/heads/", "")}`);
      return json(201, {});
    }
    m = /^\/repos\/([^/]+)\/([^/]+)$/.exec(url.pathname);
    if (m) return json(200, { private: m[2] === "data", default_branch: "main", permissions: { push: !!auth } });
    return json(404, {});
  });
  return { fetchMock, files, branches, calls };
}

