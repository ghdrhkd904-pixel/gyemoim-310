/**
 * GitHub Pages 배포용 묶음 만들기
 *   dist/            웹 버전 (index.html + assets)
 *   dist/offline.html  파일 1개짜리 버전 (설정 → '공유용 파일 만들기'가 이걸 바탕으로 자료를 넣음)
 *   dist/data.json   public/data.json 이 있으면 같이 (계원이 링크로 보는 자료)
 * 그리고 내려받기용 '310계모임회계.html' (자료 없이 앱만) 도 dist-single 에 남김
 */
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, statSync } from "node:fs";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
run("npx vite build");
run("npx vite build --mode single");
copyFileSync("dist-single/index.html", "dist/offline.html");
copyFileSync("dist-single/index.html", "dist-single/310계모임회계.html");
const kb = (f) => `${Math.round(statSync(f).size / 1024).toLocaleString()}KB`;
console.log(`\n✅ dist/ 준비 완료 — offline.html ${kb("dist/offline.html")}`);
console.log(existsSync("dist/data.json") ? `   data.json 포함 (${kb("dist/data.json")})` : "   data.json 없음 → 링크를 연 계원은 '데이터 파일 불러오기' 화면을 보게 됨");
