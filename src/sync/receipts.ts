/**
 * 영수증 사진 — 자료 파일(JSON) 안에 사진을 넣으면 금방 무거워지고(브라우저 저장 공간 5MB),
 * 자동 저장마다 사진 전체를 다시 올리게 된다.
 * → GitHub 에 연결돼 있으면 사진을 비공개 자료 저장소의 receipts/ 폴더에 따로 올리고,
 *   자료 파일에는 경로만 남긴다. 이 기기에서 본 사진은 IndexedDB 에 보관해 다시 받지 않는다.
 */
import type { AppData } from "../domain/types";
import type { CloudConfig } from "./cloud";
import { GitHubError, getBlob, putBase64 } from "./github";

export const RECEIPT_DIR = "receipts";
const ext = (mime: string) => (mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg");
export const receiptPath = (id: string, mime: string) => `${RECEIPT_DIR}/${id}.${ext(mime)}`;

// ───────── 이 기기 보관 (IndexedDB) — 없거나 실패해도 동작 ─────────
const DB = "gyemoim310";
const STORE = "receipts";
let dbp: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  dbp ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await db();
  if (!d) return undefined;
  return new Promise((resolve) => {
    try {
      const req = fn(d.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}
export const cacheReceipt = (id: string, dataUrl: string) => idb("readwrite", (s) => s.put(dataUrl, id));
const cached = (id: string) => idb<string>("readonly", (s) => s.get(id) as IDBRequest<string>);

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/** 사진 한 장 (자료 안 → 이 기기 보관 → GitHub 순서로 찾음). 못 찾으면 null */
export async function loadReceipt(data: AppData, id: string, cloud: CloudConfig | null): Promise<string | null> {
  const r = data.receipts.find((x) => x.id === id);
  if (!r) return null;
  if (r.dataUrl) return r.dataUrl;
  const hit = await cached(id);
  if (hit) return hit;
  if (!r.path || !cloud) return null;
  const blob = await getBlob({ owner: cloud.owner, repo: cloud.dataRepo }, r.path, cloud.token);
  if (!blob) return null;
  const url = await blobToDataUrl(blob.type ? blob : new Blob([blob], { type: r.mime }));
  const fixed = url.startsWith("data:application/octet-stream") ? url.replace("application/octet-stream", r.mime) : url;
  void cacheReceipt(id, fixed);
  return fixed;
}

/**
 * 자료 안에 든 사진을 GitHub 로 옮김. 올린 사진의 id → path 를 돌려줌 (없으면 빈 Map).
 * 같은 id 는 같은 사진이므로 '이미 있음'(지난번 올리다 자료 저장만 실패한 경우)은 성공으로 본다.
 */
export async function uploadReceipts(c: CloudConfig, d: AppData): Promise<Map<string, string>> {
  const done = new Map<string, string>();
  for (const r of d.receipts) {
    if (!r.dataUrl) continue;
    const path = r.path ?? receiptPath(r.id, r.mime);
    try {
      await putBase64({ owner: c.owner, repo: c.dataRepo }, path, r.dataUrl.slice(r.dataUrl.indexOf(",") + 1), `영수증 사진 ${r.id}`, c.token);
    } catch (e) {
      if (!(e instanceof GitHubError && e.kind === "conflict")) throw e;
    }
    void cacheReceipt(r.id, r.dataUrl);
    done.set(r.id, path);
  }
  return done;
}

/** 올린 사진은 자료 파일에서 빼고 경로만 남김 */
export function withUploaded(d: AppData, done: Map<string, string>): AppData {
  if (!done.size) return d;
  return { ...d, receipts: d.receipts.map((r) => (done.has(r.id) ? { id: r.id, mime: r.mime, path: done.get(r.id) } : r)) };
}
