import type { IPetAffection } from "@/features/pet/api";

/** 애정 레벨이 올라서 지금 받을 수 있는 실타래. 없으면 0 */
export const claimableRewardOf = (affection: Pick<IPetAffection, "level" | "rewards"> | undefined) =>
  (affection?.rewards ?? []).reduce((total, { level, points, claimed }) => (claimed || level > (affection?.level ?? 0) ? total : total + points), 0);
