import { describe, expect, it } from "vitest";
import { importBankRows } from "../src/import/importBank";
import { pendingReviews, resolveReview } from "../src/import/review";
import { matchMember } from "../src/domain/members";
import { memberFeeStatus } from "../src/domain/fees";
import { FAKE_OPENING, fakeBankRows, fakeData } from "../src/demo/fake";

const NOW = "2026-12-01T09:00:00";
const run = (rows = fakeBankRows(), data = fakeData()) => importBankRows(data, rows, { now: NOW });
const txBy = (data: ReturnType<typeof run>["data"], content: string, amount?: number) =>
  data.transactions.find((t) => t.counterparty === content && (amount == null || t.amount === amount))!;
const monthsOf = (data: ReturnType<typeof run>["data"], memberId: string) =>
  data.feeAllocations.filter((a) => a.memberId === memberId).map((a) => a.month).sort();

describe("계원 이름 매칭", () => {
  const { members } = fakeData();
  it.each([
    ["김철수", "f1", "name"],
    ["철수", "f1", "alias"],
    ["이*희", "f2", "masked"],
    ["박민수 회비", "f3", "contains"],
    ["회비(최지훈)", "f4", "contains"],
    ["홍길동", null, "none"],
  ])("%s → %s", (text, id, how) => {
    const r = matchMember(text, members);
    expect(r.memberId).toBe(id);
    expect(r.how).toBe(how);
  });
  it("마스킹이 여러 명과 맞으면 자동 지정하지 않는다", () => {
    const ms = [...members, { ...members[0], id: "x", name: "김철호", aliases: [] }];
    const r = matchMember("김*", ms);
    expect(r.memberId).toBeNull();
  });
});

describe("카카오뱅크 가져오기 — 가짜 샘플 20건", () => {
  const { data, summary } = run();

  it("요약", () => {
    expect(summary.newCount).toBe(20);
    expect(summary.fee.count).toBe(7);
    expect(summary.interest.count).toBe(2);
    expect(summary.meetingExpense.count).toBe(5);
    expect(summary.settlements).toBe(2);
    expect(summary.needsReview).toBe(4);
    expect(summary.balance.ok).toBe(true);
    expect(summary.text).toBe(
      "새 거래 20건 · 회비 7건 자동 반영 · 지출 5건 모임 배정 · 정산 송금 2건 확인 · 이자 2건 · 확인 필요 4건 · 잔액 일치 ✓",
    );
  });

  it("기준 잔고를 첫 거래에서 자동 계산", () => {
    expect(data.settings.openingBalance).toEqual({ datetime: "2026-10-05T09:12:33", amount: FAKE_OPENING, auto: true });
  });

  it("회비: 여러 달치는 가장 오래된 미납월부터 채운다", () => {
    expect(monthsOf(data, "f3")).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]); // 9만원 → 10~12월
    expect(monthsOf(data, "f4")).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(monthsOf(data, "f8")).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]); // 미납 8·9월부터
    expect(monthsOf(data, "f2")).toEqual(["2026-08", "2026-09", "2026-10"]); // 이*희
    expect(monthsOf(data, "f7")).toEqual(["2026-08", "2026-09", "2026-10"]); // 별칭 '서준'
  });

  it("휴면 계원은 휴면 기간 회비를 기대하지 않는다", () => {
    const st = memberFeeStatus(data, data.members.find((m) => m.id === "f6")!, "2026-11");
    expect(st.expectedMonths).toBe(2);
    expect(st.diff).toBe(0);
  });

  it("출금: 모임 기간(±1일) 카드 결제는 모임 지출로, 가맹점명으로 분류", () => {
    const m = data.meetings[0];
    const auto = m.expenses.filter((e) => e.txId);
    expect(auto.map((e) => [e.item, e.category, e.payer])).toEqual([
      ["GS25 가평역점", "convenience", "club"],
      ["스타벅스 가평DT점", "cafe", "club"],
      ["가평농협하나로마트", "grocery", "club"],
      ["다슬기식당", "meal", "club"],
      ["가평주유소", "transport", "club"],
    ]);
  });

  it("계원에게 보낸 돈: 정산표 금액과 같으면 자동 완료", () => {
    expect(txBy(data, "이영희", 150000)).toMatchObject({ category: "reimburse", review: "auto", meetingId: "g-2026-11" });
    const kim = txBy(data, "김철수", 20000);
    expect(kim).toMatchObject({ category: "travelSupport", review: "auto" });
    expect(data.meetings[0].travelSupports.find((t) => t.memberId === "f1")!.txId).toBe(kim.id);
  });

  it("확인 필요: 회비 배수 아님 / 모르는 입금자 / 정산액 불일치 / 모임 밖 지출", () => {
    const p = pendingReviews(data);
    expect(p.map((t) => t.counterparty).sort()).toEqual(["박민수", "정해진", "쿠팡", "홍길동"].sort());
    expect(txBy(data, "정해진").suggestion).toEqual({ memberId: "f5", category: "fee" });
    expect(txBy(data, "박민수", 33000).reviewReason).toContain("정산액");
  });
});

