import { Download, FolderOpen, PencilLine, Trash, Users } from "lucide-react";
import { MembersSheet } from "./MembersSheet";
import { RulesSheet } from "./RulesSheet";
import { useRef, useState } from "react";
import { PageHeader } from "../../components/layout/AppShell";
import { Card, SectionTitle, Switch } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { feeAt } from "../../domain/fees";
import { nowYM } from "../../domain/month";
import { date, monthLabel, num, won } from "../../lib/format";
import { CloudCard, ExcelButton, MemberLinkCard } from "./ShareCard";
import { useData, useStore } from "../../store/AppStore";
import { downloadFile, validateData } from "../../store/storage";
import { go } from "../../store/route";

export function SettingsPage() {
  const data = useData();
  const { canEdit, setCanEdit, replace, toast, storage, source, update } = useStore();
  const [confirmClear, setConfirmClear] = useState(false);
  const [panel, setPanel] = useState<null | "rules" | "members">(null);
  const s = data.settings;
  const today = nowYM();
  const lastBackup = [...data.auditLog].reverse().find((a) => a.action === "백업");

  const backup = () => {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    downloadFile(`310계모임_data_${stamp}.json`, JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 1));
    if (source === "local") update((d) => d, { action: "백업", entity: "all" });
    toast("백업 파일을 저장했어요");
  };

  return (
    <div>
      <PageHeader title="설정" />

      <Card className="mb-3">
        <SectionTitle>데이터</SectionTitle>
        <p className="mb-4 text-[14px] leading-relaxed text-ink-3">
          {source === "cloud" ? (
            <>자료는 GitHub 에 자동 저장돼요. 혹시 모를 때를 위해 가끔 백업 파일로도 저장해 두세요.</>
          ) : source === "local" ? (
            <>
              자료는 {storage.kind}에 자동 저장돼요. 가끔 백업 파일로 저장해 두세요.
              {lastBackup && ` (마지막 백업 ${lastBackup.at.slice(0, 10).replace(/-/g, ".")})`}
            </>
          ) : (
            <>
              총무가 {data.exportedAt ? date(data.exportedAt) : ""}에 올린 자료를 보고 있어요.
              {source === "embedded" ? " 공유받은 파일이라 수정할 수 없어요." : " 열 때마다 최신 자료로 바뀌어요."}
            </>
          )}
        </p>
        <div className="flex flex-col gap-2">
          {source !== "member" && (
            <>
              <Button variant="soft" size="lg" block onClick={backup}>
                <Download size={19} /> 백업 파일로 저장 (.json)
              </Button>
              <LoadDataButton label="백업 파일 불러오기" variant="secondary" />
            </>
          )}
          <ExcelButton />
        </div>
      </Card>

      {canEdit && (
        <>
          <CloudCard />
          <MemberLinkCard />
        </>
      )}

      <Card className="mb-3">
        <SectionTitle
          right={
            canEdit && (
              <Button size="sm" variant="soft" onClick={() => setPanel("members")}>
                <Users size={16} /> 계원 관리
              </Button>
            )
          }
        >
          계원 {data.members.length}명
        </SectionTitle>
        <p className="text-[14px] leading-relaxed text-ink-3">별칭(입금자명), 활동 상태(쉬는 중·탈퇴), 교통비 출발지를 관리해요.</p>
      </Card>

      <Card className="mb-3">
        <SectionTitle
          right={
            canEdit && (
              <Button size="sm" variant="soft" onClick={() => setPanel("rules")}>
                <PencilLine size={16} /> 수정
              </Button>
            )
          }
        >
          회칙
        </SectionTitle>
        <dl className="divide-y divide-line/70 text-[15px]">
          <Item k="월 회비" v={`${won(feeAt(s, today))} (${monthLabel(s.feeHistory[0]?.from ?? today)}부터)`} />
          <Item k="기수" v={s.generations.map((g) => `${g.name} ${g.from.replace("-", ".")}~${g.to ? g.to.replace("-", ".") : ""}`).join(" / ")} />
          <Item k="교통비 지원" v={(() => {
            const r = s.travelRules.find((x) => !x.to) ?? s.travelRules.at(-1);
            return r ? `왕복 ${r.perKm}km당 ${won(r.amount)} (내림)` : "-";
          })()} />
          <Item k="차량 제공" v={`연비 ${s.vehicleDefaults.kmPerLiter}km/L · 유가 ${num(s.vehicleDefaults.fuelPrice)}원/L`} />
          <Item k="모임 최소유지비" v={won(s.minReserve)} />
          {s.rejoinRule && <Item k="휴면 복귀" v={s.rejoinRule} />}
        </dl>
      </Card>
      <RulesSheet open={panel === "rules"} onOpenChange={(o) => setPanel(o ? "rules" : null)} />
      <MembersSheet open={panel === "members"} onOpenChange={(o) => setPanel(o ? "members" : null)} />

      {source !== "embedded" && source !== "member" && source !== "cloud" && (
        <Card className="mb-3">
          <SectionTitle>사용 모드</SectionTitle>
          <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="flex items-center gap-1.5 text-[16px] font-semibold">
                <PencilLine size={18} /> 편집 모드 (회장·총무)
              </span>
              <span className="text-[14px] text-ink-3">
                {source === "published" ? "켜면 이 자료를 이 기기에 복사해서 고칠 수 있어요 (링크 자료는 바뀌지 않아요)" : "끄면 일반 계원처럼 보기만 할 수 있어요"}
              </span>
            </span>
            <Switch checked={canEdit} onChange={setCanEdit} label="편집 모드" />
          </label>
        </Card>
      )}

      {source !== "member" && (
      <Card>
        <button onClick={() => setConfirmClear(true)} className="flex h-12 w-full items-center gap-2 text-[15px] font-semibold text-out">
          <Trash size={18} /> 이 기기에서 자료 지우기
        </button>
      </Card>
      )}

      <Sheet
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="이 기기의 자료를 지울까요?"
        description="이 브라우저에 저장된 계모임 자료가 모두 지워져요. 백업 파일이 없으면 되돌릴 수 없어요."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setConfirmClear(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              size="lg"
              className="flex-1"
              onClick={async () => {
                await storage.clear();
                replace(null);
                setConfirmClear(false);
                go("home");
              }}
            >
              지우기
            </Button>
          </div>
        }
      >
        <Button variant="soft" size="lg" block onClick={backup}>
          <Download size={19} /> 먼저 백업 파일로 저장
        </Button>
      </Sheet>
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <dt className="shrink-0 text-ink-3">{k}</dt>
      <dd className="num text-right font-medium">{v}</dd>
    </div>
  );
}

export function LoadDataButton({ label, variant = "primary", size = "lg" }: { label: string; variant?: "primary" | "secondary"; size?: "lg" | "xl" }) {
  const { replace, toast } = useStore();
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button variant={variant} size={size} block onClick={() => ref.current?.click()}>
        <FolderOpen size={19} /> {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const d = JSON.parse(await f.text());
            validateData(d);
            replace(d);
            setError(null);
            toast(`${f.name} 을(를) 불러왔어요`);
            go("home");
          } catch (err) {
            setError((err as Error).message.startsWith("계모임") ? (err as Error).message : "파일을 읽을 수 없어요. 310계모임_data.json 파일이 맞는지 확인해 주세요.");
          }
        }}
      />
      {error && <p className="mt-1 text-[14px] font-medium text-out">{error}</p>}
    </>
  );
}
