/** 모임 정산 — 계산과 데이터 변경 (모두 순수 함수, 새 AppData 반환) */
import type { AppData, Expense, ISODateTime, Meeting, TravelSupport, Vehicle } from "./types";
import { signed } from "./balance";
import { meetingDues, meetingTotals, travelSupportAmount, vehicleAmount, type MemberDue } from "./settlement";
import { shortName, num } from "../lib/format";

// ─────────────────────────── 계산 ───────────────────────────

/** 특정 시각 직전의 통장 잔고 (기준 잔고 이후만 계산 가능) */
export function balanceAt(data: AppData, at: ISODateTime): number | null {
  const ob = data.settings.openingBalance;
  if (!ob || at < ob.datetime) return null;
  return data.transactions.filter((t) => t.source !== "excel" && t.datetime >= ob.datetime && t.datetime < at).reduce((s, t) => s + signed(t), ob.amount);
}

/**
 * 송금 여부를 통장 기록으로 확인할 수 있는 모임인지
 * (카카오뱅크 기준 잔고 이후 모임만 — 엑셀에서 옮긴 과거 모임은 이미 정산 끝난 것으로 봄)
 */
export function isTracked(data: AppData, m: Meeting): boolean {
  const ob = data.settings.openingBalance;
  return !!ob && !m.dateUnknown && m.end >= ob.datetime.slice(0, 10);
}

export interface SettlementRow extends MemberDue {
  /** 모임통장에서 이미 보낸 돈 (이 모임으로 연결된 정산·교통비·차량 송금) */
  sent: number;
  remaining: number;
}

