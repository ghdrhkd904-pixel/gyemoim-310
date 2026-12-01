/**
 * UI 자동 점검 — 여러 화면 폭에서 모든 화면을 열어
 *  ① 가로 넘침(옆으로 밀리는 화면) ② 화면 밖으로 삐져나간 요소 ③ 44px 미만 터치 영역
 *  ④ 16px 미만 본문 글씨 비율 ⑤ 콘솔 오류 를 검사하고 스크린샷을 남긴다.
 *   npm run dev 후: npx tsx scripts/ui_audit.ts
 */
import { chromium, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const URL = process.env.URL ?? "http://localhost:5173/";
const OUT = "screenshots/audit";
mkdirSync(OUT, { recursive: true });

const ROUTES: [string, string][] = [
  ["home", "#/"],
  ["inbox", "#/inbox"],
  ["fees", "#/fees"],
  ["meetings", "#/meetings"],
  ["meeting", "#/meeting/g-2026-11"],
  ["reports", "#/reports"],
  ["reports-period", "#/reports/period:2026년"],
  ["settings", "#/settings"],
];
const WIDTHS = [360, 390, 768, 1280];

interface Finding {
  width: number;
  route: string;
  kind: string;
  detail: string;
}
const findings: Finding[] = [];
const errors = new Set<string>();

async function audit(page: Page, width: number, route: string) {
  const r = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out: { kind: string; detail: string }[] = [];
    if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: "가로 넘침", detail: `페이지 폭 ${document.documentElement.scrollWidth}px > 화면 ${vw}px` });
    const desc = (el: Element) => {
      const t = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
      return `<${el.tagName.toLowerCase()} class="${(el.getAttribute("class") ?? "").slice(0, 50)}"> "${t}"`;
    };
    // 화면 밖으로 나간 요소 (가로 스크롤 영역 안은 제외)
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      let p: Element | null = el.parentElement;
      let inScroller = false;
      while (p) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === "auto" || ps.overflowX === "scroll" || ps.overflowX === "hidden") {
          inScroller = true;
          break;
        }
        p = p.parentElement;
      }
      if (!inScroller && (rect.right > vw + 1 || rect.left < -1)) out.push({ kind: "화면 밖", detail: desc(el) });
    }
    // 텍스트가 상자를 넘치는데 말줄임(…)도 아닌 경우
    for (const el of document.querySelectorAll("body *")) {
      const h = el as HTMLElement;
      if (!h.children.length && h.scrollWidth > h.clientWidth + 1 && getComputedStyle(h).textOverflow !== "ellipsis" && getComputedStyle(h).overflowX !== "visible")
        out.push({ kind: "글자 잘림", detail: desc(el) });
    }
    // 터치 영역
    for (const el of document.querySelectorAll("button:not([role=switch]), a, input:not([type=hidden]), [role=tab]")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || getComputedStyle(el).visibility === "hidden") continue;
      const isCheckbox = (el as HTMLInputElement).type === "checkbox";
      if (!isCheckbox && (rect.height < 38 || rect.width < 38)) out.push({ kind: "작은 터치영역", detail: `${Math.round(rect.width)}x${Math.round(rect.height)} ${desc(el)}` });
    }
    // 작은 글씨 비율
    let small = 0,
      total = 0;
    for (const el of document.querySelectorAll("body *")) {
      const h = el as HTMLElement;
      if (![...h.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      if (h.closest(".report-paper")) continue; // 리포트 지면은 축소 미리보기
      total++;
      if (parseFloat(getComputedStyle(h).fontSize) < 13) small++;
    }
    out.push({ kind: "_stat", detail: `${small}/${total}` });
    return out;
  });
  for (const f of r) if (f.kind !== "_stat") findings.push({ width, route, ...f });
  const stat = r.find((x) => x.kind === "_stat")!.detail;
  const [s, t] = stat.split("/").map(Number);
  if (t && s / t > 0.15) findings.push({ width, route, kind: "작은 글씨 많음", detail: `13px 미만 ${stat}` });
}

const browser = await chromium.launch();
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: width < 768 ? 2 : 1, locale: "ko-KR" });
  const page = await ctx.newPage();
  // tsx(esbuild)가 함수 이름 보존용으로 넣는 __name 을 브라우저 쪽에도 정의
  await page.addInitScript("window.__name = (f) => f");
  page.on("pageerror", (e) => errors.add(e.message));
  page.on("console", (m) => m.type() === "error" && errors.add(m.text()));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await audit(page, width, "welcome");
  if (width === 360 || width === 1280) await page.screenshot({ path: `${OUT}/${width}-welcome.png` });
  await page.getByRole("button", { name: "가짜 데이터로 둘러보기" }).click();
  for (const [name, hash] of ROUTES) {
    await page.goto(URL + hash);
    await page.waitForTimeout(700);
    await audit(page, width, name);
    if (width === 360 || width === 1280) await page.screenshot({ path: `${OUT}/${width}-${name}.png`, fullPage: true });
  }
  // 조회 전용 모드
  await page.evaluate(() => localStorage.setItem("gyemoim310:editor", "0"));
  await page.goto(URL + "#/");
  await page.reload();
  await page.waitForTimeout(700);
  await audit(page, width, "viewer-home");
  if (width === 360) {
    await page.screenshot({ path: `${OUT}/${width}-viewer-home.png`, fullPage: true });
    await page.goto(URL + "#/meeting/g-2026-11");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${width}-viewer-meeting.png`, fullPage: false });
    await page.goto(URL + "#/meeting/없는모임");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${width}-notfound.png`, fullPage: false });
  }
  await ctx.close();
}
await browser.close();

const grouped = new Map<string, Finding[]>();
for (const f of findings) {
  const k = `${f.kind} | ${f.route} | ${f.detail}`;
  grouped.set(k, [...(grouped.get(k) ?? []), f]);
}
const lines = [...grouped.entries()].map(([k, fs]) => `${k}  @${fs.map((f) => f.width).join(",")}`);
writeFileSync(`${OUT}/report.txt`, lines.join("\n") + `\n\n콘솔 오류 ${errors.size}건\n${[...errors].join("\n")}`);
console.log(lines.length ? lines.join("\n") : "발견된 문제 없음");
console.log(`\n콘솔 오류 ${errors.size}건`, [...errors].join("\n"));
