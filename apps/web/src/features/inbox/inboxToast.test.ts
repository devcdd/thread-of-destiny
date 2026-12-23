import { describe, expect, it, vi } from "vitest";
import type { IInboxItem } from "./api";
import { followsPushPresent, inboxItemKey, inboxToastMessage, itemsToToast, openInboxItem } from "./inboxToast";

const router = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@/app/router", () => router);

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

const browser = { pushPermission: undefined, quietPush: false, presentPush: false, muted: [], nightQuiet: false };
const reminder = (overrides: Partial<IInboxItem> = {}) => item({ kind: "reminder", title: "일정 알림", body: "10분 뒤 · 저녁", path: "/calendar?day=2026-12-09", ...overrides });
const ids = (items: IInboxItem[]) => items.map(each => each.id);

describe("itemsToToast", () => {
  it("지난번 목록에 없던 안 읽은 소식만 고른다", () => {
    const items = [item({ id: "new" }), item({ id: "old" }), item({ id: "read", unread: false })];
    expect(ids(itemsToToast(items, new Set([inboxItemKey(item({ id: "old" }))]), NOW, browser))).toEqual(["new"]);
  });

  it("이미 알던 줄에 새 찌르기가 모이면 다시 알린다", () => {
    const poked = item({ kind: "poke", path: "/decide/q", createdAt: new Date(NOW - 60_000).toISOString() });
    const again = { ...poked, body: "2번 찔렀어요. 답을 기다리고 있어요: 저녁", createdAt: new Date(NOW - 1_000).toISOString() };
    expect(itemsToToast([again], new Set([inboxItemKey(poked)]), NOW, browser)).toEqual([again]);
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

  it("고맙다는 답은 푸시가 없어서 앱에서도 토스트로 알리고, 선물 알림을 끄면 같이 끈다", () => {
    const thanks = item({ kind: "thanks", title: "", body: "봄님이 쿠키를 받고 고맙다고 했어요" });
    expect(itemsToToast([thanks], new Set(), NOW, { ...browser, pushPermission: "authorized" })).toEqual([thanks]);
    expect(itemsToToast([thanks], new Set(), NOW, { ...browser, muted: ["gift"] })).toEqual([]);
  });

  it("앱에서 배너가 뜨는 소식은 빼고, 배너가 뜨지 않는 권한이면 토스트로 알린다", () => {
    expect(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission: "authorized" })).toEqual([]);
    for (const pushPermission of ["denied", "notDetermined", "provisional"] as const) {
      expect(ids(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission }))).toEqual(["1"]);
    }
  });

  it("밤에는 조용히 받는 동안에는 배너가 뜨지 않아서 토스트로 알리고, 그대로 오는 일정 알림만 뺀다", () => {
    const app = { ...browser, pushPermission: "authorized" as const, nightQuiet: true };
    const at = (iso: string) => {
      const createdAt = new Date(Date.parse(iso) - 5_000).toISOString();
      return ids(itemsToToast([item({ id: "comment", createdAt }), reminder({ id: "reminder", createdAt })], new Set(), Date.parse(iso), app));
    };
    expect(at("2026-12-09T07:59:00+09:00")).toEqual(["comment"]);
    expect(at("2026-12-09T08:00:00+09:00")).toEqual([]);
  });

  it("보는 동안 배너를 띄우지 않는 앱이면 알림을 켰어도 토스트로 알린다", () => {
    expect(ids(itemsToToast([item({})], new Set(), NOW, { ...browser, pushPermission: "authorized", quietPush: true }))).toEqual(["1"]);
  });
});