describe("중복 방지·잔액 검증", () => {
  it("같은 파일을 다시 올리면 새 거래 0건", () => {
    const first = run();
    const again = importBankRows(first.data, fakeBankRows(), { now: NOW });
    expect(again.summary.newCount).toBe(0);
    expect(again.summary.duplicateCount).toBe(20);
    expect(again.data.feeAllocations.length).toBe(first.data.feeAllocations.length);
  });

  it("기간이 겹치는 파일: 새 거래만 추가, 최신 거래가 위인 파일도 OK", () => {
    const rows = fakeBankRows();
    const part1 = run(rows.slice(0, 12));
    const part2 = importBankRows(part1.data, rows.slice(8).reverse(), { now: NOW });
    expect(part2.summary.newCount).toBe(8);
    expect(part2.summary.duplicateCount).toBe(4);
    expect(part2.summary.balance.ok).toBe(true);
  });

  it("잔액이 어긋나면 어느 거래부터 틀렸는지 알려준다", () => {
    const rows = fakeBankRows();
    rows[13].balanceAfter! -= 1000; // 다슬기식당 거래 후 잔액이 은행 기록과 다름
    for (let i = 14; i < rows.length; i++) rows[i].balanceAfter! -= 1000;
    const { summary, data } = run(rows);
    expect(summary.balance.ok).toBe(false);
    expect(summary.text).toContain("잔액 불일치");
    const bad = data.transactions.find((t) => t.id === summary.balance.firstBreak!.txId)!;
    expect(bad.counterparty).toBe("다슬기식당");
    expect(summary.balance.firstBreak!.expected - summary.balance.firstBreak!.actual).toBe(1000);
  });
});

describe("확인 필요함 처리 + 규칙 학습", () => {
  it("모르는 입금자를 계원으로 지정하면 회비 배분 + 다음부터 자동", () => {
    const { data } = run();
    const hong = txBy(data, "홍길동");
    const r = resolveReview(data, hong.id, { category: "fee", memberId: "f5" }, { now: NOW });
    expect(r.data.transactions.find((t) => t.id === hong.id)).toMatchObject({ review: "confirmed", category: "fee", memberId: "f5" });
    expect(r.data.learnedRules).toContainEqual(expect.objectContaining({ match: "홍길동", set: { memberId: "f5" } }));

    const next = importBankRows(r.data, [
      { row: 1, datetime: "2026-12-05T10:00:00", direction: "in", amount: 30000, balanceAfter: undefined, bankType: "이체", content: "홍길동" },
    ], { now: NOW });
    expect(next.added[0]).toMatchObject({ category: "fee", memberId: "f5", review: "auto" });
  });

  it("지출 분류를 지정하면 같은 가맹점은 다음부터 자동", () => {
    const { data } = run();
    const cp = txBy(data, "쿠팡");
    const r = resolveReview(data, cp.id, { category: "otherExpense" }, { now: NOW });
    const next = importBankRows(r.data, [
      { row: 1, datetime: "2026-12-20T10:00:00", direction: "out", amount: 9900, bankType: "체크카드", content: "쿠팡" },
    ], { now: NOW });
    expect(next.added[0]).toMatchObject({ category: "otherExpense", review: "auto" });
  });

  it("정산액과 다른 송금을 모임 교통비로 지정", () => {
    const { data } = run();
    const p = txBy(data, "박민수", 33000);
    const r = resolveReview(data, p.id, { category: "travelSupport", memberId: "f3", meetingId: "g-2026-11", learn: false });
    expect(r.data.transactions.find((t) => t.id === p.id)!.review).toBe("confirmed");
    expect(r.data.learnedRules).toHaveLength(0);
    expect(pendingReviews(r.data)).toHaveLength(3);
  });

  it("회비 배수가 아닌 금액(45,000원)을 회비로 확정하면 1개월 + 다음 달 일부 납부", () => {
    const { data } = run();
    const t = txBy(data, "정해진");
    const r = resolveReview(data, t.id, { category: "fee", memberId: "f5", learn: false });
    expect(r.data.transactions.find((x) => x.id === t.id)!.review).toBe("confirmed");
    expect(r.data.feeAllocations.filter((a) => a.txId === t.id).map((a) => [a.month, a.amount])).toEqual([
      ["2026-10", 30000],
      ["2026-11", 15000],
    ]);
    // 다음 입금 3만원은 11월 나머지 1.5만 + 12월 일부 1.5만이 아니라, 자동 분류이므로 11월 나머지만 채우고 남는 1.5만 → 확인 필요
    const next = importBankRows(r.data, [
      { row: 1, datetime: "2026-12-03T10:00:00", direction: "in", amount: 15000, bankType: "이체", content: "정해진" },
    ], { now: NOW });
    expect(next.added[0].review).toBe("needsReview"); // 1.5만원은 회비 배수가 아님
  });

  it("분류를 바꾸면 이전 회비 배분은 지워진다", () => {
    const { data } = run();
    const t = txBy(data, "김철수", 30000);
    const before = data.feeAllocations.filter((a) => a.txId === t.id).length;
    expect(before).toBe(1);
    const r = resolveReview(data, t.id, { category: "otherIncome", learn: false });
    expect(r.data.feeAllocations.filter((a) => a.txId === t.id)).toHaveLength(0);
  });
});
