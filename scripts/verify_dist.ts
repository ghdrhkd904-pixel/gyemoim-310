/**
 * 배포 결과물(dist) 실제 동작 확인 — 가짜 데이터만 사용, GitHub API 는 가짜 서버로 가로챔
 *  1) 총무(연결 전): 둘러보기 → 설정 → 엑셀 내려받기, GitHub 연결 안내
 *  2) 총무(GitHub 연결됨): 열면 GitHub 자료를 받고, 계원용 링크 만들기 → 원본·암호화 자료 자동 저장
 *  3) 계원: 계원용 링크(#k=비밀키)로 열면 보기 전용 최신 자료, 주소창에서 키 지워짐
 *  4) 자료 없는 offline.html 을 file:// 로 열기 → 첫 화면
 *   npm run build:pages 후: npx tsx scripts/verify_dist.ts
 */
import { chromium, type BrowserContext } from "playwright";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as XLSX from "xlsx";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";

const OUT = "screenshots/dist";
mkdirSync(OUT, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const errors: string[] = [];
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "✅" : "❌"} ${msg}`);
  if (!cond) process.exitCode = 1;
};

/** 가짜 GitHub — 파일: "repo@branch:path" → {text, sha} */
const gh = new Map<string, { text: string; sha: string }>();
const puts: string[] = [];
let seq = 0;
const fake = importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;
gh.set("data@main:310계모임_data.json", { text: JSON.stringify(fake), sha: "s0" });
async function mockGitHub(ctx: BrowserContext) {
  await ctx.route("https://api.github.com/**", async (route) => {
    const req = route.request();
    const u = new globalThis.URL(req.url());
    const h = { "access-control-allow-origin": "*", "content-type": "application/json" };
    const json = (status: number, body: unknown) => route.fulfill({ status, headers: h, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...h, "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    let m = /^\/repos\/o\/([^/]+)\/contents\/(.+)$/.exec(u.pathname);
    if (m) {
      const path = decodeURIComponent(m[2]);
      if (req.method() === "GET") {
        const f = gh.get(`${m[1]}@${u.searchParams.get("ref") ?? "main"}:${path}`);
        return f ? json(200, { sha: f.sha, encoding: "base64", content: Buffer.from(f.text).toString("base64") }) : json(404, {});
      }
      const b = req.postDataJSON() as { content: string; sha?: string; branch?: string };
      const key = `${m[1]}@${b.branch ?? "main"}:${path}`;
      if (gh.get(key) && gh.get(key)!.sha !== b.sha) return json(409, { message: "conflict" });
      const sha = `s${++seq}`;
      gh.set(key, { text: Buffer.from(b.content, "base64").toString("utf8"), sha });
      puts.push(key);
      return json(200, { content: { sha } });
    }
    if (/\/git\/ref\/heads\//.test(u.pathname)) return json(200, { object: { sha: "c1" } });
    m = /^\/repos\/o\/([^/]+)$/.exec(u.pathname);
    if (m) return json(200, { private: m[1] === "data", default_branch: "main", permissions: { push: true } });
    return json(404, {});
  });
}

const server = spawn(`npx vite preview --port ${PORT} --strictPort`, { shell: true, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 3000));

const browser = await chromium.launch();
try {
  // 1) 총무 — 연결 전
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`총무: ${e.message}`));
  await p.goto(URL);
  await p.getByRole("button", { name: "가짜 데이터로 둘러보기" }).click();
  await p.goto(URL + "#/settings");
  const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "엑셀로 내보내기 (.xlsx)" }).click()]);
  await d.saveAs(`${OUT}/export.xlsx`);
  ok(XLSX.read(readFileSync(`${OUT}/export.xlsx`)).SheetNames.includes("입금내역"), "엑셀 파일 열림 (입금내역 시트)");
  ok(await p.getByRole("button", { name: "GitHub 자동 저장 연결" }).isVisible(), "설정: GitHub 자동 저장 연결 버튼");
  await p.screenshot({ path: `${OUT}/editor-settings.png`, fullPage: true });
  await ctx.close();

  // 2) 총무 — GitHub 연결된 기기 (열쇠는 가짜)
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockGitHub(c2);
  await c2.addInitScript(() => {
    if (!localStorage.getItem("gyemoim310:cloud:config"))
      localStorage.setItem("gyemoim310:cloud:config", JSON.stringify({ token: "test", owner: "o", appRepo: "app", dataRepo: "data", dataPath: "310계모임_data.json" }));
  });
  const e = await c2.newPage();
  e.on("pageerror", (x) => errors.push(`총무(연결): ${x.message}`));
  await e.goto(URL);
  await e.waitForTimeout(1200);
  const et = await e.locator("body").innerText();
  ok(et.includes("2,387,714원") && et.includes("카카오뱅크 내역 가져오기"), "연결된 총무: GitHub 자료 받아 편집 화면");
  await e.goto(URL + "#/settings");
  ok((await e.locator("body").innerText()).includes("GitHub 에 저장됨"), "설정: 'GitHub 에 저장됨' 표시");
  await e.getByRole("button", { name: "계원용 링크 만들기" }).click();
  await e.waitForTimeout(4500); // 자동 저장 2.5초 + 올리기
  ok(puts.includes("data@main:310계모임_data.json"), "자동 저장: 총무 원본 → 비공개 저장소");
  ok(puts.includes("app@member-data:members.enc.json"), "자동 저장: 계원용 암호화 자료 → member-data 브랜치");
  const enc = gh.get("app@member-data:members.enc.json")?.text ?? "";
  ok(enc.includes('"ct"') && !enc.includes("김철수") && !enc.includes("회비"), "계원용 자료는 암호문 (이름·글자 안 보임)");
  const link = (await e.locator(".font-mono").innerText()).trim();
  ok(/#k=[A-Za-z0-9_-]{43}$/.test(link), `계원용 링크 표시 (${link.slice(0, 40)}…)`);
  await e.screenshot({ path: `${OUT}/editor-cloud-settings.png`, fullPage: true });
  await c2.close();

  // 3) 계원 — 링크로 열기 (로컬 서버라 저장소 이름만 미리 넣어 둠)
  const c3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockGitHub(c3);
  await c3.addInitScript(() => localStorage.setItem("gyemoim310:view:repo", JSON.stringify({ owner: "o", repo: "app" })));
  const v = await c3.newPage();
  v.on("pageerror", (x) => errors.push(`계원: ${x.message}`));
  await v.goto(URL + link.slice(link.indexOf("#")));
  await v.waitForTimeout(1500);
  const vt = await v.locator("body").innerText();
  ok(vt.includes("보기 전용") && vt.includes("2,387,714원"), "계원 링크: 보기 전용 + 잔고");
  ok(!vt.includes("카카오뱅크 내역 가져오기"), "계원 링크: 가져오기 버튼 없음");
  ok(!v.url().includes("k="), "계원 링크: 주소창에서 비밀키 지워짐");
  await v.screenshot({ path: `${OUT}/viewer-link-home.png`, fullPage: true });
  await v.goto(URL + "#k=" + "A".repeat(43));
  await v.waitForTimeout(1500);
  ok((await v.locator("body").innerText()).includes("자료를 열 수 없어요"), "틀린 키: '자료를 열 수 없어요'");
  await c3.close();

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
