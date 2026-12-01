import { Plus } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { feeAt, memberFeeStatus } from "../../domain/fees";
import { nowYM } from "../../domain/month";
import { statusAt } from "../../domain/members";
import type { Member, Transaction } from "../../domain/types";
import { applyClassification } from "../../import/apply";
import { cn, date, monthShort, num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { DiffBadge } from "./FeesPage";

const SOURCE = { kakaobank: "카카오뱅크", excel: "엑셀 기록", manual: "직접 입력" } as const;

export function MemberFeeSheet({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const data = useData();
  const { canEdit, update, toast } = useStore();
  const [adding, setAdding] = useState(false);
  const today = nowYM();
  if (!member) return <Sheet open={false} onOpenChange={onClose} title="">{null}</Sheet>;

  const st = memberFeeStatus(data, member, today);
  const status = statusAt(member, today);
  const fee = feeAt(data.settings, today);
  const payments = data.transactions
    .filter((t) => t.category === "fee" && t.memberId === member.id)
    .sort((a, b) => b.datetime.localeCompare(a.datetime));
  const allocsByTx = new Map<string, string[]>();
  for (const a of data.feeAllocations) if (a.memberId === member.id) allocsByTx.set(a.txId, [...(allocsByTx.get(a.txId) ?? []), a.month]);
  const statusNote = member.statusHistory.filter((h) => h.note).at(-1)?.note;

  return (
    <Sheet
      open={!!member}
      onOpenChange={(o) => {
        if (!o) {
          setAdding(false);
          onClose();
        }
      }}
      title={
        <span className="flex items-center gap-3">
          <Avatar id={member.id} name={member.name} size={40} />
          {member.name}
        </span>
      }
    >
      <div className="mt-2 flex items-center justify-between rounded-[16px] bg-fill px-5 py-4">
        <div>
          <div className="text-[14px] text-ink-3">낸 회비</div>
          <div className="num text-[22px] font-bold">{won(st.paid)}</div>
          <div className="num text-[13px] text-ink-3">
            내야 할 회비 {won(st.expected)} ({st.expectedMonths}달)
          </div>
        </div>
        <DiffBadge diff={st.diff} status={status} fee={fee} />
      </div>
      {statusNote && <p className="mt-3 rounded-[12px] bg-warn-soft px-4 py-3 text-[14px] leading-relaxed text-[#8a5300]">{statusNote}</p>}

      {status === "active" && st.unpaidMonths.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-[15px] font-bold">아직 안 낸 달</div>
          <div className="flex flex-wrap gap-1.5">
            {st.unpaidMonths.slice(-24).map((m) => (
              <Badge key={m} tone="out">
                {m.slice(2, 4)}년 {monthShort(m)}
              </Badge>
            ))}
            {st.unpaidMonths.length > 24 && <Badge>외 {st.unpaidMonths.length - 24}달</Badge>}
          </div>
        </div>
      )}

      <div className="mt-6 mb-1 flex items-center justify-between">
        <span className="text-[15px] font-bold">입금 기록 {payments.length}건</span>
        {canEdit && !adding && (
          <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
            <Plus size={16} /> 직접 입력
          </Button>
        )}
      </div>
      {adding && (
        <ManualFeeForm
          onCancel={() => setAdding(false)}
          onSave={(dt, amount) => {
            update(
              (d) => {
                const next = structuredClone(d);
                const id = `m-${Date.now().toString(36)}`;
                const tx: Transaction = {
                  id,
                  hash: id,
                  datetime: `${dt}T12:00:00`,
                  direction: "in",
                  amount,
                  source: "manual",
                  category: "fee",
                  memberId: member.id,
                  counterparty: member.name,
                  review: "confirmed",
                };
                next.transactions.push(tx);
                applyClassification(next, tx, { category: "fee", memberId: member.id, review: "confirmed" });
                tx.review = "confirmed";
                next.transactions.sort((a, b) => a.datetime.localeCompare(b.datetime));
                return next;
              },
              { action: "회비 직접 입력", entity: `member:${member.id}`, detail: `${member.name} ${won(amount)} (${dt})` },
            );
            setAdding(false);
            toast(`${member.name} ${won(amount)} 입금을 기록했어요`);
          }}
        />
      )}
      <ul className="divide-y divide-line/70">
        {payments.slice(0, 60).map((t) => {
          const months = (allocsByTx.get(t.id) ?? []).sort();
          return (
            <li key={t.id} className="flex items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{date(t.datetime)}</div>
                <div className="truncate text-[13px] text-ink-3">
                  {SOURCE[t.source]}
                  {months.length > 0 && ` · ${months.length === 1 ? `${months[0].slice(2, 4)}년 ${monthShort(months[0])}분` : `${months[0].slice(2, 4)}.${months[0].slice(5)}~${months.at(-1)!.slice(2, 4)}.${months.at(-1)!.slice(5)} ${months.length}달분`}`}
                </div>
              </div>
              <span className={cn("num text-[16px] font-bold text-in")}>+{num(t.amount)}원</span>
            </li>
          );
        })}
      </ul>
      {payments.length === 0 && <p className="py-8 text-center text-[15px] text-ink-3">아직 입금 기록이 없어요</p>}
    </Sheet>
  );
}

function ManualFeeForm({ onSave, onCancel }: { onSave: (date: string, amount: number) => void; onCancel: () => void }) {
  const [dt, setDt] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("30000");
  const n = Number(amount.replace(/[^\d]/g, ""));
  return (
    <div className="my-3 rounded-[16px] bg-fill p-4">
      <p className="mb-3 text-[13px] leading-relaxed text-ink-3">
        현금으로 받은 회비처럼 카카오뱅크 내역에 없는 입금만 적어 주세요. 통장 입금은 '카카오뱅크 내역 가져오기'로 자동 반영돼요.
      </p>
      <label className="mb-2 block">
        <span className="mb-1 block text-[14px] font-semibold text-ink-2">입금일</span>
        <input type="date" value={dt} onChange={(e) => setDt(e.target.value)} className="h-12 w-full rounded-[12px] bg-white px-4 text-[16px]" />
      </label>
      <label className="block">
        <span className="mb-1 block text-[14px] font-semibold text-ink-2">금액</span>
        <div className="flex h-12 items-center rounded-[12px] bg-white px-4">
          <input
            inputMode="numeric"
            value={n ? num(n) : ""}
            onChange={(e) => setAmount(e.target.value)}
            className="num w-full bg-transparent text-[16px] outline-none"
            placeholder="30,000"
          />
          <span className="text-ink-3">원</span>
        </div>
      </label>
      <div className="mt-2 flex gap-1.5">
        {[30000, 60000, 90000, 360000].map((v) => (
          <button key={v} onClick={() => setAmount(String(v))} className="h-9 flex-1 rounded-[10px] bg-white text-[13px] font-semibold text-ink-2">
            {v / 10000}만
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          취소
        </Button>
        <Button className="flex-[2]" disabled={!n || !dt} onClick={() => onSave(dt, n)}>
          기록하기
        </Button>
      </div>
    </div>
  );
}
