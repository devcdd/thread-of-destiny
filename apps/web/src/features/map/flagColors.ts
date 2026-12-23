import { FLAG_YELLOW } from "@/shared/lib/colors";
import type { IFlagColors, TFlagColorRule } from "./api";
import { isPlaceDone, isPlaceRevisited, type IMapPlace } from "./mapPlaces";

// PALETTE의 초록이다.
const VISITED_GREEN = "#6f9a74";

/** 규칙마다 고르지 않았을 때 칠할 색. 꽂은 사람으로 나누는 규칙은 그 사람 색을 따라간다 */
export const defaultFlagColors = (people: { mine: string; partner: string }): IFlagColors => ({ ...people, visited: VISITED_GREEN, revisited: FLAG_YELLOW });

/** 규칙마다 실제로 칠할 색. saved에서 비어 있는 규칙은 기본 색으로 채운다. 예전 서버는 saved를 보내지 않는다 */
export const flagColorsOf = (saved: IFlagColors | undefined, people: { mine: string; partner: string }): IFlagColors => {
  const defaults = defaultFlagColors(people);
  return {
    mine: saved?.mine || defaults.mine,
    partner: saved?.partner || defaults.partner,
    visited: saved?.visited || defaults.visited,
    revisited: saved?.revisited || defaults.revisited,
  };
};

/**
 * 색을 따로 고르지 않은 자리에 쓸 규칙. 여러 번 간 곳, 갔던 곳, 꽂은 사람 순으로 먼저 맞는 것을 고른다.
 * 깃발이 없는 자리는 첫 음식이나 놀도감 작품을 추가한 사람, 그것도 없으면 첫 일정의 주인을 꽂은 사람으로 본다
 */
export const flagColorRuleOf = (place: IMapPlace, myId: string, today: string): TFlagColorRule => {
  if (isPlaceRevisited(place, today)) return "revisited";
  if (isPlaceDone(place)) return "visited";
  const isMine = place.flag ? place.flag.mine : (place.foods[0] ?? place.plays[0] ?? place.schedules[0])?.authorId === myId;
  return isMine ? "mine" : "partner";
};
