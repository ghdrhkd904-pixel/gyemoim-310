import { ArrowLeft, Tag, Tent, UserRound } from "lucide-react";
import { useState } from "react";
import { Avatar, Card, EmptyState } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { memberName } from "../../domain/selectors";
import type { AppData, Meeting, Transaction, TxCategory } from "../../domain/types";
import { pendingReviews, resolveReview, type Resolution } from "../../import/review";
import { cn, date, num, time } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";

export const CATEGORY_LABEL: Record<TxCategory, string> = {
  fee: "회비",
  interest: "이자",
  otherIncome: "기타 수입",
  meetingExpense: "모임 지출",
  reimburse: "모임 정산 송금",
  travelSupport: "교통비 지급",
  vehicle: "차량 제공 정산",
  otherExpense: "기타 지출",
  safebox: "세이프박스 이동",
  unclassified: "미분류",
};

export function InboxPage() {
  const data = useData();
  const { replace, toast, canEdit } = useStore();
  const list = pendingReviews(data);
  const [picker, setPicker] = useState<{ tx: Transaction; mode: "member" | "meeting" | "category" } | null>(null);
  const [learn, setLearn] = useState(true);

  const resolve = (tx: Transaction, res: Resolution) => {
    const r = resolveReview(data, tx.id, { ...res, learn });
    replace(r.data);
    setPicker(null);
    toast(r.autoResolved ? `처리했어요 · 같은 거래 ${r.autoResolved}건도 함께 정리했어요` : "처리했어요");
  };

  return (
    <div>
      <header className="mb-5 flex items-center gap-1 pt-1">
        <button onClick={() => go("home")} aria-label="뒤로" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-white">
          <ArrowLeft size={24} />
        </button>
        <h1 className="text-[24px] font-bold">확인이 필요한 거래</h1>
      </header>

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon="🎉"
            title="모두 확인했어요"
            body="새로 가져온 거래가 전부 정리됐어요."
            action={
              <Button block variant="secondary" onClick={() => go("home")}>
                홈으로
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <p className="mb-3 px-1 text-[15px] text-ink-3">한 번 골라 주면 같은 이름·가게는 다음부터 자동으로 정리돼요.</p>
          <div className="flex flex-col gap-3">
            {list.map((tx) => (
              <ReviewCard key={tx.id} tx={tx} data={data} disabled={!canEdit} onPick={(mode) => setPicker({ tx, mode })} onResolve={(r) => resolve(tx, r)} />
            ))}
          </div>
          <label className="mt-4 flex h-12 cursor-pointer items-center gap-2.5 px-1 text-[15px] text-ink-2">
            <input type="checkbox" checked={learn} onChange={(e) => setLearn(e.target.checked)} className="h-5 w-5 accent-brand" />
            다음부터 같은 이름·가게는 자동으로 처리
          </label>
        </>
      )}

      {picker && <Picker {...picker} data={data} onClose={() => setPicker(null)} onResolve={(r) => resolve(picker.tx, r)} />}
    </div>
  );
}

function suggestionLabel(data: AppData, tx: Transaction): { label: string; res: Resolution } | null {
  const s = tx.suggestion;
  if (!s?.category) return null;
  const who = memberName(data, s.memberId);
  const mt = data.meetings.find((m) => m.id === s.meetingId);
  if (s.category === "fee" && s.memberId) return { label: `${who} 회비로 처리`, res: { category: "fee", memberId: s.memberId } };
  if (mt && s.memberId) return { label: `${mt.name} 정산으로 처리`, res: { category: s.category, memberId: s.memberId, meetingId: mt.id } };
  if (s.category === "otherExpense") return { label: "기타 지출로 처리", res: { category: "otherExpense" } };
  return null;
}

function ReviewCard({
  tx,
  data,
  disabled,
  onPick,
  onResolve,
}: {
  tx: Transaction;
  data: AppData;
  disabled: boolean;
  onPick: (m: "member" | "meeting" | "category") => void;
  onResolve: (r: Resolution) => void;
}) {
  const sug = suggestionLabel(data, tx);
  const isIn = tx.direction === "in";
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px] text-ink-3">
            {date(tx.datetime)} {time(tx.datetime)}
            {tx.bankType ? ` · ${tx.bankType}` : ""}
          </div>
          <div className="mt-0.5 truncate text-[18px] font-bold">{tx.counterparty || "(내용 없음)"}</div>
        </div>
        <div className={cn("num shrink-0 text-[20px] font-bold", isIn ? "text-in" : "text-out")}>
          {isIn ? "+" : "-"}
          {num(tx.amount)}원
        </div>
      </div>
      {tx.reviewReason && <p className="mt-2 rounded-[12px] bg-fill px-3.5 py-2.5 text-[14px] text-ink-2">{tx.reviewReason}</p>}
      {sug && (
        <Button block size="lg" className="mt-3" disabled={disabled} onClick={() => onResolve(sug.res)}>
          {sug.label}
        </Button>
      )}
      <div className="mt-2 grid grid-flow-col gap-2">
        <Button variant="secondary" size="md" disabled={disabled} onClick={() => onPick("member")}>
          <UserRound size={17} /> 계원
        </Button>
        {!isIn && (
          <Button variant="secondary" size="md" disabled={disabled} onClick={() => onPick("meeting")}>
            <Tent size={17} /> 모임
          </Button>
        )}
        <Button variant="secondary" size="md" disabled={disabled} onClick={() => onPick("category")}>
          <Tag size={17} /> 분류
        </Button>
      </div>
    </Card>
  );
}

