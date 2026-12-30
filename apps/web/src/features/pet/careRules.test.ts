import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TPetAction } from "./api";
import { gainOf, isAllFilled, suggestCare, waitLeftOf, waitTextOf } from "./careRules";
import { ACTIONS } from "./careActions";

const noWait = () => 0;
const waiting =
  (...actions: TPetAction[]) =>
  (action: TPetAction) =>
    actions.includes(action) ? 60 : 0;

describe("gainOf", () => {
  it("게이지가 100을 넘지 않는 만큼만 오른다", () => {
    const stats = { fullness: 66, energy: 100, happiness: 90 };
    expect(gainOf("feed", stats)).toBe(34);
    expect(gainOf("snack", stats)).toBe(12);
    expect(gainOf("sleep", stats)).toBe(0);
    expect(gainOf("walk", stats)).toBe(10);
    expect(gainOf("pat", stats)).toBe(1);
  });
});

describe("waitLeftOf", () => {
  const loadedAt = 1_000_000;
  it("받은 뒤로 흐른 초만큼 줄어든다", () => {
    expect(waitLeftOf(600, loadedAt, loadedAt)).toBe(600);
    expect(waitLeftOf(600, loadedAt, loadedAt + 59_999)).toBe(541);
    expect(waitLeftOf(600, loadedAt, loadedAt + 60_000)).toBe(540);
  });

  it("다 기다렸으면 0에서 멈춘다", () => {
    expect(waitLeftOf(30, loadedAt, loadedAt + 30_000)).toBe(0);
    expect(waitLeftOf(30, loadedAt, loadedAt + 3_600_000)).toBe(0);
  });

  it("시계가 받은 시각보다 이르면 흐른 시간을 0으로 본다", () => {
    expect(waitLeftOf(0, loadedAt, loadedAt - 900)).toBe(0);
    expect(waitLeftOf(120, loadedAt, loadedAt - 900)).toBe(120);
  });
});

describe("isAllFilled", () => {
  it("먼저 채운 게이지가 조금 빠져도 다 채운 것으로 본다", () => {
    expect(isAllFilled({ fullness: 97, energy: 99, happiness: 100 })).toBe(true);
    expect(isAllFilled({ fullness: 97, energy: 99, happiness: 80 })).toBe(false);
  });
});

describe("waitTextOf", () => {
  it.each([
    [1, "1분 뒤"],
    [540, "9분 뒤"],
    [3541, "1시간 뒤"],
    [5400, "1시간 30분 뒤"],
    [7200, "2시간 뒤"],
  ])("%i초는 %s로 적는다", (seconds, text) => {
    expect(waitTextOf(seconds)).toBe(text);
  });
});

describe("suggestCare", () => {
  it("게이지가 모두 넉넉하면 권하지 않는다", () => {
    expect(suggestCare({ fullness: 60, energy: 80, happiness: 100 }, noWait)).toBeUndefined();
  });

  it("가장 모자란 게이지를 가장 많이 채우는 돌보기를 권한다", () => {
    expect(suggestCare({ fullness: 40, energy: 30, happiness: 50 }, noWait)).toBe("sleep");
    expect(suggestCare({ fullness: 80, energy: 80, happiness: 20 }, noWait)).toBe("walk");
  });

  it("기다려야 하는 돌보기는 빼고, 그 게이지를 채울 것이 없으면 다음으로 모자란 게이지를 본다", () => {
    expect(suggestCare({ fullness: 40, energy: 80, happiness: 80 }, waiting("feed"))).toBe("snack");
    expect(suggestCare({ fullness: 40, energy: 30, happiness: 80 }, waiting("sleep"))).toBe("feed");
    expect(suggestCare({ fullness: 80, energy: 30, happiness: 80 }, waiting("sleep"))).toBeUndefined();
  });
});

// 화면이 먼저 막고, 화면의 게이지가 늦었으면 서버가 같은 말로 막는다.
describe("서버와 같은 말", () => {
  const source = readFileSync(new URL("../../../../../server/internal/pet/pets.go", import.meta.url), "utf8");
  const mapOf = (name: string) => {
    const [, body = ""] = new RegExp(`var ${name} = map\\[string\\]string\\{([\\s\\S]*?)\\n\\}`).exec(source) ?? [];
    return Object.fromEntries([...body.matchAll(/"(\w+)":\s*"([^"]+)"/g)].map(([, key, value]) => [key, value]));
  };

  it("기다리는 중", () => {
    expect(mapOf("petBusyMessages")).toEqual(Object.fromEntries(ACTIONS.map(({ action, busy }) => [action, busy])));
  });

  it("이미 가득 참", () => {
    expect(mapOf("petFullMessages")).toEqual(Object.fromEntries(ACTIONS.flatMap(({ action, full }) => (full ? [[action, full]] : []))));
  });
});
