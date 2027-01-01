import type { TVenueId } from "@/features/pet/meet/venues";
import { beach } from "./beach";
import { blossom } from "./blossom";
import { camp } from "./camp";
import { fair } from "./fair";
import { falls } from "./falls";
import { farm } from "./farm";
import { forest } from "./forest";
import { harbor } from "./harbor";
import { lake } from "./lake";
import { lookout } from "./lookout";
import { market } from "./market";
import { park } from "./park";
import { river } from "./river";
import { snow } from "./snow";
import { spa } from "./spa";
import type { TRoutines } from "./types";
import { village } from "./village";

/** 장소마다 놀 것을 쓰는 안무. 놀 것 하나를 더할 때는 그 장소의 파일만 고친다 */
export const ROUTINES: Partial<Record<TVenueId, TRoutines>> = { beach, blossom, camp, fair, falls, farm, forest, harbor, lake, lookout, market, park, river, snow, spa, village };

export const routineOf = (venue: TVenueId, toyId: string) => ROUTINES[venue]?.[toyId];
export { standBy } from "./stand";
