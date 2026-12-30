import type { TOutdoorId } from "./venueIds";
import type { ILayout } from "./venueLayout";
import { BLOSSOM, FARM, LAKE, PARK } from "./venueLayoutsField";
import { CAMP, FOREST, LOOKOUT, SNOW, SPA } from "./venueLayoutsHill";
import { FALLS, HARBOR, RIVER } from "./venueLayoutsShore";
import { BEACH, FAIR, MARKET, VILLAGE } from "./venueLayoutsTown";

/** 바깥 장소마다의 그림 배치. 바닥(venuePlans)과 같은 좌표를 쓴다 */
export const LAYOUTS: Record<TOutdoorId, ILayout> = {
  village: VILLAGE,
  park: PARK,
  beach: BEACH,
  market: MARKET,
  fair: FAIR,
  blossom: BLOSSOM,
  farm: FARM,
  forest: FOREST,
  camp: CAMP,
  lake: LAKE,
  lookout: LOOKOUT,
  snow: SNOW,
  spa: SPA,
  harbor: HARBOR,
  river: RIVER,
  falls: FALLS,
};
