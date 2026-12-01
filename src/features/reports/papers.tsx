/**
 * 리포트 지면 (폭 540px 고정 → PNG 2배 = 1080px, 카톡에서 보기 좋은 세로 이미지)
 */
import type { ReactNode } from "react";
import { categoryOf } from "../../domain/categories";
import { meetingReport, monthlyReport, periodReport, type Period } from "../../domain/reports";
import type { AppData, Meeting, YM } from "../../domain/types";
import { cn, date, monthLabel, monthShort, num, won } from "../../lib/format";
import { Avatar } from "../../components/ui/basics";
import { CHART_COLORS, Donut, RateBar, YearBars } from "./charts";

export const PAPER_WIDTH = 540;

function Paper({ data, kicker, title, sub, children }: { data: AppData; kicker: string; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="report-paper bg-white text-[#191F28]" style={{ width: PAPER_WIDTH, padding: "36px 32px 28px", fontFamily: "var(--font-sans)" }}>
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#3182F6] text-[10px] font-extrabold text-white">310</span>
        <span className="text-[14px] font-semibold text-[#4E5968]">{data.settings.clubName}</span>
        <span className="ml-auto rounded-full bg-[#F2F4F6] px-2.5 py-1 text-[12px] font-semibold text-[#4E5968]">{kicker}</span>
      </div>
      <h1 className="mt-5 text-[26px] font-bold leading-tight">{title}</h1>
      {sub && <p className="mt-1.5 text-[14px] text-[#8B95A1]">{sub}</p>}
      <div className="mt-6 flex flex-col gap-6">{children}</div>
      <p className="mt-8 border-t border-[#F2F4F6] pt-3 text-center text-[11px] text-[#B0B8C1]">
        {data.settings.clubName} 회계 · {date(new Date().toISOString())} 작성
      </p>
    </div>
  );
}

function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="text-[16px] font-bold">{title}</h2>
        {right && <span className="text-[13px] text-[#8B95A1]">{right}</span>}
      </div>
      {children}
    </section>
  );
}

