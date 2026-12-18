/** 리포트용 계산 (모임 정산 / 월간 입금 공지 / 연간·기수 결산) + 카톡 텍스트 */
import type { AppData, Meeting, YM } from "./types";
import { categoryOf } from "./categories";
import { feeAt, fullyPaidMonths } from "./fees";
import { activeMonths, statusAt } from "./members";
import { meetingSettlement } from "./meetings";
import { balanceAt } from "./meetings";
import { meetingTotals } from "./settlement";
import { ymAdd, ymRange } from "./month";
import { date, monthLabel, num, shortName } from "../lib/format";

const nameOf = (data: AppData, id: string) => data.members.find((m) => m.id === id)?.name ?? id;

// ─────────────────────────── 모임 정산 리포트 ───────────────────────────
export function meetingReport(data: AppData, m: Meeting) {
  const s = meetingSettlement(data, m);
  const cats = new Map<string, number>();
  for (const e of m.expenses) cats.set(e.category, (cats.get(e.category) ?? 0) + e.amount);
  if (s.totals.travel) cats.set("__travel", s.totals.travel);
  if (s.totals.vehicle + s.totals.other) cats.set("__vehicle", s.totals.vehicle + s.totals.other);
  const slices = [...cats.entries()]
    .map(([id, amount]) => {
      const c = id === "__travel" ? { label: "교통비 지원", emoji: "🚆" } : id === "__vehicle" ? { label: "차량 제공", emoji: "🚗" } : categoryOf(id);
      return { id, label: c.label, emoji: c.emoji, amount, pct: s.totals.total ? amount / s.totals.total : 0 };
    })
    .sort((a, b) => b.amount - a.amount);
  const expenses = [...m.expenses].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return { meeting: m, ...s, slices, expenses };
}

export function meetingReportText(data: AppData, m: Meeting): string {
  const r = meetingReport(data, m);
  const L = [`[${data.settings.clubName}] ${m.emoji} ${m.name}`, m.dateUnknown ? "" : `${date(m.start)}${m.end !== m.start ? ` ~ ${date(m.end)}` : ""}${m.place ? ` · ${m.place}` : ""}`, ""];
  L.push(`💰 총 비용 ${num(r.totals.total)}원`);
  if (r.perPerson) L.push(`👥 ${r.people}명 · 1인 ${num(r.perPerson)}원`);
  L.push("", "📊 분류별");
  for (const c of r.slices) L.push(`· ${c.label} ${num(c.amount)}원 (${Math.round(c.pct * 100)}%)`);
  if (r.rows.length) {
    L.push("", "💸 정산 (모임통장 → 계원)");
    for (const row of r.rows) L.push(`· ${shortName(nameOf(data, row.memberId))} ${num(row.total)}원`);
  }
  if (r.before != null && r.after != null) L.push("", `🏦 모임 잔고 ${num(r.before)}원 → ${num(r.after)}원${r.belowReserve ? " ⚠ 최소유지비 미만" : ""}`);
  return L.filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n").trim();
}

// ─────────────────────────── 월간 입금 공지 ───────────────────────────
export function monthlyReport(data: AppData, month: YM) {
  const inMonth = data.transactions.filter((t) => t.datetime.startsWith(month));
  const allocByTx = new Map<string, YM[]>();
  for (const a of data.feeAllocations) allocByTx.set(a.txId, [...(allocByTx.get(a.txId) ?? []), a.month]);
  const fees = inMonth
    .filter((t) => t.category === "fee" && t.direction === "in")
    .sort((a, b) => a.datetime.localeCompare(b.datetime))
    .map((t) => ({ tx: t, name: nameOf(data, t.memberId!), months: (allocByTx.get(t.id) ?? []).sort() }));
  const status = data.members
    .filter((m) => statusAt(m, month) === "active" && m.joinMonth <= month)
    .map((m) => ({ member: m, paid: fullyPaidMonths(data, m.id).has(month) }));
  const others = inMonth.filter((t) => t.category !== "fee" && t.review !== "needsReview");
  // 세이프박스 이동은 같은 통장 안에서 옮긴 돈이라 수입·지출에서 뺌
  const income = inMonth.filter((t) => t.direction === "in" && t.category !== "safebox").reduce((s, t) => s + t.amount, 0);
  const expense = inMonth.filter((t) => t.direction === "out" && t.category !== "safebox").reduce((s, t) => s + t.amount, 0);
  const endBalance = balanceAt(data, `${ymAdd(month, 1)}-01T00:00:00`);
  return {
    month,
    fees,
    feeTotal: fees.reduce((s, f) => s + f.tx.amount, 0),
    status,
    paidCount: status.filter((s) => s.paid).length,
    others,
    income,
    expense,
    endBalance,
    fee: feeAt(data.settings, month),
  };
}

export function monthlyReportText(data: AppData, month: YM): string {
  const r = monthlyReport(data, month);
  const L = [`[${data.settings.clubName}] ${monthLabel(month)} 입금 내역`, ""];
  if (r.fees.length) {
    L.push(`💰 회비 ${r.fees.length}건 · ${num(r.feeTotal)}원`);
    for (const f of r.fees) L.push(`· ${date(f.tx.datetime).slice(5)} ${f.name} ${num(f.tx.amount)}원${f.months.length > 1 ? ` (${f.months.length}달분)` : ""}`);
  } else L.push("이번 달 회비 입금이 없어요.");
  L.push("", `✅ ${monthLabel(month)}분 회비: ${r.status.length}명 중 ${r.paidCount}명 완료`);
  const unpaid = r.status.filter((s) => !s.paid).map((s) => s.member.name);
  if (unpaid.length) L.push(`   아직: ${unpaid.join(", ")}`);
  if (r.others.length) {
    L.push("", "📌 그 밖의 입출금");
    for (const t of r.others) L.push(`· ${date(t.datetime).slice(5)} ${t.counterparty ?? ""} ${t.direction === "in" ? "+" : "-"}${num(t.amount)}원`);
  }
  if (r.endBalance != null) L.push("", `🏦 월말 잔고 ${num(r.endBalance)}원`);
  return L.join("\n");
}

