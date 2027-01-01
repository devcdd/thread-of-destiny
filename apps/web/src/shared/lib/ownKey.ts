import { storage } from "./storage";

/**
 * 같은 기기를 쓰는 다른 사람의 것과 섞이지 않게 사람마다 나눈 저장소 키.
 * 어디까지 봤는지나 마지막으로 고른 것처럼 내용이 없는 값에만 쓴다. 내용이 담긴 값은 privateKeyOf와 claimPrivate를 쓴다.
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

// 사용자 id(uuid)로 끝나는 키다. 끄적끄적을 열기만 해도 tod.seenEntries가 생겨서 이 기기를 쓴 사람이 남는다.
const OWNED_KEY = /^tod\.\w+\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/** 이 기기에 userId가 쓴 흔적은 있고 다른 사람의 흔적은 없는지 */
export const isOnlyUser = (userId: string) => {
  try {
    const users = new Set(Object.keys(localStorage).flatMap(key => OWNED_KEY.exec(key)?.[1] ?? []));
    return users.size === 1 && users.has(userId);
  } catch {
    return false;
  }
};

/**
 * 찾은 말처럼 내용이 담긴 값을, 사람을 가리지 않던 키에서 userId의 키로 옮긴다. 앞사람의 것일 수 있으면 옮기지 않고 버린다.
 * 버리기 아까운 것이 섞여 있으면 withoutContent가 내용을 뺀 값을 만들어 그것만 옮긴다.
 * 화면이 새 흔적을 남기기 전에 가려야 해서 App이 로그인한 사람을 알자마자 부른다
 */
export const claimPrivate = (name: string, userId: string, withoutContent?: (raw: string) => string) => {
  const shared = storage.get(name);
  if (shared === null) return;
  const kept = isOnlyUser(userId) ? shared : withoutContent?.(shared);
  storage.remove(name);
  const key = privateKeyOf(name, userId);
  if (kept !== undefined && storage.get(key) === null) storage.set(key, kept);
};

export const privateKeyOf = (name: string, userId: string) => `${name}.${userId}`;
