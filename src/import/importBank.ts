/**
 * 카카오뱅크 거래(BankRow[]) → 앱 데이터에 병합
 * 중복 제거 → 시간순 분류 → 회비 배분/모임 배정 → 잔액 검증 → 요약
 */
import type { AppData, Transaction } from "../domain/types";
import { checkBalance, signed, type BalanceCheck } from "../domain/balance";
import type { BankRow } from "./kakaobank/parse";
import { classify } from "./classify";
import { applyClassification } from "./apply";

/** FNV-1a 기반 짧은 해시 (브라우저·Node 공용, 동기) */
export function shortHash(s: string): string {
  let h1 = 0x811c9dc5,
    h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

/** 중복 판단 키: 거래일시 + 금액(부호) + 거래 후 잔액. 잔액이 없으면 내용까지 포함 */
export function bankRowKey(r: BankRow): string {
  const amt = r.direction === "in" ? r.amount : -r.amount;
  return r.balanceAfter != null ? `${r.datetime}|${amt}|${r.balanceAfter}` : `${r.datetime}|${amt}|${r.content ?? ""}`;
}

export interface ImportSummary {
  fileRows: number;
  newCount: number;
  duplicateCount: number;
  fee: { count: number; amount: number; months: number };
  interest: { count: number; amount: number };
  meetingExpense: { count: number; amount: number };
  settlements: number;
  needsReview: number;
  period: { from: string; to: string } | null;
  balance: BalanceCheck;
  /** 카톡에 붙여넣기 좋은 한 줄 요약 */
  text: string;
}

export function importBankRows(
  input: AppData,
  rows: BankRow[],
  opts: { batchId?: string; now?: string; who?: string } = {},
): { data: AppData; summary: ImportSummary; added: Transaction[] } {
  const data: AppData = structuredClone(input);
  const now = opts.now ?? new Date().toISOString().slice(0, 19);
  const batchId = opts.batchId ?? `kb-${now}`;

  // 카카오뱅크 파일은 보통 최신 거래가 위 → 시간순으로 뒤집은 뒤 안정 정렬
  let ordered = [...rows];
  if (ordered.length > 1 && ordered[0].datetime > ordered[ordered.length - 1].datetime) ordered.reverse();
  ordered = ordered.map((r, i) => ({ r, i })).sort((a, b) => a.r.datetime.localeCompare(b.r.datetime) || a.i - b.i).map((x) => x.r);

  const seen = new Set(data.transactions.map((t) => t.hash));
  const fresh: { row: BankRow; hash: string }[] = [];
  const inFile = new Map<string, number>();
  let duplicateCount = 0;
  for (const row of ordered) {
    const key = bankRowKey(row);
    const n = inFile.get(key) ?? 0;
    inFile.set(key, n + 1);
    const hash = shortHash(n ? `${key}#${n}` : key); // 같은 파일 안 완전히 같은 거래는 순번으로 구분
    if (seen.has(hash)) {
      duplicateCount++;
      continue;
    }
    seen.add(hash);
    fresh.push({ row, hash });
  }

  // 기준 잔고: 없으면(또는 자동값보다 이전 거래가 들어오면) 가장 이른 카카오뱅크 거래로 계산
  const firstWithBal = fresh.find((f) => f.row.balanceAfter != null);
  const ob = data.settings.openingBalance;
  if (firstWithBal && (!ob || (ob.auto && firstWithBal.row.datetime < ob.datetime))) {
    const r = firstWithBal.row;
    data.settings.openingBalance = { datetime: r.datetime, amount: r.balanceAfter! - signed(r), auto: true };
  }

  const added: Transaction[] = [];
  const s = {
    fee: { count: 0, amount: 0, months: 0 },
    interest: { count: 0, amount: 0 },
    meetingExpense: { count: 0, amount: 0 },
    settlements: 0,
    needsReview: 0,
  };
  for (const { row, hash } of fresh) {
    const tx: Transaction = {
      id: `k-${hash}`,
      hash,
      datetime: row.datetime,
      direction: row.direction,
      amount: row.amount,
      balanceAfter: row.balanceAfter,
      bankType: row.bankType,
      counterparty: row.content,
      memo: row.memo,
      source: "kakaobank",
      category: "unclassified",
      review: "needsReview",
      importBatchId: batchId,
    };
    const before = data.feeAllocations.length;
    data.transactions.push(tx);
    applyClassification(data, tx, classify(data, tx));
    added.push(tx);

    if (tx.review === "needsReview") s.needsReview++;
    else if (tx.category === "fee") {
      s.fee.count++;
      s.fee.amount += tx.amount;
      s.fee.months += data.feeAllocations.length - before;
    } else if (tx.category === "interest") {
      s.interest.count++;
      s.interest.amount += tx.amount;
    } else if (tx.category === "meetingExpense") {
      s.meetingExpense.count++;
      s.meetingExpense.amount += tx.amount;
    } else if (["reimburse", "travelSupport", "vehicle"].includes(tx.category)) s.settlements++;
  }
  data.transactions.sort((a, b) => a.datetime.localeCompare(b.datetime));

  const balance = checkBalance(data);
  data.auditLog.push({
    at: now,
    who: opts.who ?? "총무",
    action: "카카오뱅크 가져오기",
    entity: "transactions",
    detail: `새 거래 ${added.length}건, 중복 ${duplicateCount}건, 확인 필요 ${s.needsReview}건`,
  });

  const parts = [
    `새 거래 ${added.length}건`,
    s.fee.count ? `회비 ${s.fee.count}건 자동 반영` : null,
    s.meetingExpense.count ? `지출 ${s.meetingExpense.count}건 모임 배정` : null,
    s.settlements ? `정산 송금 ${s.settlements}건 확인` : null,
    s.interest.count ? `이자 ${s.interest.count}건` : null,
    s.needsReview ? `확인 필요 ${s.needsReview}건` : null,
    duplicateCount ? `이미 있던 거래 ${duplicateCount}건 건너뜀` : null,
    balance.bankBalance == null ? null : balance.ok ? "잔액 일치 ✓" : "잔액 불일치 ✗",
  ].filter(Boolean);

  const summary: ImportSummary = {
    fileRows: rows.length,
    newCount: added.length,
    duplicateCount,
    ...s,
    period: ordered.length ? { from: ordered[0].datetime, to: ordered[ordered.length - 1].datetime } : null,
    balance,
    text: parts.join(" · "),
  };
  return { data, summary, added };
}
