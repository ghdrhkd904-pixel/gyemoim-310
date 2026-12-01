import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { decryptXlsx, isEncrypted, WrongPasswordError } from "../src/import/kakaobank/decrypt";
import { NeedPasswordError, parseAmount, parseDateTime, parseGrid, readKakaoFile } from "../src/import/kakaobank/parse";
import { buildFakeWorkbook, encrypt } from "../scripts/make_fake_kakao";
import { fakeBankRows } from "../src/demo/fake";

describe("암호 걸린 엑셀 복호화 (브라우저 공용 구현)", () => {
  const plain = new Uint8Array(buildFakeWorkbook());

  it("Agile 방식(Excel 2010+) 복호화 결과가 원본과 같다", () => {
    const enc = encrypt(plain, "900101");
    expect(isEncrypted(enc)).toBe(true);
    expect(isEncrypted(plain)).toBe(false);
    expect(Buffer.from(decryptXlsx(enc, "900101")).equals(Buffer.from(plain))).toBe(true);
  });

  it("Standard 방식(Excel 2007) 복호화", () => {
    const enc = encrypt(plain, "900101", "standard");
    expect(Buffer.from(decryptXlsx(enc, "900101")).equals(Buffer.from(plain))).toBe(true);
  });

  it("비밀번호가 틀리면 WrongPasswordError", () => {
    const enc = encrypt(plain, "900101");
    expect(() => decryptXlsx(enc, "123456")).toThrow(WrongPasswordError);
  });

  it("비밀번호 없이 암호 파일을 열면 NeedPasswordError", () => {
    expect(() => readKakaoFile(encrypt(plain, "900101"))).toThrow(NeedPasswordError);
  });

  it("samples/ 의 암호화 샘플을 열어 20건을 읽는다", () => {
    const bytes = new Uint8Array(readFileSync("samples/kakaobank_fake_encrypted.xlsx"));
    const r = readKakaoFile(bytes, "900101");
    expect(r.rows).toHaveLength(20);
    expect(r.headerRow).toBe(6);
    expect(r.meta.join(" ")).toContain("조회기간");
    expect(r.errors).toEqual([]);
  });
});

describe("거래내역 표 읽기", () => {
  it("상단 안내 행을 건너뛰고 헤더를 찾는다 + 출금은 음수/구분으로 판단", () => {
    const r = readKakaoFile(new Uint8Array(buildFakeWorkbook()));
    const expected = fakeBankRows().reverse();
    expect(r.rows.map((x) => [x.datetime, x.direction, x.amount, x.balanceAfter, x.content])).toEqual(
      expected.map((x) => [x.datetime, x.direction, x.amount, x.balanceAfter, x.content]),
    );
    expect(r.columns.balanceAfter).toBe("거래 후 잔액");
  });

  it("입금액/출금액이 따로 있는 양식, 공백 들어간 컬럼명도 읽는다", () => {
    const r = parseGrid([
      ["조회 결과"],
      ["거래 일자", "적요", "입금액", "출금액", "잔액"],
      ["2026-11-01 10:00", "김철수", "30,000", "", "1,030,000"],
      ["2026-11-02 11:00:05", "GS25", "", "5,000원", "1,025,000"],
      ["합계", "", "30,000", "5,000", ""],
    ]);
    expect(r.rows).toEqual([
      { row: 3, datetime: "2026-11-01T10:00:00", direction: "in", amount: 30000, balanceAfter: 1030000, content: "김철수", bankType: undefined, memo: undefined },
      { row: 4, datetime: "2026-11-02T11:00:05", direction: "out", amount: 5000, balanceAfter: 1025000, content: "GS25", bankType: undefined, memo: undefined },
    ]);
  });

  it("헤더가 없으면 알기 쉬운 오류", () => {
    expect(() => parseGrid([["아무 표"], ["a", "b"]])).toThrow(/제목 줄/);
  });

  it("날짜·금액 형식", () => {
    expect(parseDateTime("2026.11.03 14:22:10")).toBe("2026-11-03T14:22:10");
    expect(parseDateTime("2026/11/03")).toBe("2026-11-03T00:00:00");
    expect(parseDateTime("2026년 11월 3일 (화) 9:05")).toBe("2026-11-03T09:05:00");
    expect(parseDateTime(new Date(2026, 10, 3, 14, 22, 10))).toBe("2026-11-03T14:22:10");
    expect(parseDateTime(XLSX.utils.sheet_to_json<any[]>(XLSX.utils.aoa_to_sheet([[46329.5]]), { header: 1 })[0][0])).toBe("2026-11-03T12:00:00");
    expect(parseAmount("-30,000")).toBe(-30000);
    expect(parseAmount("30,000원")).toBe(30000);
    expect(parseAmount("")).toBeNull();
  });
});
