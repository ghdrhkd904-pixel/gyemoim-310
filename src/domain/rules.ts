/** 회칙·계원 변경 — 이력은 지우지 않고 '적용 시작월' 기준으로 덧붙인다 */
import type { AppData, Member, MemberStatus, YM } from "./types";
import { ymAdd } from "./month";

/** 회비 변경: from 월부터 새 금액 (같은 달 기록이 있으면 덮어씀) */
export function setFee(data: AppData, from: YM, amount: number): AppData {
  const d = structuredClone(data);
  d.settings.feeHistory = [...d.settings.feeHistory.filter((h) => h.from !== from), { from, amount }].sort((a, b) => a.from.localeCompare(b.from));
  return d;
}

/** 교통비 규칙 변경: 이전 규칙은 from 전달까지로 닫고 새 규칙 추가 */
export function setTravelRule(data: AppData, from: YM, perKm: number, amount: number): AppData {
  const d = structuredClone(data);
  const prevEnd = ymAdd(from, -1);
  const kept = d.settings.travelRules.filter((r) => r.from < from).map((r) => (!r.to || r.to >= from ? { ...r, to: prevEnd } : r));
  d.settings.travelRules = [...kept, { from, perKm, amount, rounding: "floor" }];
  return d;
}

export function setSettings(data: AppData, patch: Partial<Pick<AppData["settings"], "minReserve" | "vehicleDefaults" | "clubName" | "rejoinRule" | "safebox">>): AppData {
  const d = structuredClone(data);
  Object.assign(d.settings, patch);
  return d;
}

export function updateMember(data: AppData, id: string, patch: Partial<Pick<Member, "name" | "aliases" | "role" | "homeStation" | "bankAccount" | "joinMonth">>): AppData {
  const d = structuredClone(data);
  const m = d.members.find((x) => x.id === id);
  if (m) Object.assign(m, patch);
  return d;
}

/** 상태 변경 (활동/휴면/탈퇴) — 같은 달 기록은 덮어씀 */
export function setMemberStatus(data: AppData, id: string, from: YM, status: MemberStatus, note?: string): AppData {
  const d = structuredClone(data);
  const m = d.members.find((x) => x.id === id);
  if (m) {
    m.statusHistory = [...m.statusHistory.filter((h) => h.from !== from), { from, status, note: note || null }].sort((a, b) => a.from.localeCompare(b.from));
  }
  return d;
}

export function addMember(data: AppData, name: string, joinMonth: YM): AppData {
  const d = structuredClone(data);
  let n = d.members.length + 1;
  while (d.members.some((m) => m.id === `m${n}`)) n++;
  d.members.push({ id: `m${n}`, name, aliases: name.length >= 3 ? [name.slice(-2)] : [], joinMonth, statusHistory: [{ from: joinMonth, status: "active" }] });
  return d;
}
