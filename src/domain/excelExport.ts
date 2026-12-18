/**
 * 엑셀(.xlsx) 내보내기 — 기존 엑셀과 비슷한 배치 (종합 / 입금내역 / 거래내역 / 모임별 시트)
 * 엑셀에 익숙한 계원도 볼 수 있게
 */
import * as XLSX from "xlsx";
import type { AppData } from "./types";
import { categoryOf } from "./categories";
import { memberFeeStatus } from "./fees";
import { statusAt } from "./members";
import { meetingDues, meetingTotals } from "./settlement";
import { nowYM, ymRange } from "./month";

const STATUS = { active: "활동", paused: "휴면", left: "탈퇴" } as const;
const CATEGORY: Record<string, string> = {
  fee: "회비",
  interest: "이자",
  otherIncome: "기타수입",
  meetingExpense: "모임지출",
  reimburse: "정산송금",
  travelSupport: "교통비",
  vehicle: "차량정산",
  otherExpense: "기타지출",
  safebox: "세이프박스이동",
  unclassified: "확인필요",
};

const safeSheetName = (s: string, used: Set<string>) => {
  let n = s.replace(/[\\/?*[\]:]/g, " ").slice(0, 28);
  while (used.has(n)) n = `${n.slice(0, 26)}_${used.size}`;
  used.add(n);
  return n;
};

