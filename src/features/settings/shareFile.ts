/**
 * 공유용 HTML 파일 만들기 — 배포된 오프라인 버전(offline.html, 파일 1개짜리 앱)에
 * 공개용 자료를 넣어서 내려받기. 카톡으로 보내면 계원은 파일을 열기만 하면 됨(인터넷 없어도 됨).
 */
import type { AppData } from "../../domain/types";
import { EMBED_ID } from "../../store/AppStore";

export class NoOfflineBuildError extends Error {}

export async function buildShareHtml(data: AppData): Promise<string> {
  let html: string;
  try {
    const r = await fetch("./offline.html", { cache: "no-cache" });
    if (!r.ok) throw new Error(String(r.status));
    html = await r.text();
  } catch {
    throw new NoOfflineBuildError("공유용 파일은 배포된 사이트(GitHub Pages)에서 만들 수 있어요.");
  }
  // </script> 등이 자료 안에 있어도 HTML 이 깨지지 않게 '<' 를 이스케이프
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const tag = `<script id="${EMBED_ID}" type="application/json">${json}</script>`;
  // 같은 글자가 앱 코드(이 파일) 안에도 들어 있으므로 '마지막' 위치 = 실제 <body> 의 요소에 넣는다
  const marker = '<div id="root"></div>';
  const at = html.lastIndexOf(marker);
  if (at < 0) throw new NoOfflineBuildError("오프라인 버전 파일 형식이 예상과 달라요.");
  return html.slice(0, at) + tag + html.slice(at);
}
