import { FileCode, FileSpreadsheet, Globe } from "lucide-react";
import { useState } from "react";
import { Card, SectionTitle, Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { workbookBytes } from "../../domain/excelExport";
import { publicExport } from "../../domain/publish";
import { useData, useStore } from "../../store/AppStore";
import { downloadFile } from "../../store/storage";
import { buildShareHtml, NoOfflineBuildError } from "./shareFile";

const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, "");

/** 계원과 나누기: 공유용 HTML 파일 / 공개용 data.json / 엑셀 */
export function ShareCard() {
  const data = useData();
  const { toast, update, source } = useStore();
  const [mask, setMask] = useState(false);
  const [busy, setBusy] = useState(false);
  const log = (action: string) => source === "local" && update((d) => d, { action, entity: "all" });

  return (
    <Card className="mb-3">
      <SectionTitle>계원과 나누기</SectionTitle>
      <p className="mb-3 text-[14px] leading-relaxed text-ink-3">
        계좌번호·영수증 사진·메모·변경 이력은 빼고, 확인 전 거래는 내용을 가려서 내보내요.
      </p>
      <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-ink-2">
        <input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} className="h-5 w-5 accent-brand" />
        이름 가운데 글자 가리기 (홍길동 → 홍*동)
      </label>
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          block
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const html = await buildShareHtml(publicExport(data, { maskNames: mask }));
              downloadFile(`310계모임_${stamp()}.html`, html, "text/html");
              log("공유용 파일 만들기");
              toast("파일을 저장했어요. 카톡 채팅방에 파일로 보내세요");
            } catch (e) {
              toast(e instanceof NoOfflineBuildError ? e.message : "파일을 만들지 못했어요");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Spinner className="h-5 w-5 border-white/40 border-t-white" /> : <FileCode size={19} />} 공유용 파일 만들기 (카톡 전송용)
        </Button>
        <Button
          size="lg"
          variant="soft"
          block
          onClick={() => {
            downloadFile("data.json", JSON.stringify(publicExport(data, { maskNames: mask })));
            log("공개용 자료 내보내기");
            toast("data.json 을 저장했어요. GitHub 저장소 public 폴더에 올리면 링크에 반영돼요");
          }}
        >
          <Globe size={19} /> 링크용 자료 내보내기 (data.json)
        </Button>
        <Button
          size="lg"
          variant="secondary"
          block
          onClick={() => {
            downloadFile(`310계모임_${stamp()}.xlsx`, workbookBytes(data), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            toast("엑셀 파일을 저장했어요");
          }}
        >
          <FileSpreadsheet size={19} /> 엑셀로 내보내기 (.xlsx)
        </Button>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-4">
        공유용 파일: 받은 사람은 파일을 열기만 하면 돼요(인터넷 없어도 됨). 링크용 자료: 계모임 링크를 연 계원이 항상 최신 자료를 봐요.
      </p>
    </Card>
  );
}