export function buildWorkbook(data: AppData, asOf = nowYM()): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  const name = (id?: string) => data.members.find((m) => m.id === id)?.name ?? "";
  const add = (title: string, aoa: unknown[][], cols: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = cols.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(title, used));
  };

  // ── 종합 ──
  const first = data.settings.feeHistory[0]?.from ?? asOf;
  const years: number[] = [];
  for (let y = Number(first.slice(0, 4)); y <= Number(asOf.slice(0, 4)); y++) years.push(y);
  const summary: unknown[][] = [
    [`▣ '${data.settings.clubName}' 종합 납부현황 (${asOf.replace("-", ".")} 기준)`],
    [],
    ["계원", "상태", "가입월", "낸 회비", "내야 할 회비", "미납(-)/선납(+)", ...years.map((y) => `${y}년 입금`)],
  ];
  for (const m of data.members) {
    const s = memberFeeStatus(data, m, asOf);
    const byYear = years.map((y) =>
      data.transactions.filter((t) => t.category === "fee" && t.memberId === m.id && t.datetime.startsWith(String(y))).reduce((a, t) => a + t.amount, 0),
    );
    summary.push([m.name, STATUS[statusAt(m, asOf)], m.joinMonth, s.paid, s.expected, s.diff, ...byYear]);
  }
  add("종합", summary, [10, 6, 9, 12, 12, 14, ...years.map(() => 11)]);

  // ── 입금내역 (기존 엑셀 세부 납부현황 배치: 년도·월 × 계원[납입여부/입금일/입금금액]) ──
  const header1: unknown[] = ["년도", "월"];
  const header2: unknown[] = ["", ""];
  for (const m of data.members) {
    header1.push(m.name, "", "");
    header2.push("납입여부", "입금일시", "입금금액");
  }
  const rows: unknown[][] = [[`▣ '${data.settings.clubName}' 세부 납부현황`], [], header1, header2];
  const txById = new Map(data.transactions.map((t) => [t.id, t]));
  const cell = new Map<string, [string, string, number | ""]>();
  for (const m of data.members) {
    const byTx = new Map<string, string[]>();
    for (const a of data.feeAllocations) if (a.memberId === m.id) byTx.set(a.txId, [...(byTx.get(a.txId) ?? []), a.month]);
    for (const [txId, months] of byTx) {
      const t = txById.get(txId);
      months.sort();
      months.forEach((mo, i) => cell.set(`${m.id}|${mo}`, ["O", i === 0 && t ? t.datetime.slice(0, 10).replace(/-/g, ".") : "", i === 0 && t ? t.amount : ""]));
    }
  }
  for (const mo of ymRange(first, asOf)) {
    const r: unknown[] = [Number(mo.slice(0, 4)), Number(mo.slice(5))];
    for (const m of data.members) r.push(...(cell.get(`${m.id}|${mo}`) ?? ["", "", ""]));
    rows.push(r);
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 6 }, { wch: 4 }, ...data.members.flatMap(() => [{ wch: 7 }, { wch: 11 }, { wch: 9 }])];
  ws["!merges"] = data.members.map((_, i) => ({ s: { r: 2, c: 2 + i * 3 }, e: { r: 2, c: 4 + i * 3 } }));
  ws["!freeze"] = { xSplit: 2, ySplit: 4 };
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName("입금내역", used));

  // ── 거래내역 ──
  const tx: unknown[][] = [["거래일시", "구분", "금액", "거래 후 잔액", "내용", "분류", "계원", "모임", "출처"]];
  for (const t of [...data.transactions].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    tx.push([
      t.datetime.replace("T", " "),
      t.direction === "in" ? "입금" : "출금",
      t.amount,
      t.balanceAfter ?? "",
      t.counterparty ?? "",
      CATEGORY[t.category],
      name(t.memberId),
      data.meetings.find((m) => m.id === t.meetingId)?.name ?? "",
      t.source === "kakaobank" ? "카카오뱅크" : t.source === "excel" ? "엑셀 이관" : "직접 입력",
    ]);
  add("거래내역", tx, [19, 6, 11, 13, 22, 9, 8, 22, 10]);

  // ── 모임별 ──
  for (const m of [...data.meetings].sort((a, b) => b.start.localeCompare(a.start))) {
    const t = meetingTotals(m);
    const aoa: unknown[][] = [[`${m.name}`], [m.dateUnknown ? m.start.slice(0, 7) : `${m.start} ~ ${m.end}`, m.place ?? ""], [], ["일자", "내역", "금액", "결제자", "분류", "비고"]];
    for (const e of [...m.expenses].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")))
      aoa.push([e.date ?? "", e.item, e.amount, e.payer === "club" ? "모임통장" : name(e.payer), categoryOf(e.category).label, e.note ?? ""]);
    aoa.push(["합계", "", t.expenses]);
    aoa.push([], ["※모임비용정산 (모임통장 → 계원)", "", "개인결제", "교통비", "차량·기타", "합계"]);
    for (const d of meetingDues(m)) aoa.push([name(d.memberId), "", d.personal, d.travel, d.vehicle + d.other, d.total]);
    if (m.travelSupports.length) {
      aoa.push([], ["※교통비지원", "출발 ↔ 도착", "왕복km", "계산", "지급"]);
      for (const s of m.travelSupports) aoa.push([name(s.memberId), [s.from, s.to].filter(Boolean).join(" ↔ "), s.roundTripKm ?? "", s.calculated ?? "", s.paid]);
    }
    if (m.vehicles.length) {
      aoa.push([], ["※차량제공 정산", "구간", "km", "톨비", "연료비"]);
      for (const v of m.vehicles) {
        for (const l of v.legs) aoa.push([name(v.memberId), `${l.from} → ${l.to}`, l.km, l.toll, l.fuel ?? ""]);
        aoa.push([name(v.memberId), "지급", "", "", v.paid, v.note ?? ""]);
      }
    }
    aoa.push([], ["총 비용", "", t.total], ["참석", `${m.attendeeIds.length}명`, m.attendeeIds.length ? Math.round(t.total / m.attendeeIds.length) : ""]);
    add(m.name, aoa, [12, 26, 11, 10, 10, 20]);
  }
  return wb;
}

export function workbookBytes(data: AppData): Uint8Array<ArrayBuffer> {
  return new Uint8Array(XLSX.write(buildWorkbook(data), { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}
