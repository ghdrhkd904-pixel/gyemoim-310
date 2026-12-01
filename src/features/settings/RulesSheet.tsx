import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { feeAt } from "../../domain/fees";
import { nowYM, ymAdd } from "../../domain/month";
import { setFee, setSettings, setTravelRule } from "../../domain/rules";
import type { AppData } from "../../domain/types";
import { monthLabel, num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

/** 회칙 수정 — 회비·교통비는 '언제부터' 적용할지 같이 받아 이력으로 남김 */
export function RulesSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { update, toast } = useStore();
  const s = data.settings;
  const next = ymAdd(nowYM(), 1);
  const curTravel = s.travelRules.find((r) => !r.to) ?? s.travelRules.at(-1);

  const [fee, setFeeV] = useState<number | null>(null);
  const [feeFrom, setFeeFrom] = useState(next);
  const [perKm, setPerKm] = useState<number | null>(null);
  const [perAmt, setPerAmt] = useState<number | null>(null);
  const [travelFrom, setTravelFrom] = useState(next);
  const [kmPerL, setKmPerL] = useState("");
  const [fuel, setFuel] = useState<number | null>(null);
  const [reserve, setReserve] = useState<number | null>(null);
  const [rejoin, setRejoin] = useState("");

  useEffect(() => {
    if (!open) return;
    setFeeV(feeAt(s, nowYM()));
    setFeeFrom(next);
    setPerKm(curTravel?.perKm ?? 100);
    setPerAmt(curTravel?.amount ?? 10000);
    setTravelFrom(next);
    setKmPerL(String(s.vehicleDefaults.kmPerLiter));
    setFuel(s.vehicleDefaults.fuelPrice);
    setReserve(s.minReserve);
    setRejoin(s.rejoinRule ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    const changes: string[] = [];
    update(
      (d) => {
        let x: AppData = d;
        if (fee && fee !== feeAt(d.settings, feeFrom)) {
          x = setFee(x, feeFrom, fee);
          changes.push(`회비 ${won(fee)} (${monthLabel(feeFrom)}부터)`);
        }
        if (perKm && perAmt && (perKm !== curTravel?.perKm || perAmt !== curTravel?.amount)) {
          x = setTravelRule(x, travelFrom, perKm, perAmt);
          changes.push(`교통비 ${perKm}km당 ${won(perAmt)} (${monthLabel(travelFrom)}부터)`);
        }
        const k = Number(kmPerL);
        x = setSettings(x, {
          vehicleDefaults: { kmPerLiter: k > 0 ? k : d.settings.vehicleDefaults.kmPerLiter, fuelPrice: fuel || d.settings.vehicleDefaults.fuelPrice },
          minReserve: reserve ?? d.settings.minReserve,
          rejoinRule: rejoin.trim() || undefined,
        });
        return x;
      },
      { action: "회칙 수정", entity: "settings" },
    );
    toast(changes.length ? `${changes.join(", ")} 저장했어요` : "회칙을 저장했어요");
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="회칙 수정"
      description="회비·교통비는 적용 시작 달을 정하면 그 전 기록은 예전 기준 그대로 계산돼요."
      footer={
        <Button size="xl" block onClick={save}>
          저장
        </Button>
      }
    >
      <div className="flex flex-col gap-6 pb-2">
        <section>
          <h3 className="mb-2 text-[16px] font-bold">월 회비</h3>
          <div className="grid grid-cols-2 gap-2">
            <NumberInput value={fee} onChange={setFeeV} />
            <TextInput type="month" value={feeFrom} onChange={(e) => setFeeFrom(e.target.value)} aria-label="회비 적용 시작 달" />
          </div>
          <History items={s.feeHistory.map((h) => `${monthLabel(h.from)}부터 ${won(h.amount)}`)} />
        </section>
        <section>
          <h3 className="mb-2 text-[16px] font-bold">교통비 지원</h3>
          <div className="grid grid-cols-[1fr_1fr] gap-2">
            <NumberInput value={perKm} onChange={setPerKm} unit="km당" />
            <NumberInput value={perAmt} onChange={setPerAmt} />
          </div>
          <Field label="적용 시작 달" className="mt-2">
            <TextInput type="month" value={travelFrom} onChange={(e) => setTravelFrom(e.target.value)} />
          </Field>
          <History
            items={s.travelRules.map((r) => `${monthLabel(r.from)}~${r.to ? monthLabel(r.to) : ""} 왕복 ${r.perKm}km당 ${won(r.amount)} (내림)${r.note ? ` — ${r.note}` : ""}`)}
          />
        </section>
        <section>
          <h3 className="mb-2 text-[16px] font-bold">차량 제공 기본값</h3>
          <div className="grid grid-cols-2 gap-2">
            <Field label="연비">
              <div className="flex h-12 items-center rounded-[12px] bg-fill px-4 focus-within:ring-2 focus-within:ring-brand">
                <input inputMode="decimal" value={kmPerL} onChange={(e) => setKmPerL(e.target.value.replace(/[^\d.]/g, ""))} className="num w-full bg-transparent text-[16px] outline-none" />
                <span className="shrink-0 whitespace-nowrap text-ink-3">km/L</span>
              </div>
            </Field>
            <Field label="휘발유 가격">
              <NumberInput value={fuel} onChange={setFuel} unit="원/L" />
            </Field>
          </div>
        </section>
        <section>
          <h3 className="mb-2 text-[16px] font-bold">모임 최소유지비</h3>
          <NumberInput value={reserve} onChange={setReserve} />
          <p className="mt-1 text-[13px] text-ink-3">모임 후 잔고가 이보다 적으면 경고해요. (지금 {num(s.minReserve)}원)</p>
        </section>
        <Field label="휴면 복귀 규칙 (메모)">
          <TextInput value={rejoin} onChange={(e) => setRejoin(e.target.value)} placeholder="예: 복귀 시 6개월분 일시납" />
        </Field>
      </div>
    </Sheet>
  );
}

function History({ items }: { items: string[] }) {
  return (
    <ul className="mt-2 space-y-0.5 text-[13px] text-ink-3">
      {items.map((t) => (
        <li key={t}>· {t}</li>
      ))}
    </ul>
  );
}
