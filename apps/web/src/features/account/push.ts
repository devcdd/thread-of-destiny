import { registerDeviceToken, unregisterDeviceToken } from "./api";
import { getAppInfo, nativeApp } from "@/shared/lib/nativeApp";
import { callNative, HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";
import { storage } from "@/shared/lib/storage";

// 서버에 올린 이 기기의 토큰. 알림을 끈 뒤 앱을 다시 켜도 지울 수 있게 저장해 둔다.
const TOKEN_KEY = "tod.pushToken";

/** 앱에 알림 권한을 묻고 받은 기기 토큰을 서버에 올린다. 거절했거나 푸시를 모르는 예전 앱이면 조용히 넘어간다 */
export const registerPush = async () => {
  if (!HAS_NATIVE_BRIDGE) return;
  try {
    const device = await callNative<{ token: string; environment: string } | null>({ type: "pushRegister" });
    if (!device) {
      await dropDeniedPush();
      return;
    }
    await registerDeviceToken(device.token, device.environment);
    storage.set(TOKEN_KEY, device.token);
  } catch {
    // 알림은 없어도 앱을 쓰는 데 지장이 없다.
  }
};

/** 알림 권한을 이미 정한 기기만 토큰을 올린다. 아직 정하지 않았으면 iOS가 허락할지 묻는 창을 띄우지 않고 넘어간다 */
export const registerPushIfDecided = async () => {
  const permission = (await getAppInfo({ fresh: true }))?.pushPermission;
  if (permission && permission !== "notDetermined") await registerPush();
};

/** 서버와 앱에서 이 기기의 등록을 지운다. 하나라도 실패하면 토큰을 남겨서 다음에 다시 지운다 */
export const unregisterPush = async () => {
  const token = storage.get(TOKEN_KEY);
  if (!token) return;
  const results = await Promise.allSettled([unregisterDeviceToken(token), nativeApp.unregisterPush()]);
  if (results.every(({ status }) => status === "fulfilled")) storage.remove(TOKEN_KEY);
};

/** 기기 설정에서 알림을 껐으면 등록을 지운다. 처리방침 6조에서 국외 이전을 거부하는 방법으로 안내한다 */
export const dropDeniedPush = async () => {
  if (!storage.get(TOKEN_KEY)) return;
  const info = await getAppInfo({ fresh: true });
  if (info?.pushPermission === "denied") await unregisterPush();
};