function Picker({
  tx,
  mode,
  data,
  onClose,
  onResolve,
}: {
  tx: Transaction;
  mode: "member" | "meeting" | "category";
  data: AppData;
  onClose: () => void;
  onResolve: (r: Resolution) => void;
}) {
  const [memberId, setMemberId] = useState<string | null>(null);
  const isIn = tx.direction === "in";
  const meetings = [...data.meetings].filter((m) => !m.dateUnknown).sort((a, b) => b.start.localeCompare(a.start));
  const near: Meeting | undefined = meetings.find((m) => m.start <= tx.datetime.slice(0, 10));

  const title =
    mode === "member" ? (isIn ? "누가 보낸 돈인가요?" : memberId ? "어떤 돈인가요?" : "누구에게 보낸 돈인가요?") : mode === "meeting" ? "어느 모임에서 쓴 돈인가요?" : "어떤 돈인가요?";

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={title} description={`${tx.counterparty ?? ""} ${isIn ? "+" : "-"}${num(tx.amount)}원`}>
      {mode === "member" && !memberId && (
        <div className="grid grid-cols-2 gap-2 pb-2">
          {data.members.map((m) => (
            <button
              key={m.id}
              onClick={() => (isIn ? onResolve({ category: "fee", memberId: m.id }) : setMemberId(m.id))}
              className="flex h-16 items-center gap-3 rounded-[16px] bg-fill px-3 text-left hover:bg-fill-2"
            >
              <Avatar id={m.id} name={m.name} size={40} />
              <span className="text-[16px] font-semibold">{m.name}</span>
            </button>
          ))}
        </div>
      )}
      {mode === "member" && memberId && (
        <div className="flex flex-col gap-2 pb-2">
          {near && (
            <>
              <Choice title={`${near.emoji} ${near.name} 정산 송금`} sub="개인카드로 먼저 낸 돈 돌려주기" onClick={() => onResolve({ category: "reimburse", memberId, meetingId: near.id })} />
              <Choice title={`${near.emoji} ${near.name} 교통비`} sub="교통비 지원금" onClick={() => onResolve({ category: "travelSupport", memberId, meetingId: near.id })} />
            </>
          )}
          <Choice title="기타 지출" sub="축의금·조의금·정산금 등" onClick={() => onResolve({ category: "otherExpense", memberId })} />
        </div>
      )}
      {mode === "meeting" && (
        <div className="flex flex-col gap-2 pb-2">
          {meetings.length === 0 && <p className="py-6 text-center text-ink-3">등록된 모임이 없어요</p>}
          {meetings.map((m) => (
            <Choice key={m.id} title={`${m.emoji} ${m.name}`} sub={`${date(m.start)} ~ ${date(m.end)}`} onClick={() => onResolve({ category: "meetingExpense", meetingId: m.id })} />
          ))}
        </div>
      )}
      {mode === "category" && (
        <div className="flex flex-col gap-2 pb-2">
          {(isIn ? (["otherIncome", "interest"] as const) : (["otherExpense"] as const)).map((c) => (
            <Choice key={c} title={CATEGORY_LABEL[c]} sub={c === "otherExpense" ? "축의금·조의금·1기 정산금 등" : c === "otherIncome" ? "회비가 아닌 입금" : undefined} onClick={() => onResolve({ category: c })} />
          ))}
        </div>
      )}
    </Sheet>
  );
}

function Choice({ title, sub, onClick }: { title: string; sub?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-16 w-full flex-col justify-center rounded-[16px] bg-fill px-4 py-3 text-left hover:bg-fill-2">
      <span className="text-[16px] font-semibold">{title}</span>
      {sub && <span className="text-[14px] text-ink-3">{sub}</span>}
    </button>
  );
}