describe("일정 알림", () => {
  const app = { ...browser, pushPermission: "authorized" as const, quietPush: true, presentPush: true };

  it("브라우저와 알림을 허용하지 않은 앱에서는 토스트로 알린다", () => {
    expect(ids(itemsToToast([reminder()], new Set(), NOW, browser))).toEqual(["1"]);
    for (const pushPermission of ["denied", "notDetermined", "provisional"] as const) {
      expect(ids(itemsToToast([reminder()], new Set(), NOW, { ...app, pushPermission }))).toEqual(["1"]);
    }
  });

  it("보는 동안 배너를 띄우지 않는 앱도 일정 알림은 배너로 띄워서 토스트를 겹치지 않는다", () => {
    expect(itemsToToast([reminder()], new Set(), NOW, app)).toEqual([]);
    expect(ids(itemsToToast([reminder({ id: "r" }), item({ id: "c" })], new Set(), NOW, app))).toEqual(["c"]);
  });

  it("present를 모르는 앱은 배너가 뜨지 않아서 토스트로 알린다", () => {
    expect(ids(itemsToToast([reminder()], new Set(), NOW, { ...app, presentPush: false }))).toEqual(["1"]);
  });

  it("모든 푸시를 배너로 띄우던 예전 앱에서는 토스트를 겹치지 않는다", () => {
    expect(itemsToToast([reminder()], new Set(), NOW, { ...app, quietPush: false, presentPush: false })).toEqual([]);
  });

  it("일정 알림을 꺼 두면 배너도 토스트도 없다", () => {
    expect(itemsToToast([reminder()], new Set(), NOW, { ...app, muted: ["reminder"] })).toEqual([]);
    expect(itemsToToast([reminder()], new Set(), NOW, { ...browser, muted: ["reminder"] })).toEqual([]);
  });
});

describe("followsPushPresent", () => {
  it("iOS는 1.3.4 (3)부터 present를 따른다", () => {
    expect(followsPushPresent(undefined)).toBe(false);
    expect(followsPushPresent({ platform: "ios", version: "1.3.3", build: "9" })).toBe(false);
    expect(followsPushPresent({ platform: "ios", version: "1.3.4", build: "2" })).toBe(false);
    expect(followsPushPresent({ platform: "ios", version: "1.3.4", build: "3" })).toBe(true);
    expect(followsPushPresent({ platform: "ios", version: "1.3.5", build: "1" })).toBe(true);
    expect(followsPushPresent({ platform: "ios", version: "1.10.0", build: "1" })).toBe(true);
    expect(followsPushPresent({ platform: "ios", version: "2.0", build: "1" })).toBe(true);
    expect(followsPushPresent({ platform: "ios", version: "", build: "" })).toBe(false);
  });

  it("Android는 첫 버전부터 present를 따른다", () => {
    expect(followsPushPresent({ platform: "android", version: "1.0.0", build: "1" })).toBe(true);
  });
});

describe("inboxToastMessage", () => {
  it("제목이 있으면 본문을 이어 붙이고, 없으면 본문만 쓴다", () => {
    expect(inboxToastMessage(item({}))).toBe("봄님의 댓글: 좋아");
    expect(inboxToastMessage(item({ title: "", body: "봄님이 하트를 보냈어요" }))).toBe("봄님이 하트를 보냈어요");
    expect(inboxToastMessage(item({ kind: "couple", title: "봄님이 탈퇴를 취소했어요", body: "우리 둘의 기록은 그대로 남아요." }))).toBe(
      "봄님이 탈퇴를 취소했어요. 우리 둘의 기록은 그대로 남아요.",
    );
  });
});

describe("openInboxItem", () => {
  const open = (overrides: Partial<IInboxItem>) => {
    router.navigate.mockClear();
    const openPoke = vi.fn();
    openInboxItem(item(overrides), openPoke);
    return { openPoke, navigate: router.navigate };
  };

  it("머리줄 찌르기는 찌르기 팝업을 연다", () => {
    const { openPoke, navigate } = open({ kind: "poke", path: "/" });
    expect(openPoke).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("질문에 답하라고 찌른 것은 그 질문으로 간다", () => {
    const { openPoke, navigate } = open({ kind: "poke", path: "/decide/24450450-378a-47c6-b306-acc8e5479e03" });
    expect(openPoke).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/decide/24450450-378a-47c6-b306-acc8e5479e03");
  });

  it("나머지 소식은 항목 id가 붙은 주소 그대로 연다", () => {
    const path = "/gifts/bucket?item=0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(open({ kind: "bucket", path }).navigate).toHaveBeenCalledWith(path);
  });
});
