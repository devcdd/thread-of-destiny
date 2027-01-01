import { isOnlyUser } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";

const KEY = "tod.liveShareWhileMap";

/**
 * 지도를 열 때마다 이 상대에게 내 위치를 보여 주기로 허용해 두었는지. 허용해 두었으면 지도를 열 때 묻지 않고 바로 보여 준다.
 * 누구에게 허용했는지를 이 기기에 남겨서, 다른 계정으로 들어오거나 상대가 바뀌면 다시 묻는다
 */
export const isLiveShareAllowed = (partnerId: string) => {
  const saved = storage.get(KEY);
  // 예전에는 상대를 남기지 않고 "true"만 저장했다. 지금 상대에게 허용한 것으로 보고 상대를 채워 둔다.
  if (saved === "true") rememberLiveShareAllowed(partnerId, true);
  return saved === "true" || saved === partnerId;
};

export const rememberLiveShareAllowed = (partnerId: string, allowed: boolean) => storage.set(KEY, allowed ? partnerId : "false");

/** 상대를 남기지 않은 예전 값이 앞사람이 허용한 것일 수 있으면 지운다. 두면 지금 사람의 위치를 묻지 않고 보여 준다 */
export const dropUnownedLiveShare = (userId: string) => {
  if (storage.get(KEY) === "true" && !isOnlyUser(userId)) storage.remove(KEY);
};

/** 상대와 연결이 끊겼을 때 부른다. 상대를 남기지 않은 예전 값이 새 상대에게 허용한 것이 되지 않게 지운다 */
export const forgetLiveShareAllowed = () => storage.remove(KEY);
