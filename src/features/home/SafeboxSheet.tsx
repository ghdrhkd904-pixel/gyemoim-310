import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { setSettings } from "../../domain/rules";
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
  const [amount, setAmount] = useState<number | null>(null);
  const [day, setDay] = useState(today());

  useEffect(() => {
    if (!open) return;
    setAmount(cur?.amount ?? null);
    setDay(today());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = (next: { amount: number; updatedAt: string } | undefined) => {
    update((d) => setSettings(d, { safebox: next }), {
      action: next ? "세이프박스 금액 수정" : "세이프박스 지우기",
      entity: "settings",
      detail: next ? `${won(next.amount)} (${next.updatedAt})` : undefined,
    });
    toast(next ? "세이프박스 금액을 저장했어요" : "세이프박스를 지웠어요");
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="세이프박스 금액"
      description="카카오뱅크 앱의 모임통장 → 세이프박스에 보이는 금액(이자 포함)을 적어 주세요. 거래내역 엑셀에는 세이프박스 잔액이 나오지 않아요."
      footer={
        <div className="flex flex-col gap-2">
          <Button size="xl" block disabled={amount == null || amount < 0 || !day} onClick={() => save({ amount: amount ?? 0, updatedAt: day })}>
            저장
          </Button>
          {cur && (
            <Button size="md" variant="ghost" block onClick={() => save(undefined)}>
              세이프박스 표시 지우기
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="세이프박스 금액">
          <NumberInput value={amount} onChange={setAmount} big autoFocus />
        </Field>
        <Field label="확인한 날">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
