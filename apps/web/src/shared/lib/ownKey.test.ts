import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ownKeyOf } from "./ownKey";

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
});
afterEach(() => vi.unstubAllGlobals());

it("사람을 가리지 않던 값은 처음 읽은 한 사람에게만 옮긴다", () => {
  saved.set("tod.seen", "a");
  expect(saved.get(ownKeyOf("tod.seen", "u1"))).toBe("a");
  expect(saved.get(ownKeyOf("tod.seen", "u2"))).toBeUndefined();
  expect([...saved]).toEqual([["tod.seen.u1", "a"]]);
});

it("이미 제 값이 있으면 덮지 않는다", () => {
  saved.set("tod.seen", "old").set("tod.seen.u1", "mine");
  expect(saved.get(ownKeyOf("tod.seen", "u1"))).toBe("mine");
});
