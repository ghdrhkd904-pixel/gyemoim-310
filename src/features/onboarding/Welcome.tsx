import { AlertTriangle, Cloud, Sparkles } from "lucide-react";
import { useState } from "react";
import { CloudSheet } from "../settings/CloudSheet";
import { Button } from "../../components/ui/button";
import { fakeBankRows, fakeData } from "../../demo/fake";
import { importBankRows } from "../../import/importBank";
import { useStore } from "../../store/AppStore";
import { LoadDataButton } from "../settings/SettingsPage";

/** 데이터가 없을 때 첫 화면 */
export function Welcome() {
  const { replace, toast, loadError, source } = useStore();
  const [connect, setConnect] = useState(false);
  if (source === "member")
    return (
      <div className="flex min-h-dvh items-center justify-center bg-card px-6">
        <div className="w-full max-w-[400px] py-12 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warn-soft text-warn">
            <AlertTriangle size={30} />
          </span>
          <h1 className="mt-5 text-[22px] font-bold">자료를 열 수 없어요</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-3">{loadError ?? "잠시 후 다시 열어 주세요."}</p>
          <Button size="xl" block className="mt-8" onClick={() => location.reload()}>
            다시 열기
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex min-h-dvh items-center justify-center bg-card px-6">
      <div className="w-full max-w-[400px] py-12 text-center">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-[24px] bg-brand text-[26px] font-extrabold text-white">310</span>
        <h1 className="mt-6 text-[28px] font-bold leading-tight">310 계모임 회계</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-3">
          회비, 모임 정산, 통장 잔고를
          <br />한 곳에서 쉽게 확인해요.
        </p>
        <div className="mt-10 flex flex-col gap-2.5">
          <Button size="xl" block onClick={() => setConnect(true)}>
            <Cloud size={20} /> GitHub 에서 불러오기 (총무)
          </Button>
          <LoadDataButton label="데이터 파일 불러오기" variant="secondary" size="xl" />
          <Button
            variant="secondary"
            size="xl"
            block
            onClick={() => {
              const { data } = importBankRows(fakeData(), fakeBankRows(), { who: "둘러보기" });
              replace(data);
              toast("가짜 데이터로 둘러보는 중이에요");
            }}
          >
            <Sparkles size={19} /> 가짜 데이터로 둘러보기
          </Button>
        </div>
        <p className="mt-6 text-[14px] leading-relaxed text-ink-4">
          계원은 카톡방에 올라온 <b className="font-semibold text-ink-3">계원용 링크</b>로 열면 돼요.
          <br />
          총무는 GitHub 에 연결하면 어느 기기에서나 같은 자료를 써요.
        </p>
      </div>
      <CloudSheet open={connect} onOpenChange={setConnect} />
    </div>
  );
}
