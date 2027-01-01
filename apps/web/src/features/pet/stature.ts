import type { TPetGender } from "./api";

/** 캐릭터의 키(cm)와, 그 키로 무대에 세우는 배율. 온몸이 무대에 서는 자리에만 쓰고, 얼굴이나 상반신을 잘라 쓰는 칸(crops.ts)에는 쓰지 않는다 */

/** 이 키의 캐릭터가 그림판 크기 그대로 선다 */
export const BASE_HEIGHT = 173;
/** 키를 고르지 않은 캐릭터의 키. 한국 성인의 평균 키다 */
export const DEFAULT_HEIGHTS: Record<TPetGender, number> = { male: BASE_HEIGHT, female: 161 };
/** 고를 수 있는 키. 둘의 차이가 이보다 벌어지면 둘이 하는 동작에서 손과 얼굴이 닿지 않는다 */
export const HEIGHT_RANGE = { min: 140, max: 200 } as const;

/** 저장된 값을 고를 수 있는 키로 거른다. 숫자가 아니면 고르지 않은 것으로 본다 */
export const sanitizeHeight = (raw: unknown) =>
  typeof raw === "number" && Number.isFinite(raw) ? Math.round(Math.min(HEIGHT_RANGE.max, Math.max(HEIGHT_RANGE.min, raw))) : undefined;

/** 키를 받지 못하면 그림판 크기 그대로 세운다 */
export const statureOf = (height: number | undefined) => (sanitizeHeight(height) ?? BASE_HEIGHT) / BASE_HEIGHT;
