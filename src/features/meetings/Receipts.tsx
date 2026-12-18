import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Spinner } from "../../components/ui/basics";
import { useData, useStore } from "../../store/AppStore";
import { loadReceipt } from "../../sync/receipts";

/** 화면에 보여 줄 사진 하나 — 새로 고른 사진(dataUrl) 또는 저장된 사진(id) */
export type ReceiptRef = { id?: string; dataUrl?: string };

/** 저장된 사진을 (이 기기 → GitHub 순서로) 불러옴. undefined = 불러오는 중, null = 못 찾음 */
export function useReceiptUrl(r: ReceiptRef): string | null | undefined {
  const data = useData();
  const { cloud } = useStore();
  const [url, setUrl] = useState<string | null | undefined>(r.dataUrl);
  useEffect(() => {
    if (r.dataUrl) return setUrl(r.dataUrl);
    if (!r.id) return setUrl(null);
    let alive = true;
    setUrl(undefined);
    loadReceipt(data, r.id, cloud).then(
      (u) => alive && setUrl(u),
      () => alive && setUrl(null),
    );
    return () => {
      alive = false;
    };
    // 사진은 id 별로 바뀌지 않음 — data 전체가 바뀔 때마다 다시 받지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.id, r.dataUrl, cloud?.token]);
  return url;
}

export function ReceiptThumb({ r, label, onOpen }: { r: ReceiptRef; label: string; onOpen: () => void }) {
  const url = useReceiptUrl(r);
  return (
    <button type="button" onClick={onOpen} aria-label={`${label} 크게 보기`} className="flex h-24 w-20 items-center justify-center overflow-hidden rounded-[12px] bg-fill">
      {url ? <img src={url} alt={label} className="h-full w-full object-cover" /> : url === undefined ? <Spinner className="h-5 w-5" /> : <ImageOff size={20} className="text-ink-4" />}
    </button>
  );
}

/** 영수증 크게 보기 (여러 장이면 좌우로 넘김) — 지출 입력 창(<dialog>) 위에 뜨도록 자체 <dialog> 사용 */
export function ReceiptViewer({ items, index, onClose }: { items: ReceiptRef[]; index: number | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(index ?? 0);
  const open = index != null && !!items[index];
  useEffect(() => {
    if (index != null) setI(index);
  }, [index]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const go = (n: number) => setI(Math.max(0, Math.min(items.length - 1, n)));
  return (
    <dialog
      ref={ref}
      aria-label="영수증 사진"
      onCancel={(e) => {
        // Esc: 사진만 닫고 아래 지출 입력 창은 그대로
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(i - 1);
        if (e.key === "ArrowRight") go(i + 1);
      }}
      onClick={(e) => (e.stopPropagation(), onClose())}
      onMouseDown={(e) => e.stopPropagation()}
      className="m-0 h-full max-h-none w-full max-w-none bg-black/90 p-0 backdrop:bg-black/60"
    >
      {open && items[i] && (
        <div className="relative flex h-full w-full items-center justify-center">
          <Big r={items[i]} />
          <button aria-label="닫기" onClick={onClose} className="absolute top-4 right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white">
            <X size={24} />
          </button>
          {items.length > 1 && (
            <>
              <span className="absolute top-6 left-1/2 -translate-x-1/2 text-[15px] font-semibold text-white/80">
                {i + 1} / {items.length}
              </span>
              {i > 0 && (
                <button aria-label="이전 사진" onClick={(e) => (e.stopPropagation(), go(i - 1))} className="absolute left-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white">
                  <ChevronLeft size={26} />
                </button>
              )}
              {i < items.length - 1 && (
                <button aria-label="다음 사진" onClick={(e) => (e.stopPropagation(), go(i + 1))} className="absolute right-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white">
                  <ChevronRight size={26} />
                </button>
              )}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

function Big({ r }: { r: ReceiptRef }) {
  const url = useReceiptUrl(r);
  if (url === undefined) return <Spinner className="h-8 w-8 border-white/30 border-t-white" />;
  if (!url) return <p className="text-[16px] text-white/80">사진을 불러오지 못했어요 (인터넷·GitHub 연결을 확인해 주세요)</p>;
  return <img src={url} alt="영수증" className="max-h-[90vh] max-w-[94vw] object-contain" onClick={(e) => e.stopPropagation()} />;
}
