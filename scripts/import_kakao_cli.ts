/**
 * 카카오뱅크 거래내역 가져오기 — 화면 만들기 전 확인용 CLI
 *   npm run import:kakao -- <엑셀파일> [--password 900101] [--data samples/fake_data.json] [--save]
 * --save 를 주면 결과를 --data 파일에 덮어씀 (기본은 미리보기만)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { readKakaoFile, NeedPasswordError } from "../src/import/kakaobank/parse";
import { WrongPasswordError } from "../src/import/kakaobank/decrypt";
import { importBankRows } from "../src/import/importBank";
import { pendingReviews } from "../src/import/review";
import type { AppData } from "../src/domain/types";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!file) {
  console.log("사용법: npm run import:kakao -- <엑셀파일> [--password 생년월일6자리] [--data 데이터.json] [--save]");
  process.exit(1);
}
const dataPath = opt("data") ?? "samples/fake_data.json";
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

try {
  const parsed = readKakaoFile(new Uint8Array(readFileSync(file)), opt("password"));
  console.log(`\n📄 ${file}`);
  console.log(`   ${parsed.meta.join(" / ")}`);
  console.log(`   제목 줄 ${parsed.headerRow}행, 인식한 컬럼: ${Object.entries(parsed.columns).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  for (const e of parsed.errors) console.log(`   ⚠ ${e.row}행: ${e.message}`);

  const data: AppData = JSON.parse(readFileSync(dataPath, "utf8"));
  const { data: next, summary } = importBankRows(data, parsed.rows);
  const name = (id?: string) => next.members.find((m) => m.id === id)?.name ?? "";

  console.log(`\n✅ ${summary.text}`);
  console.log(`   회비 ${won(summary.fee.amount)} (${summary.fee.months}개월분) · 이자 ${won(summary.interest.amount)} · 모임 지출 ${won(summary.meetingExpense.amount)}`);
  const b = summary.balance;
  console.log(`   은행 잔액 ${b.bankBalance == null ? "-" : won(b.bankBalance)} / 앱 계산 ${b.appBalance == null ? "-" : won(b.appBalance)}`);
  if (b.firstBreak) console.log(`   ✗ ${b.firstBreak.datetime} 거래부터 잔액이 어긋남 (계산 ${won(b.firstBreak.expected)} ≠ 은행 ${won(b.firstBreak.actual)})`);

  const pend = pendingReviews(next);
  if (pend.length) {
    console.log(`\n🔎 확인 필요 ${pend.length}건`);
    for (const t of pend) {
      const sug = t.suggestion ? ` → 추천: ${[name(t.suggestion.memberId), t.suggestion.category].filter(Boolean).join(" / ")}` : "";
      console.log(`   ${t.datetime.replace("T", " ")}  ${t.direction === "in" ? "+" : "-"}${won(t.amount).padStart(10)}  ${t.counterparty ?? ""}  (${t.reviewReason})${sug}`);
    }
  }
  if (args.includes("--save")) {
    writeFileSync(dataPath, JSON.stringify(next, null, 1));
    console.log(`\n💾 ${dataPath} 에 저장`);
  } else console.log("\n(미리보기만 했습니다. 저장하려면 --save)");
} catch (e) {
  if (e instanceof NeedPasswordError) console.log("🔒 비밀번호가 걸린 파일입니다 → --password 생년월일6자리");
  else if (e instanceof WrongPasswordError) console.log("🔒 비밀번호가 맞지 않습니다");
  else throw e;
  process.exit(2);
}
