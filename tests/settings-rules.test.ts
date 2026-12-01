import { describe, expect, it } from "vitest";
import { fakeData } from "../src/demo/fake";
import { setFee, setMemberStatus, setTravelRule } from "../src/domain/rules";
import { feeAt, memberFeeStatus } from "../src/domain/fees";
import { travelSupportAmount } from "../src/domain/settlement";

describe("회칙 변경 이력", () => {
  it("회비 인상은 적용 시작월부터, 이전 달은 그대로", () => {
    const d = setFee(fakeData(), "2027-01", 50000);
    expect(feeAt(d.settings, "2026-12")).toBe(30000);
    expect(feeAt(d.settings, "2027-01")).toBe(50000);
  });

  it("교통비 규칙 변경 시 이전 규칙은 전달까지로 닫힘", () => {
    const d = setTravelRule(fakeData(), "2027-03", 50, 10000);
    expect(d.settings.travelRules).toEqual([
      { from: "2026-08", to: "2027-02", perKm: 100, amount: 10000, rounding: "floor" },
      { from: "2027-03", perKm: 50, amount: 10000, rounding: "floor" },
    ]);
    expect(travelSupportAmount(d.settings, 246, "2027-02")).toBe(20000);
    expect(travelSupportAmount(d.settings, 246, "2027-03")).toBe(40000);
  });

  it("휴면 처리하면 그 달부터 회비를 기대하지 않음", () => {
    const d = setMemberStatus(fakeData(), "f1", "2026-10", "paused", "해외 근무");
    const st = memberFeeStatus(d, d.members[0], "2026-12");
    expect(st.expectedMonths).toBe(2);
  });
});
