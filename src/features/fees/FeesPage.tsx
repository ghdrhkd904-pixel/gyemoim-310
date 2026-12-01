import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "../../components/layout/AppShell";
import { Avatar, Badge, Card, Segmented } from "../../components/ui/basics";
import { feeAt, paidByMonth } from "../../domain/fees";
import { nowYM, ym } from "../../domain/month";
import { memberSummaries, monthCell, type MonthCell } from "../../domain/selectors";
import type { Member } from "../../domain/types";
import { cn, monthLabel, num, won } from "../../lib/format";
import { useData } from "../../store/AppStore";
import { MemberFeeSheet } from "./MemberFeeSheet";

export function FeesPage() {
  const data = useData();
  const [view, setView] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<Member | null>(null);
  const today = nowYM();
  const rows = useMemo(() => memberSummaries(data, today), [data, today]);
  const fee = feeAt(data.settings, today);
  const unpaidTotal = rows.filter((r) => r.status === "active" && r.diff < 0).reduce((s, r) => s - r.diff, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid, 0);

  return (
    <div>
      <PageHeader title="회비" sub={`매달 ${won(fee)} · ${monthLabel(data.settings.feeHistory[0]?.from ?? today)}부터`} />

      <Card className="mb-3 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[14px] font-medium text-ink-3">지금까지 모인 회비</div>
          <div className="num mt-1 text-[22px] font-bold">{won(totalPaid)}</div>
        </div>
        <div>
          <div className="text-[14px] font-medium text-ink-3">아직 안 낸 회비</div>
          <div className={cn("num mt-1 text-[22px] font-bold", unpaidTotal ? "text-out" : "text-ok")}>{unpaidTotal ? won(unpaidTotal) : "없어요"}</div>
        </div>
      </Card>

      <Segmented
        className="mb-3"
        value={view}
        onChange={setView}
        options={[
          { value: "cards", label: "계원별" },
          { value: "table", label: "연간 표 보기" },
        ]}
      />

      {view === "cards" ? (
        <div className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <button
              key={r.member.id}
              onClick={() => setSelected(r.member)}
              className="flex items-center gap-3.5 rounded-card bg-card px-5 py-4 text-left transition-transform active:scale-[0.99]"
            >
              <Avatar id={r.member.id} name={r.member.name} size={46} dim={r.status !== "active"} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[17px] font-bold">{r.member.name}</span>
                  {r.member.role && <span className="text-[13px] font-medium text-ink-3">{r.member.role}</span>}
                  {r.status === "paused" && <Badge className="h-7 text-[13px]">쉬는 중</Badge>}
                  {r.status === "left" && <Badge className="h-7 text-[13px]">탈퇴</Badge>}
                </div>
                <div className="num mt-0.5 text-[14px] text-ink-3">
                  낸 회비 {won(r.paid)}
                </div>
              </div>
              <DiffBadge diff={r.diff} status={r.status} fee={fee} />
            </button>
          ))}
        </div>
      ) : (
        <FeeHeatmap />
      )}

      <MemberFeeSheet member={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

export function DiffBadge({ diff, status, fee }: { diff: number; status: string; fee: number }) {
  if (status === "left") return diff < 0 ? <Badge>{won(-diff)} 미정산</Badge> : <Badge>탈퇴</Badge>;
  if (diff < 0)
    return (
      <div className="text-right">
        <div className="num text-[16px] font-bold text-out">{won(-diff)}</div>
        <div className="text-[13px] text-ink-3">아직 안 냄{fee ? ` · ${Math.ceil(-diff / fee)}달` : ""}</div>
      </div>
    );
  if (diff > 0)
    return (
      <div className="text-right">
        <div className="num text-[16px] font-bold text-brand">{won(diff)}</div>
        <div className="text-[13px] text-ink-3">미리 냄</div>
      </div>
    );
  return <Badge tone="ok">다 냈어요</Badge>;
}

const CELL: Record<MonthCell, string> = {
  paid: "bg-brand",
  partial: "bg-[#90c2ff]",
  unpaid: "bg-out-soft ring-1 ring-inset ring-[#ffc9cd]",
  inactive: "bg-transparent",
  future: "bg-fill",
};

function FeeHeatmap() {
  const data = useData();
  const today = nowYM();
  const firstYear = Number((data.settings.feeHistory[0]?.from ?? today).slice(0, 4));
  const lastYear = Math.max(Number(today.slice(0, 4)), ...data.feeAllocations.map((a) => Number(a.month.slice(0, 4))));
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const months = Array.from({ length: 12 }, (_, i) => ym(year, i + 1));
  const members = data.members.filter((m) => m.joinMonth <= `${year}-12`);

  return (
    <Card className="px-4">
      <div className="mb-4 flex items-center justify-between">
        <button
          aria-label="이전 해"
          disabled={year <= firstYear}
          onClick={() => setYear(year - 1)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-fill disabled:opacity-30"
        >
          <ChevronLeft />
        </button>
        <span className="num text-[19px] font-bold">{year}년</span>
        <button
          aria-label="다음 해"
          disabled={year >= lastYear}
          onClick={() => setYear(year + 1)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-fill disabled:opacity-30"
        >
          <ChevronRight />
        </button>
      </div>
      <div className="grid grid-cols-[52px_repeat(12,minmax(0,1fr))] items-center gap-[3px] sm:gap-1">
        <span />
        {months.map((m) => (
          <span key={m} className={cn("num text-center text-[12px] font-medium text-ink-3", m === today && "font-bold text-brand")}>
            {Number(m.slice(5))}
          </span>
        ))}
        {members.map((mem) => {
          const paid = paidByMonth(data.feeAllocations, mem.id);
          return (
            <Row key={mem.id} name={mem.name}>
              {months.map((m) => {
                const raw = monthCell(data, mem, m, today, paid);
                // 이번 달은 아직 기한 전 → '아직 안 냄' 대신 '다가올 달'처럼 표시
                const c: MonthCell = raw === "unpaid" && m === today ? "future" : raw;
                return (
                  <span
                    key={m}
                    title={`${mem.name} ${monthLabel(m)}: ${LABEL[c]}`}
                    className={cn("aspect-square w-full rounded-[5px]", CELL[c], m === today && (c === "future" || c === "partial") && "ring-2 ring-inset ring-brand/40")}
                  />
                );
              })}
            </Row>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-ink-3">
        {(["paid", "partial", "unpaid", "future"] as MonthCell[]).map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span className={cn("h-3.5 w-3.5 rounded-[4px]", CELL[c])} />
            {LABEL[c]}
          </span>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-ink-4">빈 칸은 가입 전이거나 쉬는 기간이에요. 회비 {num(feeAt(data.settings, today))}원 기준.</p>
    </Card>
  );
}

const LABEL: Record<MonthCell, string> = { paid: "냄", partial: "일부만 냄", unpaid: "아직 안 냄", inactive: "쉬는 기간", future: "다가올 달" };

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <span className="truncate pr-1 text-[14px] font-semibold text-ink-2">{name}</span>
      {children}
    </>
  );
}
