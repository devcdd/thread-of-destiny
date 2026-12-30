import { describe, expect, it } from "vitest";
import { addToBatch, RAPID_MAX, type ICareBatch } from "./careBatch";

describe("addToBatch", () => {
  it("같은 돌보기를 이어서 누르면 한 묶음으로 센다", () => {
    const first = addToBatch(undefined, "hug");
    expect(first).toEqual({ flushed: undefined, batch: { action: "hug", count: 1 }, isFull: false });
    expect(addToBatch(first.batch, "hug")).toEqual({ flushed: undefined, batch: { action: "hug", count: 2 }, isFull: false });
  });

  it("다른 돌보기로 넘어가면 앞서 모은 것을 먼저 보내고 새로 센다", () => {
    const hugs: ICareBatch = { action: "hug", count: 4 };
    expect(addToBatch(hugs, "pat")).toEqual({ flushed: hugs, batch: { action: "pat", count: 1 }, isFull: false });
  });

  it("서버가 한 번에 받는 수에 닿으면 바로 보내게 한다", () => {
    expect(addToBatch({ action: "love", count: RAPID_MAX - 2 }, "love").isFull).toBe(false);
    const full = addToBatch({ action: "love", count: RAPID_MAX - 1 }, "love");
    expect(full.batch.count).toBe(RAPID_MAX);
    expect(full.isFull).toBe(true);
  });

  it("넘긴 묶음을 고치지 않는다", () => {
    const hugs: ICareBatch = { action: "hug", count: 1 };
    addToBatch(hugs, "hug");
    expect(hugs).toEqual({ action: "hug", count: 1 });
  });
});
