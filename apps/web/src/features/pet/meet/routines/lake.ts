import { fishing } from "./fishing";
import { skip } from "./throws";
import type { TRoutines } from "./types";

export const lake: TRoutines = {
  skip,
  fish: fishing,
};
