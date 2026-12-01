import { describe, expect, it } from "vitest";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { maskName, publicExport } from "../src/domain/publish";
import { memberFeeStatus } from "../src/domain/fees";
import { checkBalance } from "../src/domain/balance";

const base = () => {
  const d = importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;
  d.settings.bank = { name: "카카오뱅크 모임통장", accountNo: "3333-00-1234567", holder: "김철수" };
  d.members[0].bankAccount = "농협 123-4567";
  d.receipts.push({ id: "r1", mime: "image/jpeg", dataUrl: "data:image/jpeg;base64,AAAA" });
  d.transactions[0].memo = "개인 메모";
  return d;
};

describe("공개용 내보내기", () => {
  it("계좌번호·영수증·이력·학습 규칙·메모를 빼고, 확인 전 거래는 내용만 가린다", () => {
    const p = publicExport(base());
    const json = JSON.stringify(p);
    expect(json).not.toContain("3333-00-1234567");
    expect(json).not.toContain("농협 123-4567");
    expect(json).not.toContain("개인 메모");
    expect(json).not.toContain("data:image");
    expect(p.auditLog).toEqual([]);
    expect(p.learnedRules).toEqual([]);
    expect(p.transactions.filter((t) => t.review === "needsReview").every((t) => t.counterparty === "확인 중인 거래")).toBe(true);
    expect(json).not.toContain("홍길동"); // 계원 아닌 입금자 이름
    expect(json).not.toContain("쿠팡"); // 확인 전 거래 내용
  });

  it("회비 계산·잔고는 그대로", () => {
    const src = base();
    const p = publicExport(src);
    for (const m of src.members) expect(memberFeeStatus(p, p.members.find((x) => x.id === m.id)!, "2026-11").diff).toBe(memberFeeStatus(src, m, "2026-11").diff);
    expect(checkBalance(p)).toEqual(checkBalance(src)); // 잔액 일치 ✓ 그대로
  });

  it("이름 가리기 옵션", () => {
    expect(maskName("홍길동")).toBe("홍*동");
    expect(maskName("남궁민수")).toBe("남**수");
    const p = publicExport(base(), { maskNames: true });
    expect(p.members.map((m) => m.name)).toContain("김*수");
    expect(JSON.stringify(p)).not.toContain("김철수");
  });
});
