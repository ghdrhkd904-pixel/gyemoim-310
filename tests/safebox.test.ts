import { describe, expect, it } from "vitest";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { balanceInfo } from "../src/domain/selectors";
import { publicExport } from "../src/domain/publish";
import { setSettings } from "../src/domain/rules";

describe("세이프박스", () => {
  const base = () => importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;

  it("안 적으면 합계 없음, 적으면 통장 + 세이프박스", () => {
    const d = base();
    expect(balanceInfo(d).total).toBeNull();
    const x = setSettings(d, { safebox: { amount: 1_000_000, updatedAt: "2026-12-18" } });
    const b = balanceInfo(x);
    expect(b.safebox?.amount).toBe(1_000_000);
    expect(b.total).toBe(b.balance! + 1_000_000);
    expect(b.ok).toBe(balanceInfo(d).ok); // 은행 잔액 대조에는 영향 없음
  });

  it("계원용 자료에도 남는다", () => {
    const x = setSettings(base(), { safebox: { amount: 500_000, updatedAt: "2026-12-18" } });
    expect(publicExport(x).settings.safebox).toEqual({ amount: 500_000, updatedAt: "2026-12-18" });
  });
});
