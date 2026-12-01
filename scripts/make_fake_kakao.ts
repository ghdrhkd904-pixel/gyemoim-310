/**
 * 가짜 카카오뱅크 거래내역 엑셀 만들기 (실제 양식 추정: 상단 계좌정보 → 헤더 → 최신 거래가 위)
 *   npm run sample:kakao
 * 결과: samples/kakaobank_fake.xlsx, samples/kakaobank_fake_encrypted.xlsx (비밀번호 900101), samples/fake_data.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as XLSX from "xlsx";
import officeCrypto from "officecrypto-tool";
import { fakeBankRows, fakeData } from "../src/demo/fake";

export function buildFakeWorkbook(): Uint8Array {
  const rows = fakeBankRows().reverse(); // 최신 거래가 위
  const fmt = (dt: string) => dt.replace("T", " ").replace(/-/g, ".");
  const aoa: unknown[][] = [
    ["카카오뱅크 거래내역"],
    ["성명", "가짜총무"],
    ["계좌번호", "3333-00-0000000 (모임통장)"],
    ["조회기간", "2026.10.01 ~ 2026.11.30"],
    [],
    ["거래일시", "구분", "거래금액", "거래 후 잔액", "거래구분", "내용", "메모"],
    ...rows.map((r) => [
      fmt(r.datetime),
      r.direction === "in" ? "입금" : "출금",
      r.direction === "in" ? r.amount : -r.amount,
      r.balanceAfter,
      r.bankType,
      r.content,
      r.memo ?? "",
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 20 }, { wch: 6 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 22 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "거래내역");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export function encrypt(bytes: Uint8Array, password: string, type?: "standard"): Uint8Array {
  return new Uint8Array(officeCrypto.encrypt(Buffer.from(bytes), { password, ...(type ? { type } : {}) }));
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("make_fake_kakao.ts")) {
  mkdirSync("samples", { recursive: true });
  const plain = new Uint8Array(buildFakeWorkbook());
  writeFileSync("samples/kakaobank_fake.xlsx", plain);
  writeFileSync("samples/kakaobank_fake_encrypted.xlsx", encrypt(plain, "900101"));
  writeFileSync("samples/fake_data.json", JSON.stringify(fakeData(), null, 1));
  console.log("samples/kakaobank_fake.xlsx, samples/kakaobank_fake_encrypted.xlsx (비밀번호 900101), samples/fake_data.json 생성");
}
