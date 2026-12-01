import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { buildWorkbook, workbookBytes } from "../src/domain/excelExport";

const data = importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;

describe("엑셀 내보내기", () => {
  it("종합·입금내역·거래내역·모임 시트", () => {
    const wb = buildWorkbook(data, "2026-12");
    expect(wb.SheetNames).toEqual(["종합", "입금내역", "거래내역", "가평 캠핑"]);
  });

  it("종합: 계원별 미납/선납이 앱 계산과 같음", () => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(buildWorkbook(data, "2026-12").Sheets["종합"], { header: 1 });
    const park = rows.find((r) => r[0] === "박민수")!;
    expect(park.slice(3, 6)).toEqual([150000, 150000, 0]);
  });

  it("입금내역: 여러 달치는 첫 달에 금액, 나머지 달은 O 표시", () => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(buildWorkbook(data, "2026-12").Sheets["입금내역"], { header: 1, defval: "" });
    const col = 2 + data.members.findIndex((m) => m.id === "f3") * 3; // 박민수
    const oct = rows.find((r) => r[0] === 2026 && r[1] === 10)!;
    const dec = rows.find((r) => r[0] === 2026 && r[1] === 12)!;
    expect(oct.slice(col, col + 3)).toEqual(["O", "2026.10.10", 90000]);
    expect(dec.slice(col, col + 3)).toEqual(["O", "", ""]);
  });

  it("파일로 저장한 뒤 다시 읽을 수 있음", () => {
    const wb = XLSX.read(workbookBytes(data), { type: "array" });
    expect(wb.SheetNames).toContain("거래내역");
  });
});
