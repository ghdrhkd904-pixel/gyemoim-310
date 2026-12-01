/**
 * 화면 스크린샷 (모바일 390px / PC 1280px) — UI 자체 검토용
 *   1) npm run dev   2) npm run shots
 * 결과: screenshots/*.png (가짜 데이터만 사용)
 */
import { chromium, type Page } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";

const URL = process.env.URL ?? "http://localhost:5173/";
const OUT = "screenshots";
mkdirSync(OUT, { recursive: true });
const fakeData = readFileSync("samples/fake_data.json", "utf8");
const errors: string[] = [];

async function setup(page: Page, data: string | null) {
  page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()}`));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(URL);
  await page.evaluate((d) => {
    localStorage.clear();
    if (d) localStorage.setItem("gyemoim310:data", d);
  }, data);
  await page.reload();
  await page.waitForLoadState("networkidle");
}

const shot = async (page: Page, name: string, fullPage = true) => {
  await page.waitForTimeout(700); // 카운트업·애니메이션 끝나길 기다림
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log("📸", name);
};

async function importFlow(page: Page, prefix: string) {
  await page.getByRole("button", { name: "카카오뱅크 내역 가져오기" }).click();
  await shot(page, `${prefix}-03-import-pick`, false);
  await page.locator('input[type="file"]').setInputFiles("samples/kakaobank_fake_encrypted.xlsx");
  await page.getByPlaceholder(/생년월일/).waitFor();
  await page.getByPlaceholder(/생년월일/).fill("123456");
  await page.getByRole("button", { name: "열기" }).click();
  await page.getByText("비밀번호가 맞지 않아요").waitFor();
  await shot(page, `${prefix}-04-import-password-wrong`, false);
  await page.getByPlaceholder(/생년월일/).fill("900101");
  await page.getByRole("button", { name: "열기" }).click();
  await page.getByText("가져오기 완료").waitFor();
  await shot(page, `${prefix}-05-import-done`, false);
}

async function run(kind: "m" | "pc") {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(
    kind === "m"
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "ko-KR" }
      : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, locale: "ko-KR" },
  );
  const page = await ctx.newPage();

  await setup(page, null);
  await shot(page, `${kind}-00-welcome`, false);

  await setup(page, fakeData);
  await shot(page, `${kind}-01-home-before-import`);
  await importFlow(page, kind);
  await page.getByRole("button", { name: "확인하러 가기" }).click();
  await page.waitForURL(/inbox/);
  await shot(page, `${kind}-06-inbox`);
  await page.getByRole("button", { name: "계원" }).nth(1).click();
  await shot(page, `${kind}-07-inbox-member-picker`, false);
  await page.keyboard.press("Escape");

  await page.goto(URL + "#/");
  await shot(page, `${kind}-02-home`);
  await page.goto(URL + "#/fees");
  await shot(page, `${kind}-08-fees`);
  await page.getByRole("tab", { name: "연간 표 보기" }).click();
  await shot(page, `${kind}-09-fees-table`);
  await page.getByRole("tab", { name: "계원별" }).click();
  await page.getByText("한도윤").first().click();
  await shot(page, `${kind}-10-member-sheet`, false);
  await page.keyboard.press("Escape");
  await page.goto(URL + "#/settings");
  await shot(page, `${kind}-11-settings`);
  await page.getByRole("button", { name: "수정" }).first().click();
  await shot(page, `${kind}-11b-rules`, false);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "계원 관리" }).click();
  await shot(page, `${kind}-11c-members`, false);
  await page.keyboard.press("Escape");

  // 모임
  await page.goto(URL + "#/meetings");
  await shot(page, `${kind}-12-meetings`);
  await page.getByText("가평 캠핑").first().click();
  await page.waitForURL(/meeting\//);
  await shot(page, `${kind}-13-meeting-detail`);
  await page.getByRole("button", { name: "지출 입력" }).first().click();
  await page.getByPlaceholder("얼마였나요?").fill("42000");
  await page.getByPlaceholder(/다슬기식당/).fill("GS25 편의점");
  await page.getByRole("dialog").getByRole("button", { name: "김철수" }).click();
  await shot(page, `${kind}-14-expense-sheet`, false);
  await page.getByRole("dialog").getByRole("button", { name: "저장", exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "수정" }).first().click(); // 교통비
  await shot(page, `${kind}-15-travel-sheet`, false);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "입력", exact: true }).click(); // 차량
  await page.getByRole("dialog").getByRole("button", { name: "박민수" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByPlaceholder("출발").fill("대전역");
  await dlg.getByPlaceholder("도착").fill("가평");
  await dlg.locator('input[inputmode="numeric"]').nth(0).fill("186");
  await dlg.locator('input[inputmode="numeric"]').nth(1).fill("9800");
  await shot(page, `${kind}-16-vehicle-sheet`, false);
  await dlg.getByRole("button", { name: "저장" }).click();
  await page.waitForTimeout(400);
  await shot(page, `${kind}-17-meeting-after-edit`);
  await page.goto(URL + "#/reports");
  await shot(page, `${kind}-18-empty`, false);
  await browser.close();
}

await run("m");
await run("pc");
console.log(errors.length ? `\n⚠ 콘솔 오류 ${errors.length}건:\n${[...new Set(errors)].join("\n")}` : "\n콘솔 오류 없음");
