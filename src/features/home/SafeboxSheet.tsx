import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { setSettings } from "../../domain/rules";
import { safeboxInfo } from "../../domain/safebox";
import { won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** 총무: 카카오뱅크 세이프박스 금액 직접 적기 */
export function SafeboxSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { update, toast } = useStore();
  const cur = data.settings.safebox;
  const info = safeboxInfo(data);
  const [amount, setAmount] = useState<number | null>(null);
  const [day, setDay] = useState(today());

  useEffect(() => {
    if (!open) return;
    setAmount(info?.amount ?? null);
    setDay(today());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = (next: { amount: number; updatedAt: string } | undefined) => {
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
          <Button size="xl" block disabled={amount == null || amount < 0 || !day} onClick={() => save({ amount: amount ?? 0, updatedAt: day })}>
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
        <Field label="확인한 날" hint="이 날 다음부터의 세이프박스 이동은 자동으로 더하고 빼요.">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
