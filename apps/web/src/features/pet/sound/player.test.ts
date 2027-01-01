import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TAudioSession } from "@/shared/lib/audioSession";
import { createSoundPlayer } from "./player";
import type { TSound } from "./recipes";

/** 튼 소리를 세는 가짜 오디오. 실제 AudioContext처럼 처음에는 suspended고 resume이 끝나야 running이 된다 */
const setup = ({ resumeDelay = 0, session = "auto" as TAudioSession | undefined } = {}) => {
  const world = { isHidden: false, now: 0, session, opened: 0, started: [] as { rate: number; loudness: number; at: number }[], stopped: 0, contexts: [] as { state: string }[] };
  let onVisibility: (() => void) | undefined;
  const createContext = () => {
    world.opened += 1;
    const context = {
      state: "suspended",
      sampleRate: 8_000,
      currentTime: 0,
      destination: {},
      resume: async () => {
        if (resumeDelay > 0) await new Promise(done => setTimeout(done, resumeDelay));
        context.state = "running";
      },
      suspend: async () => void (context.state = "suspended"),
      close: async () => void (context.state = "closed"),
      createBuffer: () => ({ copyToChannel: () => undefined }),
      createGain: () => ({ gain: { value: 1, setTargetAtTime: () => undefined }, connect: () => undefined }),
      createBufferSource: () => {
        const source = {
          playbackRate: { value: 1 },
          gainNode: undefined as { gain: { value: number } } | undefined,
          connect: (node: { gain: { value: number }; connect: () => void }) => {
            source.gainNode = node;
            return node;
          },
          start: (at = 0) => world.started.push({ rate: source.playbackRate.value, loudness: source.gainNode!.gain.value, at }),
          stop: () => (world.stopped += 1),
        };
        return source;
      },
    };
    world.contexts.push(context);
    return context as unknown as AudioContext;
  };
  const player = createSoundPlayer({
    createContext,
    isHidden: () => world.isHidden,
    onVisibility: listener => {
      onVisibility = listener;
      return () => (onVisibility = undefined);
    },
    now: () => world.now,
    session: { get: () => world.session, set: type => (world.session = type) },
  });
  /** 앞 소리와 겹치지 않을 만큼 지난 뒤에 튼다 */
  const play = async (sound: TSound, step?: number) => {
    world.now += 100;
    player.play(sound, step);
    await vi.advanceTimersByTimeAsync(0);
  };
  const hide = (isHidden: boolean) => {
    world.isHidden = isHidden;
    onVisibility?.();
  };
  return { world, player, play, hide };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createSoundPlayer", () => {
  it("허락하기 전에는 소리를 내지도, 오디오를 열지도 않는다", async () => {
    const { world, play } = setup();
    await play("tap");
    expect(world).toMatchObject({ opened: 0, started: [], session: "auto" });
  });

  it("허락하면 처음 틀 때 오디오를 열고, 듣던 음악과 섞이고 무음 스위치를 따르는 세션으로 바꾼다", async () => {
    const { world, player, play } = setup();
    player.setAllowed(true);
    expect(world.opened).toBe(0);
    await play("tap");
    await play("eat");
    expect(world).toMatchObject({ opened: 1, session: "ambient" });
    expect(world.started).toHaveLength(2);
  });

  it("누르지 않아도 잠시 뒤 오디오를 재운 채로 열어 두고, 그전에 허락을 거두면 열지 않는다", async () => {
    const { world, player } = setup();
    player.setAllowed(true);
    player.setAllowed(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(world.opened).toBe(0);
    player.setAllowed(true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(world.opened).toBe(1);
    expect(world.contexts[0]!.state).toBe("suspended");
    expect(world.started).toHaveLength(0);
  });

  it("허락을 거두면 오디오를 닫고 세션을 되돌리고 더는 내지 않는다", async () => {
    const { world, player, play } = setup({ session: "playback" });
    player.setAllowed(true);
    await play("tap");
    player.setAllowed(false);
    await play("levelUp");
    expect(world.contexts[0]!.state).toBe("closed");
    expect(world.session).toBe("playback");
    expect(world.started).toHaveLength(1);
  });

  it("그사이 녹음이 세션을 바꿔 갔으면 건드리지 않는다", async () => {
    const { world, player, play } = setup();
    player.setAllowed(true);
    await play("tap");
    world.session = "play-and-record";
    player.setAllowed(false);
    expect(world.session).toBe("play-and-record");
  });

  it("화면이 가려지면 나던 소리를 끊고, 가려진 동안에는 내지 않고, 돌아오면 다시 낸다", async () => {
    const { world, player, play, hide } = setup();
    player.setAllowed(true);
    await play("levelUp");
    hide(true);
    expect(world.stopped).toBe(1);
    expect(world.contexts[0]!.state).toBe("suspended");
    await play("tap");
    player.wake();
    expect(world.started).toHaveLength(1);
    expect(world.contexts[0]!.state).toBe("suspended");
    hide(false);
    await play("tap");
    expect(world.started).toHaveLength(2);
  });

  it("오디오가 늦게 켜지면 손과 어긋난 소리를 내지 않는다", async () => {
    const { world, player } = setup({ resumeDelay: 500 });
    player.setAllowed(true);
    player.play("tap");
    world.now = 500;
    await vi.advanceTimersByTimeAsync(500);
    expect(world.started).toHaveLength(0);
  });

  it("오디오가 켜지기를 기다리는 사이에 허락을 거두면 내지 않는다", async () => {
    const { world, player } = setup({ resumeDelay: 100 });
    player.setAllowed(true);
    player.play("tap");
    player.setAllowed(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(world.started).toHaveLength(0);
  });

  it("연타하면 높아지면서 작아지고, 촘촘하면 거르고, 셋까지만 겹친다", async () => {
    const { world, player, play } = setup();
    player.setAllowed(true);
    for (let step = 0; step < 5; step++) await play("cuddle", step);
    player.play("cuddle", 5);
    expect(world.started).toHaveLength(5);
    const rates = world.started.map(({ rate }) => rate);
    const loudness = world.started.map(({ loudness }) => loudness);
    expect(rates).toEqual([...rates].sort((a, b) => a - b));
    expect(loudness).toEqual([...loudness].sort((a, b) => b - a));
    expect(world.stopped).toBe(2);
  });

  it("간격을 길게 주면 그 안에 다시 튼 같은 소리만 거른다", async () => {
    const { world, player, play } = setup();
    player.setAllowed(true);
    await play("splash");
    world.now += 100;
    player.play("splash", 0, { gapMs: 250 });
    player.play("pop", 0, { gapMs: 250 });
    expect(world.started).toHaveLength(2);
    world.now += 150;
    player.play("splash", 0, { gapMs: 250 });
    expect(world.started).toHaveLength(3);
  });

  it("작게 내거나 조금 뒤에 낼 수 있고, 기다리는 사이에 화면이 가려지면 끊는다", async () => {
    const { world, player, play, hide } = setup();
    player.setAllowed(true);
    await play("tap");
    player.play("win", 0, { loudness: 0.5, delay: 0.6 });
    expect(world.started.at(-1)).toMatchObject({ loudness: 0.5, at: 0.6 });
    hide(true);
    expect(world.stopped).toBe(2);
  });

  it("한참 조용하면 오디오를 재우고 손이 닿으면 깨운다", async () => {
    const { world, player, play } = setup();
    player.setAllowed(true);
    await play("tap");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(world.contexts[0]!.state).toBe("suspended");
    player.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(world.contexts[0]!.state).toBe("running");
  });
});
