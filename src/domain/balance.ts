import type { AppData, Transaction } from "./types";

export const signed = (t: Pick<Transaction, "direction" | "amount">) => (t.direction === "in" ? t.amount : -t.amount);

/** 시간순 정렬 (같은 시각이면 원래 순서 유지) */
export const byTime = (a: Transaction, b: Transaction) => a.datetime.localeCompare(b.datetime);

/**
 * 앱 계산 잔고 = 기준 잔고 + 기준 시점 이후 통장 거래(카카오뱅크·수동) 합.
 * 엑셀에서 옮긴 과거 회비(source=excel)는 기준 잔고에 이미 반영된 것으로 보고 제외.
 */
export function appBalance(data: AppData): number | null {
  const ob = data.settings.openingBalance;
  if (!ob) return null;
  return data.transactions
    .filter((t) => t.source !== "excel" && t.datetime >= ob.datetime)
    .reduce((s, t) => s + signed(t), ob.amount);
}

export interface BalanceCheck {
  ok: boolean;
  bankBalance: number | null;
  appBalance: number | null;
  /** 은행 '거래 후 잔액' 흐름이 처음 어긋나는 거래 */
  firstBreak?: { txId: string; datetime: string; expected: number; actual: number };
}

/** 카카오뱅크 거래끼리 '이전 잔액 ± 금액 = 거래 후 잔액' 이 이어지는지 + 앱 잔고와 은행 잔고 비교 */
export function checkBalance(data: AppData): BalanceCheck {
  const bank = data.transactions.filter((t) => t.source === "kakaobank" && t.balanceAfter != null).sort(byTime);
  let firstBreak: BalanceCheck["firstBreak"];
  for (let i = 1; i < bank.length; i++) {
    const expected = bank[i - 1].balanceAfter! + signed(bank[i]);
    if (expected !== bank[i].balanceAfter) {
      firstBreak = { txId: bank[i].id, datetime: bank[i].datetime, expected, actual: bank[i].balanceAfter! };
      break;
    }
  }
  const bankBalance = bank.length ? bank[bank.length - 1].balanceAfter! : null;
  const app = appBalance(data);
  return {
    ok: !firstBreak && bankBalance != null && app === bankBalance,
    bankBalance,
    appBalance: app,
    firstBreak,
  };
}
