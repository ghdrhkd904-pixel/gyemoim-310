import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import type { AppData } from "../src/domain/types";
import { meetingReport, meetingReportText, monthlyReport, monthlyReportText, periodOptions, periodReport, periodReportText } from "../src/domain/reports";

const data = importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;

describe("모임 정산 리포트", () => {
  it("분류별 비율 합 = 100%, 교통비 조각 포함", () => {
    const r = meetingReport(data, data.meetings[0]);
    expect(r.slices.reduce((s, c) => s + c.amount, 0)).toBe(r.totals.total);
    expect(r.slices.find((c) => c.id === "__travel")!.amount).toBe(90000);
    expect(r.slices[0].label).toBe("장보기"); // 156,000 이 가장 큼
  });
  it("카톡 텍스트", () => {
    const t = meetingReportText(data, data.meetings[0]);
    expect(t).toContain("💰 총 비용 561,500원");
    expect(t).toContain("· 영희 150,000원");
  });
});

describe("월간 입금 공지", () => {
  it("2026년 11월: 회비 2건, 11월분 납부 현황", () => {
    const r = monthlyReport(data, "2026-11");
    expect(r.fees.map((f) => [f.name, f.tx.amount, f.months.length])).toEqual([
      ["김철수", 30000, 1],
      ["한도윤", 120000, 4],
    ]);
    // 11월분까지 낸 사람: 김철수(11/5), 박민수(선납), 최지훈(6만→11월), 한도윤
    expect(r.status.filter((s) => s.paid).map((s) => s.member.name)).toEqual(["김철수", "박민수", "최지훈", "한도윤"]);
    expect(r.endBalance).toBe(2387714);
    const t = monthlyReportText(data, "2026-11");
    expect(t).toContain("2026년 11월 입금 내역");
    expect(t).toContain("아직: 이영희, 정해진, 윤서준");
  });
});

describe("연간·기수 결산", () => {
  it("2026년: 수입·지출·납입률", () => {
    const p = periodOptions(data, "2026-12").find((x) => x.label === "2026년")!;
    const r = periodReport(data, p, "2026-12");
    expect(r.income.fee).toBe(14 * 30000 + 390000); // 엑셀분(8·9월 14건) + 카카오뱅크 회비 7건
    expect(r.income.interest).toBe(2214);
    expect(r.meetings).toHaveLength(1);
    const kim = r.members.find((m) => m.member.id === "f1")!;
    expect([kim.done, kim.due]).toEqual([4, 4]); // 8~11월 냄, 이번 달(12월)은 기한 전이라 제외
    const park = r.members.find((m) => m.member.id === "f3")!;
    expect([park.done, park.due]).toEqual([5, 5]); // 12월까지 선납 → 이번 달도 셈
    expect(periodReportText(data, p, "2026-12")).toContain("✅ 계원별 납입률");
  });
});

const real = "data/310계모임_data.json";
describe.skipIf(!existsSync(real))("실제 데이터 결산 (로컬 전용)", () => {
  it("1기 회비 합계와 연도별 회비가 엑셀 종합표와 같다", () => {
    const d: AppData = JSON.parse(readFileSync(real, "utf8"));
    const p = periodOptions(d, "2026-01");
    const r2024 = periodReport(d, p.find((x) => x.label === "2024년")!, "2026-01");
    // 엑셀 종합표 2024년(납부월 기준) 합은 6명 × 360,000 = 2,160,000.
    // 결산은 '실제 입금일' 기준이라 2023년 12월분을 2024-01-02에 낸 30,000원이 2024년에 들어가 2,190,000.
    expect(r2024.income.fee).toBe(2160000 + 30000);
    expect(r2024.meetings.map((m) => m.total)).toEqual([1449810, 1376650, 527900]);
  });
});
