import type { TVenueId } from "./venueIds";

/** 갈 곳을 고르는 지도에서 장소가 놓인 자리와 장소를 잇는 길. 길은 장소의 길목(venuePlans의 portals)과 같게 잇는다 */

export const MAP = { width: 360, height: 940 };

/** 지도에 세우는 집의 칸. foot은 칸 위에서 밑동까지의 높이고 scale은 만나기의 집을 줄인 배율이다 */
export const MAP_HOUSE = { width: 92, height: 84, foot: 76, scale: 0.18 };

/** 밤 지도에 곱하는 색. 집도 같은 색으로 어둡게 한다 */
export const MAP_NIGHT = [0.45, 0.52, 0.86] as const;

/** 상징물이 선 자리의 바닥 가운데 */
export const MAP_SPOTS: Record<TVenueId, readonly [x: number, y: number]> = {
  spa: [68, 138],
  snow: [184, 128],
  lookout: [298, 146],
  falls: [62, 256],
  camp: [178, 264],
  forest: [296, 264],
  lake: [66, 374],
  blossom: [180, 388],
  park: [294, 380],
  farm: [70, 494],
  ourRoom: [180, 506],
  myHome: [296, 506],
  river: [72, 612],
  village: [182, 626],
  partnerHome: [298, 624],
  harbor: [68, 736],
  market: [182, 742],
  beach: [300, 748],
  fair: [238, 866],
};

/** 길 하나. via는 길이 휘는 쪽이고, 비우면 곧게 잇는다 */
export const MAP_ROADS: readonly { ends: readonly [TVenueId, TVenueId]; via?: readonly [number, number] }[] = [
  { ends: ["spa", "snow"], via: [126, 154] },
  { ends: ["snow", "lookout"], via: [240, 158] },
  { ends: ["lookout", "forest"], via: [332, 204] },
  { ends: ["forest", "camp"], via: [236, 288] },
  { ends: ["camp", "lake"], via: [136, 330] },
  { ends: ["lake", "falls"], via: [112, 312] },
  { ends: ["forest", "park"], via: [322, 324] },
  { ends: ["park", "blossom"], via: [238, 412] },
  { ends: ["blossom", "farm"], via: [116, 418] },
  { ends: ["farm", "river"], via: [98, 556] },
  { ends: ["river", "harbor"], via: [100, 676] },
  { ends: ["harbor", "market"], via: [126, 764] },
  { ends: ["market", "fair"], via: [186, 820] },
  { ends: ["fair", "beach"], via: [290, 826] },
  { ends: ["beach", "village"], via: [238, 700] },
  { ends: ["village", "market"], via: [168, 684] },
  { ends: ["village", "park"], via: [236, 500] },
  { ends: ["village", "ourRoom"], via: [172, 566] },
  { ends: ["village", "myHome"], via: [270, 584] },
  { ends: ["village", "partnerHome"], via: [240, 646] },
];
