import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { avatarColor, cn, num, shortName } from "../../lib/format";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card bg-card p-5", className)} {...p} />;
}

export function SectionTitle({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 className="text-[19px] font-bold text-ink">{children}</h2>
      {right}
    </div>
  );
}

const TONES = {
  brand: "bg-brand-soft text-brand",
  ok: "bg-ok-soft text-ok",
  out: "bg-out-soft text-out",
  warn: "bg-warn-soft text-[#c26e00]",
  neutral: "bg-fill text-ink-2",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn("inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap", TONES[tone], className)}
      {...p}
    />
  );
}

export function Avatar({ id, name, size = 44, dim = false, className }: { id: string; name: string; size?: number; dim?: boolean; className?: string }) {
  return (
    <span
      aria-label={name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white transition-colors", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: dim ? "var(--color-fill-2)" : avatarColor(id),
        color: dim ? "var(--color-ink-3)" : "white",
      }}
    >
      {shortName(name)}
    </span>
  );
}

/** 숫자 카운트업 (처음 나타날 때만, 0.6초) */
export function CountUp({ value, className, suffix = "원" }: { value: number; className?: string; suffix?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return setShown(value);
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className={cn("num", className)}>
      {num(shown)}
      {suffix}
    </span>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-fill text-[30px]">{icon}</div>
      <p className="text-[18px] font-bold text-ink">{title}</p>
      {body && <p className="mt-2 text-[15px] leading-relaxed text-ink-3">{body}</p>}
      {action && <div className="mt-6 w-full max-w-[280px]">{action}</div>}
    </div>
  );
}

/** 토스 스타일 목록 한 줄 */
export function Row({
  left,
  title,
  sub,
  right,
  onClick,
  className,
}: {
  left?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex min-h-[64px] w-full items-center gap-3.5 rounded-[14px] py-2.5 text-left",
        onClick && "-mx-2 px-2 transition-colors hover:bg-fill active:bg-fill",
        className,
      )}
      style={onClick ? { width: "calc(100% + 16px)" } : undefined}
    >
      {left}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] font-semibold text-ink">{title}</div>
        {sub && <div className="mt-0.5 truncate text-[14px] text-ink-3">{sub}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </Comp>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex rounded-[14px] bg-fill-2/80 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 flex-1 rounded-[10px] text-[15px] font-semibold transition-all",
            o.value === value ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]" : "text-ink-3",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 켜기/끄기 스위치 */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-8 w-[52px] shrink-0 rounded-full transition-colors after:absolute after:-inset-2 after:content-['']", checked ? "bg-brand" : "bg-fill-2")}
    >
      <span className={cn("absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform", checked && "translate-x-5")} />
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn("inline-block h-6 w-6 animate-spin rounded-full border-[3px] border-fill-2 border-t-brand", className)} />;
}
