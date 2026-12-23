import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAppInfo, nativeApp } from "@/shared/lib/nativeApp";
import { callNative } from "@/shared/lib/shell";
import { registerDeviceToken, unregisterDeviceToken } from "./api";
import { dropDeniedPush, registerPush, unregisterPush } from "./push";

const store = vi.hoisted(() => new Map<string, string>());

vi.mock("./api", () => ({ registerDeviceToken: vi.fn(), unregisterDeviceToken: vi.fn() }));
vi.mock("@/shared/lib/shell", () => ({ HAS_NATIVE_BRIDGE: true, callNative: vi.fn() }));
vi.mock("@/shared/lib/nativeApp", () => ({ getAppInfo: vi.fn(), nativeApp: { unregisterPush: vi.fn() } }));
vi.mock("@/shared/lib/storage", () => ({
  storage: {
    get: (key: string) => store.get(key) ?? null,
    set: (key: string, value: string) => void store.set(key, value),
    remove: (key: string) => void store.delete(key),
  },
}));

const permission = (pushPermission: "authorized" | "denied") =>
  vi.mocked(getAppInfo).mockResolvedValue({ platform: "android", version: "1.0.0", build: "1", systemVersion: "16", capabilities: [], pushPermission });

beforeEach(async () => {
  vi.resetAllMocks();
  store.clear();
  vi.mocked(callNative).mockResolvedValue({ token: "device-1", environment: "fcm" });
  await registerPush();
});

describe("푸시 등록", () => {
  it("받은 토큰을 서버에 올린다", () => {
    expect(registerDeviceToken).toHaveBeenCalledWith("device-1", "fcm");
  });

  it("알림을 끄고 앱을 다시 켜면 서버와 앱의 등록을 지운다", async () => {
    vi.mocked(callNative).mockResolvedValue(null);
    permission("denied");
    await registerPush();
    expect(unregisterDeviceToken).toHaveBeenCalledWith("device-1");
    expect(nativeApp.unregisterPush).toHaveBeenCalledOnce();
  });

  it("알림을 켜 두었으면 토큰을 못 받아도 등록을 지우지 않는다", async () => {
    vi.mocked(callNative).mockResolvedValue(null);
    permission("authorized");
    await registerPush();
    expect(unregisterDeviceToken).not.toHaveBeenCalled();
  });

  it("지우다 실패하면 다음에 다시 지운다", async () => {
    permission("denied");
    vi.mocked(unregisterDeviceToken).mockRejectedValueOnce(new Error("offline"));
    await dropDeniedPush();
    await dropDeniedPush();
    await dropDeniedPush();
    expect(unregisterDeviceToken).toHaveBeenCalledTimes(2);
  });

  it("로그아웃하면 등록을 지운다", async () => {
    await unregisterPush();
    expect(unregisterDeviceToken).toHaveBeenCalledWith("device-1");
    expect(store.size).toBe(0);
  });
});
