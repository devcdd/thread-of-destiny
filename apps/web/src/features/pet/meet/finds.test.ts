import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIND_KINDS, FIND_SET_REWARD, FIND_TIERS, FIND_TOTAL, findKindAt, findKindOf, findWordsOf, foundCountOf, isFindId, withFound, type IFind } from "./finds";
import { routineOf } from "./routines";
import { OUTDOORS } from "./venuePlans";

const wordsOf = (text = "") => [...text.matchAll(/"(\w+)"/g)].map(([, word]) => word);

describe("줍도감 목록", () => {
  const go = readFileSync(new URL("../../../../../../server/internal/pet/meet_find.go", import.meta.url), "utf8");

  it("장소와 놀 것, 나오는 것과 등급이 서버의 표와 같다", () => {
    const rows = [...go.matchAll(/^\t\{"(\w+)", \[\]string\{([^}]*)\}, \[\]findItem\{(.*)\}\},$/gm)].map(([, venue, toys, items]) => ({
      venue,
      toys: wordsOf(toys),
      items: [...(items ?? "").matchAll(/\{"(\w+)", "(\w+)"\}/g)].map(([, id, tier]) => ({ id, tier })),
    }));
    expect(rows).toEqual(FIND_KINDS.map(({ venue, toys, items }) => ({ venue, toys, items: items.map(({ id, tier }) => ({ id, tier })) })));
  });

  it("처음 찾은 보상과 다 모은 보상이 서버와 같다", () => {
    const tiers = Object.fromEntries([...go.matchAll(/^\t"(\w+)":\s+\{\d+, (\d+)\},$/gm)].map(([, tier, points]) => [tier, Number(points)]));
    expect(tiers).toEqual(Object.fromEntries(Object.entries(FIND_TIERS).map(([tier, { reward }]) => [tier, reward])));
    expect(go).toContain(`findSetPoints = ${FIND_SET_REWARD}\n`);
  });

  it("놀 것이 그 장소에 있다", () => {
    for (const { venue, toys } of FIND_KINDS) expect(OUTDOORS[venue].toys.map(({ id }) => id)).toEqual(expect.arrayContaining([...toys]));
  });

  it("id가 겹치지 않는다", () => {
    expect(FIND_TOTAL).toBe(FIND_KINDS.reduce((sum, { items }) => sum + items.length, 0));
  });
});

describe("findKindOf", () => {
  it("장소와 놀 것이 모두 맞아야 찾은 것으로 본다", () => {
    expect(findKindOf("beach", "shellB", 0)?.label).toBe("바닷가 조개");
    expect(findKindOf("lake", "fish", 2)?.label).toBe("호숫가 낚시");
    expect(findKindOf("harbor", "fish", 2)?.label).toBe("항구 낚시");
    expect(findKindOf("park", "fish", 0)).toBeUndefined();
    expect(findKindOf("beach", "claw", 1)).toBeUndefined();
  });

  it("인형 뽑기는 뽑았을 때만 센다", () => {
    expect(findKindOf("market", "claw", 1)?.label).toBe("시장 인형");
    expect(findKindOf("market", "claw", 0)).toBeUndefined();
  });

  it("켜고 끄는 것은 켰을 때만 센다", () => {
    expect(findKindOf("camp", "lantern", 1)?.label).toBe("캠핑장 곤충");
    expect(findKindOf("camp", "lantern", 0)).toBeUndefined();
    expect(findKindOf("snow", "angel", 1)?.label).toBe("눈밭 보물");
    expect(findKindOf("snow", "angel", 0)).toBeUndefined();
  });

  it("힘자랑은 종을 못 쳐도 센다", () => {
    expect(findKindOf("fair", "striker", 52)?.label).toBe("놀이공원 경품");
  });
});

it("한 장소에서는 한 종류만 나온다", () => {
  expect(new Set(FIND_KINDS.map(({ venue }) => venue)).size).toBe(FIND_KINDS.length);
  expect(findKindAt("spa")?.label).toBe("온천 달걀");
  expect(findKindAt("village")).toBeUndefined();
});

it("안무가 있는 놀 것은 안무가 끝나기 전에 찾은 것을 보여 준다", () => {
  const late = FIND_KINDS.flatMap(({ venue, toys, revealMs }) =>
    toys.filter(toy => {
      const routine = routineOf(venue, toy);
      return routine && routine.hit + revealMs / 1000 > routine.seconds;
    }),
  );
  expect(late).toEqual([]);
});

it("망원경으로 본 것은 찾았다고 하지 않는다", () => {
  expect(findWordsOf("saturn").done).toBe("봤어요");
  expect(findWordsOf("conch").done).toBe("찾았어요");
});

describe("withFound", () => {
  const finds: IFind[] = [{ item: "conch", count: 2, mine: false, firstAt: "2026-12-03T10:00:00Z" }];

  it("처음 찾은 것은 내가 찾은 것으로 뒤에 붙인다", () => {
    expect(withFound(finds, { item: "acorn", count: 1 }, "2027-01-01T00:00:00Z")).toEqual([...finds, { item: "acorn", count: 1, mine: true, firstAt: "2027-01-01T00:00:00Z" }]);
  });

  it("다시 찾은 것은 모은 수만 바꾸고 처음 찾은 사람과 날은 남긴다", () => {
    expect(withFound(finds, { item: "conch", count: 3 }, "2027-01-01T00:00:00Z")).toEqual([{ ...finds[0], count: 3 }]);
  });
});

it("모르는 id는 받지도 세지도 않는다", () => {
  expect(isFindId("conch")).toBe(true);
  expect(isFindId("toString")).toBe(false);
  expect(isFindId(3)).toBe(false);
  expect(foundCountOf([{ item: "conch", count: 1, mine: true, firstAt: "" }, { item: "later", count: 1, mine: true, firstAt: "" }])).toBe(1);
});
