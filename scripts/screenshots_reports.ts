/**
 * 리포트 확인: 화면 스크린샷 + '이미지' 버튼으로 실제 내보낸 PNG + 인쇄(PDF)
 *   npm run dev 후: npx tsx scripts/screenshots_reports.ts [real]
 *   real 을 주면 data/310계모임_data.json(실제 자료)로, 아니면 가짜 데이터로
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";

const URL = process.env.URL ?? "http://localhost:5173/";
const real = process.argv[2] === "real";
const OUT = "screenshots";
mkdirSync(OUT, { recursive: true });
const errors: string[] = [];

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
const p = await ctx.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(URL);
if (real) {
  await p.evaluate((d) => {
    localStorage.clear();
    localStorage.setItem("gyemoim310:data", d);
  }, readFileSync("data/310계모임_data.json", "utf8"));
  await p.reload();
} else {
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByRole("button", { name: "가짜 데이터로 둘러보기" }).click();
}
await p.waitForTimeout(500);

const pre = real ? "real-report" : "report";
const cases: [string, string][] = real
  ? [
      ["meeting", "#/reports/meeting:g-2024-10"],
      ["month", "#/reports/month:2025-12"],
      ["period", "#/reports/period:2기 (2019.10~)"],
    ]
  : [
      ["meeting", "#/reports/meeting:g-2026-11"],
      ["month", "#/reports/month:2026-11"],
      ["period", "#/reports/period:2026년"],
    ];

for (const [name, hash] of cases) {
  await p.goto(URL + hash);
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/${pre}-${name}-screen.png`, fullPage: false });
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), p.getByRole("button", { name: "이미지" }).click()]);
  await dl.saveAs(`${OUT}/${pre}-${name}-export.png`);
  console.log("📸", name, "→", `${pre}-${name}-export.png`);
}
// 인쇄(PDF) — 마지막 리포트
await p.emulateMedia({ media: "print" });
await p.pdf({ path: `${OUT}/${pre}-period.pdf`, format: "A4", printBackground: true });
console.log("🖨", `${pre}-period.pdf`);
await b.close();
console.log(errors.length ? `⚠ 오류:\n${[...new Set(errors)].join("\n")}` : "오류 없음");
