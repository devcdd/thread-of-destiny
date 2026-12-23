import { describe, expect, it } from "vitest";
import type { IInboxItem } from "./api";
import { putBackInboxItems, removedBatchOf, type IRemovedItem } from "./inboxItems";

const item = (id: string, createdAt: string): IInboxItem => ({ id, kind: "like", title: "", body: "하트", path: "/", createdAt, unread: false });

const ids = (items: IInboxItem[]) => items.map(each => each.id);

const newest = item("newest", "2026-12-19T03:00:00Z");
const middle = item("middle", "2026-12-19T02:00:00Z");
const oldest = item("oldest", "2026-12-19T01:00:00Z");

describe("putBackInboxItems", () => {
  it("받은 시각 자리에 다시 끼운다", () => {
    expect(ids(putBackInboxItems([newest, oldest], [middle]))).toEqual(["newest", "middle", "oldest"]);
    expect(ids(putBackInboxItems([middle], [oldest, newest]))).toEqual(["newest", "middle", "oldest"]);
  });

  it("다시 받은 목록에 이미 있으면 겹쳐 넣지 않는다", () => {
    expect(ids(putBackInboxItems([newest, middle, oldest], [middle]))).toEqual(["newest", "middle", "oldest"]);
  });
});

describe("removedBatchOf", () => {
  const removedIds = (batch: IRemovedItem[]) => batch.map(each => each.item.id);

  it("이어서 지운 것을 한 묶음으로 모은다", () => {
    const one = removedBatchOf([], newest, 0);
    const two = removedBatchOf(one, middle, 3000);
    expect(removedIds(removedBatchOf(two, oldest, 8000))).toEqual(["newest", "middle", "oldest"]);
  });

  it("한참 뒤에 지운 것은 새로 시작한다", () => {
    expect(removedIds(removedBatchOf(removedBatchOf([], newest, 0), middle, 6000))).toEqual(["middle"]);
  });

  it("오래 이어서 지우면 서버가 되돌리지 못하는 것을 뺀다", () => {
    let batch: IRemovedItem[] = [];
    for (let index = 0; index <= 12; index += 1) batch = removedBatchOf(batch, item(String(index), "2026-12-19T01:00:00Z"), index * 5000);
    expect(removedIds(batch)).toEqual(["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  });
});
