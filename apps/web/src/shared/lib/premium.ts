import type { IUser, TPremiumLevel } from "@/shared/api/types";

const RANKS: Record<TPremiumLevel, number> = { general: 0, premium: 1, super: 2 };

/** 사용자의 등급으로 min 등급의 기능을 쓸 수 있는지 본다. 윗 등급은 아랫 등급의 기능을 모두 쓴다 */
export const hasPremiumLevel = (user: Pick<IUser, "premiumLevel"> | undefined, min: TPremiumLevel) => RANKS[user?.premiumLevel ?? "general"] >= RANKS[min];
