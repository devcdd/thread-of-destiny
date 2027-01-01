import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BADGE_ICONS } from "./components/BadgeArt";
import { BADGE_SHELVES, badgeInfoOf, isBadgeReady, nextTierOf, reachedTierOf, readyCountOf, readyRewardOf, recordCountsOf, recordNoteOf, type IBadge, type IRecordCounts } from "./badges";
import { FIND_KINDS, FIND_TOTAL } from "./meet/finds";
import { OUTDOORS } from "./meet/venuePlans";

const server = readFileSync(new URL("../../../../../server/internal/pet/pet_badge.go", import.meta.url), "utf8");
const numbersOf = (text: string) => text.split(",").map(Number);
const serverBadges = [...server.matchAll(/^\t\{"(\w+)", \[petBadgeTiers\]int\{([\d, ]+)\}, /gm)].map(([, id, goals]) => ({ id: id!, goals: numbersOf(goals!) }));
const rewards = numbersOf(server.match(/petBadgeRewards = \[petBadgeTiers\]int\{([\d, ]+)\}/)![1]!);

describe("서버가 아는 배지", () => {
  it("표를 빠짐없이 읽었다", () => {
    expect(serverBadges.length).toBe(server.match(/var petBadges = \[\]petBadge\{\n([\s\S]*?)\n\}/)![1]!.split("\n").length);
    expect(rewards).toHaveLength(Number(server.match(/const petBadgeTiers = (\d+)/)![1]));
  });

  it("배지마다 이름과 그림이 있고, 서버가 모르는 배지는 없다", () => {
    const ids = serverBadges.map(({ id }) => id).sort();
    expect(BADGE_SHELVES.flatMap(({ badges }) => badges.map(({ id }) => id as string)).sort()).toEqual(ids);
    expect(Object.keys(BADGE_ICONS).sort()).toEqual(ids);
  });

  it("한 줄에 네 개씩이고 이름이 겹치지 않는다", () => {
    expect(BADGE_SHELVES.map(({ badges }) => badges.length)).toEqual([4, 4, 4, 4]);
    expect(new Set(serverBadges.map(({ id }) => badgeInfoOf(id)!.name)).size).toBe(serverBadges.length);
  });

  it.each(serverBadges)("$id의 조건 문구에 단계의 수가 들어간다", ({ id, goals }) => {
    for (const goal of goals) expect(badgeInfoOf(id)!.goal(goal.toLocaleString("ko-KR"))).toContain(goal.toLocaleString("ko-KR"));
  });

  it("마지막 단계를 채울 수 있다", () => {
    const lastOf = (id: string) => serverBadges.find(badge => badge.id === id)!.goals.at(-1)!;
    expect(lastOf("finds")).toBeLessThanOrEqual(FIND_TOTAL);
    expect(lastOf("sets")).toBeLessThanOrEqual(FIND_KINDS.length);
    expect(lastOf("venues")).toBeLessThanOrEqual(Object.keys(OUTDOORS).length);
  });
});

describe("단계 셈", () => {
  const badge = (count: number, claimed: number): IBadge => ({ id: "feed", count, goals: [10, 100, 300], claimed });

  it("목표에 닿은 수부터 그 단계다", () => {
    expect([0, 9, 10, 99, 100, 300, 5000].map(count => reachedTierOf(badge(count, 0)))).toEqual([0, 0, 1, 1, 2, 3, 3]);
  });

  it("받지 않은 단계가 있을 때만 받을 수 있고, 밀린 단계의 보상을 더한다", () => {
    expect(isBadgeReady(badge(120, 1))).toBe(true);
    expect(isBadgeReady(badge(120, 2))).toBe(false);
    expect(readyRewardOf(badge(300, 0), [50, 200, 700])).toBe(950);
    expect(readyRewardOf(badge(300, 2), [50, 200, 700])).toBe(700);
    expect(readyRewardOf(badge(120, 2), [50, 200, 700])).toBe(0);
    expect(readyCountOf([badge(300, 0), badge(9, 0), badge(300, 3)])).toBe(1);
  });

  it("다음 단계는 받은 것의 바로 다음이고, 다 받았으면 없다", () => {
    expect(nextTierOf(badge(40, 1), [50, 200, 700])).toEqual({ tier: 2, goal: 100, reward: 200 });
    expect(nextTierOf(badge(999, 3), [50, 200, 700])).toBeUndefined();
  });
});

describe("기록 창의 숫자", () => {
  const counts: IRecordCounts = { days: 12, streak: 2, longest: 5, tasks: 1, finds: 3, games: 4, wins: 2, venues: 6 };

  it("배지의 진행도와 같은 값을 쓴다", () => {
    const badges = [
      { id: "days", count: 12 },
      { id: "streak", count: 5 },
      { id: "wins", count: 2 },
    ].map(each => ({ ...each, goals: [], claimed: 0 }));
    expect(recordCountsOf({ badges, streak: 2 })).toEqual({ days: 12, streak: 2, longest: 5, tasks: 0, finds: 0, games: 0, wins: 2, venues: 0 });
  });

  it("아직 안 한 것이 있을 때만 무엇을 하면 되는지 알려 준다", () => {
    expect(recordNoteOf(counts)).toBeUndefined();
    expect(recordNoteOf({ ...counts, days: 0, streak: 0 })).toContain("아직 기록이 없어요");
    expect(recordNoteOf({ ...counts, streak: 0 })).toContain("이어서 돌본 날");
    expect(recordNoteOf({ ...counts, games: 0 })).toContain("만나기");
    expect(recordNoteOf({ ...counts, tasks: 0 })).toContain("할 일");
  });
});
