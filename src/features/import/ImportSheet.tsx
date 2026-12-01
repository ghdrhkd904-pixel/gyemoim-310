import { CircleCheck, CircleExclamationPoint, FileSpreadsheet, Lock } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Badge, Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { WrongPasswordError } from "../../import/kakaobank/decrypt";
import { NeedPasswordError, readKakaoFile } from "../../import/kakaobank/parse";
import { importBankRows, type ImportSummary } from "../../import/importBank";
import { cn, date, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { prefs } from "../../store/storage";

type Step = { k: "pick" } | { k: "password"; wrong?: boolean } | { k: "working" } | { k: "done"; summary: ImportSummary } | { k: "error"; message: string };

export function ImportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { replace } = useStore();
  const [step, setStep] = useState<Step>({ k: "pick" });
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState("");
  const [pw, setPw] = useState(prefs.get("kbpw") ?? "");
  const [remember, setRemember] = useState(!!prefs.get("kbpw"));
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) setTimeout(() => setStep({ k: "pick" }), 250);
  };

  const run = (b: Uint8Array, password?: string) => {
    setStep({ k: "working" });
    // 화면에 '읽는 중'이 먼저 그려지도록 한 박자 쉬고 처리
    setTimeout(() => {
      try {
        const parsed = readKakaoFile(b, password);
        if (parsed.rows.length === 0) throw new Error("거래내역이 한 건도 없습니다. 조회기간을 확인해 주세요.");
        const { data: next, summary } = importBankRows(data, parsed.rows);
        replace(next);
        if (password) prefs.set("kbpw", remember ? password : null);
        setStep({ k: "done", summary });
      } catch (e) {
        if (e instanceof NeedPasswordError) setStep({ k: "password" });
        else if (e instanceof WrongPasswordError) setStep({ k: "password", wrong: true });
        else setStep({ k: "error", message: (e as Error).message });
      }
    }, 30);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer());
    setBytes(b);
    setFileName(f.name);
    run(b, pw || undefined);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    onFile(e.dataTransfer.files[0]);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title={step.k === "done" ? "가져오기 완료" : "카카오뱅크 내역 가져오기"}
      description={step.k === "pick" ? "카카오뱅크 앱에서 내보낸 엑셀 파일을 올려 주세요. 회비·지출·잔고가 자동으로 정리돼요." : undefined}
    >
      {step.k === "pick" && (
        <div className="pb-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={cn(
              "mt-2 flex flex-col items-center rounded-[20px] bg-fill px-6 py-9 text-center transition-colors",
              drag && "bg-brand-soft ring-2 ring-brand",
            )}
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-brand">
              <FileSpreadsheet size={30} />
            </span>
            <p className="mt-4 text-[17px] font-bold">파일을 여기에 끌어다 놓거나</p>
            <Button size="lg" className="mt-4 w-full max-w-[260px]" onClick={() => inputRef.current?.click()}>
              파일 고르기
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <ol className="mt-5 space-y-2 text-[15px] leading-relaxed text-ink-2">
            <li><b className="mr-1.5 text-brand">1</b>카카오뱅크 앱 → 모임통장 → 거래내역</li>
            <li><b className="mr-1.5 text-brand">2</b>오른쪽 위 메뉴 → <b>거래내역 내보내기</b> (엑셀, 이메일로 받기)</li>
            <li><b className="mr-1.5 text-brand">3</b>메일로 온 파일을 여기에 올리기</li>
          </ol>
          <p className="mt-4 text-[14px] text-ink-3">기간이 겹치는 파일을 올려도 같은 거래는 한 번만 들어가요.</p>
        </div>
      )}

      {step.k === "password" && (
        <form
          className="pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (bytes) run(bytes, pw);
          }}
        >
          <div className="mt-2 flex items-center gap-3 rounded-[16px] bg-fill px-4 py-3.5">
            <Lock size={20} className="text-ink-3" />
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{fileName}</span>
          </div>
          <label className="mt-5 block">
            <span className="mb-2 block text-[16px] font-bold">파일 비밀번호</span>
            <input
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pw}
              onChange={(e) => setPw(e.target.value.replace(/\s/g, ""))}
              placeholder="생년월일 6자리 (예: 900101)"
              className={cn(
                "num h-14 w-full rounded-[14px] bg-fill px-4 text-[20px] font-semibold tracking-[0.2em] outline-none placeholder:text-[16px] placeholder:font-normal placeholder:tracking-normal focus:ring-2 focus:ring-brand",
                step.wrong && "ring-2 ring-out",
              )}
            />
          </label>
          {step.wrong && <p className="mt-2 text-[14px] font-medium text-out">비밀번호가 맞지 않아요. 다시 확인해 주세요.</p>}
          <label className="mt-4 flex h-11 cursor-pointer items-center gap-2.5 text-[15px] text-ink-2">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-5 w-5 accent-brand" />
            이 기기에 비밀번호 기억하기
          </label>
          <p className="text-[13px] text-ink-4">비밀번호는 파일을 여는 데만 쓰고, 이 기기 밖으로 보내지 않아요.</p>
          <Button type="submit" size="xl" block className="mt-5" disabled={pw.length < 4}>
            열기
          </Button>
          <details className="mt-4 rounded-[14px] bg-fill px-4 py-3 text-[14px] text-ink-2">
            <summary className="cursor-pointer font-semibold">비밀번호로 열리지 않나요?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 leading-relaxed">
              <li>PC 엑셀에서 파일을 열고 비밀번호 입력</li>
              <li>파일 → 정보 → 통합 문서 보호 → 암호 설정에서 암호를 지우고 확인</li>
              <li>다른 이름으로 저장(.xlsx) 후 그 파일을 올리기</li>
            </ol>
          </details>
        </form>
      )}

      {step.k === "working" && (
        <div className="flex flex-col items-center py-16">
          <Spinner className="h-10 w-10" />
          <p className="mt-5 text-[16px] font-semibold text-ink-2">거래내역을 정리하고 있어요</p>
        </div>
      )}

      {step.k === "error" && (
        <div className="py-6 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-out-soft text-out">
            <CircleExclamationPoint size={30} />
          </span>
          <p className="mt-4 text-[17px] font-bold">파일을 읽지 못했어요</p>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-3">{step.message}</p>
          <Button variant="secondary" size="lg" className="mt-6 w-full max-w-[260px]" onClick={() => setStep({ k: "pick" })}>
            다른 파일 고르기
          </Button>
        </div>
      )}

      {step.k === "done" && <Done summary={step.summary} onClose={() => close(false)} />}
    </Sheet>
  );
}

