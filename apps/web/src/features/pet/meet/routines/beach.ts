import { castle } from "./builds";
import { fire } from "./lights";
import { shell } from "./picks";
import type { TRoutines } from "./types";

export const beach: TRoutines = {
  castle,
  fire,
  shellA: shell("shellA"),
  shellB: shell("shellB"),
  shellC: shell("shellC"),
};
