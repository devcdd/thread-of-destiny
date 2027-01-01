import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leaveMeet, postMeet } from "@/features/pet/api";
import { openMeetLink } from "./meetLink";

vi.mock("@/features/pet/api", () => ({ postMeet: vi.fn(async () => ({ partner: null })), leaveMeet: vi.fn(async () => undefined) }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("들어올 때마다 새 값을 정하고, 올릴 때마다 번호를 늘리고, 나갈 때 그 값을 알린다", async () => {
  const stage = { state: () => ({ v: "park", x: 1, g: 700 }) as const, remote: () => {}, letGo: () => {} };
  const visit = async () => {
    vi.mocked(postMeet).mockClear();
    const link = openMeetLink(stage, () => {});
    await vi.advanceTimersByTimeAsync(6000);
    link.close();
    const beats = vi.mocked(postMeet).mock.calls.map(([beat]) => beat as { c: string; n: number });
    expect(beats.map(({ n }) => n)).toEqual([1, 2, 3]);
    expect(new Set(beats.map(({ c }) => c)).size).toBe(1);
    expect(vi.mocked(leaveMeet)).toHaveBeenLastCalledWith(beats[0]!.c);
    return beats[0]!.c;
  };
  expect(await visit()).not.toBe(await visit());
});
