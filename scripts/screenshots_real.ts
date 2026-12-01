/**
 * 실제 이관 데이터로 화면 확인 (로컬 전용 — 결과는 screenshots/ 에 저장, git 제외)
 *   npm run dev 후: npx tsx scripts/screenshots_real.ts
 */
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";

const file = "data/310계모임_data.json";
if (!existsSync(file)) {
  console.log(`${file} 이 없습니다 (python scripts/import_xls/import_xls.py 먼저 실행)`);
  process.exit(1);
}
const URL = process.env.URL ?? "http://localhost:5173/";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.goto(URL);
await p.evaluate((d) => localStorage.setItem("gyemoim310:data", d), readFileSync(file, "utf8"));
for (const [name, hash] of [
  ["real-home", "#/"],
  ["real-fees", "#/fees"],
  ["real-meetings", "#/meetings"],
  ["real-meeting-2410", "#/meeting/g-2024-10"],
  ["real-meeting-2007", "#/meeting/g-2020-07"],
]) {
  await p.goto(URL + hash);
  await p.reload();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `screenshots/${name}.png`, fullPage: true });
  console.log("📸", name);
}
await b.close();
console.log(errors.length ? `오류: ${errors.join("\n")}` : "오류 없음");
