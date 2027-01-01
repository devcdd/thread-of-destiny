import { describe, expect, it, vi } from "vitest";
import type { IMeetState, TMeetEvent } from "./meetStage";
import { createMeetSync, MEET_LINE_MAX, readMeetBeat, readMeetEvent, type IMeetBeat } from "./meetSync";

describe("readMeetEvent", () => {
  it("아는 모양만 읽는다", () => {
    expect(readMeetEvent({ k: "act", a: "wave" })).toEqual({ k: "act", a: "wave" });
    expect(readMeetEvent({ k: "act", a: "cheer", n: 2 })).toEqual({ k: "act", a: "cheer", n: 2 });
    expect(readMeetEvent({ k: "act", a: "cheer", n: "2" })).toEqual({ k: "act", a: "cheer" });
    expect(readMeetEvent({ k: "act", a: "fly" })).toBeUndefined();
    expect(readMeetEvent({ k: "duo", a: "kiss", extra: 1 })).toEqual({ k: "duo", a: "kiss" });
    expect(readMeetEvent({ k: "duo", a: "five", n: 2 })).toEqual({ k: "duo", a: "five", n: 2 });
    expect(readMeetEvent({ k: "duo", a: "five", n: 1.5 })).toEqual({ k: "duo", a: "five" });
    expect(readMeetEvent({ k: "duo", a: "five", n: -1 })).toEqual({ k: "duo", a: "five" });
    expect(readMeetEvent({ k: "toy", id: "castle", v: 2 })).toEqual({ k: "toy", id: "castle", v: 2 });
    expect(readMeetEvent({ k: "toy", id: "castle" })).toBeUndefined();
    expect(readMeetEvent({ k: "done", id: "fishing" })).toEqual({ k: "done", id: "fishing" });
    expect(readMeetEvent({ k: "done" })).toBeUndefined();
    expect(readMeetEvent({ k: "poke", id: "<b>" })).toBeUndefined();
    expect(readMeetEvent({ k: "find", id: "pearlShell" })).toEqual({ k: "find", id: "pearlShell" });
    expect(readMeetEvent({ k: "find", id: "dragon" })).toBeUndefined();
    expect(readMeetEvent({ k: "link", on: 1 })).toEqual({ k: "link", on: 1 });
    expect(readMeetEvent({ k: "link", on: true })).toBeUndefined();
    expect(readMeetEvent({ k: "lead", on: 1 })).toEqual({ k: "lead", on: 1 });
    expect(readMeetEvent({ k: "lead", on: 2 })).toBeUndefined();
    expect(readMeetEvent({ k: "sync", s: { castle: 3, fire: "x", "bad id": 1 } })).toEqual({ k: "sync", s: { castle: 3 } });
    expect(readMeetEvent({ k: "warp" })).toBeUndefined();
    expect(readMeetEvent("say")).toBeUndefined();
    expect(readMeetEvent(null)).toBeUndefined();
  });

  it("말은 다듬고 길면 자른다", () => {
    expect(readMeetEvent({ k: "say", t: "  안녕  " })).toEqual({ k: "say", t: "안녕" });
    expect(readMeetEvent({ k: "say", t: "   " })).toBeUndefined();
    const long = readMeetEvent({ k: "say", t: "가".repeat(MEET_LINE_MAX + 20) });
    expect(long).toEqual({ k: "say", t: "가".repeat(MEET_LINE_MAX) });
  });
});

describe("readMeetBeat", () => {
  it("자리와 한 일을 읽고 모르는 일은 버린다", () => {
    expect(readMeetBeat({ v: "park", x: 10, g: 700, s: "bench", slot: 1, e: [{ k: "act", a: "hop" }, { k: "nope" }] })).toEqual({
      state: { v: "park", x: 10, g: 700, s: "bench", slot: 1 },
      events: [{ k: "act", a: "hop" }],
    });
  });

  it("앉지 않았으면 칸을 붙이지 않는다", () => {
    expect(readMeetBeat({ v: "beach", x: 1, g: 2, slot: 1 })).toEqual({ state: { v: "beach", x: 1, g: 2 }, events: [] });
  });

  it("모르는 장소나 숫자가 아닌 자리는 버린다", () => {
    expect(readMeetBeat({ v: "moon", x: 1, g: 2 })).toBeUndefined();
    expect(readMeetBeat({ v: "park", x: "1", g: 2 })).toBeUndefined();
    expect(readMeetBeat({ v: "park", x: Number.NaN, g: 2 })).toBeUndefined();
    expect(readMeetBeat(null)).toBeUndefined();
  });
});

