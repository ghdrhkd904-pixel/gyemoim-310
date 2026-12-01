/**
 * 테스트·샘플용 가짜 데이터 (실존 인물·계좌 아님)
 * 가짜 계모임: 8명, 2026-08 시작, 월 3만원. 2026-11-14~15 가평 캠핑 모임.
 */
import type { AppData } from "../domain/types";
import type { BankRow } from "../import/kakaobank/parse";

export function fakeData(): AppData {
  const members = [
    ["f1", "김철수", ["철수"], "회장"],
    ["f2", "이영희", ["영희"], "부회장"],
    ["f3", "박민수", ["민수"], null],
    ["f4", "최지훈", ["지훈"], null],
    ["f5", "정해진", ["해진"], null],
    ["f6", "강다은", ["다은"], null],
    ["f7", "윤서준", ["서준"], null],
    ["f8", "한도윤", ["도윤"], null],
  ] as const;
  const data: AppData = {
    schemaVersion: 1,
    settings: {
      clubName: "가짜 계모임",
      feeHistory: [{ from: "2026-08", amount: 30000 }],
      generations: [{ name: "1기", from: "2026-08" }],
      travelRules: [{ from: "2026-08", perKm: 100, amount: 10000, rounding: "floor" }],
      vehicleDefaults: { kmPerLiter: 9.3, fuelPrice: 1590 },
      minReserve: 1000000,
      openingBalance: null,
      bank: { name: "카카오뱅크 모임통장" },
    },
    members: members.map(([id, name, aliases, role]) => ({
      id,
      name,
      aliases: [...aliases],
      role,
      joinMonth: "2026-08",
      statusHistory:
        id === "f6"
          ? [
              { from: "2026-08", status: "active" as const },
              { from: "2026-10", status: "paused" as const, note: "해외 근무" },
            ]
          : [{ from: "2026-08", status: "active" as const }],
    })),
    transactions: [],
    feeAllocations: [],
    meetings: [
      {
        id: "g-2026-11",
        name: "가평 캠핑",
        emoji: "🏕️",
        start: "2026-11-14",
        end: "2026-11-15",
        place: "가평",
        attendeeIds: ["f1", "f2", "f3", "f4", "f5"],
        expenses: [
          { id: "e1", date: "2026-11-14", item: "캠핑장", amount: 120000, payer: "f2", category: "lodging", receiptIds: [] },
        ],
        travelSupports: [
          { memberId: "f2", from: "수원역", to: "가평", roundTripKm: 310, calculated: 30000, paid: 30000 },
          { memberId: "f1", from: "서울역", to: "가평", roundTripKm: 236, calculated: 20000, paid: 20000 },
          { memberId: "f3", from: "대전역", to: "가평", roundTripKm: 430, calculated: 40000, paid: 40000 },
        ],
        vehicles: [],
        otherPayouts: [],
      },
    ],
    learnedRules: [],
    receipts: [],
    auditLog: [],
  };
  // 8·9월 회비는 이미 납부된 것으로 (엑셀 이관분 흉내)
  for (const m of data.members) {
    if (m.id === "f8") continue; // 한도윤은 9월분까지 미납
    for (const mo of ["2026-08", "2026-09"]) {
      const id = `x-${m.id}-${mo}`;
      data.transactions.push({
        id,
        hash: id,
        datetime: `${mo}-05T09:00:00`,
        direction: "in",
        amount: 30000,
        source: "excel",
        category: "fee",
        memberId: m.id,
        review: "confirmed",
      });
      data.feeAllocations.push({ txId: id, memberId: m.id, month: mo, amount: 30000 });
    }
  }
  return data;
}

type Spec = [string, "in" | "out", number, string, string, string?];

/** 2026-10-01 ~ 2026-11-30 가짜 카카오뱅크 거래 (시간순). 시작 잔고 2,500,000원 */
export const FAKE_OPENING = 2500000;
const SPECS: Spec[] = [
  ["2026-10-05 09:12:33", "in", 30000, "이체", "김철수"],
  ["2026-10-06 18:40:02", "in", 30000, "이체", "이*희"], // 마스킹 이름
  ["2026-10-10 12:00:00", "in", 90000, "이체", "박민수 회비"], // 3개월치
  ["2026-10-11 08:30:10", "in", 60000, "모임원송금", "최지훈"],
  ["2026-10-15 21:05:44", "in", 45000, "이체", "정해진"], // 회비 배수 아님 → 확인 필요
  ["2026-10-20 10:00:00", "in", 30000, "이체", "홍길동"], // 모르는 사람 → 확인 필요
  ["2026-10-28 13:13:13", "in", 30000, "이체", "서준"], // 별칭
  ["2026-10-31 23:59:59", "in", 1234, "이자", "결산이자"],
  ["2026-11-05 09:12:31", "in", 30000, "이체", "김철수"],
  ["2026-11-07 19:20:00", "in", 120000, "이체", "한도윤"], // 미납 8·9월부터 채움 → 8~11월
  ["2026-11-13 20:10:00", "out", 15000, "체크카드", "GS25 가평역점"], // 모임 하루 전 → 모임 배정
  ["2026-11-14 12:31:00", "out", 18500, "체크카드", "스타벅스 가평DT점"],
  ["2026-11-14 16:02:11", "out", 156000, "체크카드", "가평농협하나로마트"],
  ["2026-11-14 19:45:00", "out", 98000, "체크카드", "다슬기식당"],
  ["2026-11-15 11:20:00", "out", 64000, "체크카드", "가평주유소"],
  ["2026-11-16 10:00:00", "out", 150000, "이체", "이영희"], // 캠핑장 12만 + 교통비 3만 = 정산 일치
  ["2026-11-16 10:01:00", "out", 20000, "이체", "김철수"], // 교통비 일치
  ["2026-11-16 10:02:00", "out", 33000, "이체", "박민수"], // 교통비 4만과 다름 → 확인 필요
  ["2026-11-20 14:00:00", "out", 25000, "체크카드", "쿠팡"], // 모임 기간 아님 → 확인 필요
  ["2026-11-30 23:59:59", "in", 980, "이자", "결산이자"],
];

export function fakeBankRows(): BankRow[] {
  let bal = FAKE_OPENING;
  return SPECS.map(([dt, dir, amt, type, content, memo], i) => {
    bal += dir === "in" ? amt : -amt;
    return {
      row: i + 1,
      datetime: dt.replace(" ", "T"),
      direction: dir,
      amount: amt,
      balanceAfter: bal,
      bankType: type,
      content,
      memo,
    };
  });
}
