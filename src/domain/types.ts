/** 'YYYY-MM' */
export type YM = string;
/** 'YYYY-MM-DD' */
export type ISODate = string;
/** 'YYYY-MM-DDTHH:mm:ss' (현지 시각, 타임존 없음) */
export type ISODateTime = string;

export type MemberStatus = "active" | "paused" | "left";

export interface Member {
  id: string;
  name: string;
  aliases: string[];
  role?: "회장" | "부회장" | "총무" | null;
  joinMonth: YM;
  statusHistory: { from: YM; status: MemberStatus; note?: string | null }[];
  homeStation?: string | null;
  bankAccount?: string;
}

export type TxCategory =
  | "fee" // 회비
  | "interest" // 이자
  | "otherIncome" // 기타 수입
  | "meetingExpense" // 모임 지출 (모임통장 결제)
  | "reimburse" // 개인결제 정산 송금
  | "travelSupport" // 교통비 지급
  | "vehicle" // 차량 제공 정산
  | "otherExpense" // 기타 지출 (축의금·조의금 등)
  | "safebox" // 세이프박스 이동 (출금=통장→세이프박스, 입금=세이프박스→통장) — 수입·지출 아님
  | "unclassified";

export type ReviewState = "auto" | "confirmed" | "needsReview";

export interface Transaction {
  id: string;
  hash: string;
  datetime: ISODateTime;
  direction: "in" | "out";
  amount: number; // 항상 양수
  balanceAfter?: number;
  bankType?: string;
  counterparty?: string;
  memo?: string;
  source: "kakaobank" | "excel" | "manual";
  category: TxCategory;
  expenseCategory?: string; // 모임 지출 분류 (config/category-keywords.json id)
  memberId?: string;
  meetingId?: string;
  review: ReviewState;
  reviewReason?: string;
  /** 확인 필요 카드에 미리 띄울 추천값 */
  suggestion?: { memberId?: string; meetingId?: string; category?: TxCategory };
  importBatchId?: string;
}

export interface FeeAllocation {
  txId: string;
  memberId: string;
  month: YM;
  amount: number;
}

export type Payer = "club" | string; // memberId

export interface Expense {
  id: string;
  date?: ISODate | null;
  item: string;
  amount: number;
  payer: Payer;
  category: string;
  note?: string | null;
  receiptIds: string[];
  txId?: string;
}

export interface TravelSupport {
  memberId: string;
  from: string;
  to: string;
  roundTripKm: number | null;
  calculated: number | null;
  paid: number;
  txId?: string;
}

export interface VehicleLeg {
  from: string;
  to: string;
  km: number;
  toll: number;
  /** 구간 연료비를 직접 입력한 경우 */
  fuel?: number;
}

export interface Vehicle {
  memberId: string;
  legs: VehicleLeg[];
  kmPerLiter?: number | null;
  fuelPrice?: number | null;
  extra?: number;
  calculated: number | null;
  paid: number;
  note?: string;
  txId?: string;
}

export interface Meeting {
  id: string;
  name: string;
  emoji: string;
  start: ISODate;
  end: ISODate;
  place?: string | null;
  dateUnknown?: boolean;
  attendeeIds: string[];
  expenses: Expense[];
  travelSupports: TravelSupport[];
  vehicles: Vehicle[];
  otherPayouts: { memberId: string; amount: number; note?: string; txId?: string }[];
  balanceBefore?: number | null;
  balanceAfter?: number | null;
  note?: string;
  sourceSheet?: string;
}

export interface TravelRule {
  from: YM;
  to?: YM;
  perKm: number;
  amount: number;
  rounding: "floor";
  note?: string;
}

export interface LearnedRule {
  match: string;
  field: "counterparty" | "memo";
  set: { memberId?: string; category?: TxCategory; meetingId?: string; expenseCategory?: string };
  createdAt?: ISODateTime;
}

export interface Settings {
  clubName: string;
  feeHistory: { from: YM; amount: number }[];
  generations: { name: string; from: YM; to?: YM; note?: string }[];
  travelRules: TravelRule[];
  vehicleDefaults: { kmPerLiter: number; fuelPrice: number };
  minReserve: number;
  /** 기준 잔고. auto=true 면 첫 카카오뱅크 거래에서 자동 계산한 값 */
  openingBalance: { datetime: ISODateTime; amount: number; auto?: boolean } | null;
  bank: { name: string; accountNo?: string; holder?: string };
  rejoinRule?: string;
  notices?: string[];
  /** 계원용 링크 — key 는 링크의 # 뒤 비밀키 (총무 원본에만 저장, 공개 자료에서는 빠짐) */
  share?: { key: string; maskNames?: boolean; createdAt: string };
  /**
   * 카카오뱅크 세이프박스 — 총무가 앱에서 확인한 금액(이자 포함).
   * at(확인한 시각) 이후의 세이프박스 이동은 자동으로 더하고 뺌. at 이 없으면(예전 자료·지난 날짜) updatedAt 그날 끝 기준.
   */
  safebox?: { amount: number; updatedAt: string; at?: string };
}

export interface AppData {
  schemaVersion: 1;
  exportedAt?: string;
  settings: Settings;
  members: Member[];
  transactions: Transaction[];
  feeAllocations: FeeAllocation[];
  meetings: Meeting[];
  learnedRules: LearnedRule[];
  /**
   * 영수증 사진. dataUrl = 사진이 자료 파일 안에 들어 있음(아직 안 올렸거나 GitHub 미연결),
   * path = 비공개 자료 저장소의 별도 파일 (GitHub 연결 시 자동으로 옮김 → 자료 파일이 가벼워짐)
   */
  receipts: { id: string; mime: string; dataUrl?: string; path?: string }[];
  auditLog: { at: ISODateTime; who: string; action: string; entity: string; detail?: string }[];
}
