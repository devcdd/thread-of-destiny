import { describe, expect, it } from "vitest";
import type { ICalendarDeco, TDecoKind } from "./api";
import { applySteps, changesOf, DECO_STYLES, decoPiecesOf, decosToErase, findDecoStyle, parseHex, strokeRange } from "./decos";
import { monthGrid } from "@/shared/lib/dates";

const deco = (id: string, kind: TDecoKind, startsOn: string, endsOn: string, style = kind === "tape" ? "pink-check" : "pink"): ICalendarDeco => ({ id, kind, style, startsOn, endsOn, ownerId: null });

describe("decoPiecesOf", () => {
  const weeks = monthGrid("2026-12");

  it("주가 바뀌면 조각을 나누고, 이어지는 쪽은 끝으로 보지 않는다", () => {
    const trip = deco("a", "tape", "2026-12-18", "2026-12-20");
    expect(weeks.flatMap(week => decoPiecesOf(week, [trip]))).toEqual([
      { deco: trip, from: 5, to: 6, isStart: true, isEnd: false },
      { deco: trip, from: 0, to: 0, isStart: false, isEnd: true },
    ]);
  });

  it("앞 달에서 이어진 것은 1일부터 그린다", () => {
    expect(decoPiecesOf(weeks[0]!, [deco("a", "fill", "2026-11-29", "2026-12-02")])).toMatchObject([{ from: 2, to: 3, isStart: false, isEnd: true }]);
  });

  it("같은 무늬가 나란히 붙으면 맞닿은 끝을 찢지 않는다", () => {
    const pieces = decoPiecesOf(weeks[1]!, [deco("a", "tape", "2026-12-07", "2026-12-08"), deco("b", "tape", "2026-12-09", "2026-12-10"), deco("c", "tape", "2026-12-11", "2026-12-11", "apricot")]);
    expect(pieces).toMatchObject([
      { from: 1, to: 2, isStart: true, isEnd: false },
      { from: 3, to: 4, isStart: false, isEnd: true },
      { from: 5, to: 5, isStart: true, isEnd: true },
    ]);
  });

  it("달이 바뀌어도 같은 무늬면 이어진다", () => {
    const list = [deco("a", "tape", "2026-12-29", "2026-12-31"), deco("b", "tape", "2027-01-01", "2027-01-03")];
    expect(decoPiecesOf(weeks[4]!, list)).toMatchObject([{ from: 2, to: 4, isStart: true, isEnd: false }]);
    expect(decoPiecesOf(monthGrid("2027-01")[0]!, list)).toMatchObject([{ from: 5, to: 6, isStart: false, isEnd: false }]);
  });

  it("같은 배경이 겹친 날은 한 번만 깔고, 값이 같으면 직접 만든 배경도 같은 것으로 본다", () => {
    const made: ICalendarDeco = { ...deco("made", "fill", "2026-12-08", "2026-12-09", "solid"), color: "#f0899d", opacity: 14 };
    const pieces = decoPiecesOf(weeks[1]!, [deco("a", "fill", "2026-12-07", "2026-12-10"), made]);
    expect(pieces.map(({ deco: { id }, from, to }) => [id, from, to])).toEqual([["a", 1, 1], ["a", 4, 4], ["made", 2, 3]]);
  });

  it("먼저 붙인 테이프도 배경보다 뒤에 온다", () => {
    const pieces = decoPiecesOf(weeks[1]!, [deco("tape", "tape", "2026-12-08", "2026-12-08"), deco("fill", "fill", "2026-12-08", "2026-12-08")]);
    expect(pieces.map(piece => piece.deco.id)).toEqual(["fill", "tape"]);
  });
});

it("거꾸로 그어도 앞선 날부터 붙는다", () => {
  expect(strokeRange("2026-12-24", "2026-12-22")).toEqual({ startsOn: "2026-12-22", endsOn: "2026-12-24" });
});

describe("decosToErase", () => {
  const idsOf = (list: ICalendarDeco[], from: string, to = from) => decosToErase(list, "tape", { startsOn: from, endsOn: to }).map(each => each.id);

  it("그은 날에 걸친 같은 종류만 지운다", () => {
    const list = [deco("a", "tape", "2026-12-01", "2026-12-03"), deco("b", "fill", "2026-12-01", "2026-12-03"), deco("c", "tape", "2026-12-05", "2026-12-06")];
    expect(idsOf(list, "2026-12-03", "2026-12-04")).toEqual(["a"]);
  });

  it("다른 무늬가 겹친 날은 맨 위 것만 지우고, 같은 무늬가 겹친 날은 같이 지운다", () => {
    const list = [deco("under", "tape", "2026-12-01", "2026-12-03", "apricot"), deco("top", "tape", "2026-12-02", "2026-12-04"), deco("same", "tape", "2026-12-03", "2026-12-05")];
    expect(idsOf(list, "2026-12-02")).toEqual(["top"]);
    expect(idsOf(list, "2026-12-03")).toEqual(["top", "same"]);
    expect(idsOf(list, "2026-12-01", "2026-12-02")).toEqual(["under", "top"]);
  });
});

describe("저장하기 전의 동작", () => {
  const saved = deco("saved", "tape", "2026-12-01", "2026-12-03");
  const drawn = deco("drawn", "tape", "2026-12-05", "2026-12-06");

  it("붙였다가 지운 것은 서버에 보내지 않는다", () => {
    const steps = [{ kind: "add" as const, decos: [drawn] }, { kind: "remove" as const, decos: [saved, drawn] }];
    expect(applySteps([saved], steps)).toEqual([]);
    expect(changesOf(steps)).toEqual({ added: [], removed: [saved] });
  });

  it("일부만 저장된 뒤 다시 그려도 한 번만 보인다", () => {
    expect(applySteps([saved, drawn], [{ kind: "add", decos: [drawn] }])).toEqual([saved, drawn]);
  });
});

it("무늬 이름은 종류 안에서 겹치지 않고 서버가 받는 꼴이다", () => {
  for (const styles of Object.values(DECO_STYLES)) {
    expect(new Set(styles.map(style => style.id)).size).toBe(styles.length);
    for (const { id } of styles) expect(id).toMatch(/^[a-z0-9-]{1,32}$/);
  }
});

it("컬러값은 #을 빼거나 줄여 써도 받는다", () => {
  expect(parseHex(" F0899D ")).toBe("#f0899d");
  expect(parseHex("#abc")).toBe("#aabbcc");
  expect(parseHex("#12345")).toBeUndefined();
  expect(parseHex("red")).toBeUndefined();
});

it("직접 고른 색이 있으면 같은 이름의 기본 배경 대신 그 색으로 그린다", () => {
  const picked = { kind: "fill" as const, style: "grid", color: "#000000", opacity: 40 };
  expect(findDecoStyle(picked)).toMatchObject({ name: "모눈 60%", paint: { style: "grid", color: "#000000", opacity: 40 } });
  expect(findDecoStyle({ kind: "fill", style: "grid" })?.name).toBe("모눈");
  expect(findDecoStyle({ ...picked, style: "unknown" })).toBeUndefined();
});
