/** 분류 결과를 데이터에 반영 (회비 배분, 모임 지출 추가, 정산표 송금 연결). data 를 직접 수정한다. */
import type { AppData, Transaction } from "../domain/types";
import { allocateFee } from "../domain/fees";
import type { Classified } from "./classify";

/** 이 거래가 만든 부수효과(회비 배분·모임 지출·정산 연결) 제거 — 분류를 바꿀 때 사용 */
export function clearEffects(data: AppData, txId: string) {
  data.feeAllocations = data.feeAllocations.filter((a) => a.txId !== txId);
  for (const m of data.meetings) {
    m.expenses = m.expenses.filter((e) => e.txId !== txId);
    for (const t of m.travelSupports) if (t.txId === txId) delete t.txId;
    for (const v of m.vehicles) if (v.txId === txId) delete v.txId;
    for (const o of m.otherPayouts) if (o.txId === txId) delete o.txId;
  }
}

export function applyClassification(data: AppData, tx: Transaction, c: Classified) {
  tx.category = c.category;
  tx.memberId = c.memberId;
  tx.meetingId = c.meetingId;
  tx.expenseCategory = c.expenseCategory;
  tx.review = c.review;
  tx.reviewReason = c.reviewReason;
  tx.suggestion = c.suggestion;
  if (tx.review === "needsReview") return;

  if (tx.category === "fee" && tx.memberId && tx.direction === "in") {
    const member = data.members.find((m) => m.id === tx.memberId);
    if (member) {
      // 사용자가 직접 '회비'로 확정한 경우엔 남는 금액을 다음 달 일부 납부로 넣는다
      const r = allocateFee(data, member, tx.id, tx.amount, { allowPartial: c.review === "confirmed" });
      data.feeAllocations.push(...r.allocations);
      if (r.leftover > 0) {
        tx.review = "needsReview";
        tx.reviewReason = `회비로 배분하고 ${r.leftover.toLocaleString()}원이 남음`;
      }
    }
  }

  if (tx.category === "meetingExpense" && tx.meetingId && tx.direction === "out") {
    const m = data.meetings.find((x) => x.id === tx.meetingId);
    if (m && !m.expenses.some((e) => e.txId === tx.id)) {
      m.expenses.push({
        id: `${m.id}-${tx.id}`,
        date: tx.datetime.slice(0, 10),
        item: tx.counterparty || tx.memo || "카드 결제",
        amount: tx.amount,
        payer: "club",
        category: tx.expenseCategory ?? "etc",
        note: tx.memo ?? null,
        receiptIds: [],
        txId: tx.id,
      });
    }
  }

  if (c.settles) {
    const m = data.meetings.find((x) => x.id === c.settles!.meetingId);
    if (m) {
      const mine = <T extends { memberId: string; txId?: string }>(arr: T[]) => arr.filter((x) => x.memberId === c.settles!.memberId);
      if (c.settles.parts.includes("travel")) for (const t of mine(m.travelSupports)) t.txId = tx.id;
      if (c.settles.parts.includes("vehicle")) for (const v of mine(m.vehicles)) v.txId = tx.id;
      if (c.settles.parts.includes("other")) for (const o of mine(m.otherPayouts)) o.txId = tx.id;
    }
  }
}
