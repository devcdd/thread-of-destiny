import { describe, expect, it } from "vitest";
import { addDays } from "@/shared/lib/dates";
import { createReadLine, phoneReachNote, phoneReachOf, phoneSpansOf } from "./phoneYears";

const TODAY = "2027-01-02";
const spans = phoneSpansOf(TODAY);
const DAY_MS = 86_400_000;

describe("phoneSpansOf", () => {
  it("앞뒤 1년이 먼저고, 그 뒤로 지난 한 해와 앞으로 올 한 해가 번갈아 온다", () => {
    expect(spans.slice(0, 4)).toEqual([
      { year: 1, from: "2026-01-02", to: "2028-01-02" },
      { year: 2, from: "2025-01-02", to: "2026-01-01" },
      { year: 2, from: "2028-01-03", to: "2029-01-01" },
      { year: 3, from: "2024-01-03", to: "2025-01-01" },
    ]);
    expect(spans.at(-1)).toMatchObject({ year: 20, from: addDays(TODAY, -20 * 365) });
  });

  it("겹치거나 빠지는 날 없이 이어지고, iOS가 한 번에 읽어 주는 4년을 넘지 않는다", () => {
    const sorted = [...spans].sort((a, b) => a.from.localeCompare(b.from));
    sorted.slice(1).forEach((span, index) => expect(span.from).toBe(addDays(sorted[index]!.to, 1)));
    expect(sorted.at(-1)!.to).toBe(addDays(TODAY, 10 * 365));
    spans.forEach(({ from, to }) => expect((Date.parse(to) - Date.parse(from)) / DAY_MS).toBeLessThanOrEqual(3 * 365));
  });
});

describe("phoneReachOf, phoneReachNote", () => {
  const reachAfter = (count: number) => phoneReachOf(spans, spans.map((_, order) => order < count));

  it("지난 해와 앞으로 올 해를 둘 다 읽은 데까지만 찾은 것으로 본다", () => {
    expect(reachAfter(1)).toEqual({ past: 1, future: 1 });
    expect(reachAfter(2)).toEqual({ past: 1, future: 1 });
    expect(reachAfter(3)).toEqual({ past: 2, future: 2 });
    expect(reachAfter(spans.length - 1)).toEqual({ past: 19, future: 10 });
    expect(reachAfter(spans.length)).toEqual({ past: 20, future: 10 });
  });

  it("먼 해를 먼저 읽었어도 사이에 읽지 않은 해가 있으면 그 앞까지다", () => {
    expect(phoneReachOf(spans, spans.map((_, order) => order !== 3))).toEqual({ past: 2, future: 2 });
  });

  it("찾기 전, 넓히는 중, 다 찾은 뒤를 나눠 알린다", () => {
    const note = (patch: Partial<Parameters<typeof phoneReachNote>[0]>) => phoneReachNote({ isIdle: false, isWidening: false, hasGap: false, reach: reachAfter(spans.length), ...patch });
    expect(note({ isIdle: true, reach: reachAfter(1) })).toBe("내 폰 캘린더의 일정은 20년 전부터 10년 뒤까지 찾아요");
    expect(note({ isWidening: true, reach: reachAfter(3) })).toBe("내 폰 캘린더를 2년 전부터 2년 뒤까지 찾았고, 더 찾는 중이에요");
    expect(note({})).toBe("내 폰 캘린더를 20년 전부터 10년 뒤까지 찾았어요");
    expect(note({ hasGap: true })).toContain("읽지 못한 기간이 있어요");
  });
});

describe("createReadLine", () => {
  const settle = () => new Promise(resolve => setTimeout(resolve));
  /** 부른 순서를 적고, finish를 부를 때까지 끝나지 않는 읽기 */
  const setup = (untilReady = () => Promise.resolve()) => {
    const started: string[] = [];
    const finishes = new Map<string, () => void>();
    const readInLine = createReadLine(untilReady);
    const read = (name: string, order: number, signal = new AbortController().signal) =>
      readInLine(order, signal, () => {
        started.push(name);
        return new Promise<string>(resolve => finishes.set(name, () => resolve(name)));
      });
    const finish = async (name: string) => {
      finishes.get(name)?.();
      await settle();
    };
    return { started, read, finish, readInLine };
  };

  it("한 번에 하나씩, 기다리는 것 가운데 가까운 해부터 읽는다", async () => {
    const { started, read, finish } = setup();
    void read("2년", 1);
    void read("3년", 3);
    await settle();
    expect(started).toEqual(["2년"]);
    void read("첫 구간", 0);
    await finish("2년");
    expect(started).toEqual(["2년", "첫 구간"]);
    await finish("첫 구간");
    expect(started).toEqual(["2년", "첫 구간", "3년"]);
  });

  it("기다리는 동안 끊긴 것은 읽지 않고, 읽는 중에 끊겨도 끝나야 다음 것을 읽는다", async () => {
    const { started, read, finish } = setup();
    const [closed, next] = [new AbortController(), new AbortController()];
    void read("2년", 1, closed.signal).catch(() => undefined);
    const skipped = expect(read("3년", 2, closed.signal)).rejects.toThrow();
    void read("다시 연 2년", 1, next.signal);
    await settle();
    closed.abort();
    await settle();
    expect(started).toEqual(["2년"]);
    await finish("2년");
    expect(started).toEqual(["2년", "다시 연 2년"]);
    await finish("다시 연 2년");
    await skipped;
    expect(started).toHaveLength(2);
  });

  it("하나를 읽지 못해도 다음 것을 읽는다", async () => {
    const { readInLine } = setup();
    const { signal } = new AbortController();
    const failed = readInLine(1, signal, () => Promise.reject(new Error("읽지 못함")));
    const next = readInLine(2, signal, () => Promise.resolve("3년"));
    await expect(failed).rejects.toThrow("읽지 못함");
    await expect(next).resolves.toBe("3년");
  });

  it("앱이 뒤로 가 있는 동안에는 기다렸다가 돌아오면 읽는다", async () => {
    let comeBack = () => {};
    const { started, read } = setup(() => new Promise(resolve => (comeBack = resolve)));
    void read("2년", 1);
    await settle();
    expect(started).toEqual([]);
    comeBack();
    await settle();
    expect(started).toEqual(["2년"]);
  });
});
