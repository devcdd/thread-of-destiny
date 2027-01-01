import { ownKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";

const createSeen = (name: string) => ({
  read: (userId: string) => Number(storage.get(ownKeyOf(name, userId))) || 0,
  write: (userId: string, value: number) => storage.set(ownKeyOf(name, userId), String(value)),
});

/** 이 기기에서 대화를 열어 마지막으로 본 말의 차례 */
export const talkSeen = createSeen("tod.meetTalkSeen");

/** 거둔 것을 어디까지 봤는지(round). 내가 없을 때 상대가 거둔 것을 들어와서 한 번 알려 주려고 둔다 */
export const gardenSeen = createSeen("tod.meetGardenSeen");
