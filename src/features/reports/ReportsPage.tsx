import { Copy, Image as ImageIcon, Printer } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PageHeader } from "../../components/layout/AppShell";
import { Card, EmptyState, Segmented, Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Chip } from "../../components/ui/form";
import { nowYM } from "../../domain/month";
import { meetingReportText, monthlyReportText, periodOptions, periodReportText } from "../../domain/reports";
import { monthLabel } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { copyText, paperToPng, sharePng } from "./exporting";
import { MeetingPaper, MonthlyPaper, PAPER_WIDTH, PeriodPaper } from "./papers";

type Kind = "meeting" | "month" | "period";

/** param: "meeting:g-2026-11" | "month:2026-11" | "period:2026년" */
export function ReportsPage({ param }: { param?: string }) {
  const data = useData();
  const { toast } = useStore();
  const today = nowYM();
  const [pk, pv] = (param ?? "").split(/:(.*)/s) as [Kind | "", string?];
  const kind: Kind = pk === "month" || pk === "period" || pk === "meeting" ? pk : data.meetings.length ? "meeting" : "month";

  const meetings = useMemo(() => [...data.meetings].sort((a, b) => b.start.localeCompare(a.start)), [data.meetings]);
  const months = useMemo(() => {
    const s = new Set<string>([today]);
    for (const t of data.transactions) s.add(t.datetime.slice(0, 7));
    return [...s].filter((m) => m <= today).sort().reverse().slice(0, 36);
  }, [data.transactions, today]);
  const periods = useMemo(() => periodOptions(data, today), [data, today]);

  const sel =
    kind === "meeting" ? (meetings.find((m) => m.id === pv) ?? meetings[0])?.id : kind === "month" ? (months.includes(pv ?? "") ? pv! : months[0]) : (periods.find((p) => p.label === pv) ?? periods[0]).label;
  const setSel = (k: Kind, v?: string) => go("reports", v ? `${k}:${v}` : k);

  const paperRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const meeting = meetings.find((m) => m.id === sel);
  const period = periods.find((p) => p.label === sel);
  const title = kind === "meeting" ? meeting?.name ?? "" : kind === "month" ? `${monthLabel(sel ?? today)} 입금 내역` : `${sel} 결산`;
  const text = () =>
    kind === "meeting" && meeting ? meetingReportText(data, meeting) : kind === "month" ? monthlyReportText(data, sel!) : period ? periodReportText(data, period, today) : "";

  let paper: ReactNode = null;
  if (kind === "meeting" && meeting) paper = <MeetingPaper data={data} meeting={meeting} />;
  if (kind === "month" && sel) paper = <MonthlyPaper data={data} month={sel} />;
  if (kind === "period" && period) paper = <PeriodPaper data={data} period={period} today={today} />;

  return (
    <div>
      <PageHeader title="리포트" sub="계원들에게 카톡으로 공유하세요" />
      <Segmented
        className="mb-3"
        value={kind}
        onChange={(k) => setSel(k)}
        options={[
          { value: "meeting", label: "모임 정산" },
          { value: "month", label: "월간 공지" },
          { value: "period", label: "결산" },
        ]}
      />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        {kind === "meeting" &&
          meetings.map((m) => (
            <Chip key={m.id} on={m.id === sel} onClick={() => setSel("meeting", m.id)} className={m.id === sel ? "" : "bg-white"}>
              {m.emoji} {m.name}
            </Chip>
          ))}
        {kind === "month" &&
          months.map((m) => (
            <Chip key={m} on={m === sel} onClick={() => setSel("month", m)} className={m === sel ? "" : "bg-white"}>
              {m.slice(2, 4)}년 {Number(m.slice(5))}월
            </Chip>
          ))}
        {kind === "period" &&
          periods.map((p) => (
            <Chip key={p.label} on={p.label === sel} onClick={() => setSel("period", p.label)} className={p.label === sel ? "" : "bg-white"}>
              {p.label}
            </Chip>
          ))}
      </div>

      {!paper ? (
        <Card>
          <EmptyState icon="📊" title="아직 만들 리포트가 없어요" body="모임을 만들거나 카카오뱅크 내역을 가져오면 리포트를 만들 수 있어요." />
        </Card>
      ) : (
        <>
          <div className="sticky top-0 z-10 -mx-4 mb-3 grid grid-cols-3 gap-2 bg-bg/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0">
            <Button
              size="lg"
              disabled={busy}
              onClick={async () => {
                if (!paperRef.current) return;
                setBusy(true);
                try {
                  const blob = await paperToPng(paperRef.current);
                  const r = await sharePng(blob, `${data.settings.clubName}_${title}.png`.replace(/[\\/:*?"<>|\s]+/g, "_"), title);
                  if (r === "downloaded") toast("이미지를 저장했어요. 카톡에서 사진으로 보내세요");
                } catch (e) {
                  toast(`이미지를 만들지 못했어요: ${(e as Error).message}`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? <Spinner className="h-5 w-5 border-white/40 border-t-white" /> : <ImageIcon size={18} />} 이미지
            </Button>
            <Button size="lg" variant="secondary" className="bg-white" onClick={() => window.print()}>
              <Printer size={18} /> PDF
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="bg-white"
              onClick={async () => toast((await copyText(text())) ? "글을 복사했어요. 카톡에 붙여넣으세요" : "복사하지 못했어요")}
            >
              <Copy size={18} /> 글 복사
            </Button>
          </div>
          <ScaledPreview>
            <div ref={paperRef}>{paper}</div>
          </ScaledPreview>
          <p className="mt-3 text-center text-[13px] text-ink-4">PDF는 인쇄 창에서 'PDF로 저장'을 고르세요.</p>
        </>
      )}
    </div>
  );
}

/** 540px 지면을 화면 폭에 맞게 축소해서 보여줌 (캡처·인쇄 때는 원래 크기) */
function ScaledPreview({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>();
  useLayoutEffect(() => {
    const o = outer.current;
    if (!o) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, o.clientWidth / PAPER_WIDTH)));
    ro.observe(o);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const i = inner.current;
    if (!i) return;
    const ro = new ResizeObserver(() => setH(i.offsetHeight * scale));
    ro.observe(i);
    setH(i.offsetHeight * scale);
    return () => ro.disconnect();
  }, [scale]);
  return (
    <div ref={outer} data-print-root className="overflow-hidden rounded-card shadow-[0_2px_12px_rgba(0,0,0,0.06)]" style={{ height: h }}>
      <div ref={inner} data-preview-scale style={{ width: PAPER_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  );
}
