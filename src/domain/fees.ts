import type { AppData, FeeAllocation, Member, Settings, YM } from "./types";
import { activeMonths } from "./members";
import { ymAdd } from "./month";

/** 해당 월의 회비 (변경 이력 중 적용 시작월이 가장 최근인 것) */
export function feeAt(settings: Settings, month: YM): number {
  let fee = 0;
  for (const h of [...settings.feeHistory].sort((a, b) => a.from.localeCompare(b.from))) if (h.from <= month) fee = h.amount;
  return fee;
}

export interface MemberFeeStatus {
  memberId: string;
  expectedMonths: number;
  expected: number; // 기대 납입액
  paid: number; // 실제 입금액 (회비로 분류된 거래 합)
  /** + 선납 / − 아직 안 낸 회비 */
  diff: number;
  paidMonths: Set<YM>;
  unpaidMonths: YM[];
}

export function memberFeeStatus(data: AppData, member: Member, asOf: YM): MemberFeeStatus {
  const months = activeMonths(member, asOf);
  const expected = months.reduce((s, mo) => s + feeAt(data.settings, mo), 0);
  const paid = data.transactions
    .filter((t) => t.category === "fee" && t.memberId === member.id && t.direction === "in")
    .reduce((s, t) => s + t.amount, 0);
  const paidMonths = fullyPaidMonths(data, member.id);
  return {
    memberId: member.id,
    expectedMonths: months.length,
    expected,
    paid,
    diff: paid - expected,
    paidMonths,
    unpaidMonths: months.filter((m) => !paidMonths.has(m)),
  };
}

export interface AllocationResult {
  allocations: FeeAllocation[];
  /** 몇 개월치로 배분됐는지 */
  months: number;
  /** 회비로 나누어 떨어지지 않고 남은 금액 */
  leftover: number;
}

/**
 * 입금액을 '가장 오래된 미납월부터' 채운다. 미납월이 없으면 다음 달부터 선납.
 * 월별 회비가 달라도(변경 이력) 그 달 회비만큼씩 차감.
 */
/** 월별 이미 낸 금액 */
export function paidByMonth(allocs: FeeAllocation[], memberId: string): Map<YM, number> {
  const m = new Map<YM, number>();
  for (const a of allocs) if (a.memberId === memberId) m.set(a.month, (m.get(a.month) ?? 0) + a.amount);
  return m;
}

/** 그 달 회비를 다 낸 달 */
export function fullyPaidMonths(data: AppData, memberId: string): Set<YM> {
  const out = new Set<YM>();
  for (const [mo, amt] of paidByMonth(data.feeAllocations, memberId)) if (amt >= feeAt(data.settings, mo)) out.add(mo);
  return out;
}

/**
 * allowPartial: 회비로 나누어 떨어지지 않는 금액을 사용자가 '회비'로 확정한 경우
 *  남는 돈을 다음 달에 일부 납부로 넣는다 (자동 분류에서는 false → 확인 필요로 보냄)
 */
export function allocateFee(
  data: AppData,
  member: Member,
  txId: string,
  amount: number,
  opts: { allowPartial?: boolean; existing?: FeeAllocation[] } = {},
): AllocationResult {
  const existing = opts.existing ?? data.feeAllocations;
  const paid = paidByMonth(existing, member.id);
  // 마지막 납부월(없으면 가입월)로부터 20년까지 — 선납 여유분
  const horizon = ymAdd(lastMonth(existing, member.id) ?? member.joinMonth, 240);
  const allocations: FeeAllocation[] = [];
  let left = amount;
  let months = 0;
  for (const mo of activeMonths(member, horizon)) {
    const need = feeAt(data.settings, mo) - (paid.get(mo) ?? 0);
    if (need <= 0) continue;
    if (left >= need) {
      allocations.push({ txId, memberId: member.id, month: mo, amount: need });
      left -= need;
      months++;
      if (left === 0) break;
    } else {
      if (opts.allowPartial && left > 0) {
        allocations.push({ txId, memberId: member.id, month: mo, amount: left });
        left = 0;
      }
      break;
    }
  }
  return { allocations, months, leftover: left };
}

function lastMonth(allocs: FeeAllocation[], memberId: string): YM | undefined {
  let last: YM | undefined;
  for (const a of allocs) if (a.memberId === memberId && (!last || a.month > last)) last = a.month;
  return last;
}

/** 금액이 회비의 배수인지 (현재 월 회비 기준) */
export function isFeeMultiple(settings: Settings, amount: number, month: YM): boolean {
  const fee = feeAt(settings, month);
  return fee > 0 && amount > 0 && amount % fee === 0;
}
