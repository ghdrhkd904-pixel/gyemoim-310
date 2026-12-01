import type { Meeting, Settings, Vehicle, YM } from "./types";

/** 교통비: 왕복거리 ÷ 기준km 를 내림 × 지원금 (기간별 규칙) */
export function travelSupportAmount(settings: Settings, roundTripKm: number, month: YM): number {
  const sorted = [...settings.travelRules].sort((a, b) => a.from.localeCompare(b.from));
  // 해당 기간 규칙 → 없으면 가장 가까운 규칙 (첫 규칙 이전이면 첫 규칙, 이후면 마지막 규칙)
  const rule =
    sorted.find((r) => r.from <= month && (!r.to || month <= r.to)) ?? (month < (sorted[0]?.from ?? "") ? sorted[0] : sorted.at(-1));
  if (!rule) return 0;
  return Math.floor(roundTripKm / rule.perKm) * rule.amount;
}

/** 차량 제공: 톨비 + 연료비(거리 ÷ 연비 × 유가, 구간 직접입력 우선) + 기타 → 원 단위 반올림 */
export function vehicleAmount(v: Pick<Vehicle, "legs" | "kmPerLiter" | "fuelPrice" | "extra">, defaults: Settings["vehicleDefaults"]): number {
  const kmPerL = v.kmPerLiter || defaults.kmPerLiter;
  const price = v.fuelPrice || defaults.fuelPrice;
  const legs = v.legs.reduce((s, l) => s + l.toll + (l.fuel ?? Math.round((l.km / kmPerL) * price)), 0);
  return legs + (v.extra ?? 0);
}

export interface MemberDue {
  memberId: string;
  personal: number; // 개인결제 합
  travel: number;
  vehicle: number;
  other: number;
  total: number;
}

/** 모임에서 계원별로 모임통장에서 돌려받을 금액 */
export function meetingDues(meeting: Meeting): MemberDue[] {
  const map = new Map<string, MemberDue>();
  const get = (id: string) => {
    if (!map.has(id)) map.set(id, { memberId: id, personal: 0, travel: 0, vehicle: 0, other: 0, total: 0 });
    return map.get(id)!;
  };
  for (const e of meeting.expenses) if (e.payer !== "club") get(e.payer).personal += e.amount;
  for (const t of meeting.travelSupports) get(t.memberId).travel += t.paid;
  for (const v of meeting.vehicles) get(v.memberId).vehicle += v.paid;
  for (const o of meeting.otherPayouts) get(o.memberId).other += o.amount;
  for (const d of map.values()) d.total = d.personal + d.travel + d.vehicle + d.other;
  return [...map.values()];
}

export function meetingTotals(meeting: Meeting) {
  const expenses = meeting.expenses.reduce((s, e) => s + e.amount, 0);
  const travel = meeting.travelSupports.reduce((s, t) => s + t.paid, 0);
  const vehicle = meeting.vehicles.reduce((s, v) => s + v.paid, 0);
  const other = meeting.otherPayouts.reduce((s, o) => s + o.amount, 0);
  return { expenses, travel, vehicle, other, total: expenses + travel + vehicle + other };
}
