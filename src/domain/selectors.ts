/** 화면용 계산 (저장하지 않고 매번 도출) */
import { safeboxInfo } from "./safebox";
import type { AppData, Member, YM } from "./types";
import { appBalance, checkBalance } from "./balance";
import { feeAt, memberFeeStatus, paidByMonth } from "./fees";
import { statusAt } from "./members";
import { meetingTotals } from "./settlement";
import { nowYM } from "./month";

export function balanceInfo(data: AppData) {
  const check = checkBalance(data);
  const balance = appBalance(data);
  const safebox = safeboxInfo(data);
  return {
    balance,
    bankBalance: check.bankBalance,
    ok: check.ok,
    check,
    hasBank: check.bankBalance != null,
    safebox,
    /** 통장 + 세이프박스 (세이프박스를 안 적었으면 null) */
    total: safebox && balance != null ? balance + safebox.amount : null,
  };
}

export type MonthCell = "paid" | "partial" | "unpaid" | "inactive" | "future";

/** 계원 × 월 납부 상태 */
export function monthCell(data: AppData, member: Member, month: YM, today: YM = nowYM(), paid = paidByMonth(data.feeAllocations, member.id)): MonthCell {
  const amt = paid.get(month) ?? 0;
  const fee = feeAt(data.settings, month);
  if (amt >= fee && fee > 0) return "paid";
  if (statusAt(member, month) !== "active") return "inactive";
  if (amt > 0) return "partial";
  return month > today ? "future" : "unpaid";
}

/** 이번 달 납부 현황 (활동 중인 계원만) */
export function thisMonthStatus(data: AppData, month: YM = nowYM()) {
  const active = data.members.filter((m) => statusAt(m, month) === "active");
  const rows = active.map((m) => ({ member: m, cell: monthCell(data, m, month, month) }));
  return { month, rows, paid: rows.filter((r) => r.cell === "paid").length, total: rows.length };
}

export function memberSummaries(data: AppData, asOf: YM = nowYM()) {
  const order = { active: 0, paused: 1, left: 2 } as const;
  return data.members
    .map((m) => {
      const st = memberFeeStatus(data, m, asOf);
      return { member: m, status: statusAt(m, asOf), ...st };
    })
    .sort((a, b) => order[a.status] - order[b.status]);
}

export function recentMeetings(data: AppData) {
  return [...data.meetings]
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((m) => {
      const t = meetingTotals(m);
      const people = m.attendeeIds.length || 1;
      return { meeting: m, ...t, perPerson: Math.round(t.total / people) };
    });
}

export const pendingCount = (data: AppData) => data.transactions.filter((t) => t.review === "needsReview").length;

export function memberName(data: AppData, id?: string) {
  return data.members.find((m) => m.id === id)?.name ?? "";
}
