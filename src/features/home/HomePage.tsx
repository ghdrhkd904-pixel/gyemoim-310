import { ChevronRight, CircleCheck, CircleExclamationPoint, FileSpreadsheet, Landmark, PencilLine, Plus, Vault } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Card, CountUp, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { balanceInfo, memberSummaries, pendingCount, recentMeetings, thisMonthStatus } from "../../domain/selectors";
import { cn, date, monthLabel, num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { ImportSheet } from "../import/ImportSheet";
import { SafeboxSheet } from "./SafeboxSheet";

export function HomePage() {
  const data = useData();
  const { canEdit } = useStore();
  const [importOpen, setImportOpen] = useState(false);
  const [safeboxOpen, setSafeboxOpen] = useState(false);
  const bal = balanceInfo(data);
  const month = thisMonthStatus(data);
  const pending = pendingCount(data);
  const meetings = recentMeetings(data).slice(0, 3);
  const minReserve = data.settings.minReserve;
  // 탈퇴한 계원은 미정산이 없으면 목록에서 뺌
  const summaries = memberSummaries(data).filter((s) => s.status !== "left" || s.diff !== 0);

  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-center justify-between pt-1 pb-2 md:hidden">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand text-[12px] font-extrabold text-white">310</span>
          <span className="text-[18px] font-bold">{data.settings.clubName}</span>
        </div>
        {!canEdit && <Badge>조회 전용</Badge>}
      </header>
      <header className="hidden items-end justify-between pt-1 pb-3 md:flex">
        <h1 className="text-[26px] font-bold">안녕하세요 👋</h1>
        <span className="text-[15px] text-ink-3">{date(new Date().toISOString())}</span>
      </header>

      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr] lg:items-start">
      <div className="flex min-w-0 flex-col gap-3">
      {/* ① 잔고 */}
      <Card className="pt-6 pb-5">
        <div className="flex items-center gap-1.5 text-[15px] font-medium text-ink-2">
          <Landmark size={17} className="text-ink-3" />
          {data.settings.bank.name || "모임통장"}
        </div>
        {bal.balance != null ? (
          <>
            <div className="mt-2 text-display font-bold text-ink">
              <CountUp value={bal.balance} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {bal.ok ? (
                <Badge tone="ok">
                  <CircleCheck size={15} /> 은행 잔액과 일치
                </Badge>
              ) : (
                <Badge tone="out">
                  <CircleExclamationPoint size={15} /> 은행 잔액 {bal.bankBalance != null ? won(bal.bankBalance) : "-"}과 달라요
                </Badge>
              )}
              {bal.balance < minReserve && <Badge tone="warn">최소유지비 {num(minReserve / 10000)}만원 미만</Badge>}
            </div>
          </>
        ) : (
          <div className="mt-2">
            <div className="text-[24px] font-bold text-ink-4">잔고 확인 전</div>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-3">카카오뱅크 거래내역을 한 번 가져오면 통장 잔고가 여기에 표시돼요.</p>
          </div>
        )}
        {bal.safebox ? (
          <div className="mt-4 rounded-[14px] bg-fill px-4 py-3 text-[15px]">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-2">
                <Vault size={16} className="text-ink-3" /> 세이프박스
                <span className="text-[13px] text-ink-4">
                  {bal.safebox.base
                    ? `${bal.safebox.base.updatedAt.slice(5).replace("-", ".")} 확인${bal.safebox.moves ? " + 이후 이동" : " 기준"}`
                    : "옮긴 돈 합계 · 이자 제외"}
                </span>
              </span>
              <span className="flex items-center gap-1 font-semibold text-ink">
                {won(bal.safebox.amount)}
                {canEdit && (
                  <button onClick={() => setSafeboxOpen(true)} aria-label="세이프박스 금액 맞추기" className="-mr-2 flex h-9 w-9 items-center justify-center text-ink-3">
                    <PencilLine size={16} />
                  </button>
                )}
              </span>
            </div>
            {bal.total != null && (
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-line/70 pt-2">
                <span className="font-semibold text-ink-2">통장 + 세이프박스</span>
                <span className="text-[17px] font-bold text-brand">{won(bal.total)}</span>
              </div>
            )}
          </div>
        ) : (
          canEdit && (
            <button onClick={() => setSafeboxOpen(true)} className="mt-3 flex min-h-11 items-center gap-1 text-[14px] font-semibold text-ink-3">
              <Plus size={16} /> 세이프박스 금액 넣기
            </button>
          )
        )}
        {canEdit && (
          <Button size="xl" block className="mt-5" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet size={21} /> 카카오뱅크 내역 가져오기
          </Button>
        )}
      </Card>

      {/* ④ 확인 필요 */}
      {pending > 0 && canEdit && (
        <button
          onClick={() => go("inbox")}
          className="flex items-center gap-3 rounded-card bg-card px-5 py-4 text-left transition-colors hover:bg-white/70 active:scale-[0.99]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-warn-soft text-[20px]">🔎</span>
          <span className="flex-1">
            <span className="block text-[16px] font-bold">확인이 필요한 거래 {pending}건</span>
            <span className="block text-[14px] text-ink-3">버튼 한 번으로 정리해 주세요</span>
          </span>
          <ChevronRight className="text-ink-4" />
        </button>
      )}

      {/* ③ 이번 달 납부 현황 */}
      <Card>
        <SectionTitle
          right={
            <button onClick={() => go("fees")} className="-mr-2 flex h-11 items-center gap-0.5 px-2 text-[15px] font-semibold text-ink-3">
              회비 보기 <ChevronRight size={16} />
            </button>
          }
        >
          {monthLabel(month.month)} 회비
        </SectionTitle>
        <p className="-mt-1 mb-4 text-[15px] text-ink-2">
          {month.total}명 중 <b className="font-bold text-brand">{month.paid}명</b>이 냈어요
        </p>
        <div className="grid grid-cols-4 gap-y-4 sm:grid-cols-8">
          {month.rows.map(({ member, cell }) => (
            <div key={member.id} className="flex flex-col items-center gap-1.5">
              <div className="relative">
                <Avatar id={member.id} name={member.name} size={48} dim={cell !== "paid"} />
                {cell === "paid" && (
                  <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-ok text-white">
                    <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg>
                  </span>
                )}
              </div>
              <span className={cn("text-[13px] font-medium", cell === "paid" ? "text-ink-2" : "text-ink-4")}>{member.name}</span>
            </div>
          ))}
        </div>
      </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
      {/* 계원별 누적 회비 */}
      <Card>
        <SectionTitle>계원별 회비</SectionTitle>
        <ul>
          {summaries.map((s) => (
            <li key={s.member.id}>
              <button onClick={() => go("fees")} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-fill">
                <Avatar id={s.member.id} name={s.member.name} size={34} dim={s.status !== "active"} />
                <span className={cn("flex-1 text-[15px] font-semibold", s.status !== "active" && "text-ink-3")}>
                  {s.member.name}
                  {s.status === "paused" && <span className="ml-1.5 text-[13px] font-medium text-ink-4">쉬는 중</span>}
                  {s.status === "left" && <span className="ml-1.5 text-[13px] font-medium text-ink-4">탈퇴</span>}
                </span>
                {s.status === "left" ? null : s.diff < 0 ? (
                  <span className="num text-[15px] font-bold text-out">{won(-s.diff)} <span className="text-[13px] font-medium text-ink-3">안 냄</span></span>
                ) : s.diff > 0 ? (
                  <span className="num text-[15px] font-bold text-brand">{won(s.diff)} <span className="text-[13px] font-medium text-ink-3">미리 냄</span></span>
                ) : (
                  <span className="text-[14px] font-semibold text-ok">다 냈어요</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {/* ⑤ 최근 모임 */}
      <Card>
        <SectionTitle
          right={
            <button onClick={() => go("meetings")} className="-mr-2 flex h-11 items-center gap-0.5 px-2 text-[15px] font-semibold text-ink-3">
              전체 <ChevronRight size={16} />
            </button>
          }
        >
          최근 모임
        </SectionTitle>
        {meetings.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-ink-3">아직 등록된 모임이 없어요</p>
        ) : (
          <div className="flex flex-col gap-1">
            {meetings.map(({ meeting: m, total, perPerson }) => (
              <button key={m.id} onClick={() => go("meeting", m.id)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3.5 rounded-[14px] px-2 py-2.5 text-left hover:bg-fill">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-fill text-[24px]">{m.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-semibold">{m.name}</div>
                  <div className="text-[14px] text-ink-3">{m.dateUnknown ? `${m.start.slice(0, 4)}년 ${Number(m.start.slice(5, 7))}월` : date(m.start)}</div>
                </div>
                <div className="text-right">
                  <div className="num text-[16px] font-bold">{won(total)}</div>
                  <div className="num text-[13px] text-ink-3">1인 {won(perPerson)}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>
      </div>
      </div>

      <ImportSheet open={importOpen} onOpenChange={setImportOpen} />
      <SafeboxSheet open={safeboxOpen} onOpenChange={setSafeboxOpen} />
    </div>
  );
}
