import { storage } from "@/shared/lib/storage";

/** 기기에 두는 수. 같은 기기를 쓰는 다른 사람의 것과 섞이지 않게 사람마다 나눈다 */
const createSeen = (name: string) => {
  const keyOf = (userId: string) => `${name}.${userId}`;
  const write = (userId: string, value: number) => storage.set(keyOf(userId), String(value));
  return {
    read: (userId: string) => {
      const shared = storage.get(name);
      // 사람을 가리지 않던 때에 남긴 값은 누구 것인지 몰라서 처음 읽는 한 사람만 이어받는다. 버리면 이미 본 말이 모두 안 읽은 말로 돌아온다.
      if (shared !== null) {
        storage.remove(name);
        if (storage.get(keyOf(userId)) === null) write(userId, Number(shared) || 0);
      }
      return Number(storage.get(keyOf(userId))) || 0;
    },
    write,
  };
};

/** 이 기기에서 대화를 열어 마지막으로 본 말의 차례 */
export const talkSeen = createSeen("tod.meetTalkSeen");

/** 거둔 것을 어디까지 봤는지(round). 내가 없을 때 상대가 거둔 것을 들어와서 한 번 알려 주려고 둔다 */
export const gardenSeen = createSeen("tod.meetGardenSeen");
