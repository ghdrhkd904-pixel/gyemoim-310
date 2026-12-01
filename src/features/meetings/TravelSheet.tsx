import { useEffect, useState } from "react";
import { Avatar } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { saveTravel } from "../../domain/meetings";
import { travelSupportAmount } from "../../domain/settlement";
import type { Meeting } from "../../domain/types";
import { cn, num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

interface RowState {
  memberId: string;
  on: boolean;
  from: string;
  to: string;
  km: number | null;
  paid: number | null;
  /** 지급액을 직접 고쳤는지 (아니면 계산값을 따라감) */
  manual: boolean;
  txId?: string;
}

export function TravelSheet({ open, onOpenChange, meeting: m }: { open: boolean; onOpenChange: (o: boolean) => void; meeting: Meeting }) {
  const data = useData();
  const { update, toast } = useStore();
  const [rows, setRows] = useState<RowState[]>([]);
  const month = m.start.slice(0, 7);
  const rule =
    data.settings.travelRules.find((r) => r.from <= month && (!r.to || month <= r.to)) ?? data.settings.travelRules.at(-1);
  const calc = (km: number | null) => (km == null ? null : travelSupportAmount(data.settings, km, month));

  useEffect(() => {
    if (!open) return;
    const ids = [...new Set([...m.attendeeIds, ...m.travelSupports.map((t) => t.memberId)])];
    setRows(
      ids.map((id) => {
        const t = m.travelSupports.find((x) => x.memberId === id);
        const mem = data.members.find((x) => x.id === id);
        return t
          ? { memberId: id, on: true, from: t.from, to: t.to, km: t.roundTripKm, paid: t.paid, manual: t.calculated != null && t.paid !== t.calculated, txId: t.txId }
          : { memberId: id, on: false, from: mem?.homeStation ?? "", to: m.place ?? "", km: null, paid: null, manual: false };
      }),
    );
  }, [open, m, data.members]);

  const set = (i: number, patch: Partial<RowState>) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const n = { ...r, ...patch };
        if ("km" in patch && !n.manual) n.paid = calc(n.km);
        if ("km" in patch && n.km) n.on = true;
        return n;
      }),
    );
  const total = rows.filter((r) => r.on).reduce((s, r) => s + (r.paid ?? 0), 0);
  const name = (id: string) => data.members.find((x) => x.id === id)?.name ?? id;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="교통비 지원"
      description={rule ? `집 ↔ 모임 장소 왕복 ${rule.perKm}km당 ${won(rule.amount)} (내림). 네이버 지도 길찾기 거리 기준.` : undefined}
      footer={
        <Button
          size="xl"
          block
          onClick={() => {
            const out = rows.filter((r) => r.on && (r.paid ?? 0) > 0).map((r) => ({ memberId: r.memberId, from: r.from.trim(), to: r.to.trim(), roundTripKm: r.km, paid: r.paid ?? 0, txId: r.txId }));
            update((d) => saveTravel(d, m.id, out), { action: "교통비 수정", entity: `meeting:${m.id}`, detail: `${out.length}명 ${won(total)}` });
            toast(`교통비 ${out.length}명 ${won(total)} 저장했어요`);
            onOpenChange(false);
          }}
        >
          {won(total)} 저장
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        {rows.length === 0 && <p className="py-6 text-center text-ink-3">모임 정보에서 참석자를 먼저 골라 주세요.</p>}
        {rows.map((r, i) => (
          <div key={r.memberId} className={cn("rounded-[16px] p-4 transition-colors", r.on ? "bg-fill" : "bg-fill/50")}>
            <label className="flex cursor-pointer items-center gap-3">
              <Avatar id={r.memberId} name={name(r.memberId)} size={36} dim={!r.on} />
              <span className={cn("flex-1 text-[16px] font-bold", !r.on && "text-ink-3")}>{name(r.memberId)}</span>
              <span className="text-[14px] text-ink-3">{r.on ? "지원" : "안 받음"}</span>
              <input type="checkbox" checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} className="h-6 w-6 accent-brand" />
            </label>
            {r.on && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <TextInput value={r.from} onChange={(e) => set(i, { from: e.target.value })} placeholder="출발 (집)" className="bg-white" />
                <TextInput value={r.to} onChange={(e) => set(i, { to: e.target.value })} placeholder="도착 (모임 장소)" className="bg-white" />
                <div>
                  <span className="mb-1 block text-[13px] font-semibold text-ink-3">왕복 거리</span>
                  <NumberInput value={r.km} onChange={(v) => set(i, { km: v })} unit="km" className="bg-white" />
                </div>
                <div>
                  <span className="mb-1 flex justify-between text-[13px] font-semibold text-ink-3">
                    지원금
                    {r.manual && calc(r.km) != null && (
                      <button type="button" className="text-brand" onClick={() => set(i, { manual: false, paid: calc(r.km) })}>
                        계산값 {num(calc(r.km)!)}
                      </button>
                    )}
                  </span>
                  <NumberInput value={r.paid} onChange={(v) => set(i, { paid: v, manual: true })} className="bg-white" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
