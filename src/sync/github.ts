/**
 * GitHub 저장소 파일 읽기·쓰기 (REST Contents API, 브라우저에서 바로 호출 — CORS 허용됨)
 */
import { b64ToUtf8, utf8ToB64 } from "./crypto";

const API = "https://api.github.com";

export interface RepoRef {
  owner: string;
  repo: string;
  /** 없으면 저장소 기본 브랜치 */
  branch?: string;
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
  get kind(): "auth" | "conflict" | "notFound" | "rate" | "other" {
    if (this.status === 401) return "auth";
    if (this.status === 409 || this.status === 422) return "conflict";
    if (this.status === 404) return "notFound";
    if (this.status === 403 || this.status === 429) return "rate";
    return "other";
  }
}

/** 인터넷 연결 문제(fetch 자체 실패)인지 */
export const isNetworkError = (e: unknown) => e instanceof TypeError;

const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

function headers(token?: string, accept = "application/vnd.github+json"): HeadersInit {
  const h: Record<string, string> = { Accept: accept };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function fail(r: Response): Promise<never> {
  let msg = `GitHub 오류 (${r.status})`;
  try {
    const j = await r.json();
    if (j?.message) msg = `${msg}: ${j.message}`;
  } catch {
    /* 무시 */
  }
  throw new GitHubError(msg, r.status);
}

export interface RemoteFile {
  text: string;
  sha: string;
}

/** 파일 읽기. 없으면 null */
export async function getFile(r: RepoRef, path: string, token?: string): Promise<RemoteFile | null> {
  const url = `${API}/repos/${r.owner}/${r.repo}/contents/${encPath(path)}${r.branch ? `?ref=${encodeURIComponent(r.branch)}` : ""}`;
  const res = await fetch(url, { headers: headers(token), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const j = (await res.json()) as { sha: string; content?: string; encoding?: string };
  if (j.encoding === "base64" && j.content) return { text: b64ToUtf8(j.content), sha: j.sha };
  // 1MB 넘는 파일은 content 가 비어 옴 → 원본으로 다시 받기
  const raw = await fetch(url, { headers: headers(token, "application/vnd.github.raw"), cache: "no-store" });
  if (!raw.ok) return fail(raw);
  return { text: await raw.text(), sha: j.sha };
}

/** 파일 쓰기(커밋). sha = 내가 마지막으로 본 버전 (다른 기기가 먼저 고쳤으면 409/422 충돌) */
export async function putFile(r: RepoRef, path: string, text: string, sha: string | undefined, message: string, token: string): Promise<string> {
  const res = await fetch(`${API}/repos/${r.owner}/${r.repo}/contents/${encPath(path)}`, {
    method: "PUT",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: utf8ToB64(text), ...(sha ? { sha } : {}), ...(r.branch ? { branch: r.branch } : {}) }),
  });
  if (!res.ok) return fail(res);
  const j = (await res.json()) as { content: { sha: string } };
  return j.content.sha;
}

/** 사진 같은 바이너리 파일 쓰기 (base64 그대로). 이미 있으면 GitHubError(conflict) */
export async function putBase64(r: RepoRef, path: string, base64: string, message: string, token: string): Promise<void> {
  const res = await fetch(`${API}/repos/${r.owner}/${r.repo}/contents/${encPath(path)}`, {
    method: "PUT",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: base64, ...(r.branch ? { branch: r.branch } : {}) }),
  });
  if (!res.ok) return fail(res);
}

/** 바이너리 파일 받기 (비공개 저장소는 token 필요) */
export async function getBlob(r: RepoRef, path: string, token?: string): Promise<Blob | null> {
  const url = `${API}/repos/${r.owner}/${r.repo}/contents/${encPath(path)}${r.branch ? `?ref=${encodeURIComponent(r.branch)}` : ""}`;
  const res = await fetch(url, { headers: headers(token, "application/vnd.github.raw"), cache: "force-cache" });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  return res.blob();
}

/** 저장소 접근 확인 → 쓰기 권한 여부 */
export async function checkRepo(r: RepoRef, token: string): Promise<{ private: boolean; canWrite: boolean; defaultBranch: string }> {
  const res = await fetch(`${API}/repos/${r.owner}/${r.repo}`, { headers: headers(token), cache: "no-store" });
  if (!res.ok) return fail(res);
  const j = (await res.json()) as { private: boolean; default_branch: string; permissions?: { push?: boolean } };
  return { private: j.private, canWrite: !!j.permissions?.push, defaultBranch: j.default_branch };
}

/** 브랜치가 없으면 기본 브랜치에서 만든다 */
export async function ensureBranch(r: RepoRef & { branch: string }, token: string): Promise<void> {
  const base = `${API}/repos/${r.owner}/${r.repo}`;
  const res = await fetch(`${base}/git/ref/heads/${encodeURIComponent(r.branch)}`, { headers: headers(token), cache: "no-store" });
  if (res.ok) return;
  if (res.status !== 404) return fail(res);
  const info = await checkRepo(r, token);
  const head = await fetch(`${base}/git/ref/heads/${encodeURIComponent(info.defaultBranch)}`, { headers: headers(token), cache: "no-store" });
  if (!head.ok) return fail(head);
  const sha = ((await head.json()) as { object: { sha: string } }).object.sha;
  const made = await fetch(`${base}/git/refs`, {
    method: "POST",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ ref: `refs/heads/${r.branch}`, sha }),
  });
  if (!made.ok && made.status !== 422) return fail(made); // 422 = 그새 이미 만들어짐
}

/** 공개 저장소 파일을 로그인 없이 읽기 — API(즉시 최신) 실패 시 raw 주소(최대 몇 분 늦음)로 */
export async function getPublicText(r: RepoRef & { branch: string }, path: string): Promise<string | null> {
  try {
    const f = await getFile(r, path);
    if (f) return f.text;
    return null;
  } catch (e) {
    if (e instanceof GitHubError && e.kind === "notFound") return null;
    // 시간당 조회 한도(같은 인터넷 주소당 60번) 초과 등
    const res = await fetch(`https://raw.githubusercontent.com/${r.owner}/${r.repo}/${encodeURIComponent(r.branch)}/${encPath(path)}?t=${Date.now()}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new GitHubError(`자료를 받지 못했어요 (${res.status})`, res.status);
    return res.text();
  }
}
