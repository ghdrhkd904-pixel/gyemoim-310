import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeData } from "../src/demo/fake";
import { addReceipt } from "../src/domain/meetings";
import { publicExport } from "../src/domain/publish";
import type { CloudConfig } from "../src/sync/cloud";
import { pullData, pushData } from "../src/sync/cloud";
import { uploadReceipts, withUploaded } from "../src/sync/receipts";
import { fakeGitHub } from "./fakeGitHub";

const cfg: CloudConfig = { token: "t", owner: "o", appRepo: "app", dataRepo: "data", dataPath: "310계모임_data.json" };
const photo = `data:image/jpeg;base64,${Buffer.from("가짜 영수증 사진 ".repeat(2000)).toString("base64")}`;

describe("영수증 사진", () => {
  let gh: ReturnType<typeof fakeGitHub>;
  beforeEach(() => {
    gh = fakeGitHub();
    vi.stubGlobal("fetch", gh.fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("GitHub 에 따로 올리고 자료 파일에는 경로만", async () => {
    const { data: d, id } = addReceipt(fakeData(), photo);
    const done = await uploadReceipts(cfg, d);
    expect(done.get(id)).toBe(`receipts/${id}.jpg`);
    const file = gh.files.get(`o/data@main:receipts/${id}.jpg`);
    expect(file).toBeDefined();
    expect(gh.files.has(`o/app@main:receipts/${id}.jpg`)).toBe(false); // 공개 저장소에는 안 올림

    const out = withUploaded(d, done);
    expect(out.receipts).toEqual([{ id, mime: "image/jpeg", path: `receipts/${id}.jpg` }]);
    await pushData(cfg, out, undefined);
    const pulled = await pullData(cfg);
    expect(JSON.stringify(pulled!.data).length).toBeLessThan(JSON.stringify(d).length - photo.length / 2); // 가벼워짐
    expect(pulled!.data.receipts[0].dataUrl).toBeUndefined();
  });

  it("이미 올린 사진(지난번 자료 저장만 실패)은 다시 올려도 성공", async () => {
    const { data: d, id } = addReceipt(fakeData(), photo);
    await uploadReceipts(cfg, d);
    const again = await uploadReceipts(cfg, d);
    expect(again.get(id)).toBeDefined();
  });

  it("올릴 사진 없으면 아무것도 안 함", async () => {
    const d = fakeData();
    expect((await uploadReceipts(cfg, d)).size).toBe(0);
    expect(withUploaded(d, new Map())).toBe(d);
    expect(gh.calls).toEqual([]);
  });

  it("계원용 자료에는 사진이 없다", () => {
    const { data: d } = addReceipt(fakeData(), photo);
    expect(publicExport(d).receipts).toEqual([]);
  });
});
