import type { IRoutine } from "@/features/pet/routine";

/** 한 장소에서 놀 것의 id마다 적은 안무. 없는 놀 것은 meetStage.ts의 TOY_ACTS로 돈다 */
export type TRoutines = Readonly<Record<string, IRoutine>>;
