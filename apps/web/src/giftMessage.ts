import type { IGift } from "./api";

/** 서버 giftMessage와 같은 문장. 받은 선물이 여럿이면 이름을 모으고, 같은 선물은 개수를 붙인다 */
export const giftMessage = (name: string, gifts: Pick<IGift, "name">[]) => {
  const counts = new Map<string, number>();
  for (const gift of gifts) counts.set(gift.name, (counts.get(gift.name) ?? 0) + 1);
  const names = [...counts].map(([giftName, count]) => (count > 1 ? `${giftName} ${count}개` : giftName));
  return `${name}님이 ${names.join(", ")} 선물을 보냈어요`;
};
