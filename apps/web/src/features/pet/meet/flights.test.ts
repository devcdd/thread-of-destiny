import { expect, it, vi } from "vitest";
import { heldArt } from "@/features/pet/heldProp";
import type { IToss } from "@/features/pet/routine";
import { createFlights, flightAt } from "./flights";

const TOSS: IToss = { art: heldArt("test-stone", `<path d="M0 0 L1 0 L1 1 Z" fill="#888888"/>`), from: { x: 100, y: 520 }, ground: 600, to: { x: 300, ground: 560 }, arc: 60, seconds: 0.5, angle: 0, spin: 4, scale: 0.6, isEffect: true, tail: 0.1 };

it("던진 것은 손에서 떠나 도착할 바닥에 내려앉는다", () => {
  const [start, middle, end] = [0, 0.5, 1].map(share => flightAt(TOSS, share));
  expect({ x: start!.x, y: start!.ground - start!.lift }).toEqual(TOSS.from);
  expect(end).toMatchObject({ x: 300, ground: 560, lift: 0 });
  expect(middle!.lift).toBe(100);
});

it("떨어진 때에 한 번만 알리고, 장소를 떠날 때는 떠 있던 것을 소리 없이 내려놓는다", () => {
  const flights = createFlights();
  const [first, second] = [vi.fn(), vi.fn()];
  flights.add(TOSS, first);
  flights.update(0.3);
  flights.add(TOSS, second);
  expect(first).not.toHaveBeenCalled();
  flights.update(0.25);
  expect(first.mock.calls).toEqual([[false]]);
  expect(second).not.toHaveBeenCalled();
  flights.settle();
  expect(second.mock.calls).toEqual([[true]]);
  expect(flights.isBusy).toBe(false);
  flights.update(1);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});
