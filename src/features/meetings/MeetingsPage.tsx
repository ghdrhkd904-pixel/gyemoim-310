import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../../components/layout/AppShell";
import { Badge, Card, EmptyState } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { isTracked, meetingSettlement } from "../../domain/meetings";
import { date, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { MeetingForm } from "./MeetingForm";

export const meetingPeriod = (m: { start: string; end: string; dateUnknown?: boolean }) =>
  m.dateUnknown ? `${m.start.slice(0, 4)}년 ${Number(m.start.slice(5, 7))}월` : m.start === m.end ? date(m.start) : `${date(m.start)} ~ ${date(m.end).slice(5)}`;

export function MeetingsPage() {
  const data = useData();
  const { canEdit } = useStore();
  const [creating, setCreating] = useState(false);
  const list = [...data.meetings].sort((a, b) => b.start.localeCompare(a.start));

  return (
    <div>
      <PageHeader
        title="모임"
        sub={list.length ? `지금까지 ${list.length}번 모였어요` : undefined}
        right={
          canEdit && list.length > 0 ? (
            <Button size="md" onClick={() => setCreating(true)}>
              <Plus size={18} /> 새 모임
            </Button>
          ) : undefined
        }
      />
      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon="🏕️"
            title="아직 모임이 없어요"
            body="모임을 만들면 지출·교통비·정산을 한 번에 정리할 수 있어요."
            action={
              canEdit && (
                <Button block onClick={() => setCreating(true)}>
                  <Plus size={18} /> 첫 모임 만들기
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {list.map((m) => {
            const s = meetingSettlement(data, m);
            const pending = s.rows.filter((r) => r.remaining > 0).length;
            const live = !m.dateUnknown && m.end >= new Date().toISOString().slice(0, 10);
            return (
              <button
                key={m.id}
                onClick={() => go("meeting", m.id)}
                className="flex items-center gap-4 rounded-card bg-card px-5 py-4 text-left transition-transform active:scale-[0.99]"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-fill text-[28px]">{m.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[17px] font-bold">{m.name}</span>
                    {live && <Badge tone="brand" className="h-7 text-[13px]">진행 중</Badge>}
                  </div>
                  <div className="text-[14px] text-ink-3">{meetingPeriod(m)}</div>
                  <div className="num mt-1 flex flex-wrap items-baseline gap-x-2 text-[15px]">
                    <b className="font-bold">{won(s.totals.total)}</b>
                    {s.perPerson != null && <span className="text-ink-3">1인 {won(s.perPerson)}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {pending > 0 && canEdit && isTracked(data, m) && <Badge tone="warn" className="h-7 text-[13px]">송금 {pending}건 남음</Badge>}
                  <ChevronRight className="text-ink-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}
      <MeetingForm open={creating} onOpenChange={setCreating} />
    </div>
  );
}
