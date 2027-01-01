import { storage } from "./storage";

/**
 * 같은 기기를 쓰는 다른 사람의 것과 섞이지 않게 사람마다 나눈 저장소 키.
 * 사람을 가리지 않던 때에 name으로 남긴 값은 누구 것인지 몰라서 처음 읽는 한 사람에게 옮긴다. 버리면 이미 본 것이 모두 새것으로 돌아온다
 */
export const ownKeyOf = (name: string, userId: string) => {
  const key = `${name}.${userId}`;
  const shared = storage.get(name);
  if (shared !== null) {
    storage.remove(name);
    if (storage.get(key) === null) storage.set(key, shared);
  }
  return key;
};
