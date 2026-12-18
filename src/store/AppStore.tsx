import { uploadReceipts, withUploaded } from "../sync/receipts";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppData } from "../domain/types";
import { LocalStorageAdapter, prefs, validateData, type DataStorage } from "./storage";
import {
  decodeMember,
  fetchMemberText,
  guessRepo,
  loadCloud,
  publishMembers,
  pullData,
  pushData,
  readLinkKey,
  saveCloud,
  syncState,
  type CloudConfig,
} from "../sync/cloud";
import { GitHubError, isNetworkError } from "../sync/github";
import { WrongKeyError } from "../sync/crypto";

/**
 * 자료 출처
 *  - cloud    : 총무 — GitHub 비공개 저장소에 자동 저장 (PC·휴대폰 어디서나 같은 자료)
 *  - member   : 계원 — 계원용 링크(#k=비밀키)로 연 암호화 자료 (보기 전용, 항상 최신)
 *  - local    : 이 기기 브라우저에만 저장된 자료
 *  - embedded : 공유용 HTML 파일 안에 넣어 둔 자료 (보기 전용)
 *  - published: GitHub Pages 에 올린 data.json (보기 전용)
 */
export type DataSource = "cloud" | "member" | "local" | "embedded" | "published";

export type SyncStatus =
  | { state: "off" }
  | { state: "saving" }
  | { state: "saved"; at: string }
  | { state: "pending" }
  | { state: "offline"; message: string }
  | { state: "error"; message: string }
  | { state: "conflict" };

