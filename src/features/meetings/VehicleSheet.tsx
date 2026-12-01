import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Chip, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { saveVehicles } from "../../domain/meetings";
import { vehicleAmount } from "../../domain/settlement";
import type { Meeting, Vehicle, VehicleLeg } from "../../domain/types";
import { num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

type V = Omit<Vehicle, "calculated" | "paid"> & { paid: number | null; manual: boolean };

export function VehicleSheet({ open, onOpenChange, meeting: m }: { open: boolean; onOpenChange: (o: boolean) => void; meeting: Meeting }) {
  const data = useData();
  const { update, toast } = useStore();
  const defs = data.settings.vehicleDefaults;
  const [list, setList] = useState<V[]>([]);

  useEffect(() => {
    if (open) setList(m.vehicles.map((v) => ({ ...v, legs: v.legs.map((l) => ({ ...l })), manual: v.calculated == null || v.paid !== v.calculated })));
  }, [open, m.vehicles]);

  const calcOf = (v: V) => (v.legs.length ? vehicleAmount(v, defs) : null);
  const patch = (i: number, p: Partial<V>) =>
    setList((ls) =>
      ls.map((v, j) => {
        if (j !== i) return v;
        const n = { ...v, ...p };
        if (!n.manual) n.paid = calcOf(n);
        return n;
      }),
    );
  const patchLeg = (i: number, k: number, p: Partial<VehicleLeg>) => patch(i, { legs: list[i].legs.map((l, j) => (j === k ? { ...l, ...p } : l)) });
  const name = (id: string) => data.members.find((x) => x.id === id)?.name ?? id;
  const candidates = m.attendeeIds.filter((id) => !list.some((v) => v.memberId === id));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="차량 제공 정산"
      description={`톨비 + 연료비(거리 ÷ 연비 ${defs.kmPerLiter}km/L × ${num(defs.fuelPrice)}원). 최종 지급액은 직접 고칠 수 있어요.`}
      footer={
        <Button
          size="xl"
          block
          onClick={() => {
            const out = list.filter((v) => (v.paid ?? 0) > 0).map(({ manual: _m, paid, ...v }) => ({ ...v, paid: paid ?? 0 }));
            update((d) => saveVehicles(d, m.id, out), { action: "차량 정산 수정", entity: `meeting:${m.id}` });
            toast("차량 정산을 저장했어요");
            onOpenChange(false);
          }}
        >
          저장
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        {list.map((v, i) => {
          const calc = calcOf(v);
          return (
            <div key={v.memberId} className="rounded-[16px] bg-fill p-4">
              <div className="flex items-center gap-3">
                <Avatar id={v.memberId} name={name(v.memberId)} size={36} />
                <span className="flex-1 text-[16px] font-bold">{name(v.memberId)} 차량</span>
                <button type="button" aria-label="빼기" onClick={() => setList(list.filter((_, j) => j !== i))} className="flex h-10 w-10 items-center justify-center rounded-full text-ink-3 hover:bg-white">
                  <X size={18} />
                </button>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {v.legs.map((l, k) => (
                  <div key={k} className="rounded-[12px] bg-white p-3">
                    <div className="flex gap-2">
                      <TextInput value={l.from} onChange={(e) => patchLeg(i, k, { from: e.target.value })} placeholder="출발" className="h-11" />
                      <TextInput value={l.to} onChange={(e) => patchLeg(i, k, { to: e.target.value })} placeholder="도착" className="h-11" />
                      <button type="button" aria-label="구간 빼기" onClick={() => patch(i, { legs: v.legs.filter((_, j) => j !== k) })} className="flex h-11 w-9 shrink-0 items-center justify-center text-ink-4">
                        <X size={16} />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <NumberInput value={l.km} onChange={(x) => patchLeg(i, k, { km: x ?? 0 })} unit="km" className="h-11" />
                      <NumberInput value={l.toll} onChange={(x) => patchLeg(i, k, { toll: x ?? 0 })} unit="원 톨비" className="h-11" />
                    </div>
                    <div className="num mt-1.5 text-[13px] text-ink-3">
                      연료비 {num(l.fuel ?? Math.round((l.km / (v.kmPerLiter || defs.kmPerLiter)) * (v.fuelPrice || defs.fuelPrice)))}원{l.fuel != null && " (직접 입력값)"}
                    </div>
                  </div>
                ))}
                <Button variant="ghost" size="md" onClick={() => patch(i, { legs: [...v.legs, { from: v.legs.at(-1)?.to ?? "", to: "", km: 0, toll: 0 }] })}>
                  <Plus size={17} /> 구간 추가
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <span className="mb-1 block text-[13px] font-semibold text-ink-3">기타 (세차·보험 등)</span>
                  <NumberInput value={v.extra ?? null} onChange={(x) => patch(i, { extra: x ?? 0 })} className="bg-white" />
                </div>
                <div>
                  <span className="mb-1 flex justify-between text-[13px] font-semibold text-ink-3">
                    지급액
                    {v.manual && calc != null && (
                      <button type="button" className="text-brand" onClick={() => patch(i, { manual: false })}>
                        계산 {num(calc)}
                      </button>
                    )}
                  </span>
                  <NumberInput value={v.paid} onChange={(x) => patch(i, { paid: x, manual: true })} className="bg-white" />
                </div>
              </div>
              {calc != null && <p className="num mt-2 text-[13px] text-ink-3">계산: 톨비+연료비{v.extra ? "+기타" : ""} = {won(calc)}</p>}
              <TextInput value={v.note ?? ""} onChange={(e) => patch(i, { note: e.target.value })} placeholder="메모 (예: 계산 25,269원 → 4만원 지급)" className="mt-2 bg-white" />
            </div>
          );
        })}
        <div>
          <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">차를 가져온 사람 추가</span>
          <div className="flex flex-wrap gap-1.5">
            {candidates.map((id) => (
              <Chip key={id} on={false} onClick={() => setList([...list, { memberId: id, legs: [{ from: "", to: "", km: 0, toll: 0 }], paid: null, manual: false }])}>
                <Plus size={15} /> {name(id)}
              </Chip>
            ))}
            {candidates.length === 0 && <span className="text-[14px] text-ink-3">참석자가 모두 추가됐어요</span>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