export function meetingSettlement(data: AppData, m: Meeting) {
  const totals = meetingTotals(m);
  const rows: SettlementRow[] = meetingDues(m)
    .map((d) => {
      const sent = data.transactions
        .filter((t) => t.direction === "out" && t.meetingId === m.id && t.memberId === d.memberId && ["reimburse", "travelSupport", "vehicle"].includes(t.category) && t.review !== "needsReview")
        .reduce((s, t) => s + t.amount, 0);
      return { ...d, sent, remaining: Math.max(0, d.total - sent) };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  const people = m.attendeeIds.length || 0;
  const before = m.balanceBefore ?? balanceAt(data, `${m.start}T00:00:00`);
  // 모임 후 잔고 = 모임 전 잔고 − 모임통장에서 직접 쓴 돈 − 돌려줄 돈 전부
  const after = m.balanceAfter ?? (before == null ? null : before - totals.total);
  return {
    totals,
    rows,
    perPerson: people ? Math.round(totals.total / people) : null,
    people,
    clubPaid: m.expenses.filter((e) => e.payer === "club").reduce((s, e) => s + e.amount, 0),
    personalPaid: m.expenses.filter((e) => e.payer !== "club").reduce((s, e) => s + e.amount, 0),
    before,
    after,
    belowReserve: after != null && after < data.settings.minReserve,
  };
}

/** 카톡에 붙여넣을 송금 안내 문구 */
export function transferText(data: AppData, m: Meeting): string {
  const s = meetingSettlement(data, m);
  const name = (id: string) => shortName(data.members.find((x) => x.id === id)?.name ?? id);
  const parts = (r: SettlementRow) =>
    [
      r.personal && `개인결제 ${num(r.personal)}`,
      r.travel && `교통비 ${num(r.travel)}`,
      r.vehicle && `차량 ${num(r.vehicle)}`,
      r.other && `기타 ${num(r.other)}`,
    ]
      .filter(Boolean)
      .join(" + ");
  const pending = s.rows.filter((r) => r.remaining > 0);
  const L: string[] = [`[${data.settings.clubName}] ${m.emoji} ${m.name} 정산`, ""];
  L.push(`총 비용 ${num(s.totals.total)}원${s.perPerson ? ` (${s.people}명, 1인 ${num(s.perPerson)}원)` : ""}`);
  if (s.rows.length) {
    L.push("", "💸 모임통장에서 보낼 돈");
    for (const r of s.rows) L.push(`· ${name(r.memberId)} ${num(r.total)}원 (${parts(r)})${r.remaining === 0 ? " ✅" : ""}`);
    if (pending.length) L.push("", pending.map((r) => `${name(r.memberId)} ${num(r.remaining)}원`).join(" / ") + " 송금 예정");
    else L.push("", "모두 송금 완료했어요 ✅");
  }
  if (s.before != null && s.after != null) {
    L.push("", `모임 잔고 ${num(s.before)}원 → ${num(s.after)}원`);
    if (s.belowReserve) L.push(`⚠ 최소유지비 ${num(data.settings.minReserve)}원 미만`);
  }
  return L.join("\n");
}

// ─────────────────────────── 변경 ───────────────────────────
const edit = (data: AppData, meetingId: string, fn: (m: Meeting, d: AppData) => void): AppData => {
  const d = structuredClone(data);
  const m = d.meetings.find((x) => x.id === meetingId);
  if (!m) throw new Error(`모임 ${meetingId} 없음`);
  fn(m, d);
  return d;
};
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export type MeetingInput = Pick<Meeting, "name" | "emoji" | "start" | "end" | "place" | "attendeeIds">;

export function upsertMeeting(data: AppData, input: MeetingInput, id?: string): { data: AppData; id: string } {
  if (id) return { data: edit(data, id, (m) => Object.assign(m, input, { dateUnknown: false })), id };
  const d = structuredClone(data);
  let newId = `g-${input.start}`;
  while (d.meetings.some((m) => m.id === newId)) newId += "b";
  d.meetings.push({ id: newId, ...input, expenses: [], travelSupports: [], vehicles: [], otherPayouts: [] });
  return { data: d, id: newId };
}

export function deleteMeeting(data: AppData, id: string): AppData {
  const d = structuredClone(data);
  d.meetings = d.meetings.filter((m) => m.id !== id);
  // 이 모임에 연결된 은행 거래는 '확인 필요'로 되돌림
  for (const t of d.transactions)
    if (t.meetingId === id) {
      delete t.meetingId;
      if (t.source === "kakaobank") {
        t.category = "unclassified";
        t.review = "needsReview";
        t.reviewReason = "연결된 모임이 삭제됨";
      }
    }
  return d;
}

export type ExpenseInput = Omit<Expense, "id" | "txId">;

export function saveExpense(data: AppData, meetingId: string, input: ExpenseInput, expenseId?: string): AppData {
  return edit(data, meetingId, (m, d) => {
    if (expenseId) {
      const e = m.expenses.find((x) => x.id === expenseId);
      if (!e) return;
      // 은행 거래에서 온 지출은 금액·결제자를 바꾸지 않음
      Object.assign(e, e.txId ? { item: input.item, category: input.category, note: input.note, receiptIds: input.receiptIds, date: input.date } : input);
      if (e.txId) {
        const t = d.transactions.find((x) => x.id === e.txId);
        if (t) t.expenseCategory = input.category;
      }
    } else m.expenses.push({ id: uid("e"), ...input });
    if (input.payer !== "club" && !m.attendeeIds.includes(input.payer)) m.attendeeIds.push(input.payer);
  });
}

export function deleteExpense(data: AppData, meetingId: string, expenseId: string): AppData {
  return edit(data, meetingId, (m, d) => {
    const e = m.expenses.find((x) => x.id === expenseId);
    if (!e) return;
    m.expenses = m.expenses.filter((x) => x.id !== expenseId);
    const used = new Set(d.meetings.flatMap((mm) => mm.expenses.flatMap((x) => x.receiptIds)));
    d.receipts = d.receipts.filter((r) => used.has(r.id));
    if (e.txId) {
      const t = d.transactions.find((x) => x.id === e.txId);
      if (t) Object.assign(t, { category: "unclassified", review: "needsReview", reviewReason: "모임 지출에서 뺀 거래", meetingId: undefined });
    }
  });
}

export function addReceipt(data: AppData, dataUrl: string): { data: AppData; id: string } {
  const d = structuredClone(data);
  const id = uid("r");
  d.receipts.push({ id, mime: dataUrl.slice(5, dataUrl.indexOf(";")), dataUrl });
  return { data: d, id };
}

/** 교통비 표 저장 — 계산값은 회칙(모임 달 기준)으로 다시 계산 */
export function saveTravel(data: AppData, meetingId: string, rows: Omit<TravelSupport, "calculated">[]): AppData {
  return edit(data, meetingId, (m, d) => {
    const month = m.start.slice(0, 7);
    const old = new Map(m.travelSupports.map((t) => [t.memberId, t.txId]));
    m.travelSupports = rows.map((r) => ({
      ...r,
      calculated: r.roundTripKm == null ? null : travelSupportAmount(d.settings, r.roundTripKm, month),
      txId: r.txId ?? old.get(r.memberId),
    }));
    for (const r of rows) if (!m.attendeeIds.includes(r.memberId)) m.attendeeIds.push(r.memberId);
  });
}

export function saveVehicles(data: AppData, meetingId: string, rows: Omit<Vehicle, "calculated">[]): AppData {
  return edit(data, meetingId, (m, d) => {
    m.vehicles = rows.map((v) => ({ ...v, calculated: v.legs.length ? vehicleAmount(v, d.settings.vehicleDefaults) : null }));
  });
}
