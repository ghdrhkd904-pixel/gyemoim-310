/**
 * 리포트용 차트 — 이미지(PNG) 내보내기에서 글자가 깨지지 않도록
 * SVG 안에는 글자를 넣지 않고(도형만), 글자는 모두 HTML 로 표시
 */
import { num } from "../../lib/format";

/** 차분한 범주색 (입금 파랑·출금 빨강과 구분되도록 채도 조절) */
export const CHART_COLORS = ["#3182F6", "#00A6B4", "#7B61FF", "#FF8A3D", "#03B26C", "#E0569B", "#B3742E", "#8B95A1", "#F2B705", "#4E5968"];

export function Donut({ slices, size = 168, thickness = 30 }: { slices: { amount: number }[]; size?: number; thickness?: number }) {
  const total = slices.reduce((s, x) => s + x.amount, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="분류별 비율">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F2F4F6" strokeWidth={thickness} />
      {slices.map((s, i) => {
        const len = (s.amount / total) * c;
        const el = (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={CHART_COLORS[i % CHART_COLORS.length]}
            strokeWidth={thickness}
            strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

/** 연도별 막대 (수입·지출 두 계열) — 순수 HTML */
export function YearBars({ rows }: { rows: { year: number; fee: number; spend: number }[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.fee, r.spend]));
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height: 150 }}>
        {rows.map((r) => (
          <div key={r.year} className="flex h-full flex-1 items-end justify-center gap-[3px]">
            <div title={`회비 ${num(r.fee)}원`} style={{ height: `${(r.fee / max) * 100}%`, background: "#3182F6" }} className="w-full max-w-[16px] rounded-t-[4px]" />
            <div title={`지출 ${num(r.spend)}원`} style={{ height: `${(r.spend / max) * 100}%`, background: "#FF8A3D" }} className="w-full max-w-[16px] rounded-t-[4px]" />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 border-t border-[#E5E8EB] pt-1.5">
        {rows.map((r) => (
          <div key={r.year} className="num flex-1 text-center text-[11px] text-[#8B95A1]">
            {rows.length > 6 ? `'${String(r.year).slice(2)}` : r.year}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-[12px] text-[#4E5968]">
        <Legend color="#3182F6" label="회비 수입" />
        <Legend color="#FF8A3D" label="모임·기타 지출" />
      </div>
    </div>
  );
}

export function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
      {label}
    </span>
  );
}

export function RateBar({ rate }: { rate: number }) {
  const color = rate >= 0.999 ? "#03B26C" : rate >= 0.9 ? "#3182F6" : "#FF8A3D";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F4F6]">
      <div className="h-full rounded-full" style={{ width: `${Math.round(rate * 100)}%`, background: color }} />
    </div>
  );
}
