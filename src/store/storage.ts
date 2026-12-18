/**
 * 저장소 레이어 — 지금은 브라우저 localStorage.
 * 나중에 Google Sheets / Supabase 로 바꿀 때 이 인터페이스만 구현하면 된다.
 */
import { isSafeboxMove } from "../import/classify";
import type { AppData } from "../domain/types";

export interface DataStorage {
  readonly kind: string;
  load(): Promise<AppData | null>;
  save(data: AppData): Promise<void>;
  clear(): Promise<void>;
}

const KEY = "gyemoim310:data";

export class LocalStorageAdapter implements DataStorage {
  readonly kind = "이 기기 브라우저";
  async load() {
    try {
      const s = localStorage.getItem(KEY);
      return s ? (JSON.parse(s) as AppData) : null;
    } catch {
      return null;
    }
  }
  async save(data: AppData) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      // 용량 초과(영수증 사진 등) — 상위에서 안내
      throw new Error("브라우저 저장 공간이 부족합니다. 설정 → 백업 파일로 저장해 주세요.", { cause: e });
    }
  }
  async clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* 무시 */
    }
  }
}

/** 작은 설정값 (편집 모드, 비밀번호 기억 등) — 실패해도 앱은 동작 */
export const prefs = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(`gyemoim310:${k}`);
    } catch {
      return null;
    }
  },
  set(k: string, v: string | null) {
    try {
      if (v == null) localStorage.removeItem(`gyemoim310:${k}`);
      else localStorage.setItem(`gyemoim310:${k}`, v);
    } catch {
      /* 무시 */
    }
  },
};

/** 데이터 파일 검사 (불러오기 전에) */
export function validateData(x: unknown): asserts x is AppData {
  const d = x as AppData;
  if (!d || typeof d !== "object" || d.schemaVersion !== 1 || !Array.isArray(d.members) || !Array.isArray(d.transactions)) {
    throw new Error("계모임 데이터 파일이 아닙니다 (310계모임_data.json 을 선택해 주세요)");
  }
  d.learnedRules ??= [];
  d.receipts ??= [];
  d.auditLog ??= [];
  d.feeAllocations ??= [];
  d.meetings ??= [];
  // 세이프박스 이동인데 예전에 '확인 필요'·'기타 지출'로 들어간 거래 → 세이프박스 이동으로 (모임에 연결된 건 그대로)
  for (const t of d.transactions)
    if (t.source === "kakaobank" && t.category !== "safebox" && isSafeboxMove(t) && !t.meetingId && ["unclassified", "otherExpense", "otherIncome"].includes(t.category)) {
      t.category = "safebox";
      t.review = "auto";
      delete t.reviewReason;
      delete t.suggestion;
      delete t.memberId;
    }
  for (const m of d.meetings) {
    m.otherPayouts ??= [];
    m.vehicles ??= [];
    m.travelSupports ??= [];
  }
}

export function downloadFile(name: string, content: BlobPart, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
