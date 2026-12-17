import { registerDeviceToken, unregisterDeviceToken } from "./api";
import { callNative, HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";

// 로그아웃할 때 서버에서 지우려고 이 기기의 토큰을 들고 있는다.
let registeredToken: string | undefined;

/** 앱에 알림 권한을 묻고 받은 기기 토큰을 서버에 올린다. 거절했거나 푸시를 모르는 예전 앱이면 조용히 넘어간다 */
export const registerPush = async () => {
  if (!HAS_NATIVE_BRIDGE) return;
  try {
    const device = await callNative<{ token: string; environment: string } | null>({ type: "pushRegister" });
    if (!device) return;
    await registerDeviceToken(device.token, device.environment);
    registeredToken = device.token;
  } catch {
    // 알림은 없어도 앱을 쓰는 데 지장이 없다.
  }
};

export const unregisterPush = async () => {
  const token = registeredToken;
  registeredToken = undefined;
  if (token) await unregisterDeviceToken(token).catch(() => undefined);
};