// ─────────────────────────── 연간 / 기수 결산 ───────────────────────────
export interface Period {
  label: string;
  from: YM;
  to: YM;
}

export function periodOptions(data: AppData, today: YM): Period[] {
  const first = data.settings.feeHistory[0]?.from ?? today;
  const years: Period[] = [];
  for (let y = Number(today.slice(0, 4)); y >= Number(first.slice(0, 4)); y--) years.push({ label: `${y}년`, from: `${y}-01`, to: `${y}-12` });
  const gens = [...data.settings.generations].reverse().map((g) => ({ label: `${g.name} (${g.from.replace("-", ".")}~${g.to ? g.to.replace("-", ".") : ""})`, from: g.from, to: g.to ?? today }));
  return [...years, ...gens, { label: "전체 기간", from: first, to: today }];
}

export function periodReport(data: AppData, p: Period, today: YM) {
  const to = p.to > today ? today : p.to;
  const inP = (dt: string) => dt.slice(0, 7) >= p.from && dt.slice(0, 7) <= to;
  const txs = data.transactions.filter((t) => inP(t.datetime) && t.review !== "needsReview");
  const feeIncome = txs.filter((t) => t.category === "fee").reduce((s, t) => s + t.amount, 0);
  const interest = txs.filter((t) => t.category === "interest").reduce((s, t) => s + t.amount, 0);
  const otherIncome = txs.filter((t) => t.category === "otherIncome").reduce((s, t) => s + t.amount, 0);
  const meetings = data.meetings
    .filter((m) => inP(m.start))
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((m) => ({ meeting: m, total: meetingTotals(m).total }));
  const meetingCost = meetings.reduce((s, m) => s + m.total, 0);
  const otherExpense = txs.filter((t) => t.category === "otherExpense").reduce((s, t) => s + t.amount, 0);

  // 연도별 막대 (기간 안의 연도)
  const years: { year: number; fee: number; spend: number }[] = [];
  for (let y = Number(p.from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    const ys = String(y);
    years.push({
      year: y,
      fee: data.transactions.filter((t) => t.category === "fee" && t.datetime.startsWith(ys) && inP(t.datetime)).reduce((s, t) => s + t.amount, 0),
      spend:
        data.meetings.filter((m) => m.start.startsWith(ys) && inP(m.start)).reduce((s, m) => s + meetingTotals(m).total, 0) +
        data.transactions.filter((t) => t.category === "otherExpense" && t.datetime.startsWith(ys) && inP(t.datetime)).reduce((s, t) => s + t.amount, 0),
    });
  }

  // 계원별 납입률
  const months = [...ymRange(p.from, to)];
  const members = data.members
    .map((m) => {
      const act = new Set(activeMonths(m, to).filter((mo) => mo >= p.from));
      const paid = fullyPaidMonths(data, m.id);
      // 이번 달은 아직 기한 전이므로 냈을 때만 셈
      const due = months.filter((mo) => act.has(mo) && (mo < today || paid.has(mo)));
      const done = due.filter((mo) => paid.has(mo)).length;
      return { member: m, due: due.length, done, rate: due.length ? done / due.length : null };
    })
    .filter((r) => r.due > 0);

  return {
    period: { ...p, to },
    income: { fee: feeIncome, interest, other: otherIncome, total: feeIncome + interest + otherIncome },
    expense: { meetings: meetingCost, other: otherExpense, total: meetingCost + otherExpense },
    meetings,
    years,
    members,
    startBalance: balanceAt(data, `${p.from}-01T00:00:00`),
    endBalance: balanceAt(data, `${ymAdd(to, 1)}-01T00:00:00`),
  };
}

export function periodReportText(data: AppData, p: Period, today: YM): string {
  const r = periodReport(data, p, today);
  const L = [`[${data.settings.clubName}] ${p.label} 결산`, `${monthLabel(r.period.from)} ~ ${monthLabel(r.period.to)}`, ""];
  L.push(`➕ 수입 ${num(r.income.total)}원 (회비 ${num(r.income.fee)}${r.income.interest ? ` · 이자 ${num(r.income.interest)}` : ""}${r.income.other ? ` · 기타 ${num(r.income.other)}` : ""})`);
  L.push(`➖ 지출 ${num(r.expense.total)}원 (모임 ${r.meetings.length}번 ${num(r.expense.meetings)}${r.expense.other ? ` · 기타 ${num(r.expense.other)}` : ""})`);
  if (r.meetings.length) {
    L.push("", "🏕️ 모임");
    for (const m of r.meetings) L.push(`· ${m.meeting.name} ${num(m.total)}원`);
  }
  L.push("", "✅ 계원별 납입률");
  for (const m of r.members) L.push(`· ${m.member.name} ${Math.round((m.rate ?? 0) * 100)}% (${m.done}/${m.due}달)`);
  if (r.endBalance != null) L.push("", `🏦 기간 말 잔고 ${num(r.endBalance)}원`);
  return L.join("\n");
}
