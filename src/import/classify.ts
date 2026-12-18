/**
 * 은행 거래 1건 → 분류 (회비 / 이자 / 모임 지출 / 정산 송금 / 확인 필요)
 */
import columnConfig from "../../config/kakaobank-columns.json";
import categoryConfig from "../../config/category-keywords.json";
import type { AppData, Meeting, Transaction, TxCategory } from "../domain/types";
import { matchMember } from "../domain/members";
import { isFeeMultiple, feeAt } from "../domain/fees";
import { meetingDues } from "../domain/settlement";
import { addDays, daysBetween, toYM } from "../domain/month";

const has = (text: string | undefined, words: string[]) => !!text && words.some((w) => text.toLowerCase().includes(w.toLowerCase()));

/** 가맹점명 → 지출 분류 id (편의점·카페·장보기·…) */
export function expenseCategoryOf(text: string, hint = ""): string {
  for (const src of [hint, text]) {
    if (!src) continue;
    for (const c of categoryConfig.categories) if (has(src, c.keywords)) return c.id;
  }
  return "etc";
}

/** 거래일이 모임 기간(±N일) 안에 있는 모임 */
export function meetingOn(meetings: Meeting[], date: string, windowDays = columnConfig.meetingWindowDays): Meeting | undefined {
  const d = date.slice(0, 10);
  return meetings.find((m) => !m.dateUnknown && addDays(m.start, -windowDays) <= d && d <= addDays(m.end, windowDays));
}

/** 정산 송금 후보: 진행 중이거나 최근 N일 안에 끝난 모임 (가까운 순) */
function recentMeetings(meetings: Meeting[], date: string, lookback = columnConfig.settlementLookbackDays): Meeting[] {
  const d = date.slice(0, 10);
  return meetings
    .filter((m) => !m.dateUnknown && addDays(m.start, -columnConfig.meetingWindowDays) <= d && daysBetween(m.end, d) <= lookback)
    .sort((a, b) => b.end.localeCompare(a.end));
}

/** 카카오뱅크 '거래구분'이나 '내용'이 세이프박스인 거래 */
export const isSafeboxMove = (t: Pick<Transaction, "bankType" | "counterparty">) =>
  has(t.bankType, columnConfig.safeboxKeywords) || has(t.counterparty, columnConfig.safeboxKeywords);

export type SettlePart = "personal" | "travel" | "vehicle" | "other";

export type Classified = Pick<
  Transaction,
  "category" | "memberId" | "meetingId" | "expenseCategory" | "review" | "reviewReason" | "suggestion"
> & {
  /** 회비면 배분할 개월 수 판단용 */
  feeMonths?: number;
  /** 정산 송금이 모임의 어느 항목과 맞았는지 */
  settles?: { meetingId: string; memberId: string; parts: SettlePart[] };
};