describe("createMeetSync", () => {
  const setup = (reply: () => Promise<{ partner: unknown }> = async () => ({ partner: null })) => {
    const clock = { at: 0 };
    const mine: IMeetState = { v: "village", x: 0, g: 700 };
    const sent: IMeetBeat[] = [];
    const seen: { state: IMeetState | null; events: TMeetEvent[] }[] = [];
    const post = vi.fn((beat: IMeetBeat) => {
      sent.push(beat);
      return reply();
    });
    const sync = createMeetSync({ post, state: () => ({ ...mine }), onPartner: (state, events) => seen.push({ state, events }), now: () => clock.at });
    /** ms 동안 60ms마다 tick을 부른다. 요청의 답이 사이사이 도착하게 한다 */
    const run = async (ms: number) => {
      for (let t = 0; t < ms; t += 60) {
        clock.at += 60;
        sync.tick();
        await Promise.resolve();
        await Promise.resolve();
      }
    };
    return { clock, mine, sent, seen, sync, run };
  };

  it("처음에는 바로 올리고, 서 있으면 드물게 올린다", async () => {
    const { sent, run } = setup();
    await run(60);
    expect(sent).toHaveLength(1);
    await run(2400);
    expect(sent).toHaveLength(1);
    await run(240);
    expect(sent).toHaveLength(2);
  });

  it("걷는 동안에는 자주 올린다", async () => {
    const { sent, mine, clock, sync } = setup();
    for (let t = 0; t < 1200; t += 60) {
      clock.at += 60;
      mine.x += 12;
      sync.tick();
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(sent.length).toBeGreaterThanOrEqual(4);
    expect(sent.length).toBeLessThanOrEqual(6);
    expect(sent.at(-1)!.x).toBeGreaterThan(sent[0]!.x);
  });

  it("한 일은 다음 박자에 실어 한 번만 보낸다", async () => {
    const { sent, sync, run } = setup();
    await run(60);
    sync.push({ k: "act", a: "wave" });
    sync.push({ k: "say", t: "안녕" });
    await run(180);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.e).toEqual([{ k: "act", a: "wave" }, { k: "say", t: "안녕" }]);
    await run(2700);
    expect(sent.at(-1)!.e).toBeUndefined();
  });

  it("flush하면 서 있어도 다음 박자를 기다리지 않는다", async () => {
    const { sent, sync, run } = setup();
    await run(60);
    sync.flush();
    await run(180);
    expect(sent).toHaveLength(2);
  });

  it("올리지 못한 일은 다시 싣고, 연달아 실패하면 간격을 벌린다", async () => {
    let isDown = true;
    const { sent, sync, run } = setup(async () => {
      if (isDown) throw new Error("offline");
      return { partner: null };
    });
    sync.push({ k: "act", a: "hop" });
    await run(60);
    expect(sent).toHaveLength(1);
    await run(600);
    expect(sent).toHaveLength(1);
    await run(360);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.e).toEqual([{ k: "act", a: "hop" }]);
    isDown = false;
    await run(2400);
    expect(sent.at(-1)!.e).toEqual([{ k: "act", a: "hop" }]);
    const delivered = sent.length;
    await run(3000);
    expect(sent.length).toBeGreaterThan(delivered);
    expect(sent.at(-1)!.e).toBeUndefined();
  });

  it("스트림이 없으면 요청의 답에 실린 상대 자리를 쓴다", async () => {
    const { seen, run } = setup(async () => ({ partner: { v: "park", x: 5, g: 600 } }));
    await run(60);
    expect(seen).toEqual([{ state: { v: "park", x: 5, g: 600 }, events: [] }]);
  });

  it("스트림으로 방금 받았으면 요청의 답은 쓰지 않는다", async () => {
    const { seen, sync, run } = setup(async () => ({ partner: { v: "park", x: 5, g: 600 } }));
    sync.receive({ v: "beach", x: 1, g: 700, e: [{ k: "act", a: "dance" }] });
    await run(60);
    expect(seen).toEqual([{ state: { v: "beach", x: 1, g: 700 }, events: [{ k: "act", a: "dance" }] }]);
    await run(8000);
    expect(seen.at(-1)).toEqual({ state: { v: "park", x: 5, g: 600 }, events: [] });
  });

  it("미니게임의 판은 스트림으로 와도, 요청의 답에 실려 와도 넘기고 상대의 자리로 보지 않는다", async () => {
    const games: unknown[] = [];
    const partners: unknown[] = [];
    const sync = createMeetSync({ post: async () => ({ partner: null, game: { rev: 2 } }), state: () => ({ v: "park", x: 0, g: 700 }), onPartner: state => partners.push(state), onGame: raw => games.push(raw), now: () => 0 });
    sync.receive({ game: { rev: 1 } });
    expect(games).toEqual([{ rev: 1 }]);
    expect(partners).toEqual([]);
    sync.tick();
    await Promise.resolve();
    await Promise.resolve();
    expect(games).toEqual([{ rev: 1 }, { rev: 2 }]);
  });

  it("12초 넘게 닿지 못했다가 이어졌을 때만 끊겼었다고 알린다", async () => {
    const clock = { at: 0 };
    let isDown = false;
    let lapses = 0;
    const sync = createMeetSync({
      post: async () => {
        if (isDown) throw new Error("offline");
        return { partner: null };
      },
      state: () => ({ v: "park", x: 0, g: 700 }),
      onPartner: () => {},
      onLapse: () => (lapses += 1),
      now: () => clock.at,
    });
    const run = async (ms: number) => {
      for (let t = 0; t < ms; t += 60) {
        clock.at += 60;
        sync.tick();
        for (let i = 0; i < 4; i += 1) await Promise.resolve();
      }
    };
    await run(6000);
    isDown = true;
    await run(6000);
    isDown = false;
    await run(6000);
    expect(lapses).toBe(0);
    isDown = true;
    await run(14_000);
    isDown = false;
    await run(15_000);
    expect(lapses).toBe(1);
  });

  it("상대가 나갔다는 소식을 넘긴다", async () => {
    const { seen, sync } = setup();
    sync.receive(null);
    expect(seen).toEqual([{ state: null, events: [] }]);
  });

  it("멈춘 뒤에는 올리지도 넘기지도 않는다", async () => {
    const { sent, seen, sync, run } = setup();
    sync.stop();
    sync.receive({ v: "park", x: 1, g: 2 });
    await run(3000);
    expect(sent).toHaveLength(0);
    expect(seen).toHaveLength(0);
  });
});
