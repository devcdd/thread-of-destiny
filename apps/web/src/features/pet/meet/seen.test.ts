import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gardenSeen, talkSeen } from "./seen";

describe("만나기에서 어디까지 봤는지", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("같은 기기를 쓰는 다른 사람과 섞이지 않는다", () => {
    talkSeen.write("u1", 40);
    gardenSeen.write("u1", 3);
    expect([talkSeen.read("u2"), gardenSeen.read("u2")]).toEqual([0, 0]);
    talkSeen.write("u2", 12);
    gardenSeen.write("u2", 8);
    expect([talkSeen.read("u1"), gardenSeen.read("u1")]).toEqual([40, 3]);
  });

  it("사람을 가리지 않던 때에 남긴 값은 처음 읽은 한 사람만 이어받는다", () => {
    saved.set("tod.meetTalkSeen", "40");
    saved.set("tod.meetGardenSeen", "3");
    expect([talkSeen.read("u1"), gardenSeen.read("u1")]).toEqual([40, 3]);
    expect([talkSeen.read("u2"), gardenSeen.read("u2")]).toEqual([0, 0]);
    expect([talkSeen.read("u1"), gardenSeen.read("u1")]).toEqual([40, 3]);
  });
});