export function classify(data: AppData, t: Pick<Transaction, "datetime" | "direction" | "amount" | "bankType" | "counterparty" | "memo">): Classified {
  const text = t.counterparty ?? "";
  const rules = data.learnedRules;

  // 0) 세이프박스 이동 — 같은 모임통장 안에서 옮긴 돈 (수입·지출 아님)
  if (isSafeboxMove(t)) return { category: "safebox", review: "auto" };

  // 1) 학습된 규칙 (가맹점·입금자명 완전 일치)
  const rule = rules.find((r) => (r.field === "memo" ? t.memo : t.counterparty)?.replace(/\s+/g, "") === r.match.replace(/\s+/g, ""));
  if (rule && (rule.set.category || rule.set.meetingId)) {
    const meeting = rule.set.meetingId ?? (t.direction === "out" ? meetingOn(data.meetings, t.datetime)?.id : undefined);
    const category = rule.set.category ?? (meeting ? "meetingExpense" : "unclassified");
    // '모임 지출' 규칙이라도 모임 기간이 아니면 자동 처리하지 않음
    if (category !== "fee" && !(category === "meetingExpense" && !meeting)) {
      return {
        category,
        memberId: rule.set.memberId,
        meetingId: meeting,
        expenseCategory: rule.set.expenseCategory ?? (category === "meetingExpense" ? expenseCategoryOf(text) : undefined),
        review: "auto",
      };
    }
  }

  if (t.direction === "in") {
    if (has(t.bankType, columnConfig.interestKeywords) || has(text, columnConfig.interestKeywords)) {
      return { category: "interest", review: "auto" };
    }
    const mm = matchMember(text, data.members, rules);
    const memo = mm.memberId ? mm : matchMember(t.memo, data.members, rules);
    if (memo.memberId) {
      const month = toYM(t.datetime);
      if (isFeeMultiple(data.settings, t.amount, month)) {
        return { category: "fee", memberId: memo.memberId, review: "auto", feeMonths: t.amount / feeAt(data.settings, month) };
      }
      return {
        category: "unclassified",
        review: "needsReview",
        reviewReason: `회비(${feeAt(data.settings, month).toLocaleString()}원)로 나누어 떨어지지 않는 금액`,
        suggestion: { memberId: memo.memberId, category: "fee" },
      };
    }
    return {
      category: "unclassified",
      review: "needsReview",
      reviewReason: memo.candidates.length > 1 ? "입금자 이름이 여러 계원과 비슷함" : "입금자를 계원 목록에서 찾지 못함",
      suggestion: memo.candidates.length ? { memberId: memo.candidates[0] } : undefined,
    };
  }

  // 출금
  const isTransfer = has(t.bankType, columnConfig.transferKeywords);
  const isCard = has(t.bankType, columnConfig.cardKeywords);
  const meeting = meetingOn(data.meetings, t.datetime);
  const person = isCard ? null : matchMember(text, data.members, rules);

  if (person?.memberId && (isTransfer || !isCard)) {
    // 계원에게 보낸 돈 → 모임 정산표와 금액 비교
    for (const m of recentMeetings(data.meetings, t.datetime)) {
      const due = meetingDues(m).find((d) => d.memberId === person.memberId);
      if (!due) continue;
      const combos: [SettlePart[], number, TxCategory][] = [
        [["personal", "travel", "vehicle", "other"], due.total, "reimburse"],
        [["personal", "vehicle", "other"], due.personal + due.vehicle + due.other, "reimburse"],
        [["personal"], due.personal, "reimburse"],
        [["travel"], due.travel, "travelSupport"],
        [["vehicle"], due.vehicle, "vehicle"],
        [["travel", "vehicle"], due.travel + due.vehicle, "travelSupport"],
      ];
      const hit = combos.find(([, amt]) => amt > 0 && amt === t.amount);
      if (hit) {
        // 실제로 금액이 있는 항목만 — 교통비만 있으면 '교통비 지급'으로
        const parts = hit[0].filter((p) => due[p] > 0);
        const category: TxCategory =
          parts.length === 1 && parts[0] === "travel" ? "travelSupport" : parts.length === 1 && parts[0] === "vehicle" ? "vehicle" : hit[2];
        return {
          category,
          memberId: person.memberId,
          meetingId: m.id,
          review: "auto",
          settles: { meetingId: m.id, memberId: person.memberId, parts },
        };
      }
      return {
        category: "unclassified",
        review: "needsReview",
        reviewReason: `${m.name} 정산액(${due.total.toLocaleString()}원)과 송금액이 다름`,
        suggestion: { memberId: person.memberId, meetingId: m.id, category: "reimburse" },
      };
    }
    return {
      category: "unclassified",
      review: "needsReview",
      reviewReason: "계원에게 보낸 돈인데 관련 모임을 찾지 못함",
      suggestion: { memberId: person.memberId, category: "otherExpense" },
    };
  }

  if (meeting) {
    return { category: "meetingExpense", meetingId: meeting.id, expenseCategory: expenseCategoryOf(text, t.memo), review: "auto" };
  }
  return {
    category: "unclassified",
    review: "needsReview",
    reviewReason: "모임 기간이 아닌 날의 지출",
    suggestion: { category: "otherExpense" },
  };
}
