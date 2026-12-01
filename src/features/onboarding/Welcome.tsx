import { Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { fakeBankRows, fakeData } from "../../demo/fake";
import { importBankRows } from "../../import/importBank";
import { useStore } from "../../store/AppStore";
import { LoadDataButton } from "../settings/SettingsPage";

/** 데이터가 없을 때 첫 화면 */
export function Welcome() {
  const { replace, toast } = useStore();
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
          <LoadDataButton label="데이터 파일 불러오기" size="xl" />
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
          총무에게 받은 <b className="font-semibold text-ink-3">310계모임_data.json</b> 파일을 불러오면 돼요.
          <br />
          자료는 이 기기 안에만 저장돼요.
        </p>
      </div>
    </div>
  );
}
