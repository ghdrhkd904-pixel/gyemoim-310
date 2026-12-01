/**
 * GitHub 자동 저장 + 계원용 링크
 *
 *  총무 원본(전체 자료)   → 비공개 저장소  {dataRepo}/{dataPath}
 *  계원용 자료(암호화)    → 앱 공개 저장소 {appRepo} 의 member-data 브랜치 / members.enc.json
 *                          (main 브랜치가 아니라서 올려도 사이트 다시 배포 안 됨)
 *
 * 열쇠(토큰)·저장소 이름은 이 기기 브라우저에만 저장(prefs) — 자료 파일에는 안 들어감.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { AppData } from "../domain/types";
import { publicExport } from "../domain/publish";
import { prefs, validateData } from "../store/storage";
import { decryptText, encryptText, isShareKey, type Envelope } from "./crypto";
import { ensureBranch, getFile, getPublicText, putFile } from "./github";

export const MEMBER_BRANCH = "member-data";
export const MEMBER_PATH = "members.enc.json";
export const DEFAULT_DATA_PATH = "310계모임_data.json";

export interface CloudConfig {
  token: string;
  owner: string;
  /** 앱 저장소 (공개, GitHub Pages) */
  appRepo: string;
  /** 자료 저장소 (비공개) */
  dataRepo: string;
  dataPath: string;
}

/** 지금 열린 주소(https://{owner}.github.io/{repo}/)에서 저장소 이름 추측 */
export function guessRepo(loc: { hostname: string; pathname: string } = location): { owner: string; repo: string } | null {
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(loc.hostname);
  const repo = loc.pathname.split("/").filter(Boolean)[0];
  return m && repo && !repo.includes(".") ? { owner: m[1], repo } : null;
}

const P = "cloud:";
export function loadCloud(): CloudConfig | null {
  const raw = prefs.get(`${P}config`);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as CloudConfig;
    return c.token && c.owner && c.dataRepo ? c : null;
  } catch {
    return null;
  }
}
export function saveCloud(c: CloudConfig | null) {
  prefs.set(`${P}config`, c ? JSON.stringify(c) : null);
  if (!c) for (const k of ["sha", "dirty", "mhash"]) prefs.set(`${P}${k}`, null);
}
export const syncState = {
  get sha() {
    return prefs.get(`${P}sha`) ?? undefined;
  },
  set sha(v: string | undefined) {
    prefs.set(`${P}sha`, v ?? null);
  },
  get dirty() {
    return prefs.get(`${P}dirty`) === "1";
  },
  set dirty(v: boolean) {
    prefs.set(`${P}dirty`, v ? "1" : null);
  },
};

const dataRef = (c: CloudConfig) => ({ owner: c.owner, repo: c.dataRepo });
const memberRef = (owner: string, repo: string) => ({ owner, repo, branch: MEMBER_BRANCH });

/** 자료 비교용 (내보낸 시각 등 매번 바뀌는 값 제외) */
export function sameData(a: AppData, b: AppData) {
  const strip = (d: AppData) => JSON.stringify({ ...d, exportedAt: undefined });
  return strip(a) === strip(b);
}

/** 총무 원본 받기 */
export async function pullData(c: CloudConfig): Promise<{ data: AppData; sha: string } | null> {
  const f = await getFile(dataRef(c), c.dataPath, c.token);
  if (!f) return null;
  const d = JSON.parse(f.text);
  validateData(d);
  return { data: d, sha: f.sha };
}

/** 총무 원본 올리기 → 새 sha */
export async function pushData(c: CloudConfig, d: AppData, sha: string | undefined, who = "앱"): Promise<string> {
  const text = JSON.stringify({ ...d, exportedAt: new Date().toISOString() }, null, 1);
  return putFile(dataRef(c), c.dataPath, text, sha, `자동 저장 (${who})`, c.token);
}

/** 계원용 자료 (계좌·영수증·메모 등 뺀 것) */
export function memberView(d: AppData): AppData {
  return publicExport(d, { maskNames: d.settings.share?.maskNames });
}

/** 계원용 암호화 자료 올리기 — 계원에게 보이는 내용이 바뀌었을 때만 */
export async function publishMembers(c: CloudConfig, d: AppData, force = false): Promise<boolean> {
  const key = d.settings.share?.key;
  if (!key) return false;
  const view = memberView(d);
  const plain = JSON.stringify({ ...view, exportedAt: undefined });
  const hash = bytesToHex(sha256(new TextEncoder().encode(key + plain)));
  if (!force && prefs.get(`${P}mhash`) === hash) return false;
  const ref = memberRef(c.owner, c.appRepo);
  await ensureBranch(ref, c.token);
  const cur = await getFile(ref, MEMBER_PATH, c.token);
  const env = encryptText(JSON.stringify(view), key);
  await putFile(ref, MEMBER_PATH, JSON.stringify(env), cur?.sha, "계원용 자료 갱신 (암호화)", c.token);
  prefs.set(`${P}mhash`, hash);
  return true;
}

/** 계원용 링크 */
export function memberLink(owner: string, appRepo: string, key: string) {
  return `https://${owner}.github.io/${appRepo}/#k=${key}`;
}

/** 주소창의 #k=비밀키 읽기 */
export function readLinkKey(hash = location.hash): string | null {
  const m = /[#&?]k=([A-Za-z0-9_-]{43})/.exec(hash);
  return m && isShareKey(m[1]) ? m[1] : null;
}

/** 계원: 암호화 자료 받기 (풀기는 decodeMember) */
export async function fetchMemberText(owner: string, appRepo: string): Promise<string> {
  const text = await getPublicText(memberRef(owner, appRepo), MEMBER_PATH);
  if (!text) throw new Error("아직 총무가 자료를 올리지 않았어요.");
  return text;
}

export function decodeMember(text: string, key: string): AppData {
  const d = JSON.parse(decryptText(JSON.parse(text) as Envelope, key));
  validateData(d);
  return d;
}
