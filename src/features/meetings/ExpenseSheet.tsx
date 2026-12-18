import { Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Chip, Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { EXPENSE_CATEGORIES } from "../../domain/categories";
import { addReceipt, deleteExpense, saveExpense } from "../../domain/meetings";
import { addDays } from "../../domain/month";
import type { Expense, Meeting } from "../../domain/types";
import { expenseCategoryOf } from "../../import/classify";
import { compressImage } from "../../lib/image";
import { cn, shortDate, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { ReceiptThumb, ReceiptViewer, type ReceiptRef } from "./Receipts";

/** 여행 중 휴대폰으로 빠르게 지출 입력 */
export function ExpenseSheet({ open, onOpenChange, meeting: m, expense }: { open: boolean; onOpenChange: (o: boolean) => void; meeting: Meeting; expense?: Expense }) {
  const data = useData();
  const { update, toast } = useStore();
  const [amount, setAmount] = useState<number | null>(null);
  const [item, setItem] = useState("");
  const [category, setCategory] = useState("etc");
  const [catTouched, setCatTouched] = useState(false);
  const [payer, setPayer] = useState<string>("club");
  const [day, setDay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [receipts, setReceipts] = useState<ReceiptRef[]>([]);
  const [viewing, setViewing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const fromBank = !!expense?.txId;

  const days: string[] = [];
  if (!m.dateUnknown) for (let d = m.start; d <= m.end && days.length < 10; d = addDays(d, 1)) days.push(d);
  const todayIso = new Date().toISOString().slice(0, 10);

  const reset = (e?: Expense) => {
    setAmount(e?.amount ?? null);
    setItem(e?.item ?? "");
    setCategory(e?.category ?? "etc");
    setCatTouched(!!e);
    setPayer(e?.payer ?? "club");
    setDay(e ? e.date ?? null : days.includes(todayIso) ? todayIso : days[0] ?? null);
    setNote(e?.note ?? "");
    setReceipts((e?.receiptIds ?? []).filter((id) => data.receipts.some((r) => r.id === id)).map((id) => ({ id })));
  };
  useEffect(() => {
    if (open) reset(expense);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense?.id]);

  const people = [...new Set([...m.attendeeIds, ...m.expenses.map((e) => e.payer).filter((p) => p !== "club")])]
    .map((id) => data.members.find((x) => x.id === id))
    .filter(Boolean) as typeof data.members;

  const save = (again: boolean) => {
    if (!amount || !item.trim()) return;
    update(
      (d) => {
        let next = d;
        const ids: string[] = [];
        for (const r of receipts) {
          if (r.id) ids.push(r.id);
          else if (r.dataUrl) {
            const res = addReceipt(next, r.dataUrl);
            next = res.data;
            ids.push(res.id);
          }
        }
        return saveExpense(next, m.id, { date: day, item: item.trim(), amount, payer, category, note: note.trim() || null, receiptIds: ids }, expense?.id);
      },
      { action: expense ? "지출 수정" : "지출 입력", entity: `meeting:${m.id}`, detail: `${item} ${won(amount)}` },
    );
    toast(`${item.trim()} ${won(amount)} ${expense ? "고쳤어요" : "입력했어요"}`);
    if (again) reset();
    else onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={expense ? "지출 고치기" : "지출 입력"}
      description={`${m.emoji} ${m.name}`}
      footer={
        <div className="flex gap-2">
          {expense ? (
            <Button
              variant="danger"
              size="xl"
              className="flex-1"
              onClick={() => {
                update((d) => deleteExpense(d, m.id, expense.id), { action: "지출 삭제", entity: `meeting:${m.id}`, detail: `${expense.item} ${won(expense.amount)}` });
                toast(fromBank ? "모임 지출에서 뺐어요. '확인 필요'에서 다시 분류할 수 있어요" : "지웠어요");
                onOpenChange(false);
              }}
            >
              {fromBank ? "모임에서 빼기" : "지우기"}
            </Button>
          ) : (
            <Button variant="secondary" size="xl" className="flex-1" disabled={!amount || !item.trim()} onClick={() => save(true)}>
              저장 후 하나 더
            </Button>
          )}
          <Button size="xl" className="flex-[1.4]" disabled={!amount || !item.trim()} onClick={() => save(false)}>
            저장
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <div>
          <NumberInput big value={amount} onChange={setAmount} autoFocus={!expense} placeholder="얼마였나요?" className={cn(fromBank && "opacity-60")} />
          {fromBank && <p className="mt-1.5 text-[13px] text-ink-3">카카오뱅크 거래에서 온 지출이라 금액·결제자는 바꿀 수 없어요.</p>}
        </div>
        <Field label="어디에 썼나요">
          <TextInput
            value={item}
            onChange={(e) => {
              setItem(e.target.value);
              if (!catTouched) setCategory(expenseCategoryOf(e.target.value));
            }}
            placeholder="예: 다슬기식당, 하나로마트"
          />
        </Field>
        <div>
          <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">분류</span>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((c) => (
              <Chip
                key={c.id}
                on={category === c.id}
                onClick={() => {
                  setCategory(c.id);
                  setCatTouched(true);
                }}
              >
                {c.emoji} {c.label}
              </Chip>
            ))}
          </div>
        </div>
        {!fromBank && (
          <div>
            <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">누가 결제했나요</span>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={payer === "club"} onClick={() => setPayer("club")}>
                🏦 모임통장
              </Chip>
              {people.map((p) => (
                <Chip key={p.id} on={payer === p.id} onClick={() => setPayer(p.id)} className="pl-1.5">
                  <Avatar id={p.id} name={p.name} size={30} /> {p.name}
                </Chip>
              ))}
            </div>
            {payer !== "club" && <p className="mt-1.5 text-[13px] text-brand">개인카드로 먼저 낸 돈은 정산 때 돌려받아요.</p>}
          </div>
        )}
        {days.length > 0 && (
          <div>
            <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">날짜</span>
            <div className="flex flex-wrap gap-1.5">
              {days.map((d) => (
                <Chip key={d} on={day === d} onClick={() => setDay(d)}>
                  {shortDate(d)}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <Field label="메모 (선택)">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 갈비탕 6인분, 팁 포함" />
        </Field>
        <div>
          <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">영수증 사진 (선택)</span>
          <div className="flex flex-wrap gap-2">
            {receipts.map((r, i) => (
              <div key={i} className="relative">
                <ReceiptThumb r={r} label={`영수증 ${i + 1}`} onOpen={() => setViewing(i)} />
                <button
                  type="button"
                  aria-label="사진 빼기"
                  onClick={() => setReceipts(receipts.filter((_, j) => j !== i))}
                  className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-ink text-white"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="flex h-24 w-20 flex-col items-center justify-center gap-1 rounded-[12px] bg-fill text-[13px] font-semibold text-ink-3 hover:bg-fill-2"
            >
              <Camera size={22} />
              {busy ? "줄이는 중" : "사진"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={async (e) => {
                // 휴대폰에서는 '카메라로 찍기 / 앨범에서 고르기' 를 고를 수 있음 (여러 장 가능)
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                if (!files.length) return;
                setBusy(true);
                const added: ReceiptRef[] = [];
                for (const f of files) {
                  try {
                    added.push({ dataUrl: await compressImage(f) });
                  } catch {
                    toast("사진을 읽지 못했어요");
                  }
                }
                setReceipts((cur) => [...cur, ...added]);
                setBusy(false);
              }}
            />
          </div>
          <ReceiptViewer items={receipts} index={viewing} onClose={() => setViewing(null)} />
        </div>
      </div>
    </Sheet>
  );
}
