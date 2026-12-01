import { ArrowLeft, Camera, Car, ChartPie, Copy, MapPin, Pencil, Plus, Route as RouteIcon, Trash } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Badge, Card, EmptyState, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { categoryOf, EXPENSE_CATEGORIES } from "../../domain/categories";
import { deleteMeeting, isTracked, meetingSettlement, transferText } from "../../domain/meetings";
import type { Expense, Meeting } from "../../domain/types";
import { cn, num, shortDate, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { ExpenseSheet } from "./ExpenseSheet";
import { MeetingForm } from "./MeetingForm";
import { meetingPeriod } from "./MeetingsPage";
import { TravelSheet } from "./TravelSheet";
import { VehicleSheet } from "./VehicleSheet";

export function MeetingDetail({ id }: { id?: string }) {
  const data = useData();
  const m = data.meetings.find((x) => x.id === id);
  if (!m)
    return (
      <Card className="mt-4">
        <EmptyState
          icon="🔍"
          title="모임을 찾을 수 없어요"
          action={
            <Button block variant="secondary" onClick={() => go("meetings")}>
              모임 목록으로
            </Button>
          }
        />
      </Card>
    );
  return <Detail m={m} />;
}

type Panel = null | { k: "expense"; expense?: Expense } | { k: "edit" } | { k: "travel" } | { k: "vehicle" } | { k: "delete" } | { k: "text" };

function Detail({ m }: { m: Meeting }) {
  const data = useData();
  const { canEdit, update, toast } = useStore();
  const [panel, setPanel] = useState<Panel>(null);
  const s = useMemo(() => meetingSettlement(data, m), [data, m]);
  const tracked = isTracked(data, m);
  const name = (id: string) => data.members.find((x) => x.id === id)?.name ?? id;
  const close = () => setPanel(null);

  const copyText = async () => {
    const text = transferText(data, m);
    try {
      await navigator.clipboard.writeText(text);
      toast("송금 안내를 복사했어요. 카톡에 붙여넣으세요");
    } catch {
      setPanel({ k: "text" }); // 복사 권한이 없으면 직접 복사하도록 보여줌
    }
  };

  // 날짜별 묶기
  const groups = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const e of [...m.expenses].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
      const k = e.date ?? "";
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.entries()];
  }, [m.expenses]);

  const byCategory = useMemo(() => {
    const t = new Map<string, number>();
    for (const e of m.expenses) t.set(e.category, (t.get(e.category) ?? 0) + e.amount);
    return EXPENSE_CATEGORIES.filter((c) => t.get(c.id)).map((c) => ({ ...c, amount: t.get(c.id)! })).sort((a, b) => b.amount - a.amount);
  }, [m.expenses]);

  return (
    <div className="flex flex-col gap-3 pb-20 md:pb-0">
      <header className="flex items-center gap-1 pt-1">
        <button onClick={() => go("meetings")} aria-label="모임 목록" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-white">
          <ArrowLeft size={24} />
        </button>
        <div className="flex-1" />
        <Button size="sm" variant="secondary" className="mr-1 bg-white" onClick={() => go("reports", `meeting:${m.id}`)}>
          <ChartPie size={16} /> 리포트
        </Button>
        {canEdit && (
          <>
            <button onClick={() => setPanel({ k: "edit" })} aria-label="모임 정보 고치기" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-white">
              <Pencil size={20} />
            </button>
            <button onClick={() => setPanel({ k: "delete" })} aria-label="모임 삭제" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink-3 hover:bg-white">
              <Trash size={20} />
            </button>
          </>
        )}
      </header>

      {/* 요약 */}
      <Card className="pt-6">
        <div className="flex items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-fill text-[30px]">{m.emoji}</span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-tight">{m.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
              <span>{meetingPeriod(m)}</span>
              {m.place && (
                <span className="flex items-center gap-0.5">
                  <MapPin size={13} /> {m.place}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-6 text-[15px] font-medium text-ink-3">총 비용</div>
        <div className="num text-[32px] font-bold leading-tight">{won(s.totals.total)}</div>
        {s.perPerson != null && (
          <div className="num mt-1 text-[15px] text-ink-2">
            {s.people}명 · 1인 <b className="font-bold">{won(s.perPerson)}</b>
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-[16px] bg-fill p-4 text-[14px]">
          <Stat k="모임통장 결제" v={s.clubPaid} />
          <Stat k="개인 먼저 결제" v={s.personalPaid} />
          <Stat k="교통비 지원" v={s.totals.travel} />
          <Stat k="차량 제공" v={s.totals.vehicle + s.totals.other} label={s.totals.other ? "차량·기타" : undefined} />
        </div>
        {s.before != null && s.after != null && (
          <div className="mt-4 flex items-center justify-between gap-2 text-[15px]">
            <span className="text-ink-3">모임 잔고</span>
            <span className="num font-semibold">
              {won(s.before)} → <span className={cn(s.belowReserve && "text-out")}>{won(s.after)}</span>
            </span>
          </div>
        )}
        {s.belowReserve && (
          <Badge tone="warn" className="mt-2">
            모임 후 잔고가 최소유지비 {num(data.settings.minReserve / 10000)}만원보다 적어요
          </Badge>
        )}
      </Card>

      {/* 정산 */}
      <Card>
        <SectionTitle
          right={
            s.rows.length > 0 && (
              <Button size="sm" variant="soft" onClick={copyText}>
                <Copy size={15} /> 송금 안내 복사
              </Button>
            )
          }
        >
          누가 얼마 받나요
        </SectionTitle>
        {s.rows.length === 0 ? (
          <p className="py-4 text-[15px] text-ink-3">돌려줄 돈이 없어요. 모두 모임통장으로 결제했어요.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {s.rows.map((r) => (
              <div key={r.memberId} className="rounded-[16px] bg-fill px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar id={r.memberId} name={name(r.memberId)} size={40} />
                  <span className="flex-1 text-[16px] font-bold">{name(r.memberId)}</span>
                  <span className="num text-[18px] font-bold">{won(r.total)}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[52px]">
                  {r.personal > 0 && <Part k="개인결제" v={r.personal} />}
                  {r.travel > 0 && <Part k="교통비" v={r.travel} />}
                  {r.vehicle > 0 && <Part k="차량" v={r.vehicle} />}
                  {r.other > 0 && <Part k="기타" v={r.other} />}
                  <span className="flex-1" />
                  {tracked ? (
                    r.remaining === 0 ? (
                      <Badge tone="ok" className="h-7 text-[13px]">송금 완료</Badge>
                    ) : (
                      <Badge tone="warn" className="h-7 text-[13px]">{won(r.remaining)} 보낼 차례</Badge>
                    )
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        {tracked && s.rows.some((r) => r.remaining > 0) && (
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">모임통장에서 보낸 돈은 카카오뱅크 내역을 가져오면 자동으로 '송금 완료'가 돼요.</p>
        )}
      </Card>

      {/* 지출 */}
      <Card>
        <SectionTitle
          right={
            canEdit && (
              <Button size="sm" variant="soft" onClick={() => setPanel({ k: "expense" })}>
                <Plus size={16} /> 지출 입력
              </Button>
            )
          }
        >
          지출 {m.expenses.length}건
        </SectionTitle>
        {byCategory.length > 0 && (
          <div className="no-scrollbar -mx-5 mb-2 flex gap-1.5 overflow-x-auto px-5 pb-1 md:flex-wrap">
            {byCategory.map((c) => (
              <span key={c.id} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-fill px-3 text-[13px] font-semibold text-ink-2">
                {c.emoji} {c.label} <span className="num font-medium text-ink-3">{num(c.amount)}</span>
              </span>
            ))}
          </div>
        )}
        {m.expenses.length === 0 ? (
          <EmptyState
            icon="🧾"
            title="아직 지출이 없어요"
            body="개인카드로 먼저 낸 돈도 여기 적어 두면 정산이 자동으로 돼요."
            action={
              canEdit && (
                <Button block onClick={() => setPanel({ k: "expense" })}>
                  <Plus size={18} /> 첫 지출 입력
                </Button>
              )
            }
          />
        ) : (
          groups.map(([day, items]) => (
            <div key={day} className="mt-3">
              <div className="mb-1 flex items-baseline justify-between text-[14px]">
                <span className="font-bold text-ink-2">{day ? shortDate(day) : "날짜 미상"}</span>
                <span className="num text-ink-3">{num(items.reduce((a, e) => a + e.amount, 0))}원</span>
              </div>
              <ul>
                {items.map((e) => {
                  const c = categoryOf(e.category);
                  return (
                    <li key={e.id}>
                      <button
                        disabled={!canEdit}
                        onClick={() => setPanel({ k: "expense", expense: e })}
                        className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-[14px] px-2 py-2.5 text-left enabled:hover:bg-fill"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill text-[20px]">{c.emoji}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[16px] font-semibold">{e.item}</span>
                            {e.receiptIds.length > 0 && <Camera size={14} className="shrink-0 text-ink-4" />}
                          </span>
                          <span className="block truncate text-[13px] text-ink-3">
                            {e.payer === "club" ? (e.txId ? "모임통장 카드" : "모임통장") : `${name(e.payer)} 개인결제`}
                            {e.note ? ` · ${e.note}` : ""}
                          </span>
                        </span>
                        <span className={cn("num shrink-0 text-[16px] font-bold", e.payer !== "club" && "text-brand")}>{num(e.amount)}원</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </Card>

      {/* 교통비 */}
      <Card>
        <SectionTitle
          right={
            canEdit && (
              <Button size="sm" variant="secondary" onClick={() => setPanel({ k: "travel" })}>
                {m.travelSupports.length ? "수정" : "입력"}
              </Button>
            )
          }
        >
          교통비 지원
        </SectionTitle>
        {m.travelSupports.length === 0 ? (
          <p className="text-[15px] text-ink-3">집 ↔ 모임 장소 왕복거리로 자동 계산해요.</p>
        ) : (
          <ul className="flex flex-col">
            {m.travelSupports.map((t) => (
              <li key={t.memberId} className="flex items-center gap-3 py-2.5">
                <Avatar id={t.memberId} name={name(t.memberId)} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{name(t.memberId)}</span>
                  <span className="flex items-center gap-1 truncate text-[13px] text-ink-3">
                    <RouteIcon size={12} />
                    {[t.from, t.to].filter(Boolean).join(" ↔ ") || "구간 미기록"}
                    {t.roundTripKm != null && ` · 왕복 ${num(t.roundTripKm)}km`}
                  </span>
                </span>
                <span className="text-right">
                  <span className="num block text-[15px] font-bold">{won(t.paid)}</span>
                  {t.calculated != null && t.calculated !== t.paid && <span className="num block text-[12px] text-ink-4">계산 {num(t.calculated)}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* 차량 */}
      <Card>
        <SectionTitle
          right={
            canEdit && (
              <Button size="sm" variant="secondary" onClick={() => setPanel({ k: "vehicle" })}>
                {m.vehicles.length ? "수정" : "입력"}
              </Button>
            )
          }
        >
          차량 제공
        </SectionTitle>
        {m.vehicles.length === 0 ? (
          <p className="text-[15px] text-ink-3">차를 가져온 계원에게 톨비·기름값을 정산해요.</p>
        ) : (
          m.vehicles.map((v) => (
            <div key={v.memberId} className="py-2">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-fill text-ink-2">
                  <Car size={18} />
                </span>
                <span className="flex-1 text-[15px] font-semibold">{name(v.memberId)}</span>
                <span className="text-right">
                  <span className="num block text-[15px] font-bold">{won(v.paid)}</span>
                  {v.calculated != null && v.calculated !== v.paid && <span className="num block text-[12px] text-ink-4">계산 {num(v.calculated)}</span>}
                </span>
              </div>
              {v.legs.length > 0 && (
                <ul className="mt-1.5 ml-12 space-y-0.5 text-[13px] text-ink-3">
                  {v.legs.map((l, i) => (
                    <li key={i} className="num">
                      {l.from} → {l.to} · {num(l.km)}km · 톨비 {num(l.toll)}
                    </li>
                  ))}
                </ul>
              )}
              {v.note && <p className="mt-1 ml-12 text-[13px] text-ink-3">{v.note}</p>}
            </div>
          ))
        )}
        {m.otherPayouts.map((o, i) => (
          <div key={i} className="mt-2 flex items-center justify-between rounded-[12px] bg-fill px-4 py-3 text-[14px]">
            <span>
              {name(o.memberId)} 기타 정산 {o.note && <span className="text-ink-3">· {o.note}</span>}
            </span>
            <b className="num">{won(o.amount)}</b>
          </div>
        ))}
      </Card>

      {m.note && <p className="px-2 text-[13px] leading-relaxed text-ink-3">📝 {m.note}</p>}
      {m.sourceSheet && <p className="px-2 text-[13px] text-ink-4">엑셀 '{m.sourceSheet}' 시트에서 옮긴 모임이에요.</p>}

      {/* 모바일: 빠른 지출 입력 */}
      {canEdit && (
        <button
          onClick={() => setPanel({ k: "expense" })}
          className="fixed right-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 flex h-14 items-center gap-2 rounded-full bg-brand pr-6 pl-5 text-[16px] font-bold text-white shadow-[0_6px_20px_rgba(49,130,246,0.35)] active:scale-95 md:hidden"
        >
          <Plus size={22} /> 지출
        </button>
      )}

      <ExpenseSheet open={panel?.k === "expense"} onOpenChange={(o) => !o && close()} meeting={m} expense={panel?.k === "expense" ? panel.expense : undefined} />
      <MeetingForm open={panel?.k === "edit"} onOpenChange={(o) => !o && close()} meeting={m} />
      <TravelSheet open={panel?.k === "travel"} onOpenChange={(o) => !o && close()} meeting={m} />
      <VehicleSheet open={panel?.k === "vehicle"} onOpenChange={(o) => !o && close()} meeting={m} />
      <Sheet open={panel?.k === "text"} onOpenChange={(o) => !o && close()} title="송금 안내" description="아래 글을 길게 눌러 복사한 뒤 카톡에 붙여넣으세요.">
        <textarea readOnly value={transferText(data, m)} className="h-72 w-full rounded-[14px] bg-fill p-4 text-[15px] leading-relaxed" onFocus={(e) => e.target.select()} />
      </Sheet>
      <Sheet
        open={panel?.k === "delete"}
        onOpenChange={(o) => !o && close()}
        title="이 모임을 지울까요?"
        description={`${m.name}의 지출 ${m.expenses.length}건, 교통비·차량 기록이 모두 지워져요. 카카오뱅크에서 온 거래는 '확인 필요'로 돌아가요.`}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={close}>
              취소
            </Button>
            <Button
              variant="danger"
              size="lg"
              className="flex-1"
              onClick={() => {
                update((d) => deleteMeeting(d, m.id), { action: "모임 삭제", entity: `meeting:${m.id}`, detail: m.name });
                toast("모임을 지웠어요");
                go("meetings");
              }}
            >
              지우기
            </Button>
          </div>
        }
      >
        <span />
      </Sheet>
    </div>
  );
}

function Stat({ k, v, label }: { k: string; v: number; label?: string }) {
  return (
    <div>
      <div className="text-ink-3">{label ?? k}</div>
      <div className="num text-[16px] font-bold text-ink">{won(v)}</div>
    </div>
  );
}

function Part({ k, v }: { k: string; v: number }) {
  return (
    <span className="num rounded-full bg-white px-2.5 py-1 text-[13px] font-medium text-ink-2">
      {k} {num(v)}
    </span>
  );
}