function Big({ items }: { items: { k: string; v: ReactNode; tone?: string }[] }) {
  return (
    <div className="grid gap-3 rounded-[16px] bg-[#F2F4F6] p-4" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))` }}>
      {items.map((it) => (
        <div key={it.k}>
          <div className="text-[12px] text-[#8B95A1]">{it.k}</div>
          <div className={cn("num mt-0.5 text-[19px] font-bold", it.tone)}>{it.v}</div>
        </div>
      ))}
    </div>
  );
}

const th = "py-1.5 text-left text-[12px] font-semibold text-[#8B95A1]";
const td = "py-[7px] text-[13px] border-t border-[#F2F4F6]";

// ─────────────────────────── 모임 정산 ───────────────────────────
export function MeetingPaper({ data, meeting }: { data: AppData; meeting: Meeting }) {
  const r = meetingReport(data, meeting);
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? id;
  const period = meeting.dateUnknown ? `${meeting.start.slice(0, 4)}년 ${Number(meeting.start.slice(5, 7))}월` : `${date(meeting.start)}${meeting.end !== meeting.start ? ` ~ ${date(meeting.end)}` : ""}`;
  return (
    <Paper data={data} kicker="모임 정산" title={`${meeting.emoji} ${meeting.name}`} sub={[period, meeting.place].filter(Boolean).join(" · ")}>
      <Big
        items={[
          { k: "총 비용", v: won(r.totals.total) },
          { k: "참석", v: `${r.people}명` },
          { k: "1인당", v: r.perPerson != null ? won(r.perPerson) : "-" },
        ]}
      />
      {r.slices.length > 0 && (
        <Block title="어디에 썼나요">
          <div className="flex items-center gap-6">
            <Donut slices={r.slices} />
            <ul className="min-w-0 flex-1 space-y-1.5">
              {r.slices.map((c, i) => (
                <li key={c.id} className="flex items-center gap-2 text-[13px]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="flex-1 truncate">{c.label}</span>
                  <span className="num text-[#8B95A1]">{Math.round(c.pct * 100)}%</span>
                  <span className="num w-[86px] text-right font-semibold">{num(c.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Block>
      )}
      {r.rows.length > 0 && (
        <Block title="정산 — 모임통장에서 보낼 돈">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>계원</th>
                <th className={cn(th, "text-right")}>개인결제</th>
                <th className={cn(th, "text-right")}>교통비</th>
                <th className={cn(th, "text-right")}>차량·기타</th>
                <th className={cn(th, "text-right")}>합계</th>
              </tr>
            </thead>
            <tbody className="num">
              {r.rows.map((row) => (
                <tr key={row.memberId}>
                  <td className={cn(td, "font-semibold")}>{name(row.memberId)}</td>
                  <td className={cn(td, "text-right")}>{row.personal ? num(row.personal) : "-"}</td>
                  <td className={cn(td, "text-right")}>{row.travel ? num(row.travel) : "-"}</td>
                  <td className={cn(td, "text-right")}>{row.vehicle + row.other ? num(row.vehicle + row.other) : "-"}</td>
                  <td className={cn(td, "text-right font-bold text-[#3182F6]")}>{num(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
      {meeting.travelSupports.length > 0 && (
        <Block title="교통비 지원" right={`왕복 ${data.settings.travelRules.at(-1)?.perKm ?? 100}km당 ${num(data.settings.travelRules.at(-1)?.amount ?? 10000)}원`}>
          <table className="w-full">
            <tbody className="num">
              {meeting.travelSupports.map((t) => (
                <tr key={t.memberId}>
                  <td className={cn(td, "w-[70px] font-semibold")}>{name(t.memberId)}</td>
                  <td className={cn(td, "text-[#4E5968]")}>
                    {[t.from, t.to].filter(Boolean).join(" ↔ ")}
                    {t.roundTripKm != null && <span className="text-[#8B95A1]"> · {num(t.roundTripKm)}km</span>}
                  </td>
                  <td className={cn(td, "text-right font-semibold")}>{num(t.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
      <Block title={`지출 내역 ${r.expenses.length}건`}>
        <table className="w-full">
          <tbody className="num">
            {r.expenses.map((e) => (
              <tr key={e.id}>
                <td className={cn(td, "w-[64px] text-[#8B95A1]")}>{e.date ? date(e.date).slice(5, 10) : ""}</td>
                <td className={cn(td, "pr-2")}>
                  <span className="mr-1">{categoryOf(e.category).emoji}</span>
                  {e.item}
                </td>
                <td className={cn(td, "w-[64px] text-[12px] text-[#8B95A1]")}>{e.payer === "club" ? "모임통장" : name(e.payer)}</td>
                <td className={cn(td, "w-[84px] text-right font-semibold")}>{num(e.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
      {r.before != null && r.after != null && (
        <Block title="모임 잔고">
          <div className="flex items-center justify-between rounded-[14px] bg-[#F2F4F6] px-4 py-3 text-[14px]">
            <span className="num">
              모임 전 <b>{won(r.before)}</b>
            </span>
            <span className="text-[#B0B8C1]">→</span>
            <span className="num">
              모임 후 <b className={r.belowReserve ? "text-[#F04452]" : ""}>{won(r.after)}</b>
            </span>
          </div>
          {r.belowReserve && <p className="mt-1.5 text-[12px] text-[#F04452]">최소유지비 {won(data.settings.minReserve)} 미만이에요.</p>}
        </Block>
      )}
    </Paper>
  );
}

// ─────────────────────────── 월간 입금 공지 ───────────────────────────
export function MonthlyPaper({ data, month }: { data: AppData; month: YM }) {
  const r = monthlyReport(data, month);
  return (
    <Paper data={data} kicker="월간 입금 공지" title={`${monthLabel(month)} 입금 내역`} sub={`회비 매달 ${won(r.fee)}`}>
      <Big
        items={[
          { k: "회비 입금", v: won(r.feeTotal), tone: "text-[#3182F6]" },
          { k: `${monthShort(month)}분 완료`, v: `${r.paidCount} / ${r.status.length}명` },
          ...(r.endBalance != null ? [{ k: "월말 잔고", v: won(r.endBalance) }] : []),
        ]}
      />
      <Block title={`${monthShort(month)}분 회비`}>
        <div className="grid grid-cols-4 gap-y-3">
          {r.status.map((s) => (
            <div key={s.member.id} className="flex flex-col items-center gap-1">
              <Avatar id={s.member.id} name={s.member.name} size={44} dim={!s.paid} />
              <span className={cn("text-[12px] font-medium", s.paid ? "text-[#191F28]" : "text-[#B0B8C1]")}>{s.member.name}</span>
              <span className={cn("text-[11px] font-semibold", s.paid ? "text-[#03B26C]" : "text-[#B0B8C1]")}>{s.paid ? "완료" : "아직"}</span>
            </div>
          ))}
        </div>
      </Block>
      <Block title={`회비 입금 ${r.fees.length}건`}>
        {r.fees.length === 0 ? (
          <p className="text-[13px] text-[#8B95A1]">이번 달 회비 입금이 없어요.</p>
        ) : (
          <table className="w-full">
            <tbody className="num">
              {r.fees.map((f) => (
                <tr key={f.tx.id}>
                  <td className={cn(td, "w-[86px] text-[#8B95A1]")}>{date(f.tx.datetime).slice(5)}</td>
                  <td className={cn(td, "font-semibold")}>{f.name}</td>
                  <td className={cn(td, "text-[12px] text-[#8B95A1]")}>
                    {f.months.length > 1 ? `${monthShort(f.months[0])}~${monthShort(f.months.at(-1)!)} ${f.months.length}달분` : f.months[0] ? `${monthShort(f.months[0])}분` : ""}
                  </td>
                  <td className={cn(td, "text-right font-bold text-[#3182F6]")}>+{num(f.tx.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Block>
      {r.others.length > 0 && (
        <Block title="그 밖의 입출금">
          <table className="w-full">
            <tbody className="num">
              {r.others.map((t) => (
                <tr key={t.id}>
                  <td className={cn(td, "w-[86px] text-[#8B95A1]")}>{date(t.datetime).slice(5)}</td>
                  <td className={td}>{t.counterparty}</td>
                  <td className={cn(td, "text-right font-semibold", t.direction === "in" ? "text-[#3182F6]" : "text-[#F04452]")}>
                    {t.direction === "in" ? "+" : "-"}
                    {num(t.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
    </Paper>
  );
}

// ─────────────────────────── 연간 / 기수 결산 ───────────────────────────
export function PeriodPaper({ data, period, today }: { data: AppData; period: Period; today: YM }) {
  const r = periodReport(data, period, today);
  return (
    <Paper data={data} kicker="결산" title={`${period.label} 결산`} sub={`${monthLabel(r.period.from)} ~ ${monthLabel(r.period.to)}`}>
      <Big
        items={[
          { k: "수입", v: won(r.income.total), tone: "text-[#3182F6]" },
          { k: "지출", v: won(r.expense.total), tone: "text-[#F04452]" },
          ...(r.endBalance != null ? [{ k: "기간 말 잔고", v: won(r.endBalance) }] : []),
        ]}
      />
      <div className="-mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[12px] text-[#8B95A1]">
        <span className="num">회비 {num(r.income.fee)}</span>
        {r.income.interest > 0 && <span className="num">이자 {num(r.income.interest)}</span>}
        {r.income.other > 0 && <span className="num">기타 수입 {num(r.income.other)}</span>}
        <span className="num">모임 {r.meetings.length}번 {num(r.expense.meetings)}</span>
        {r.expense.other > 0 && <span className="num">기타 지출 {num(r.expense.other)}</span>}
      </div>
      {r.years.length > 1 && (
        <Block title="연도별 수입·지출">
          <YearBars rows={r.years} />
        </Block>
      )}
      <Block title="계원별 회비 납입률" right="낸 달 / 내야 할 달">
        <ul className="space-y-2.5">
          {r.members.map((m) => (
            <li key={m.member.id} className="flex items-center gap-3">
              <span className="w-[52px] shrink-0 text-[13px] font-semibold">{m.member.name}</span>
              <RateBar rate={m.rate ?? 0} />
              <span className="num w-[96px] shrink-0 text-right text-[12px] text-[#4E5968]">
                <b className="text-[13px] text-[#191F28]">{Math.round((m.rate ?? 0) * 100)}%</b> {m.done}/{m.due}
              </span>
            </li>
          ))}
        </ul>
      </Block>
      {r.meetings.length > 0 && (
        <Block title="모임">
          <table className="w-full">
            <tbody className="num">
              {r.meetings.map(({ meeting: m, total }) => (
                <tr key={m.id}>
                  <td className={cn(td, "w-[86px] text-[#8B95A1]")}>{m.dateUnknown ? `${m.start.slice(0, 7).replace("-", ".")}` : date(m.start).slice(0, 10)}</td>
                  <td className={td}>
                    {m.emoji} {m.name}
                  </td>
                  <td className={cn(td, "text-right font-semibold")}>{num(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
    </Paper>
  );
}
