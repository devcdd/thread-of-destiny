import { describe, expect, it } from "vitest";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { ScheduleDoodleIcon } from "@/features/calendar/components/ScheduleDoodleIcon";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { placeIconsOf } from "./components/mapMarkers";

describe("placeIconsOf", () => {
  const none = { hasFood: false, hasPlay: false, hasSchedule: false, hasBucket: false };

  it("한 종류만 붙은 자리는 그 그림을 가운데에 둔다", () => {
    expect(placeIconsOf({ ...none, hasFood: true })).toEqual({ center: { Icon: FoodBookIcon }, badges: [] });
    expect(placeIconsOf({ ...none, hasPlay: true })).toEqual({ center: { Icon: PlayBookIcon }, badges: [] });
    expect(placeIconsOf({ ...none, hasBucket: true })).toEqual({ center: { Icon: BucketIcon }, badges: [] });
    expect(placeIconsOf({ ...none, hasSchedule: true, isScheduleOver: true })).toEqual({ center: { Icon: ScheduleDoodleIcon, isDim: true }, badges: [] });
  });

  it("붙은 것이 없거나 여러 종류면 깃발로 그리고 붙은 것은 배지로 단다", () => {
    expect(placeIconsOf(none)).toEqual({ badges: [] });
    const { center, badges } = placeIconsOf({ hasFood: true, hasPlay: false, hasSchedule: true, hasBucket: true });
    expect(center).toBeUndefined();
    expect(badges.map(({ Icon }) => Icon)).toEqual([FoodBookIcon, ScheduleDoodleIcon, BucketIcon]);
  });

  it("showsFlag면 한 종류만 붙은 자리도 깃발로 그린다", () => {
    expect(placeIconsOf({ ...none, hasFood: true, showsFlag: true })).toEqual({ badges: [{ Icon: FoodBookIcon }] });
  });
});
