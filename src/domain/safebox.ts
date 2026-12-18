/**
 * 카카오뱅크 세이프박스 금액.
 * 거래내역 엑셀에는 세이프박스 '잔액'이 없고 '세이프박스' 이동 줄만 나온다.
 *   금액 = (총무가 확인한 금액, 없으면 0) + 그 날 이후 이동 (통장→세이프박스 +, 세이프박스→통장 −)
 * 세이프박스 이자는 거래내역에 안 나오므로, 가끔 앱 금액을 보고 '맞추기' 하면 정확해진다.
 */
import type { AppData, Transaction } from "./types";

export interface SafeboxInfo {
  amount: number;
  /** 총무가 확인한 금액 (있으면) */
  base: { amount: number; updatedAt: string; at?: string } | null;
  /** 기준 이후 자동 반영된 이동 합 (+ 넣음 / − 뺌) */
  moved: number;
  moves: number;
  lastMoveAt?: string;
}

const delta = (t: Transaction) => (t.direction === "out" ? t.amount : -t.amount);

/** 이 시각 이후 이동만 자동 반영 ("" = 전부) */
const cutoff = (data: AppData) => {
  const b = data.settings.safebox;
  return b ? b.at ?? `${b.updatedAt}T23:59:59` : "";
};

/** 세이프박스 이동 목록 (최근 순) — applied=false 면 확인한 금액에 이미 들어 있는 것으로 봄 */
export function safeboxMoves(data: AppData) {
  const after = cutoff(data);
  return data.transactions
    .filter((t) => t.category === "safebox")
    .sort((a, b) => b.datetime.localeCompare(a.datetime))
    .map((t) => ({ tx: t, delta: delta(t), applied: t.datetime > after }));
}

export function safeboxInfo(data: AppData): SafeboxInfo | null {
  const base = data.settings.safebox ?? null;
  // 확인한 시각 이전 이동은 이미 그 금액에 들어 있음 → 그 뒤 이동만 (시각을 모르면 그날 끝 기준)
  const after = cutoff(data);
  const moves = data.transactions.filter((t) => t.category === "safebox" && t.datetime > after);
  if (!base && !moves.length) return null;
  const moved = moves.reduce((s, t) => s + delta(t), 0);
  return {
    amount: (base?.amount ?? 0) + moved,
    base,
    moved,
    moves: moves.length,
    lastMoveAt: moves.map((t) => t.datetime).sort().at(-1),
  };
}
