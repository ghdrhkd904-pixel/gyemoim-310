import { CloudUpload, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Field, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import type { AppData } from "../../domain/types";
import { useStore } from "../../store/AppStore";
import { go } from "../../store/route";
import { DEFAULT_DATA_PATH, guessRepo, pullData, sameData, type CloudConfig } from "../../sync/cloud";
import { checkRepo, GitHubError, isNetworkError } from "../../sync/github";

const TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

/** 총무: GitHub 자동 저장 연결 (열쇠 붙여넣기 → 확인 → 자료 받기/올리기) */
export function CloudSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data, connectCloud, toast, cloud } = useStore();
  const guess = guessRepo();
  const [token, setToken] = useState("");
  const [owner, setOwner] = useState(cloud?.owner ?? guess?.owner ?? "");
  const [appRepo, setAppRepo] = useState(cloud?.appRepo ?? guess?.repo ?? "gyemoim-310");
  const [dataRepo, setDataRepo] = useState(cloud?.dataRepo ?? `${guess?.repo ?? "gyemoim-310"}-data`);
  const [dataPath, setDataPath] = useState(cloud?.dataPath ?? DEFAULT_DATA_PATH);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** GitHub 자료와 이 기기 자료가 다를 때 고르기 */
  const [choice, setChoice] = useState<{ cfg: CloudConfig; local: AppData; remoteAt?: string } | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setChoice(null);
    }
  }, [open]);

  const finish = async (cfg: CloudConfig, mode: "pull" | "push", local?: AppData | null) => {
    await connectCloud(cfg, mode, local);
    onOpenChange(false);
    setToken("");
    toast(mode === "pull" ? "GitHub 자료를 불러왔어요. 이제 자동 저장돼요" : "GitHub 에 올렸어요. 이제 자동 저장돼요");
    go("home");
  };

  const connect = async () => {
    const cfg: CloudConfig = { token: token.trim(), owner: owner.trim(), appRepo: appRepo.trim(), dataRepo: dataRepo.trim(), dataPath: dataPath.trim() || DEFAULT_DATA_PATH };
    if (!cfg.token || !cfg.owner || !cfg.dataRepo || !cfg.appRepo) return setError("열쇠와 저장소 이름을 모두 넣어 주세요");
    setBusy(true);
    setError(null);
    try {
      const [d, a] = await Promise.all([checkRepo({ owner: cfg.owner, repo: cfg.dataRepo }, cfg.token), checkRepo({ owner: cfg.owner, repo: cfg.appRepo }, cfg.token)]);
      if (!d.canWrite || !a.canWrite) throw new Error("열쇠에 'Contents: Read and write' 권한이 없어요. 두 저장소 모두에 권한을 주세요.");
      if (!d.private) throw new Error(`${cfg.dataRepo} 저장소가 공개 상태예요. 회비 원본이 보일 수 있으니 비공개로 바꾼 뒤 연결해 주세요.`);
      const remote = await pullData(cfg);
      if (!remote) {
        if (!data) throw new Error(`${cfg.dataRepo} 에 ${cfg.dataPath} 파일이 없어요. 먼저 '데이터 파일 불러오기'로 자료를 연 뒤 연결해 주세요.`);
        await finish(cfg, "push", data);
      } else if (!data || sameData(data, remote.data)) {
        await finish(cfg, "pull");
      } else {
        setChoice({ cfg, local: data, remoteAt: remote.data.exportedAt });
      }
    } catch (e) {
      setError(
        isNetworkError(e)
          ? "인터넷 연결을 확인해 주세요"
          : e instanceof GitHubError
            ? e.kind === "auth"
              ? "열쇠(토큰)가 올바르지 않아요. 다시 복사해 붙여넣어 주세요"
              : e.kind === "notFound"
                ? "저장소를 찾을 수 없어요. 계정·저장소 이름과 열쇠의 'Repository access'를 확인해 주세요"
                : e.message
            : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  const pick = async (mode: "pull" | "push") => {
    if (!choice) return;
    setBusy(true);
    try {
      await finish(choice.cfg, mode, choice.local);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (choice)
    return (
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title="어느 자료를 쓸까요?"
        description="GitHub 에 저장된 자료와 이 기기의 자료가 달라요. 고르지 않은 쪽은 덮어써져요."
      >
        <div className="flex flex-col gap-2">
          <Button size="lg" block disabled={busy} onClick={() => pick("pull")}>
            GitHub 자료 쓰기{choice.remoteAt ? ` (${choice.remoteAt.slice(0, 10).replace(/-/g, ".")} 저장)` : ""}
          </Button>
          <Button size="lg" variant="secondary" block disabled={busy} onClick={() => pick("push")}>
            이 기기 자료로 GitHub 덮어쓰기
          </Button>
          {error && <p className="text-[14px] font-medium text-out">{error}</p>}
        </div>
      </Sheet>
    );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="GitHub 자동 저장 연결"
      description="한 번만 연결하면 PC·휴대폰 어디서나 같은 자료를 보고, 고치면 자동으로 저장돼요."
      footer={
        <Button size="lg" block disabled={busy || !token.trim()} onClick={connect}>
          {busy ? <Spinner className="h-5 w-5 border-white/40 border-t-white" /> : <CloudUpload size={19} />} 연결하기
        </Button>
      }
    >
      <ol className="mb-4 list-decimal space-y-1.5 rounded-[14px] bg-fill px-4 py-3.5 pl-9 text-[14px] leading-relaxed text-ink-2">
        <li>
          아래 버튼으로 GitHub 에 로그인한 채 <b>열쇠(토큰) 만들기</b> 화면을 엽니다.
        </li>
        <li>
          Token name: <b>310계모임</b> · Expiration: 길게 (예: 1년)
        </li>
        <li>
          Repository access: <b>Only select repositories</b> → <b>{appRepo || "앱 저장소"}</b>, <b>{dataRepo || "자료 저장소"}</b> 두 개 선택
        </li>
        <li>
          Permissions → <b>Contents</b> → <b>Read and write</b>
        </li>
        <li>
          <b>Generate token</b> → 나온 열쇠(github_pat_…)를 복사해 아래 칸에 붙여넣기
        </li>
      </ol>
      <a
        href={TOKEN_URL}
        target="_blank"
        rel="noreferrer"
        className="mb-5 flex h-12 items-center justify-center gap-2 rounded-btn bg-brand-soft text-[16px] font-semibold text-brand"
      >
        <ExternalLink size={18} /> 열쇠(토큰) 만들기 화면 열기
      </a>

      <Field label="GitHub 열쇠 (토큰)" hint="이 기기 브라우저에만 저장돼요. 다른 사람에게 보내지 마세요.">
        <TextInput type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" />
      </Field>

      <details className="mt-4 text-[14px]" open={!guess}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink-3">저장소 설정</summary>
        <div className="mt-2 grid gap-3">
          <Field label="GitHub 계정">
            <TextInput value={owner} onChange={(e) => setOwner(e.target.value)} spellCheck={false} />
          </Field>
          <Field label="앱 저장소 (공개 — 계원용 암호화 자료)">
            <TextInput value={appRepo} onChange={(e) => setAppRepo(e.target.value)} spellCheck={false} />
          </Field>
          <Field label="자료 저장소 (비공개 — 총무 원본)">
            <TextInput value={dataRepo} onChange={(e) => setDataRepo(e.target.value)} spellCheck={false} />
          </Field>
          <Field label="자료 파일 이름">
            <TextInput value={dataPath} onChange={(e) => setDataPath(e.target.value)} spellCheck={false} />
          </Field>
        </div>
      </details>
      {error && <p className="mt-3 text-[14px] font-medium text-out">{error}</p>}
    </Sheet>
  );
}
