import { describe, expect, it } from "vitest";
import type { IInboxItem } from "./api";
import { putBackInboxItem } from "./inboxItems";

const item = (id: string, createdAt: string): IInboxItem => ({ id, kind: "like", title: "", body: "하트", path: "/", createdAt, unread: false });

const ids = (items: IInboxItem[]) => items.map(each => each.id);

describe("putBackInboxItem", () => {
  const newest = item("newest", "2026-12-19T03:00:00Z");
  const middle = item("middle", "2026-12-19T02:00:00Z");
  const oldest = item("oldest", "2026-12-19T01:00:00Z");

  it("받은 시각 자리에 다시 끼운다", () => {
    expect(ids(putBackInboxItem([newest, oldest], middle))).toEqual(["newest", "middle", "oldest"]);
  });

  it("다시 받은 목록에 이미 있으면 겹쳐 넣지 않는다", () => {
    expect(ids(putBackInboxItem([newest, middle, oldest], middle))).toEqual(["newest", "middle", "oldest"]);
  });
});
