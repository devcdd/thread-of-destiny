import { describe, expect, it } from "vitest";
import type { IInboxItem } from "./api";
import { inboxToastMessage, itemsToToast } from "./inboxToast";

const NOW = Date.parse("2026-12-09T12:00:00Z");

const item = (overrides: Partial<IInboxItem>): IInboxItem => ({
  id: "1",
  kind: "comment",
  title: "봄님의 댓글",
  body: "좋아",
  path: "/diary",
  createdAt: new Date(NOW - 5_000).toISOString(),
  unread: true,
  ...overrides,
});

const browser = { pushPermission: undefined, quietPush: false, muted: [] };
const ids = (items: IInboxItem[]) => items.map(each => each.id);

describe("itemsToToast", () => {
  it("지난번 목록에 없던 안 읽은 소식만 고른다", () => {
    const items = [item({ id: "new" }), item({ id: "old" }), item({ id: "read", unread: false })];
    expect(ids(itemsToToast(items, new Set(["old"]), NOW, browser))).toEqual(["new"]);
  });

  it("오래전에 온 소식은 지금 온 것처럼 알리지 않는다", () => {
    const stale = item({ createdAt: new Date(NOW - 11 * 60_000).toISOString() });
    expect(itemsToToast([stale], new Set(), NOW, browser)).toEqual([]);
  });

  it("팝업으로 여는 선물과 운영자 지급, PokeWatcher가 알리는 찌르기는 뺀다", () => {
    const items = [
      item({ id: "gift", kind: "gift" }),
      item({ id: "grant", kind: "grant" }),
      item({ id: "poke", kind: "poke", path: "/" }),
      item({ id: "decide-poke", kind: "poke", path: "/decide/q1" }),
    ];
    expect(ids(itemsToToast(items, new Set(), NOW, browser))).toEqual(["decide-poke"]);
  });

  it("알림을 끈 종류는 토스트도 띄우지 않는다", () => {
    expect(itemsToToast([item({})], new Set(), NOW, { ...browser, muted: ["comment"] })).toEqual([]);
  });

  it("앱에서 배너가 뜨는 소식은 빼고, 배너가 뜨지 않는 권한이면 토스트로 알린다", () => {
    expect(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission: "authorized" })).toEqual([]);
    for (const pushPermission of ["denied", "notDetermined", "provisional"] as const) {
      expect(ids(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission }))).toEqual(["1"]);
    }
  });

  it("보는 동안 배너를 띄우지 않는 앱이면 알림을 켰어도 토스트로 알린다", () => {
    expect(ids(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission: "authorized", quietPush: true }))).toEqual(["1"]);
  });
});

describe("inboxToastMessage", () => {
  it("제목이 있으면 본문을 이어 붙이고, 없으면 본문만 쓴다", () => {
    expect(inboxToastMessage(item({}))).toBe("봄님의 댓글: 좋아");
    expect(inboxToastMessage(item({ title: "", body: "봄님이 하트를 보냈어요" }))).toBe("봄님이 하트를 보냈어요");
  });
});
