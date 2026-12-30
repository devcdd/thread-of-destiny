import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IChanges } from "./changesApi";
import { changedAreas, keysOfAreas, sseReader, watchChangeStream } from "./changes";

const revs = { me: 0, diary: 3, schedules: 0, decide: 1, gifts: 0, pet: 7, poke: 0 };

describe("changedAreas", () => {
  it("처음 받은 번호는 기준으로만 삼는다", () => {
    expect(changedAreas(undefined, { boot: 1, revs })).toEqual([]);
  });

  it("번호가 달라진 영역만 고른다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs })).toEqual([]);
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs: { ...revs, diary: 4, pet: 9 } })).toEqual(["diary", "pet"]);
  });

  it("서버가 다시 켜지면 번호가 같아 보여도 모두 다시 받는다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 2, revs })).toBe("all");
  });

  it("예전 서버에 없던 영역이 생기면 바뀐 것으로 본다", () => {
    expect(changedAreas({ boot: 1, revs }, { boot: 1, revs: { ...revs, album: 0 } })).toEqual(["album"]);
  });
});

describe("keysOfAreas", () => {
  it("글이 바뀌면 그날 글, 캘린더, 통계, 내 정보, 실타래를 다시 받는다", () => {
    expect(keysOfAreas(["diary"])).toEqual([["day"], ["calendar"], ["stats"], ["me"], ["gifts"]]);
  });

  it("모르는 영역은 건너뛴다", () => {
    expect(keysOfAreas(["album", "pet"])).toEqual([["pet"]]);
  });
});

describe("sseReader", () => {
  it("조각이 이벤트 중간에서 끊겨도 이어 붙이고, 빈 줄은 건너뛴다", () => {
    const seen: string[] = [];
    const feed = sseReader(data => seen.push(data));
    feed(': ping\n\ndata: {"a"');
    expect(seen).toEqual([]);
    feed(':1}\n\ndata: {"a":2}\n');
    expect(seen).toEqual(['{"a":1}']);
    feed("\n");
    expect(seen).toEqual(['{"a":1}', '{"a":2}']);
  });

  it("live 줄은 번호와 따로 넘긴다", () => {
    const seen: string[] = [];
    const lives: string[] = [];
    const feed = sseReader(
      data => seen.push(data),
      data => lives.push(data),
    );
    feed('live: {"lat":37}\n\ndata: {"a":1}\n\nlive: null\n\n');
    expect(seen).toEqual(['{"a":1}']);
    expect(lives).toEqual(['{"lat":37}', "null"]);
  });

  it("meet 줄은 번호, 위치와 따로 넘긴다", () => {
    const seen: string[] = [];
    const lives: string[] = [];
    const meets: string[] = [];
    const feed = sseReader(
      data => seen.push(data),
      data => lives.push(data),
      data => meets.push(data),
    );
    feed('meet: {"v":"park","x":1,"g":2}\n\ndata: {"a":1}\n\nmeet: null\n\nlive: null\n\n');
    expect(seen).toEqual(['{"a":1}']);
    expect(lives).toEqual(["null"]);
    expect(meets).toEqual(['{"v":"park","x":1,"g":2}', "null"]);
  });
});

describe("watchChangeStream", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(1);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const encoder = new TextEncoder();
  const eventOf = (changes: IChanges) => encoder.encode(`data: ${JSON.stringify(changes)}\n\n`);

  /** 시험이 줄을 넣고 닫을 수 있는 가짜 연결. 화면이 끊으면 진짜 fetch처럼 읽기가 실패한다 */
  const connection = (signal: AbortSignal) => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: c => void (controller = c) });
    signal.addEventListener("abort", () => controller.error(new DOMException("aborted", "AbortError")));
    return { response: new Response(body), push: (chunk: Uint8Array) => controller.enqueue(chunk), close: () => controller.close() };
  };

  const firstOf = (connections: ReturnType<typeof connection>[]) => {
    const first = connections[0];
    if (!first) throw new Error("아직 연결을 열지 않았습니다");
    return first;
  };

  const setup = () => {
    const connections: ReturnType<typeof connection>[] = [];
    const received: IChanges[] = [];
    const live: boolean[] = [];
    const open = vi.fn(async (signal: AbortSignal) => {
      const next = connection(signal);
      connections.push(next);
      return next.response;
    });
    const stop = watchChangeStream({ onChanges: changes => received.push(changes), onLive: value => live.push(value) }, open);
    return { connections, received, live, open, stop };
  };

  it("번호를 받으면 살아 있다고 알리고, 서버가 닫으면 바로 다시 연다", async () => {
    const { connections, received, live, open, stop } = setup();
    await vi.advanceTimersByTimeAsync(0);
    expect(live).toEqual([]);

    firstOf(connections).push(eventOf({ boot: 1, revs }));
    firstOf(connections).push(eventOf({ boot: 1, revs: { ...revs, diary: 4 } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(live).toEqual([true]);
    expect(received.map(changes => changes.revs.diary)).toEqual([3, 4]);

    firstOf(connections).close();
    await vi.advanceTimersByTimeAsync(0);
    expect(live).toEqual([true, false]);
    expect(open).toHaveBeenCalledTimes(2);
    stop();
  });

  it("열지 못하면 간격을 늘려 가며 다시 열고, 번호를 받으면 간격을 처음으로 돌린다", async () => {
    const received: IChanges[] = [];
    const connections: ReturnType<typeof connection>[] = [];
    const open = vi.fn(async (signal: AbortSignal) => {
      if (open.mock.calls.length <= 2) return new Response(null, { status: 404 });
      const next = connection(signal);
      connections.push(next);
      return next.response;
    });
    const stop = watchChangeStream({ onChanges: changes => received.push(changes), onLive: () => {} }, open);
    await vi.advanceTimersByTimeAsync(0);
    expect(open).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(open).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(open).toHaveBeenCalledTimes(3);

    firstOf(connections).push(eventOf({ boot: 1, revs }));
    await vi.advanceTimersByTimeAsync(0);
    firstOf(connections).close();
    await vi.advanceTimersByTimeAsync(0);
    expect(open).toHaveBeenCalledTimes(4);
    expect(received).toHaveLength(1);
    stop();
  });

  it("서버의 빈 줄까지 끊기면 연결을 버리고 다시 연다", async () => {
    const { connections, live, open, stop } = setup();
    await vi.advanceTimersByTimeAsync(0);
    firstOf(connections).push(eventOf({ boot: 1, revs }));
    await vi.advanceTimersByTimeAsync(20_000);
    firstOf(connections).push(encoder.encode(": ping\n\n"));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(open).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(live).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(open).toHaveBeenCalledTimes(2);
    stop();
  });

  it("그만두면 연결을 끊고 다시 열지 않는다", async () => {
    const { connections, received, live, open, stop } = setup();
    await vi.advanceTimersByTimeAsync(0);
    firstOf(connections).push(eventOf({ boot: 1, revs }));
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0].aborted).toBe(true);
    expect(live).toEqual([true]);
    expect(received).toHaveLength(1);
  });
});
