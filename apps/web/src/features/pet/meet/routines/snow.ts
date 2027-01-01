import { snowman } from "./builds";
import { penguin } from "./petting";
import { angel } from "./angel";
import { rollBall } from "./ball";
import type { TRoutines } from "./types";

export const snow: TRoutines = {
  ball: rollBall,
  angel,
  snowman,
  penguin,
};
