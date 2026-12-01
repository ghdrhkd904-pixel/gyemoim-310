import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppData } from "../domain/types";
import { LocalStorageAdapter, prefs, validateData, type DataStorage } from "./storage";

/**
 * 자료 출처
 *  - embedded : 공유용 HTML 파일 안에 넣어 둔 자료 (항상 보기 전용, 이 기기에 저장 안 함)
 *  - published: GitHub Pages 에 올린 data.json (계원용, 열 때마다 최신 자료)
 *  - local    : 이 기기 브라우저에 저장된 자료 (총무용, 자동 저장)
 */
export type DataSource = "embedded" | "published" | "local";

interface Store {
  data: AppData | null;
  loading: boolean;
  source: DataSource | null;
  /** 편집자(회장·총무) 모드 — 일반 계원은 조회만 */
  canEdit: boolean;
  setCanEdit(v: boolean): void;
  /** 데이터 변경 (불변 업데이트 함수) + 변경 이력 기록 */
  update(fn: (d: AppData) => AppData, audit?: { action: string; entity: string; detail?: string }): void;
  /** 자료 통째로 바꾸기 (불러오기·가져오기·둘러보기) → 이 기기 자료가 됨 */
  replace(d: AppData | null): void;
  saveError: string | null;
  storage: DataStorage;
  toast: (msg: string) => void;
  toastMsg: string | null;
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

export function AppStoreProvider({ children, storage: given }: { children: ReactNode; storage?: DataStorage }) {
  // 저장소 객체는 한 번만 만든다 (렌더마다 새로 만들면 load 효과가 무한 반복됨)
  const [storage] = useState<DataStorage>(() => given ?? new LocalStorageAdapter());
  const [data, setData] = useState<AppData | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEditState] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMsg, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>(0);
  const skipSave = useRef(true);

  useEffect(() => {
    (async () => {
      const pref = prefs.get("editor"); // "1" 편집자 / "0" 보기 전용 / null 아직 안 정함
      const embedded = readEmbedded();
      if (embedded) {
        setData(embedded);
        setSource("embedded");
        setCanEditState(false);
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

  // 자동 저장 — 이 기기 자료일 때만
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!data || source !== "local") return;
    storage.save(data).then(
      () => setSaveError(null),
      (e: Error) => setSaveError(e.message),
    );
  }, [data, source, storage]);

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

  const value = useMemo<Store>(
    () => ({
      data,
      loading,
      source,
      canEdit,
      setCanEdit: (v) => {
        if (source === "embedded") return; // 공유 파일은 항상 보기 전용
        prefs.set("editor", v ? "1" : "0");
        setCanEditState(v);
        if (v && source === "published") setSource("local");
      },
      update,
      replace: (d) => {
        setData(d);
        setSource(d ? "local" : null);
        if (d) {
          setCanEditState(true);
          if (prefs.get("editor") === "0") prefs.set("editor", null);
        }
      },
      saveError,
      storage,
      toast,
      toastMsg,
    }),
    [data, loading, source, canEdit, update, saveError, storage, toast, toastMsg],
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
