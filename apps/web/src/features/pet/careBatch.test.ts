import { describe, expect, it } from "vitest";
import { addToBatch, RAPID_MAX, type ICareBatch } from "./careBatch";

describe("addToBatch", () => {
  it("같은 돌보기를 이어서 누르면 횟수와 올린 게이지를 한 묶음으로 센다", () => {
    const first = addToBatch(undefined, "hug", 20);
    expect(first).toEqual({ flushed: undefined, batch: { action: "hug", count: 1, raised: 20 }, isFull: false });
    expect(addToBatch(first.batch, "hug", 5)).toEqual({ flushed: undefined, batch: { action: "hug", count: 2, raised: 25 }, isFull: false });
  });

  it("다른 돌보기로 넘어가면 앞서 모은 것을 먼저 보내고 새로 센다", () => {
    const hugs: ICareBatch = { action: "hug", count: 4, raised: 80 };
    expect(addToBatch(hugs, "pat", 1)).toEqual({ flushed: hugs, batch: { action: "pat", count: 1, raised: 1 }, isFull: false });
  });

  it("서버가 한 번에 받는 수에 닿으면 바로 보내게 한다", () => {
    expect(addToBatch({ action: "love", count: RAPID_MAX - 2, raised: 28 }, "love", 1).isFull).toBe(false);
    const full = addToBatch({ action: "love", count: RAPID_MAX - 1, raised: 29 }, "love", 1);
    expect(full.batch.count).toBe(RAPID_MAX);
    expect(full.isFull).toBe(true);
  });

  it("넘긴 묶음을 고치지 않는다", () => {
    const hugs: ICareBatch = { action: "hug", count: 1, raised: 20 };
    addToBatch(hugs, "hug", 20);
    expect(hugs).toEqual({ action: "hug", count: 1, raised: 20 });
  });
});
