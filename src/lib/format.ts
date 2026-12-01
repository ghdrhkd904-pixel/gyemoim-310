import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

/** 1,234,000원 */
export const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
/** 숫자만 1,234,000 */
export const num = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** +30,000원 / -12,000원 */
export const signedWon = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${num(Math.abs(n))}원`;

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** 2026.01.02(금) */
export function date(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const dow = DOW[new Date(y, m - 1, d).getDay()];
  return `${y}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")}(${dow})`;
}
/** 11.14(토) — 올해면 연도 생략 */
export function shortDate(iso: string, thisYear = new Date().getFullYear()) {
  const full = date(iso);
  return iso.startsWith(String(thisYear)) ? full.slice(5) : full;
}
export const time = (iso: string) => iso.slice(11, 16);
/** 2026년 1월 */
export const monthLabel = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5, 7))}월`;
export const monthShort = (ym: string) => `${Number(ym.slice(5, 7))}월`;

/** 아바타용 짧은 이름: '홍길동' → '길동' */
export const shortName = (name: string) => (name.length >= 3 ? name.slice(-2) : name);

/** 계원별 고정 색 (아바타) — 입금·출금 의미색(파랑·빨강)과 겹치지 않게 */
const AVATAR = ["#5B8DEF", "#00A6B4", "#7B61FF", "#FF8A3D", "#03B26C", "#E0569B", "#B3742E", "#4E5968"];
export function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}
