import { describe, expect, it } from "vitest";
import { isSameOriginPath, isTabRoot, parseRoute } from "./router";

describe("parseRoute", () => {
  it("주소를 화면으로 바꾼다", () => {
    expect(parseRoute("/")).toEqual({ name: "diary" });
    expect(parseRoute("/decide")).toEqual({ name: "decide", archived: false });
    expect(parseRoute("/decide/new")).toEqual({ name: "decide-new" });
    expect(parseRoute("/patch-notes")).toEqual({ name: "patch-notes" });
    expect(parseRoute("/settings")).toEqual({ name: "settings" });
    expect(parseRoute("/settings/stats")).toEqual({ name: "stats" });
    expect(parseRoute("/settings/stats/photos")).toEqual({ name: "stats-photos" });
    expect(parseRoute("/settings/stats/voices")).toEqual({ name: "stats-voices" });
    expect(parseRoute("/settings/stats/photos?who=mine")).toEqual({ name: "stats-photos", who: "mine" });
    expect(parseRoute("/settings/stats/voices?who=partner")).toEqual({ name: "stats-voices", who: "partner" });
    expect(parseRoute("/settings/stats/voices?who=both")).toEqual({ name: "stats-voices" });
    expect(parseRoute("/settings/map")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?food=0f8fad5b-d9cb-469f-a165-70867728950e")).toEqual({ name: "map", food: "0f8fad5b-d9cb-469f-a165-70867728950e" });
    expect(parseRoute("/settings/map?food=nope")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?flag=0f8fad5b-d9cb-469f-a165-70867728950e")).toEqual({ name: "map", flag: "0f8fad5b-d9cb-469f-a165-70867728950e" });
    expect(parseRoute("/gifts")).toEqual({ name: "gifts" });
    expect(parseRoute("/gifts/box")).toEqual({ name: "gift-box" });
    expect(parseRoute("/gifts/shop")).toEqual({ name: "gift-shop" });
    expect(parseRoute("/gifts/bucket")).toEqual({ name: "bucket" });
    expect(parseRoute("/gifts/pet")).toEqual({ name: "pet", mine: false });
    expect(parseRoute("/gifts/pet?view=mine")).toEqual({ name: "pet", mine: true });
    expect(parseRoute("/admin")).toEqual({ name: "admin" });
    expect(parseRoute("/calendar")).toEqual({ name: "calendar" });
    expect(parseRoute("/calendar?day=2026-12-24")).toEqual({ name: "calendar", day: "2026-12-24" });
    expect(parseRoute("/calendar/new")).toEqual({ name: "calendar-new" });
    expect(parseRoute("/calendar/new?day=2026-12-24")).toEqual({ name: "calendar-new", day: "2026-12-24" });
    expect(parseRoute("/calendar/24450450-378a-47c6-b306-acc8e5479e03/edit?day=2026-12-24")).toEqual({
      name: "calendar-edit",
      id: "24450450-378a-47c6-b306-acc8e5479e03",
      day: "2026-12-24",
    });
    expect(parseRoute("/calendar/24450450-378a-47c6-b306-acc8e5479e03/edit")).toEqual({ name: "calendar" });
    const id = "24450450-378a-47c6-b306-acc8e5479e03";
    expect(parseRoute(`/decide/${id}`)).toEqual({ name: "question", id });
    expect(parseRoute(`/decide/${id}/chat`)).toEqual({ name: "question-chat", id });
    expect(parseRoute("/auth/kakao")).toEqual({ name: "kakao-callback" });
    expect(parseRoute("/invite")).toEqual({ name: "invite" });
    expect(parseRoute("/privacy")).toEqual({ name: "policy", page: "privacy" });
    expect(parseRoute("/terms")).toEqual({ name: "policy", page: "terms" });
    expect(parseRoute("/support")).toEqual({ name: "policy", page: "support" });
  });

  it("버킷리스트는 소곤소곤 탭에 있던 때의 주소도 받는다", () => {
    expect(parseRoute("/decide/bucket")).toEqual({ name: "bucket" });
  });

  it("끄적끄적은 쿼리스트링의 날짜를 받는다", () => {
    expect(parseRoute("/?day=2026-11-27")).toEqual({ name: "diary", day: "2026-11-27" });
    expect(parseRoute("/?day=nope")).toEqual({ name: "diary" });
    expect(parseRoute("/invite?code=ABC")).toEqual({ name: "invite" });
  });

  it("끄적끄적은 쿼리스트링의 사람 칸을 받는다", () => {
    expect(parseRoute("/?day=2026-11-27&side=partner")).toEqual({ name: "diary", day: "2026-11-27", side: "partner" });
    expect(parseRoute("/?side=mine")).toEqual({ name: "diary", side: "mine" });
    expect(parseRoute("/?side=mine&write=1")).toEqual({ name: "diary", side: "mine", write: true });
    expect(parseRoute("/?write=yes")).toEqual({ name: "diary" });
    expect(parseRoute("/?day=2026-11-27&side=nope")).toEqual({ name: "diary", day: "2026-11-27" });
  });

  it("끄적끄적은 쿼리스트링의 댓글 id를 받는다", () => {
    const id = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/?day=2026-11-27&side=mine&comment=${id}`)).toEqual({ name: "diary", day: "2026-11-27", side: "mine", comment: id });
    expect(parseRoute("/?day=2026-11-27&comment=nope")).toEqual({ name: "diary", day: "2026-11-27" });
  });

  it("질문 목록은 쿼리스트링으로 보관함을 연다", () => {
    expect(parseRoute("/decide?view=archived")).toEqual({ name: "decide", archived: true });
    expect(parseRoute("/decide?view=nope")).toEqual({ name: "decide", archived: false });
  });

  it("모르는 주소는 끄적끄적으로 보낸다", () => {
    expect(parseRoute("/nothing")).toEqual({ name: "diary" });
    expect(parseRoute("/decide/abc")).toEqual({ name: "diary" });
  });
});

describe("isSameOriginPath", () => {
  it("같은 출처의 경로만 받는다", () => {
    expect(isSameOriginPath("/")).toBe(true);
    expect(isSameOriginPath("/decide?view=archived")).toBe(true);
    expect(isSameOriginPath("//evil.example")).toBe(false);
    expect(isSameOriginPath("/\\evil.example")).toBe(false);
    expect(isSameOriginPath("\\evil.example")).toBe(false);
    expect(isSameOriginPath("https://evil.example")).toBe(false);
    expect(isSameOriginPath("")).toBe(false);
  });
});

describe("isTabRoot", () => {
  it("탭 첫 화면만 true다", () => {
    expect(isTabRoot(parseRoute("/?day=2026-12-01"))).toBe(true);
    expect(isTabRoot(parseRoute("/calendar"))).toBe(true);
    expect(isTabRoot(parseRoute("/calendar/new"))).toBe(false);
    expect(isTabRoot(parseRoute("/decide?view=archived"))).toBe(true);
    expect(isTabRoot(parseRoute("/decide/24450450-378a-47c6-b306-acc8e5479e03"))).toBe(false);
    expect(isTabRoot(parseRoute("/settings"))).toBe(false);
    expect(isTabRoot(parseRoute("/gifts/bucket"))).toBe(false);
  });
});
