import { describe, expect, it } from "vitest";
import type { IMe, IUser } from "@/shared/api/types";
import { starterItemsOf } from "./starterList";

const person = (nickname: string): IUser => ({ id: nickname, nickname, avatarUrl: null, color: null });
const linked = (change: Partial<IMe> = {}) => ({
  user: person("서연"),
  partner: person("도윤"),
  couple: { startedOn: "2026-10-20", linkedOn: "2026-12-23" },
  today: "2026-12-23",
  location: null,
  ...change,
});
const labels = (...args: Parameters<typeof starterItemsOf>) => starterItemsOf(...args).map(item => item.label);

describe("starterItemsOf", () => {
  it("아직 하지 않은 일만 남긴다", () => {
    expect(labels(linked(), false)).toEqual(["내 위치 등록하기", "생일 넣기", "도윤 캐릭터 고르기"]);
    expect(labels(linked({ location: { label: "성수동" } }), true)).toEqual(["생일 넣기"]);
    expect(labels(linked({ location: { label: "성수동" }, user: { ...person("서연"), birthday: "1998-01-20" } }), true)).toEqual([]);
  });

  it("이어진 날부터 일주일 동안만 보인다", () => {
    expect(labels(linked({ today: "2026-12-29" }), false)).toHaveLength(3);
    expect(labels(linked({ today: "2026-12-30" }), false)).toEqual([]);
  });

  it("이어진 날을 모르는 커플에게는 보이지 않는다", () => {
    expect(labels(linked({ couple: { startedOn: "2026-10-20" } }), false)).toEqual([]);
  });
});
