/**
 * 카카오뱅크 거래내역 엑셀 → BankRow[]
 * - 상단 계좌정보·조회기간 행을 건너뛰고 헤더 행을 자동 탐지
 * - 컬럼명은 config/kakaobank-columns.json 매핑으로 찾음 (양식 변경 시 설정만 수정)
 */
import * as XLSX from "xlsx";
import columnConfig from "../../../config/kakaobank-columns.json";
import { decryptXlsx, isEncrypted } from "./decrypt";

export type KakaoColumnConfig = typeof columnConfig;
export type Field = keyof KakaoColumnConfig["columns"];

export interface BankRow {
  /** 파일 안 행 번호(1부터) — 오류 표시용 */
  row: number;
  datetime: string; // YYYY-MM-DDTHH:mm:ss
  direction: "in" | "out";
  amount: number;
  balanceAfter?: number;
  bankType?: string;
  content?: string;
  memo?: string;
}

export interface ParseResult {
  rows: BankRow[];
  headerRow: number;
  columns: Partial<Record<Field, string>>;
  /** 헤더 위쪽 정보 (계좌번호·조회기간 등 — 화면 표시용) */
  meta: string[];
  errors: { row: number; message: string }[];
}

export class NeedPasswordError extends Error {
  constructor() {
    super("비밀번호가 걸린 파일입니다");
  }
}

const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, "").trim();

export function readKakaoFile(bytes: Uint8Array, password?: string, config: KakaoColumnConfig = columnConfig): ParseResult {
  let data = bytes;
  if (isEncrypted(bytes)) {
    if (!password) throw new NeedPasswordError();
    data = decryptXlsx(bytes, password);
  }
  const wb = XLSX.read(data, { type: "array", cellDates: true, dense: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  return parseGrid(grid, config);
}

export function detectHeader(grid: unknown[][], config: KakaoColumnConfig = columnConfig) {
  const synonyms = Object.entries(config.columns) as [Field, string[]][];
  for (let r = 0; r < Math.min(grid.length, 40); r++) {
    const cols: Partial<Record<Field, number>> = {};
    const names: Partial<Record<Field, string>> = {};
    (grid[r] ?? []).forEach((cell, c) => {
      const n = norm(cell);
      if (!n) return;
      for (const [field, list] of synonyms) {
        if (cols[field] === undefined && list.some((s) => norm(s) === n)) {
          cols[field] = c;
          names[field] = String(cell).trim();
          break;
        }
      }
    });
    const hasAmount = cols.amount !== undefined || (cols.inAmount !== undefined && cols.outAmount !== undefined);
    if (Object.keys(cols).length >= config.minHeaderMatches && cols.datetime !== undefined && hasAmount) {
      return { headerRow: r, cols, names };
    }
  }
  return null;
}

export function parseAmount(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[,원\s]/g, "");
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function parseDateTime(v: unknown): string | null {
  if (v instanceof Date && !isNaN(+v)) {
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}T${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
  }
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = XLSX.SSF.parse_date_code(v);
    return `${d.y}-${pad(d.m)}-${pad(d.d)}T${pad(d.H)}:${pad(d.M)}:${pad(Math.floor(d.S))}`;
  }
  const s = String(v ?? "").trim();
  const m = s.match(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?(?:\s*\([^)]*\))?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}T${pad(+(m[4] ?? 0))}:${m[5] ?? "00"}:${m[6] ?? "00"}`;
}

export function parseGrid(grid: unknown[][], config: KakaoColumnConfig = columnConfig): ParseResult {
  const h = detectHeader(grid, config);
  if (!h) {
    throw new Error(
      "거래내역 표의 제목 줄(거래일시·거래금액 등)을 찾지 못했습니다. 카카오뱅크에서 내보낸 원본 파일이 맞는지 확인해 주세요.",
    );
  }
  const { headerRow, cols, names } = h;
  const meta = grid
    .slice(0, headerRow)
    .map((r) => (r ?? []).filter((c) => c != null && String(c).trim()).join(" "))
    .filter(Boolean);
  const get = (row: unknown[], f: Field) => (cols[f] === undefined ? undefined : row[cols[f]!]);
  const inWords = config.directionValues.in.map(norm);
  const outWords = config.directionValues.out.map(norm);

  const rows: BankRow[] = [];
  const errors: ParseResult["errors"] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const row = grid[r] ?? [];
    if (row.every((c) => c == null || String(c).trim() === "")) continue;
    const datetime = parseDateTime(get(row, "datetime"));
    if (!datetime) {
      // 합계·안내 문구 행은 조용히 건너뜀
      if (rows.length && /합계|총|조회/.test(row.map(norm).join(""))) continue;
      errors.push({ row: r + 1, message: `거래일시를 읽을 수 없음: ${String(get(row, "datetime") ?? "")}` });
      continue;
    }
    let amount = parseAmount(get(row, "amount"));
    const inAmt = parseAmount(get(row, "inAmount"));
    const outAmt = parseAmount(get(row, "outAmount"));
    const dirText = norm(get(row, "direction"));
    let direction: "in" | "out" | null = inWords.includes(dirText) ? "in" : outWords.includes(dirText) ? "out" : null;
    if (amount == null) {
      if (inAmt) [amount, direction] = [inAmt, "in"];
      else if (outAmt) [amount, direction] = [outAmt, "out"];
    }
    if (amount == null || amount === 0) {
      errors.push({ row: r + 1, message: "거래금액이 없습니다" });
      continue;
    }
    if (!direction) direction = amount < 0 ? "out" : "in";
    const bal = parseAmount(get(row, "balanceAfter"));
    rows.push({
      row: r + 1,
      datetime,
      direction,
      amount: Math.abs(amount),
      balanceAfter: bal ?? undefined,
      bankType: String(get(row, "bankType") ?? "").trim() || undefined,
      content: String(get(row, "content") ?? "").trim() || undefined,
      memo: String(get(row, "memo") ?? "").trim() || undefined,
    });
  }
  return { rows, headerRow: headerRow + 1, columns: names, meta, errors };
}
