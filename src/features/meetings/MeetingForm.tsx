import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, MemberPicker, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { MEETING_EMOJIS } from "../../domain/categories";
import { statusAt } from "../../domain/members";
import { upsertMeeting } from "../../domain/meetings";
import type { Meeting } from "../../domain/types";
import { cn } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";

const today = () => new Date().toISOString().slice(0, 10);

export function MeetingForm({ open, onOpenChange, meeting }: { open: boolean; onOpenChange: (o: boolean) => void; meeting?: Meeting }) {
  const data = useData();
  const { update, toast } = useStore();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(MEETING_EMOJIS[0]);
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(today());
  const [place, setPlace] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setName(meeting?.name ?? "");
    setEmoji(meeting?.emoji ?? MEETING_EMOJIS[0]);
    setStart(meeting?.start ?? today());
    setEnd(meeting?.end ?? today());
    setPlace(meeting?.place ?? "");
    setAttendees(meeting?.attendeeIds ?? data.members.filter((m) => statusAt(m, today().slice(0, 7)) === "active").map((m) => m.id));
  }, [open, meeting, data.members]);

  const valid = name.trim() && start && end && end >= start;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={meeting ? "모임 정보 고치기" : "새 모임 만들기"}
      footer={
        <Button
          size="xl"
          block
          disabled={!valid}
          onClick={() => {
            let newId = meeting?.id ?? "";
            update(
              (d) => {
                const r = upsertMeeting(d, { name: name.trim(), emoji, start, end, place: place.trim() || null, attendeeIds: attendees }, meeting?.id);
                newId = r.id;
                return r.data;
              },
              { action: meeting ? "모임 수정" : "모임 만들기", entity: `meeting:${meeting?.id ?? start}`, detail: name },
            );
            onOpenChange(false);
            if (!meeting) {
              toast("모임을 만들었어요. 지출을 입력해 보세요");
              setTimeout(() => go("meeting", newId), 50);
            }
          }}
        >
          {meeting ? "저장" : "만들기"}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        <Field label="모임 이름">
          <TextInput autoFocus={!meeting} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 2026 가을 가평 캠핑" />
        </Field>
        <div>
          <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">대표 그림</span>
          <div className="no-scrollbar -mx-6 flex gap-1.5 overflow-x-auto px-6">
            {MEETING_EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEmoji(e)}
                aria-pressed={emoji === e}
                className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-[24px]", emoji === e ? "bg-brand-soft ring-2 ring-brand" : "bg-fill")}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="시작일">
            <TextInput
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (end < e.target.value) setEnd(e.target.value);
              }}
            />
          </Field>
          <Field label="종료일">
            <TextInput type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="장소 (선택)">
          <TextInput value={place} onChange={(e) => setPlace(e.target.value)} placeholder="예: 가평 ○○캠핑장" />
        </Field>
        <div>
          <span className="mb-3 block text-[14px] font-semibold text-ink-2">참석자 {attendees.length}명</span>
          <MemberPicker members={data.members} value={attendees} onChange={setAttendees} />
        </div>
        <p className="text-[13px] leading-relaxed text-ink-3">모임 기간(앞뒤 하루 포함)의 카카오뱅크 카드 결제는 이 모임 지출로 자동 정리돼요.</p>
      </div>
    </Sheet>
  );
}
