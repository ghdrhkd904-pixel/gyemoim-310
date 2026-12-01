import { describe, expect, it } from "vitest";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { balanceAt, deleteExpense, deleteMeeting, meetingSettlement, saveExpense, saveTravel, saveVehicles, transferText, upsertMeeting } from "../src/domain/meetings";

const imported = () => importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;

describe("모임 정산", () => {
  it("계원별 돌려받을 돈 = 개인결제 + 교통비 + 차량, 이미 보낸 송금 반영", () => {
    const data = imported();
    const s = meetingSettlement(data, data.meetings[0]);
    // 모임통장 카드 지출 5건(351,500) + 이영희 개인결제 120,000, 교통비 90,000
    expect(s.totals).toMatchObject({ expenses: 471500, travel: 90000, total: 561500 });
    expect(s.clubPaid).toBe(351500);
    expect(s.perPerson).toBe(Math.round(561500 / 5));
    const byId = Object.fromEntries(s.rows.map((r) => [r.memberId, r]));
    expect(byId.f2).toMatchObject({ personal: 120000, travel: 30000, total: 150000, sent: 150000, remaining: 0 });
    expect(byId.f1).toMatchObject({ travel: 20000, sent: 20000, remaining: 0 });
    expect(byId.f3).toMatchObject({ travel: 40000, sent: 0, remaining: 40000 }); // 33,000 송금은 아직 확인 필요
  });

  it("모임 전 잔고는 통장 기록으로, 모임 후 = 전 − 총비용", () => {
    const data = imported();
    const s = meetingSettlement(data, data.meetings[0]);
    // 11-14 00:00 직전: 시작 2,500,000 + 11월 13일까지 입출금
    expect(s.before).toBe(balanceAt(data, "2026-11-14T00:00:00"));
    expect(s.before).toBe(2500000 + 30000 * 2 + 90000 + 60000 + 45000 + 30000 + 30000 + 1234 + 30000 + 120000 - 15000);
    expect(s.after).toBe(s.before! - 561500);
  });

  it("2025-09 사례: 개인결제 912,500 + 차량지원 30,000 = 942,500", () => {
    const d = fakeData();
    const { data, id } = upsertMeeting(d, { name: "시골집", emoji: "🏡", start: "2025-09-06", end: "2025-09-07", place: "", attendeeIds: [] });
    let x = saveExpense(data, id, { date: "2025-09-06", item: "다슬기", amount: 912500, payer: "f2", category: "meal", receiptIds: [] });
    x = saveVehicles(x, id, [{ memberId: "f2", legs: [], paid: 30000 }]);
    x = saveTravel(x, id, [{ memberId: "f2", from: "화성시청", to: "문척초", roundTripKm: 548, paid: 50000 }]);
    const m = x.meetings.find((mm) => mm.id === id)!;
    expect(m.travelSupports[0].calculated).toBe(50000);
    const row = meetingSettlement(x, m).rows[0];
    expect(row.personal + row.vehicle).toBe(942500);
    expect(row.total).toBe(992500);
    expect(m.attendeeIds).toEqual(["f2"]);
  });

  it("송금 안내 문구", () => {
    const data = imported();
    const text = transferText(data, data.meetings[0]);
    expect(text).toContain("가평 캠핑 정산");
    expect(text).toContain("· 영희 150,000원 (개인결제 120,000 + 교통비 30,000) ✅");
    expect(text).toContain("민수 40,000원 송금 예정");
  });
});

describe("모임 데이터 변경", () => {
  it("은행에서 온 지출은 금액을 바꿀 수 없고, 지우면 확인 필요로 돌아감", () => {
    const data = imported();
    const m = data.meetings[0];
    const bankExp = m.expenses.find((e) => e.txId)!;
    const edited = saveExpense(data, m.id, { ...bankExp, amount: 1, item: "새 이름", category: "etc" }, bankExp.id);
    const e2 = edited.meetings[0].expenses.find((e) => e.id === bankExp.id)!;
    expect(e2.amount).toBe(bankExp.amount);
    expect(e2.item).toBe("새 이름");
    const removed = deleteExpense(edited, m.id, bankExp.id);
    expect(removed.transactions.find((t) => t.id === bankExp.txId)!.review).toBe("needsReview");
  });

  it("모임을 지우면 연결된 카카오뱅크 거래는 확인 필요로", () => {
    const data = imported();
    const d = deleteMeeting(data, "g-2026-11");
    expect(d.meetings).toHaveLength(0);
    expect(d.transactions.filter((t) => t.reviewReason === "연결된 모임이 삭제됨").length).toBeGreaterThan(0);
  });

  it("교통비는 모임 달의 회칙으로 계산 (2020-07 → 50km당 1만원)", () => {
    const d = fakeData();
    d.settings.travelRules = [
      { from: "2017-08", to: "2020-06", perKm: 100, amount: 10000, rounding: "floor" },
      { from: "2020-07", to: "2021-06", perKm: 50, amount: 10000, rounding: "floor" },
      { from: "2021-07", perKm: 100, amount: 10000, rounding: "floor" },
    ];
    const { data, id } = upsertMeeting(d, { name: "영덕", emoji: "🎣", start: "2020-07-18", end: "2020-07-19", place: "", attendeeIds: [] });
    const x = saveTravel(data, id, [{ memberId: "f1", from: "", to: "영덕", roundTripKm: 350, paid: 70000 }]);
    expect(x.meetings.find((m) => m.id === id)!.travelSupports[0].calculated).toBe(70000);
  });
});
