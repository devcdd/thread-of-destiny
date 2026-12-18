import type { IUser } from "@/shared/api/types";

/** 슈퍼 프리미엄도 프리미엄 기능을 모두 쓴다 */
export const isPremium = (user: Pick<IUser, "premiumTier"> | undefined) => user?.premiumTier === "premium" || user?.premiumTier === "super";

export const isSuperPremium = (user: Pick<IUser, "premiumTier"> | undefined) => user?.premiumTier === "super";
