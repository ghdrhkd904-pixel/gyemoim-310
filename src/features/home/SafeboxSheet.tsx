import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { setSettings } from "../../domain/rules";
import { safeboxInfo, safeboxMoves } from "../../domain/safebox";
import { signedWon, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

const p2 = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
/** 지금 시각 (은행 거래일시와 같은 꼴: 한국 시간, YYYY-MM-DDTHH:mm:ss) */
const nowLocal = () => {
  const d = new Date();
  return `${today()}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};

/** 총무: 카카오뱅크 세이프박스 금액 직접 적기 */
export function SafeboxSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { update, toast } = useStore();
  const cur = data.settings.safebox;
  const info = safeboxInfo(data);
  const recent = safeboxMoves(data).slice(0, 5);
  const [amount, setAmount] = useState<number | null>(null);
  const [day, setDay] = useState(today());

  useEffect(() => {
    if (!open) return;
    setAmount(info?.amount ?? null);
    setDay(today());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = (next: { amount: number; updatedAt: string; at?: string } | undefined) => {
    update((d) => setSettings(d, { safebox: next }), {
      action: next ? "세이프박스 금액 맞추기" : "세이프박스 확인 금액 지우기",
      entity: "settings",
      detail: next ? `${won(next.amount)} (${next.updatedAt})` : undefined,
    });
    toast(next ? "세이프박스 금액을 맞췄어요" : "확인 금액을 지웠어요");
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="세이프박스 금액 맞추기"
      description="세이프박스로 옮기거나 꺼낸 돈은 카카오뱅크 내역을 가져올 때 자동으로 반영돼요. 이자는 거래내역에 안 나오니, 가끔 카카오뱅크 앱의 세이프박스 금액을 보고 여기에 적어 맞춰 주세요."
      footer={
        <div className="flex flex-col gap-2">
          <Button size="xl" block disabled={amount == null || amount < 0 || !day} onClick={() => save({ amount: amount ?? 0, updatedAt: day, at: day === today() ? nowLocal() : `${day}T23:59:59` })}>
            저장
          </Button>
          {cur && (
            <Button size="md" variant="ghost" block onClick={() => save(undefined)}>
              확인 금액 지우기 (옮긴 돈 합계로만 보기)
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="카카오뱅크 앱의 세이프박스 금액 (이자 포함)">
          <NumberInput value={amount} onChange={setAmount} big autoFocus />
        </Field>
        <Field label="확인한 날" hint="오늘이면 지금 이후, 지난 날이면 그 다음 날부터의 세이프박스 이동을 자동으로 더하고 빼요.">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        {info && (
          <div className="rounded-[14px] bg-fill px-4 py-3 text-[14px]">
            <div className="flex justify-between font-semibold text-ink-2">
              <span>지금 앱 계산</span>
              <span>{won(info.amount)}</span>
            </div>
            <p className="mt-0.5 text-[13px] text-ink-3">
              {info.base
                ? `확인한 금액 ${won(info.base.amount)} (${info.base.at ? info.base.at.slice(5, 16).replace("-", ".").replace("T", " ") : info.base.updatedAt.slice(5).replace("-", ".")}) ${info.moved >= 0 ? "+" : "−"} 이후 이동 ${won(Math.abs(info.moved))}`
                : "통장에서 옮긴 돈 합계 (이자 제외)"}
            </p>
            {recent.length > 0 && (
              <ul className="mt-2 divide-y divide-line/60 border-t border-line/60">
                {recent.map(({ tx, delta, applied }) => (
                  <li key={tx.id} className="flex items-center justify-between gap-2 py-1.5 text-[13px]">
                    <span className="text-ink-3">{tx.datetime.slice(5, 16).replace("-", ".").replace("T", " ")}</span>
                    <span className="flex-1 text-right font-semibold text-ink-2">{signedWon(delta)}</span>
                    <span className={applied ? "w-16 text-right text-ok" : "w-16 text-right text-ink-4"}>{applied ? "반영됨" : "확인 금액에 포함"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
