import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBankRows, fakeData } from "../src/demo/fake";
import { importBankRows } from "../src/import/importBank";
import { memberFeeStatus } from "../src/domain/fees";
import { decryptText, encryptText, newShareKey, WrongKeyError } from "../src/sync/crypto";
import {
  decodeMember,
  fetchMemberText,
  guessRepo,
  memberLink,
  MEMBER_BRANCH,
  MEMBER_PATH,
  publishMembers,
  pullData,
  pushData,
  readLinkKey,
  type CloudConfig,
} from "../src/sync/cloud";
import { GitHubError } from "../src/sync/github";
import { fakeGitHub } from "./fakeGitHub";

const cfg: CloudConfig = { token: "t", owner: "o", appRepo: "app", dataRepo: "data", dataPath: "310계모임_data.json" };
const sample = () => {
  const d = importBankRows(fakeData(), fakeBankRows(), { now: "2026-12-01T09:00:00" }).data;
  d.settings.bank = { name: "카카오뱅크 모임통장", accountNo: "3333-00-1234567", holder: "김철수" };
  d.transactions[0].memo = "개인 메모";
  return d;
};

describe("암호화", () => {
  it("같은 키로만 풀린다", () => {
    const k = newShareKey();
    expect(k).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const env = encryptText("회비 3만원 ✓", k);
    expect(JSON.stringify(env)).not.toContain("회비");
    expect(decryptText(env, k)).toBe("회비 3만원 ✓");
    expect(() => decryptText(env, newShareKey())).toThrow(WrongKeyError);
  });
});

describe("링크·주소", () => {
  it("링크의 #k= 비밀키를 읽는다", () => {
    const k = newShareKey();
    expect(readLinkKey(memberLink("o", "app", k).slice(memberLink("o", "app", k).indexOf("#")))).toBe(k);
    expect(readLinkKey("#/fees")).toBeNull();
    expect(readLinkKey("#k=짧음")).toBeNull();
  });
  it("Pages 주소에서 저장소를 추측한다", () => {
    expect(guessRepo({ hostname: "someone.github.io", pathname: "/gyemoim-310/" })).toEqual({ owner: "someone", repo: "gyemoim-310" });
    expect(guessRepo({ hostname: "localhost", pathname: "/" })).toBeNull();
  });
});

describe("GitHub 자동 저장", () => {
  let gh: ReturnType<typeof fakeGitHub>;
  beforeEach(() => {
    gh = fakeGitHub();
    vi.stubGlobal("fetch", gh.fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("올리고 받으면 같은 자료", async () => {
    const d = sample();
    expect(await pullData(cfg)).toBeNull();
    const sha = await pushData(cfg, d, undefined);
    const got = await pullData(cfg);
    expect(got?.sha).toBe(sha);
    expect(got?.data.transactions.length).toBe(d.transactions.length);
    expect(got?.data.settings.bank.accountNo).toBe("3333-00-1234567"); // 총무 원본은 전체
  });

  it("다른 기기가 먼저 고쳤으면 충돌(409)", async () => {
    const d = sample();
    const sha1 = await pushData(cfg, d, undefined);
    await pushData(cfg, d, sha1); // 다른 기기
    const err = await pushData(cfg, d, sha1).catch((e) => e);
    expect(err).toBeInstanceOf(GitHubError);
    expect((err as GitHubError).kind).toBe("conflict");
  });

  it("계원용 자료: member-data 브랜치에 암호화, 링크 키로만 열림, 민감정보 없음", async () => {
    const d = sample();
    const key = newShareKey();
    d.settings.share = { key, createdAt: "2026-12-01" };
    expect(await publishMembers(cfg, d)).toBe(true);
    expect(gh.branches.has(`o/app@${MEMBER_BRANCH}`)).toBe(true);
    const stored = gh.files.get(`o/app@${MEMBER_BRANCH}:${MEMBER_PATH}`)!.text;
    for (const secret of ["3333-00-1234567", "개인 메모", key, d.members[0].name]) expect(stored).not.toContain(secret);
    expect(gh.calls.some((c) => c.startsWith("PUT") && c.includes("/repos/o/app/contents/"))).toBe(true);
    expect(gh.files.has(`o/app@main:${MEMBER_PATH}`)).toBe(false); // main 에 안 올림 → 사이트 재배포 없음

    // 계원 (로그인 없음)
    const text = await fetchMemberText("o", "app");
    const view = decodeMember(text, key);
    expect(view.settings.share).toBeUndefined();
    expect(view.settings.bank.accountNo).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain("개인 메모");
    for (const m of d.members) expect(memberFeeStatus(view, view.members.find((x) => x.id === m.id)!, "2026-11").diff).toBe(memberFeeStatus(d, m, "2026-11").diff);
    expect(() => decodeMember(text, newShareKey())).toThrow(WrongKeyError);
  });

  it("계원용 링크가 없으면 올리지 않음", async () => {
    expect(await publishMembers(cfg, sample())).toBe(false);
    expect(gh.calls).toEqual([]);
  });

  it("이름 가리기 옵션은 계원 화면에만", async () => {
    const d = sample();
    const key = newShareKey();
    d.settings.share = { key, maskNames: true, createdAt: "2026-12-01" };
    await publishMembers(cfg, d, true);
    const view = decodeMember(await fetchMemberText("o", "app"), key);
    expect(view.members[0].name).not.toBe(d.members[0].name);
    expect(view.members[0].name).toContain("*");
  });

  it("자료 저장소(비공개)는 열쇠 없이 못 읽음", async () => {
    await pushData(cfg, sample(), undefined);
    expect(await pullData({ ...cfg, token: "" })).toBeNull();
  });
});
