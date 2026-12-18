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
  base: { amount: number; updatedAt: string } | null;
  /** 기준 이후 자동 반영된 이동 합 (+ 넣음 / − 뺌) */
  moved: number;
  moves: number;
  lastMoveAt?: string;
}

const delta = (t: Transaction) => (t.direction === "out" ? t.amount : -t.amount);

export function safeboxInfo(data: AppData): SafeboxInfo | null {
  const base = data.settings.safebox ?? null;
  // 확인한 날의 이동은 이미 그 금액에 들어 있다고 봄 → 다음 날부터
  const after = base ? `${base.updatedAt}T99` : "";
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