interface Store {
  data: AppData | null;
  loading: boolean;
  source: DataSource | null;
  /** 편집자(회장·총무) 모드 — 일반 계원은 조회만 */
  canEdit: boolean;
  setCanEdit(v: boolean): void;
  /** 데이터 변경 (불변 업데이트 함수) + 변경 이력 기록 */
  update(fn: (d: AppData) => AppData, audit?: { action: string; entity: string; detail?: string }): void;
  /** 자료 통째로 바꾸기 (불러오기·가져오기·둘러보기) → 편집 자료가 됨 (GitHub 연결 중이면 GitHub 에도 저장) */
  replace(d: AppData | null): void;
  saveError: string | null;
  storage: DataStorage;
  toast: (msg: string) => void;
  toastMsg: string | null;
  /** 계원용 링크로 열었을 때 오류 */
  loadError: string | null;
  // ── GitHub 자동 저장
  cloud: CloudConfig | null;
  sync: SyncStatus;
  /** 연결: mode=pull 은 GitHub 자료 받기, push 는 이 기기 자료 올리기 */
  connectCloud(c: CloudConfig, mode: "pull" | "push", local?: AppData | null): Promise<void>;
  disconnectCloud(): void;
  syncNow(): void;
  resolveConflict(keep: "remote" | "local"): Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export const EMBED_ID = "gyemoim-data";

function readEmbedded(): AppData | null {
  const el = document.getElementById(EMBED_ID);
  if (!el?.textContent?.trim()) return null;
  try {
    const d = JSON.parse(el.textContent);
    validateData(d);
    return d;
  } catch {
    return null;
  }
}

async function fetchPublished(): Promise<AppData | null> {
  if (!location.protocol.startsWith("http")) return null;
  try {
    const r = await fetch("./data.json", { cache: "no-cache" });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
    const d = await r.json();
    validateData(d);
    return d;
  } catch {
    return null;
  }
}

const VIEW_KEY = "view:key";
const VIEW_REPO = "view:repo";
const VIEW_CACHE = "view:cache";

function syncErrorStatus(e: unknown): SyncStatus {
  if (isNetworkError(e)) return { state: "offline", message: "인터넷이 연결되면 자동으로 저장해요" };
  if (e instanceof GitHubError) {
    if (e.kind === "conflict") return { state: "conflict" };
    if (e.kind === "auth") return { state: "error", message: "GitHub 열쇠(토큰)가 만료됐거나 잘못됐어요. 설정에서 다시 연결해 주세요." };
    if (e.kind === "notFound" || e.status === 403) return { state: "error", message: "GitHub 저장소에 쓸 권한이 없어요. 열쇠의 저장소·권한 설정을 확인해 주세요." };
  }
  return { state: "error", message: (e as Error).message || "저장하지 못했어요" };
}

export function AppStoreProvider({ children, storage: given }: { children: ReactNode; storage?: DataStorage }) {
  // 저장소 객체는 한 번만 만든다 (렌더마다 새로 만들면 load 효과가 무한 반복됨)
  const [storage] = useState<DataStorage>(() => given ?? new LocalStorageAdapter());
  const [data, setData] = useState<AppData | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEditState] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToast] = useState<string | null>(null);
  const [cloud, setCloud] = useState<CloudConfig | null>(() => loadCloud());
  const [sync, setSync] = useState<SyncStatus>({ state: "off" });
  const toastTimer = useRef<number>(0);
  const skipSave = useRef(true);
  /** GitHub 에서 받은 자료로 바꿀 때는 다시 올리지 않음 */
  const fromRemote = useRef(false);
  const dataRef = useRef<AppData | null>(null);
  const cloudRef = useRef<CloudConfig | null>(cloud);
  const pushTimer = useRef<number>(0);
  const pushing = useRef(false);
  const again = useRef(false);
  dataRef.current = data;
  cloudRef.current = cloud;

  const setRemoteData = (d: AppData) => {
    fromRemote.current = true;
    setData(d);
  };

  /** GitHub 에 올리기 (총무 원본 → 계원용 암호화 자료) */
  const pushNow = useCallback(async () => {
    const c = cloudRef.current;
    const d = dataRef.current;
    if (!c || !d) return;
    if (pushing.current) {
      again.current = true;
      return;
    }
    window.clearTimeout(pushTimer.current);
    pushing.current = true;
    setSync({ state: "saving" });
    try {
      if (syncState.dirty) {
        // 영수증 사진은 따로 올리고 자료 파일에는 경로만
        const uploaded = await uploadReceipts(c, d);
        const out = withUploaded(d, uploaded);
        syncState.sha = await pushData(c, out, syncState.sha, prefs.get("who") ?? "총무");
        if (dataRef.current === d) {
          syncState.dirty = false;
          if (out !== d) setRemoteData(out); // 이미 올린 것과 같음 → 다시 올리지 않음 (이 기기 저장은 가벼워짐)
        } else if (uploaded.size) {
          setData((cur) => (cur ? withUploaded(cur, uploaded) : cur)); // 그새 고친 자료에도 반영 → 곧 다시 저장
        }
      }
      await publishMembers(c, d);
      setSync({ state: "saved", at: new Date().toISOString() });
    } catch (e) {
      setSync(syncErrorStatus(e));
    } finally {
      pushing.current = false;
      if (again.current) {
        again.current = false;
        void pushNow();
      }
    }
  }, []);

  useEffect(() => {
    (async () => {
      const pref = prefs.get("editor"); // "1" 편집자 / "0" 보기 전용 / null 아직 안 정함
      const embedded = readEmbedded();
      const linkKey = readLinkKey();
      const cfg = loadCloud();
      if (linkKey) {
        // 주소창에서 비밀키 지우기 (화면 캡처·주소 복사로 새지 않게) — 이 기기에는 기억
        history.replaceState(null, "", `${location.pathname}${location.search}#/`);
      }
      const viewKey = linkKey ?? (cfg ? null : prefs.get(VIEW_KEY));

      if (embedded) {
        setData(embedded);
        setSource("embedded");
        setCanEditState(false);
      } else if (viewKey) {
        // 계원용 링크
        const repo = guessRepo() ?? (cfg ? { owner: cfg.owner, repo: cfg.appRepo } : JSON.parse(prefs.get(VIEW_REPO) ?? "null"));
        try {
          if (!repo) throw new Error("계모임 사이트 주소에서 열어 주세요.");
          prefs.set(VIEW_REPO, JSON.stringify(repo));
          const text = await fetchMemberText(repo.owner, repo.repo);
          setData(decodeMember(text, viewKey));
          if (!cfg) prefs.set(VIEW_KEY, viewKey); // 열린 링크만 이 기기에 기억 (다음엔 주소만 열어도 됨)
          prefs.set(VIEW_CACHE, text); // 인터넷이 안 될 때를 위해 암호화된 채로 보관
        } catch (e) {
          const cached = prefs.get(VIEW_CACHE);
          let ok = false;
          if (cached && !(e instanceof WrongKeyError)) {
            try {
              setData(decodeMember(cached, viewKey));
              ok = true;
            } catch {
              /* 무시 */
            }
          }
          if (!ok) setLoadError(isNetworkError(e) ? "인터넷 연결을 확인해 주세요." : (e as Error).message);
        }
        setSource("member");
        setCanEditState(false);
      } else if (cfg) {
        // 총무 — GitHub 자동 저장
        const local = await storage.load();
        setSource("cloud");
        setCanEditState(true);
        try {
          const remote = await pullData(cfg);
          if (!remote) {
            if (local) {
              setData(local);
              syncState.dirty = true;
              setSync({ state: "pending" });
            }
          } else if (local && syncState.dirty) {
            setData(local);
            if (syncState.sha && remote.sha !== syncState.sha) setSync({ state: "conflict" });
            else {
              syncState.sha = remote.sha;
              setSync({ state: "pending" });
            }
          } else {
            syncState.sha = remote.sha;
            setRemoteData(remote.data);
            setSync({ state: "saved", at: new Date().toISOString() });
          }
        } catch (e) {
          if (local) setData(local);
          setSync(syncErrorStatus(e));
        }
      } else {
        const local = await storage.load();
        if (local && pref !== "0") {
          setData(local);
          setSource("local");
          setCanEditState(true);
        } else {
          const published = await fetchPublished();
          if (published) {
            setData(published);
            setSource("published");
            setCanEditState(pref === "1");
          } else if (local) {
            setData(local);
            setSource("local");
            setCanEditState(false);
          }
        }
      }
      setLoading(false);
    })();
  }, [storage]);

  // 앱이 열린 채로 계원용 링크를 다시 누르면 (#k=… 만 바뀜) 새로 열기
  useEffect(() => {
    const on = () => readLinkKey() && location.reload();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  // 자동 저장 — 이 기기 + (연결돼 있으면) GitHub
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!data || (source !== "local" && source !== "cloud")) return;
    storage.save(data).then(
      () => setSaveError(null),
      (e: Error) => setSaveError(e.message),
    );
    if (source !== "cloud") return;
    if (fromRemote.current) {
      fromRemote.current = false;
      return;
    }
    if (sync.state === "conflict") return;
    syncState.dirty = true;
    setSync((s) => (s.state === "saving" ? s : { state: "pending" }));
    window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void pushNow(), 2500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, source, storage, pushNow]);

  // 처음 열었을 때 못 올린 자료 올리기 + 인터넷 다시 연결·화면 닫을 때 바로 올리기
  useEffect(() => {
    if (source !== "cloud") return;
    const flush = () => {
      if (syncState.dirty && cloudRef.current) void pushNow();
    };
    if (sync.state === "pending" && !pushTimer.current) flush();
    const onVis = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [source, sync.state, pushNow]);

  const update = useCallback<Store["update"]>((fn, audit) => {
    setData((d) => {
      if (!d) return d;
      const next = fn(d);
      if (audit) {
        next.auditLog = [...next.auditLog, { at: new Date().toISOString().slice(0, 19), who: prefs.get("who") ?? "총무", ...audit }];
      }
      return next;
    });
    // 공개 자료를 고치기 시작하면 이 기기 자료로 전환
    setSource((s) => (s === "published" ? "local" : s));
  }, []);

  const toast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const connectCloud = useCallback<Store["connectCloud"]>(async (c, mode, local) => {
    if (mode === "pull") {
      const remote = await pullData(c);
      if (!remote) throw new Error("GitHub 에 자료 파일이 없어요");
      syncState.sha = remote.sha;
      syncState.dirty = false;
      await storage.save(remote.data).catch(() => {});
      setRemoteData(remote.data);
    } else {
      if (!local) throw new Error("올릴 자료가 없어요");
      const remote = await pullData(c).catch(() => null);
      syncState.sha = await pushData(c, local, remote?.sha);
      syncState.dirty = false;
      setRemoteData(local);
      await publishMembers(c, local).catch(() => {});
    }
    saveCloud(c);
    prefs.set(VIEW_KEY, null);
    setCloud(c);
    cloudRef.current = c;
    setSource("cloud");
    setCanEditState(true);
    setLoadError(null);
    setSync({ state: "saved", at: new Date().toISOString() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage]);

  const resolveConflict = useCallback<Store["resolveConflict"]>(async (keep) => {
    const c = cloudRef.current;
    if (!c) return;
    setSync({ state: "saving" });
    try {
      const remote = await pullData(c);
      if (keep === "remote" && remote) {
        syncState.sha = remote.sha;
        syncState.dirty = false;
        setRemoteData(remote.data);
        setSync({ state: "saved", at: new Date().toISOString() });
      } else {
        syncState.sha = remote?.sha;
        syncState.dirty = true;
        setSync({ state: "pending" });
        await pushNow();
      }
    } catch (e) {
      setSync(syncErrorStatus(e));
    }
  }, [pushNow]);

  const value = useMemo<Store>(
    () => ({
      data,
      loading,
      source,
      canEdit,
      setCanEdit: (v) => {
        if (source === "embedded" || source === "member") return; // 공유 자료는 항상 보기 전용
        prefs.set("editor", v ? "1" : "0");
        setCanEditState(v);
        if (v && source === "published") setSource("local");
      },
      update,
      replace: (d) => {
        setData(d);
        if (!d) {
          setSource(null);
          return;
        }
        setSource((s) => (s === "cloud" ? "cloud" : "local"));
        setCanEditState(true);
        setLoadError(null);
        if (prefs.get("editor") === "0") prefs.set("editor", null);
      },
      saveError,
      storage,
      toast,
      toastMsg,
      loadError,
      cloud,
      sync,
      connectCloud,
      disconnectCloud: () => {
        saveCloud(null);
        setCloud(null);
        setSync({ state: "off" });
        setSource((s) => (s === "cloud" ? "local" : s));
      },
      syncNow: () => {
        syncState.dirty = true;
        void pushNow();
      },
      resolveConflict,
    }),
    [data, loading, source, canEdit, update, saveError, storage, toast, toastMsg, loadError, cloud, sync, connectCloud, pushNow, resolveConflict],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("AppStoreProvider 안에서만 사용");
  return s;
}

/** 데이터가 있는 화면에서만 사용 */
export function useData(): AppData {
  const { data } = useStore();
  if (!data) throw new Error("데이터 없음");
  return data;
}
