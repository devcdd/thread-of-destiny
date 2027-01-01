import { fishcake } from "./eats";
import { fishing } from "./fishing";
import { gull } from "./petting";
import { light } from "./lights";
import type { TRoutines } from "./types";

export const harbor: TRoutines = {
  light,
  fish: fishing,
  gull,
  stall: fishcake,
};
