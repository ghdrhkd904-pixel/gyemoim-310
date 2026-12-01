import type { LearnedRule, Member, MemberStatus, YM } from "./types";
import { ymRange } from "./month";

export function statusAt(member: Member, month: YM): MemberStatus {
  let st: MemberStatus = "active";
  for (const h of member.statusHistory) if (h.from <= month) st = h.status;
  return month < member.joinMonth ? "left" : st;
}

/** 회비를 내야 하는 달 목록 (가입월 ~ to, 휴면·탈퇴 기간 제외) */
export function activeMonths(member: Member, to: YM): YM[] {
  const out: YM[] = [];
  for (const mo of ymRange(member.joinMonth, to)) if (statusAt(member, mo) === "active") out.push(mo);
  return out;
}

export interface MemberMatch {
  memberId: string | null;
  /** 후보가 여러 명이면 모두 */
  candidates: string[];
  how: "rule" | "name" | "alias" | "masked" | "contains" | "none";
}

const clean = (s: string) => s.replace(/\s+/g, "").replace(/[()\[\]]/g, "");

/**
 * 은행 '내용' 칸의 이름 → 계원 매칭.
 * 우선순위: 학습 규칙 > 실명 > 별칭 > 마스킹(김*호) > 내용에 이름 포함("홍길동회비")
 */
export function matchMember(text: string | undefined, members: Member[], rules: LearnedRule[] = []): MemberMatch {
  const none: MemberMatch = { memberId: null, candidates: [], how: "none" };
  if (!text) return none;
  const t = clean(text);
  if (!t) return none;

  const rule = rules.find((r) => r.set.memberId && clean(r.match) === t);
  if (rule?.set.memberId) return { memberId: rule.set.memberId, candidates: [rule.set.memberId], how: "rule" };

  const one = (ids: string[], how: MemberMatch["how"]): MemberMatch | null => {
    const uniq = [...new Set(ids)];
    if (uniq.length === 1) return { memberId: uniq[0], candidates: uniq, how };
    if (uniq.length > 1) return { memberId: null, candidates: uniq, how };
    return null;
  };

  const byName = one(members.filter((m) => clean(m.name) === t).map((m) => m.id), "name");
  if (byName) return byName;
  const byAlias = one(members.filter((m) => m.aliases.some((a) => clean(a) === t)).map((m) => m.id), "alias");
  if (byAlias) return byAlias;

  // 마스킹: '김*호', '김**', '*대호' — '*' 한 글자 대응. 이름 길이도 같아야 함.
  if (t.includes("*")) {
    const masked = t.match(/[가-힣*]{2,4}/)?.[0] ?? t;
    const re = new RegExp("^" + masked.replace(/\*/g, ".") + "$");
    const r = one(members.filter((m) => re.test(clean(m.name))).map((m) => m.id), "masked");
    if (r) return r;
  }

  // '홍길동 회비', '회비홍길동' 처럼 실명이 포함된 경우 (가장 긴 이름 우선)
  const contains = members.filter((m) => t.includes(clean(m.name)));
  if (contains.length) {
    const maxLen = Math.max(...contains.map((m) => m.name.length));
    const r = one(contains.filter((m) => m.name.length === maxLen).map((m) => m.id), "contains");
    if (r) return r;
  }
  return none;
}
