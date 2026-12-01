/**
 * 공개용 내보내기 — GitHub Pages(누구나 링크로 볼 수 있음)나 카톡 공유 파일에 넣기 전에
 * 계좌번호·영수증 사진·변경 이력·학습 규칙·메모 등 민감한 정보를 뺀다.
 */
import type { AppData } from "./types";

export interface PublishOptions {
  /** 이름 가운데 글자 가리기 (홍길동 → 홍*동) */
  maskNames?: boolean;
}

export const maskName = (n: string) => (n.length <= 1 ? n : n.length === 2 ? `${n[0]}*` : `${n[0]}${"*".repeat(n.length - 2)}${n.at(-1)}`);

export function publicExport(input: AppData, opts: PublishOptions = {}): AppData {
  const d: AppData = structuredClone(input);
  d.exportedAt = new Date().toISOString();
  d.settings.bank = { name: d.settings.bank.name };
  delete d.settings.share;
  d.receipts = [];
  d.auditLog = [];
  d.learnedRules = [];
  for (const m of d.members) {
    delete m.bankAccount;
    if (opts.maskNames) {
      m.name = maskName(m.name);
      m.aliases = [];
    }
  }
  for (const m of d.meetings) for (const e of m.expenses) e.receiptIds = [];
  const memberNames = new Set(input.members.flatMap((m) => [m.name, ...m.aliases]));
  for (const t of d.transactions) {
    delete t.memo;
    delete t.suggestion;
    delete t.reviewReason;
    // 계원이 아닌 사람 이름(외부 입금자)이 은행 '내용'에 남지 않도록
    if (t.direction === "in" && t.counterparty && !memberNames.has(t.counterparty) && t.category !== "interest") t.counterparty = t.memberId ? undefined : "입금";
    if (opts.maskNames && t.counterparty && memberNames.has(t.counterparty)) t.counterparty = maskName(t.counterparty);
  }
  // 아직 분류 안 된 거래는 내용만 가림 (빼면 은행 잔액 흐름이 끊겨 '잔액 불일치'로 보임)
  for (const t of d.transactions)
    if (t.review === "needsReview") {
      t.counterparty = "확인 중인 거래";
      delete t.memberId;
      delete t.bankType;
    }
  return d;
}
