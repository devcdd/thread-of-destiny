import { castle } from "./builds";
import { shell } from "./picks";
import type { TRoutines } from "./types";

export const beach: TRoutines = {
  castle,
  shellA: shell("shellA"),
  shellB: shell("shellB"),
  shellC: shell("shellC"),
};
