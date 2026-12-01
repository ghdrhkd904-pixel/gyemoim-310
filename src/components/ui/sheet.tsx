import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "../../lib/format";

/**
 * 모바일: 아래에서 올라오는 시트 / PC: 가운데 창
 * 브라우저 기본 <dialog> 사용 — 포커스 가두기·Esc 닫기·배경 클릭 닫기 기본 지원, 외부 라이브러리 없음
 * (Radix Dialog 는 React 19.3 에서 무한 렌더링이 생겨 교체)
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (open) {
      setClosing(false);
      setMounted(true);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setClosing(false);
      setMounted(false);
    }, 190);
    return () => window.clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    const d = ref.current;
    if (!mounted || !d) return;
    if (!d.open) d.showModal();
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      if (d.open) d.close();
    };
  }, [mounted]);

  if (!mounted) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      data-state={closing ? "closed" : "open"}
      onCancel={(e) => {
        e.preventDefault();
        onOpenChange(false);
      }}
      onMouseDown={(e) => {
        // 배경(시트 바깥) 클릭 시 닫기
        if (e.target === ref.current) onOpenChange(false);
      }}
      className="sheet-dialog m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 md:flex md:items-center md:justify-center"
    >
      <div
        data-state={closing ? "closed" : "open"}
        className={cn(
          "sheet-panel fixed inset-x-0 bottom-0 flex max-h-[92dvh] flex-col rounded-t-[24px] bg-card text-ink",
          "md:static md:w-[480px] md:max-h-[86dvh] md:rounded-[24px]",
          className,
        )}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-fill-2 md:hidden" />
        <div className="flex items-start gap-3 px-6 pt-5 pb-2">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[21px] font-bold leading-snug">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1.5 text-[15px] leading-relaxed text-ink-3">
                {description}
              </p>
            )}
          </div>
          <button
            onClick={() => onOpenChange(false)}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-fill"
            aria-label="닫기"
          >
            <X size={22} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">{children}</div>
        {footer && <div className="pb-safe px-6 pt-2 pb-5">{footer}</div>}
      </div>
    </dialog>
  );
}
