import { koreanToday } from "@/shared/lib/dates";
import { storage } from "@/shared/lib/storage";

/** 방에서 할 수 있는 손짓을 캐릭터가 하루에 하나씩 알려 주는 말. 방에는 손짓을 알려 주는 표시가 없다 */
export const PET_HINTS = [
  "볼을 쭉 잡아당겨 볼래?",
  "내 머리 좀 문질러 줄래?",
  "나 번쩍 들어 올려 볼래?",
  "바닥을 누르면 그리로 갈게!",
  "나를 휙 던져 봐, 재밌어!",
  "내 방 물건도 눌러 봐!",
  "구경하기를 누르면 방이 다 보여!",
  "빈 벽을 옆으로 밀어 볼래?",
];

// 마지막으로 알려 준 날과 몇 번째였는지. "2026-12-23 0" 꼴이다.
const HINT_KEY = "tod.petHint";

/** last까지 알려 줬을 때 today에 알려 줄 차례. 같은 날에는 같은 것을 다시 준다. PET_HINTS의 길이와 같거나 크면 모두 알려 준 것이다 */
export const nextHintOf = (last: string | null, today: string) => {
  const [day, index] = last?.split(" ") ?? [];
  if (!day || !Number.isInteger(Number(index))) return 0;
  return day === today ? Number(index) : Number(index) + 1;
};

/** 오늘 알려 줄 손짓을 알려 준 것으로 적고 돌려준다. 모두 알려 줬으면 없다 */
export const takePetHint = (): string | undefined => {
  const today = koreanToday();
  const index = nextHintOf(storage.get(HINT_KEY), today);
  if (index < PET_HINTS.length) storage.set(HINT_KEY, `${today} ${index}`);
  return PET_HINTS[index];
};
