import { useEffect, useState } from "react";

export type Route = "home" | "fees" | "meetings" | "meeting" | "reports" | "settings" | "inbox";
const ROUTES: Route[] = ["home", "fees", "meetings", "meeting", "reports", "settings", "inbox"];

function parse(): { route: Route; param?: string } {
  const [r, param] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/") as [Route, string?];
  return ROUTES.includes(r) ? { route: r, param: param ? decodeURIComponent(param) : undefined } : { route: "home" };
}

/** 해시 기반 이동 (#/fees, #/meeting/g-2026-11) — GitHub Pages·단일 HTML 파일에서도 뒤로가기 동작 */
export function useRoute() {
  const [state, setState] = useState(parse);
  useEffect(() => {
    const on = () => {
      const next = parse();
      setState((prev) => {
        // 다른 화면으로 갈 때만 맨 위로 (같은 화면 안에서 항목만 바뀌면 스크롤 유지)
        if (prev.route !== next.route || next.route === "meeting") window.scrollTo(0, 0);
        return next;
      });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return state;
}

export const go = (r: Route, param?: string) => (location.hash = r === "home" ? "/" : `/${r}${param ? `/${encodeURIComponent(param)}` : ""}`);