function Done({ summary: s, onClose }: { summary: ImportSummary; onClose: () => void }) {
  const items: [string, string, string?][] = [
    ["💰", `회비 ${s.fee.count}건`, s.fee.count ? `${won(s.fee.amount)} · ${s.fee.months}달분 자동 반영` : undefined],
    ["🧾", `모임 지출 ${s.meetingExpense.count}건`, s.meetingExpense.count ? `${won(s.meetingExpense.amount)} 모임에 배정` : undefined],
    ["🤝", `정산 송금 ${s.settlements}건`, s.settlements ? "정산표 금액과 일치" : undefined],
    ["🏦", `이자 ${s.interest.count}건`, s.interest.count ? won(s.interest.amount) : undefined],
  ];
  return (
    <div className="pb-2">
      <div className="mt-1 rounded-[20px] bg-fill px-5 py-5">
        <div className="text-[15px] text-ink-3">
          {s.period ? `${date(s.period.from)} ~ ${date(s.period.to)}` : ""}
        </div>
        <div className="mt-1 text-[24px] font-bold">새 거래 {s.newCount}건</div>
        {s.duplicateCount > 0 && <div className="mt-1 text-[14px] text-ink-3">이미 있던 {s.duplicateCount}건은 건너뛰었어요</div>}
        <div className="mt-3">
          {s.balance.bankBalance == null ? null : s.balance.ok ? (
            <Badge tone="ok">
              <CircleCheck size={15} /> 잔액 일치 {won(s.balance.bankBalance)}
            </Badge>
          ) : (
            <Badge tone="out">
              <CircleExclamationPoint size={15} /> 잔액이 맞지 않아요
            </Badge>
          )}
        </div>
        {s.balance.firstBreak && (
          <p className="mt-2 text-[14px] leading-relaxed text-out">
            {date(s.balance.firstBreak.datetime)} 거래부터 은행 잔액({won(s.balance.firstBreak.actual)})과 계산({won(s.balance.firstBreak.expected)})이 달라요.
            빠진 기간의 파일이 있는지 확인해 주세요.
          </p>
        )}
      </div>
      <ul className="mt-3">
        {items
          .filter(([, , d]) => d)
          .map(([icon, t, d]) => (
            <li key={t} className="flex items-center gap-3.5 py-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-fill text-[20px]">{icon}</span>
              <div>
                <div className="text-[16px] font-semibold">{t}</div>
                <div className="num text-[14px] text-ink-3">{d}</div>
              </div>
            </li>
          ))}
      </ul>
      {s.needsReview > 0 ? (
        <>
          <div className="mt-2 rounded-[16px] bg-warn-soft px-4 py-3.5 text-[15px] leading-relaxed text-[#8a5300]">
            <b>{s.needsReview}건</b>은 누구 돈인지 / 어디에 쓴 돈인지 확인이 필요해요.
          </div>
          <Button
            size="xl"
            block
            className="mt-4"
            onClick={() => {
              onClose();
              go("inbox");
            }}
          >
            확인하러 가기
          </Button>
        </>
      ) : (
        <Button size="xl" block className="mt-4" onClick={onClose}>
          확인
        </Button>
      )}
    </div>
  );
}
