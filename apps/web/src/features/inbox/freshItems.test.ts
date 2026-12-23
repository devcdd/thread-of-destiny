import { describe, expect, it } from "vitest";
import type { IInboxItem } from "./api";
import { createFreshItems } from "./freshItems";
import { inboxItemKey } from "./inboxToast";

const item = (id: string, unread = true, createdAt = "2026-12-23T00:00:00Z"): IInboxItem => ({ id, kind: "comment", title: "", body: "댓글", path: "/", createdAt, unread });
const read = (...items: IInboxItem[]) => items.map(each => ({ ...each, unread: false }));
const keysOf = (...items: IInboxItem[]) => new Set(items.map(inboxItemKey));

const [a, b, c, d] = [item("a"), item("b"), item("c"), item("d")];

describe("createFreshItems", () => {
  it("하나를 눌러 보고 돌아와도 누르지 않은 줄의 표시가 남는다", () => {
    const fresh = createFreshItems();
    expect(fresh.open([a, b, c])).toEqual(keysOf(a, b, c));
    fresh.close(read(a, b, c));
    fresh.visit(b);
    expect(fresh.open(read(a, b, c))).toEqual(keysOf(a, c));
  });

  it("눌러 보는 사이에 새 소식이 와도 누르지 않은 줄의 표시를 이어 간다", () => {
    const fresh = createFreshItems();
    fresh.open([a, b]);
    fresh.close(read(a, b));
    fresh.visit(a);
    expect(fresh.open([d, ...read(a, b)])).toEqual(keysOf(b, d));
  });

  it("목록만 보고 닫았으면 새 소식이 올 때까지만 표시한다", () => {
    const fresh = createFreshItems();
    fresh.open([a, b]);
    fresh.close(read(a, b));
    expect(fresh.open(read(a, b))).toEqual(keysOf(a, b));
    fresh.close(read(a, b));
    expect(fresh.open([d, ...read(a, b)])).toEqual(keysOf(d));
  });

  it("창을 보는 동안 온 줄도 다시 열면 표시한다", () => {
    const fresh = createFreshItems();
    fresh.open([a]);
    fresh.close([d, ...read(a)]);
    expect(fresh.open(read(d, a))).toEqual(keysOf(a, d));
  });

  it("눌러 본 줄에 찌르기가 더 모이면 다시 새 소식이다", () => {
    const fresh = createFreshItems();
    fresh.open([a]);
    fresh.close(read(a));
    fresh.visit(a);
    const poked = item("a", true, "2026-12-23T01:00:00Z");
    expect(fresh.open([poked])).toEqual(keysOf(poked));
  });
});
