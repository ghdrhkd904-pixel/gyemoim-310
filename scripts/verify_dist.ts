/**
 * 배포 결과물(dist) 실제 동작 확인 — 가짜 데이터만 사용
 *  1) 총무: 웹 버전에서 둘러보기 → 설정 → 공유용 파일 / data.json / 엑셀 내려받기
 *  2) 계원: data.json 이 올라간 링크를 처음 열면 '보기 전용'으로 최신 자료
 *  3) 계원: 공유용 HTML 파일을 더블클릭(file://)으로 열기
 *  4) 자료 없는 offline.html 을 file:// 로 열기 → 첫 화면
 *   npm run build:pages 후: npx tsx scripts/verify_dist.ts
 */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as XLSX from "xlsx";

const OUT = "screenshots/dist";
mkdirSync(OUT, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const errors: string[] = [];
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "✅" : "❌"} ${msg}`);
  if (!cond) process.exitCode = 1;
};

const server = spawn(`npx vite preview --port ${PORT} --strictPort`, { shell: true, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 3000));

const browser = await chromium.launch();
try {
  // 1) 총무
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`총무: ${e.message}`));
  await p.goto(URL);
  await p.getByRole("button", { name: "가짜 데이터로 둘러보기" }).click();
  await p.goto(URL + "#/settings");
  const dl = async (name: string, path: string) => {
    const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name }).click()]);
    await d.saveAs(path);
    return path;
  };
  const shareHtml = await dl("공유용 파일 만들기 (카톡 전송용)", `${OUT}/share.html`);
  ok(statSync(shareHtml).size > 3_000_000, `공유용 파일 생성 (${Math.round(statSync(shareHtml).size / 1024)}KB)`);
  const dataJson = await dl("링크용 자료 내보내기 (data.json)", `${OUT}/data.json`);
  const xlsx = await dl("엑셀로 내보내기 (.xlsx)", `${OUT}/export.xlsx`);
  ok(XLSX.read(readFileSync(xlsx)).SheetNames.includes("입금내역"), "엑셀 파일 열림 (입금내역 시트)");
  await p.screenshot({ path: `${OUT}/editor-settings.png`, fullPage: true });
  await ctx.close();

  // 2) 계원 — 링크(data.json 이 배포된 상태)
  copyFileSync(dataJson, "dist/data.json");
  const v = await browser.newPage({ viewport: { width: 390, height: 844 } });
  v.on("pageerror", (e) => errors.push(`링크 계원: ${e.message}`));
  await v.goto(URL);
  await v.waitForTimeout(1200);
  const text = await v.locator("body").innerText();
  ok(text.includes("보기 전용"), "링크를 연 계원: '보기 전용' 표시");
  ok(!text.includes("카카오뱅크 내역 가져오기"), "링크를 연 계원: 가져오기 버튼 없음");
  ok(text.includes("2,387,714원"), "링크를 연 계원: 잔고 표시");
  await v.screenshot({ path: `${OUT}/viewer-link-home.png`, fullPage: true });
  rmSync("dist/data.json");
  await v.close();

  // 3) 계원 — 공유용 파일 더블클릭
  const f = await browser.newPage({ viewport: { width: 390, height: 844 } });
  f.on("pageerror", (e) => errors.push(`공유 파일: ${e.message}`));
  await f.goto(pathToFileURL(resolve(shareHtml)).href);
  await f.waitForTimeout(1500);
  const ft = await f.locator("body").innerText();
  ok(ft.includes("보기 전용") && ft.includes("2,387,714원"), "공유용 파일(file://): 자료와 함께 열림");
  const font = await f.evaluate(() => document.fonts.check('16px "Pretendard Variable"', "가"));
  ok(font, "공유용 파일: 한글 글꼴 내장 (인터넷 없이)");
  await f.goto(pathToFileURL(resolve(shareHtml)).href + "#/meeting/g-2026-11");
  await f.waitForTimeout(800);
  await f.screenshot({ path: `${OUT}/viewer-file-meeting.png`, fullPage: false });
  await f.close();

  // 4) 자료 없는 오프라인 앱
  const o = await browser.newPage({ viewport: { width: 390, height: 844 } });
  o.on("pageerror", (e) => errors.push(`오프라인 앱: ${e.message}`));
  await o.goto(pathToFileURL(resolve("dist/offline.html")).href);
  await o.waitForTimeout(1000);
  ok((await o.locator("body").innerText()).includes("데이터 파일 불러오기"), "offline.html(file://): 첫 화면");
  await o.screenshot({ path: `${OUT}/offline-welcome.png` });
} finally {
  await browser.close();
  server.kill();
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { shell: true });
  if (existsSync("dist/data.json") && !existsSync("public/data.json")) rmSync("dist/data.json");
}
console.log(errors.length ? `⚠ 오류:\n${errors.join("\n")}` : "페이지 오류 없음");
