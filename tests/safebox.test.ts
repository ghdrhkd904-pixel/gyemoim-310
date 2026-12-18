import { describe, expect, it } from "vitest";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { balanceInfo, pendingCount } from "../src/domain/selectors";
import { publicExport } from "../src/domain/publish";
import { setSettings } from "../src/domain/rules";
import { monthlyReport } from "../src/domain/reports";
import { safeboxInfo } from "../src/domain/safebox";
import { validateData } from "../src/store/storage";
import type { BankRow } from "../src/import/kakaobank/parse";

const NOW = { now: "2026-12-18T09:00:00" };

/** 가짜 통장 내역 + 세이프박스로 옮긴 줄 2개, 꺼낸 줄 1개 (잔액 흐름 맞춤) */
function withSafebox() {
  const rows = fakeBankRows();
  let bal = rows.at(-1)!.balanceAfter!;
  let n = rows.length;
  const add = (datetime: string, direction: "in" | "out", amount: number): BankRow => {
    bal += direction === "in" ? amount : -amount;
    return { row: ++n, datetime, direction, amount, balanceAfter: bal, bankType: "세이프박스", content: "세이프박스" };
  };
  rows.push(add("2026-12-02T10:00:00", "out", 300_000), add("2026-12-10T10:00:00", "out", 200_000), add("2026-12-20T10:00:00", "in", 50_000));
  return importBankRows(fakeData(), rows, NOW).data;
}

describe("세이프박스", () => {
  it("이동 줄은 자동으로 '세이프박스 이동' — 확인 필요·지출 아님", () => {
    const before = importBankRows(fakeData(), fakeBankRows(), NOW).data;
    const d = withSafebox();
    const moves = d.transactions.filter((t) => t.bankType === "세이프박스");
    expect(moves.map((t) => [t.category, t.review])).toEqual([
      ["safebox", "auto"],
      ["safebox", "auto"],
      ["safebox", "auto"],
    ]);
    expect(pendingCount(d)).toBe(pendingCount(before));
    expect(balanceInfo(d).ok).toBe(true); // 통장 잔액 흐름은 그대로 맞음
    const r = monthlyReport(d, "2026-12");
    expect(r.expense).toBe(monthlyReport(before, "2026-12").expense);
  });

  it("확인 금액이 없으면 옮긴 돈 합계", () => {
    const d = withSafebox();
    expect(safeboxInfo(d)?.amount).toBe(450_000);
    const b = balanceInfo(d);
    expect(b.total).toBe(b.balance! + 450_000);
  });

  it("확인 금액 + 그 다음 날부터의 이동", () => {
    const d = setSettings(withSafebox(), { safebox: { amount: 510_000, updatedAt: "2026-12-10" } }); // 12/10 이동·이자까지 포함된 금액
    const s = safeboxInfo(d)!;
    expect(s.moves).toBe(1);
    expect(s.amount).toBe(510_000 - 50_000);
  });

  it("세이프박스 없으면 표시 안 함", () => {
    const d = importBankRows(fakeData(), fakeBankRows(), NOW).data;
    expect(safeboxInfo(d)).toBeNull();
    expect(balanceInfo(d).total).toBeNull();
  });

  it("예전에 '확인 필요'로 들어간 세이프박스 줄은 열 때 고쳐짐", () => {
    const d = withSafebox();
    const t = d.transactions.find((x) => x.bankType === "세이프박스")!;
    Object.assign(t, { category: "unclassified", review: "needsReview", reviewReason: "?" });
    const x = structuredClone(d);
    validateData(x);
    expect(x.transactions.find((y) => y.id === t.id)).toMatchObject({ category: "safebox", review: "auto" });
  });

  it("계원용 자료에도 남는다", () => {
    const x = setSettings(withSafebox(), { safebox: { amount: 500_000, updatedAt: "2026-12-18" } });
    const pub = publicExport(x);
    expect(pub.settings.safebox).toEqual({ amount: 500_000, updatedAt: "2026-12-18" });
    expect(safeboxInfo(pub)?.amount).toBe(safeboxInfo(x)?.amount);
  });
});

describe("세이프박스 확인 시각", () => {
  const d0 = () => {
    const rows = fakeBankRows();
    let bal = rows.at(-1)!.balanceAfter!;
    const mk = (datetime: string, amount: number): BankRow => ((bal -= amount), { row: rows.length + 1, datetime, direction: "out", amount, balanceAfter: bal, bankType: "세이프박스", content: "세이프박스" });
    rows.push(mk("2026-12-18T09:00:00", 100_000), mk("2026-12-18T14:30:00", 245_040));
    return importBankRows(fakeData(), rows, { now: "2026-12-18T20:00:00" }).data;
  };
  it("같은 날이라도 확인한 시각 뒤 이동은 더함", () => {
    const d = setSettings(d0(), { safebox: { amount: 5_000_000, updatedAt: "2026-12-18", at: "2026-12-18T13:00:00" } });
    expect(safeboxInfo(d)?.amount).toBe(5_245_040);
  });
  it("시각 모르면(예전 자료) 그날 이동은 포함된 것으로 봄", () => {
    const d = setSettings(d0(), { safebox: { amount: 5_000_000, updatedAt: "2026-12-18" } });
    expect(safeboxInfo(d)?.amount).toBe(5_000_000);
  });
});
