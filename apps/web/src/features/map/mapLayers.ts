import type { TMapLayers } from "./components/MapFlags";

interface ISavedLayers {
  /** 켜 둔 레이어를 쉼표로 이은 값. 일정과 놀도감은 schedule과 play에 따로 있다 */
  layers: string | null;
  schedule: string | null;
  play: string | null;
  /** 이 기기에서 칩을 눌러 고른 값인지 */
  isPicked: boolean;
}

/**
 * 지도를 열 때 켤 레이어. 고른 적이 없으면 모두 켠다.
 * 예전에는 깃발과 먹도감을 꺼 두고 시작했고, 지도를 열기만 해도 그 기본값인 "travel"을 저장했다. 그래서 그 값만 남은 기기는 고른 적이 없는 것으로 보고, 다른 값은 고른 것이라 그대로 따른다
 */
export const mapLayersOf = ({ layers, schedule, play, isPicked }: ISavedLayers): TMapLayers => {
  const showsSchedule = schedule !== "off";
  const showsPlay = play !== "off";
  if (layers === null || (!isPicked && layers === "travel" && showsSchedule && showsPlay)) return { travel: true, flag: true, food: true, play: showsPlay, schedule: showsSchedule };
  const on = layers.split(",");
  const next = { travel: on.includes("travel"), flag: on.includes("flag"), food: on.includes("food"), play: showsPlay, schedule: showsSchedule };
  return Object.values(next).some(Boolean) ? next : { ...next, travel: true };
};
