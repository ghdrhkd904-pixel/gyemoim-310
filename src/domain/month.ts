import type { ISODate, YM } from "./types";

export const ym = (y: number, m: number): YM => `${y}-${String(m).padStart(2, "0")}`;

export function ymAdd(s: YM, n: number): YM {
  const [y, m] = s.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return ym(Math.floor(t / 12), (t % 12) + 1);
}

export function* ymRange(from: YM, to: YM): Generator<YM> {
  for (let cur = from; cur <= to; cur = ymAdd(cur, 1)) yield cur;
}

export const toYM = (isoDateOrTime: string): YM => isoDateOrTime.slice(0, 7);

export function nowYM(d = new Date()): YM {
  return ym(d.getFullYear(), d.getMonth() + 1);
}

/** 'YYYY-MM-DD' 에 일수 더하기 (타임존 영향 없게 UTC 사용) */
export function addDays(date: ISODate, n: number): ISODate {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  const p = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((p(b) - p(a)) / 86400000);
}
