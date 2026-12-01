/**
 * '확인 필요함' 인박스 처리
 * - 사용자가 계원/모임/분류를 지정 → 반영(회비 배분·모임 지출 추가)
 * - learn=true 면 같은 이름/가맹점을 규칙으로 저장하고, 대기 중인 같은 거래도 바로 처리
 */
import type { AppData, LearnedRule, Transaction, TxCategory } from "../domain/types";
import { feeAt } from "../domain/fees";
import { toYM } from "../domain/month";
import { applyClassification, clearEffects } from "./apply";
import { classify, expenseCategoryOf, type Classified } from "./classify";

export interface Resolution {
  category: TxCategory;
  memberId?: string;
  meetingId?: string;
  expenseCategory?: string;
  /** 다음부터 자동 처리 (규칙 학습) — 기본 true */
  learn?: boolean;
}

export function pendingReviews(data: AppData): Transaction[] {
  return data.transactions.filter((t) => t.review === "needsReview").sort((a, b) => b.datetime.localeCompare(a.datetime));
}

export function resolveReview(input: AppData, txId: string, res: Resolution, opts: { now?: string; who?: string } = {}) {
  const data: AppData = structuredClone(input);
  const now = opts.now ?? new Date().toISOString().slice(0, 19);
  const tx = data.transactions.find((t) => t.id === txId);
  if (!tx) throw new Error(`거래 ${txId} 없음`);

  clearEffects(data, tx.id);
  const c: Classified = {
    category: res.category,
    memberId: res.memberId,
    meetingId: res.meetingId,
    expenseCategory:
      res.category === "meetingExpense" ? res.expenseCategory ?? expenseCategoryOf(tx.counterparty ?? "", tx.memo) : res.expenseCategory,
    review: "confirmed",
  };
  if (res.category === "fee" && res.memberId) c.feeMonths = Math.floor(tx.amount / feeAt(data.settings, toYM(tx.datetime)));
  applyClassification(data, tx, c);
  if (tx.review !== "needsReview") tx.review = "confirmed";

  let autoResolved = 0;
  if (res.learn !== false && tx.counterparty) {
    const rule: LearnedRule = {
      match: tx.counterparty,
      field: "counterparty",
      // 회비 입금자 규칙은 '누구인지'만 기억 (금액 판단은 매번), 지출 규칙은 분류만 기억 (모임은 날짜로 판단)
      set:
        res.category === "fee"
          ? { memberId: res.memberId }
          : { category: res.category, expenseCategory: c.expenseCategory, memberId: res.memberId },
      createdAt: now,
    };
    data.learnedRules = data.learnedRules.filter((r) => !(r.field === rule.field && r.match === rule.match));
    data.learnedRules.push(rule);

    // 같은 이름/가맹점으로 대기 중인 다른 거래도 다시 분류
    for (const other of data.transactions) {
      if (other.id === tx.id || other.review !== "needsReview" || other.counterparty !== tx.counterparty) continue;
      applyClassification(data, other, classify(data, other));
      if (other.review !== "needsReview") autoResolved++;
    }
  }

  data.auditLog.push({
    at: now,
    who: opts.who ?? "총무",
    action: "확인 필요 처리",
    entity: `transaction:${tx.id}`,
    detail: `${tx.counterparty ?? ""} ${tx.amount.toLocaleString()}원 → ${res.category}${res.memberId ? ` (${res.memberId})` : ""}${autoResolved ? `, 같은 거래 ${autoResolved}건 자동 처리` : ""}`,
  });
  return { data, autoResolved };
}
