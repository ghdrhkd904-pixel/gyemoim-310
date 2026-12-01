/** 계산 규칙 — 실제 엑셀 사례의 숫자로 검증 (이름은 가짜) */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import type { AppData, Meeting, Member } from "../src/domain/types";
import { allocateFee, feeAt, memberFeeStatus } from "../src/domain/fees";
import { meetingDues, meetingTotals, travelSupportAmount, vehicleAmount } from "../src/domain/settlement";
import { fakeData } from "../src/demo/fake";

const settings: AppData["settings"] = {
  ...fakeData().settings,
  feeHistory: [{ from: "2017-08", amount: 30000 }],
  travelRules: [
    { from: "2017-08", to: "2020-06", perKm: 100, amount: 10000, rounding: "floor" },
    { from: "2020-07", to: "2021-06", perKm: 50, amount: 10000, rounding: "floor" },
    { from: "2021-07", perKm: 100, amount: 10000, rounding: "floor" },
  ],
};
const member = (id: string, joinMonth: string, statusHistory: Member["statusHistory"] = [{ from: joinMonth, status: "active" }]): Member => ({
  id, name: id, aliases: [], joinMonth, statusHistory,
});
const withPaid = (m: Member, paid: number): AppData => ({
  ...fakeData(),
  settings,
  members: [m],
  feeAllocations: [],
  transactions: [{ id: "t", hash: "t", datetime: "2020-01-01T00:00:00", direction: "in", amount: paid, source: "excel", category: "fee", memberId: m.id, review: "confirmed" }],
});

describe("회비: 아직 안 낸 회비 / 선납 (엑셀 2026-01 기준 미납금액과 동일)", () => {
  it("2017-08 가입, 102개월, 2,940,000원 입금 → −120,000원", () => {
    const m = member("a", "2017-08");
    const s = memberFeeStatus(withPaid(m, 2940000), m, "2026-01");
    expect(s.expectedMonths).toBe(102);
    expect(s.diff).toBe(-120000);
  });
  it("2023-01 중간 가입, 37개월, 1,080,000원 → −30,000원", () => {
    const m = member("b", "2023-01");
    expect(memberFeeStatus(withPaid(m, 1080000), m, "2026-01").diff).toBe(-30000);
  });
  it("2020-12부터 휴면, 1,200,000원 → 0원 (휴면 기간 제외)", () => {
    const m = member("c", "2017-08", [
      { from: "2017-08", status: "active" },
      { from: "2020-12", status: "paused" },
    ]);
    const s = memberFeeStatus(withPaid(m, 1200000), m, "2026-01");
    expect(s.expectedMonths).toBe(40);
    expect(s.diff).toBe(0);
  });
  it("회비 변경 이력: 적용 시작월부터 새 금액", () => {
    const st = { ...settings, feeHistory: [{ from: "2017-08", amount: 30000 }, { from: "2027-01", amount: 40000 }] };
    expect(feeAt(st, "2026-12")).toBe(30000);
    expect(feeAt(st, "2027-01")).toBe(40000);
    const m = member("d", "2026-11");
    const data = { ...withPaid(m, 0), settings: st };
    const r = allocateFee(data, m, "x", 100000);
    expect(r.allocations.map((a) => [a.month, a.amount])).toEqual([["2026-11", 30000], ["2026-12", 30000], ["2027-01", 40000]]);
    expect(r.leftover).toBe(0);
  });
});

describe("교통비: 왕복 100km당 1만원, 내림", () => {
  it.each([
    [630, 60000],
    [596, 50000],
    [548, 50000],
    [356, 30000],
    [246, 20000],
    [138, 10000],
    [99, 0],
  ])("%ikm → %i원", (km, won) => expect(travelSupportAmount(settings, km, "2025-09")).toBe(won));
  it("2020-07 임시 규칙(50km당 1만원): 350km → 70,000원, 200km → 40,000원", () => {
    expect(travelSupportAmount(settings, 350, "2020-07")).toBe(70000);
    expect(travelSupportAmount(settings, 200, "2020-07")).toBe(40000);
  });
});

describe("차량 제공 정산", () => {
  it("2024-10 사례: 구간 톨비+연료비 합 25,269원", () => {
    const legs = [
      { from: "A", to: "B", km: 31, toll: 1700, fuel: 5280 },
      { from: "B", to: "C", km: 26, toll: 2300, fuel: 4500 },
      { from: "C", to: "A", km: 44, toll: 3900, fuel: 7589 },
    ];
    expect(vehicleAmount({ legs }, settings.vehicleDefaults)).toBe(25269);
  });
  it("연료비 자동: 93km ÷ 9.3km/L × 1,590원 = 15,900원 + 톨비", () => {
    expect(vehicleAmount({ legs: [{ from: "A", to: "B", km: 93, toll: 2000 }] }, settings.vehicleDefaults)).toBe(17900);
  });
});

describe("모임 정산 — 2024년 10월 모임 숫자", () => {
  const amounts: [number, string][] = [
    [213000, "j"], [30000, "j"], [1000, "j"], [1000, "j"], [2000, "j"], [135000, "j"], [9800, "j"], [14000, "d"],
    [310000, "j"], [2600, "j"], [105500, "j"], [126000, "j"], [44250, "j"], [47000, "t"], [118000, "j"], [104000, "j"], [13500, "j"],
  ];
  const m: Meeting = {
    id: "g", name: "g", emoji: "", start: "2024-10-12", end: "2024-10-13", attendeeIds: [],
    expenses: amounts.map(([amount, payer], i) => ({ id: `e${i}`, item: "x", amount, payer, category: "etc", receiptIds: [] })),
    travelSupports: [], vehicles: [], otherPayouts: [],
  };
  it("총지출 1,276,650원, 정산 결제자별 1,215,650 / 47,000 / 14,000", () => {
    expect(meetingTotals(m).expenses).toBe(1276650);
    const d = Object.fromEntries(meetingDues(m).map((x) => [x.memberId, x.personal]));
    expect(d).toEqual({ j: 1215650, d: 14000, t: 47000 });
  });
});

// 실제 이관 데이터가 있을 때만 (data/ 는 git 제외) — 엑셀 미납금액과 대조
const real = "data/310계모임_data.json";
describe.skipIf(!existsSync(real))("실제 이관 데이터 대조 (로컬 전용)", () => {
  it("2026-01 기준 계원별 미납/선납이 엑셀 종합표와 같다", () => {
    const data: AppData = JSON.parse(readFileSync(real, "utf8"));
    const diff = Object.fromEntries(data.members.map((m) => [m.id, memberFeeStatus(data, m, "2026-01").diff]));
    expect(diff).toEqual({ m1: 0, m2: -240000, m3: -30000, m4: -30000, m5: 0, m6: -120000, m7: -30000, m8: -30000 });
  });
});
