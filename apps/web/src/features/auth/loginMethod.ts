import { storage } from "@/shared/lib/storage";

// 다른 로그인 수단으로 들어오면 빈 새 계정이 생겨서, 이 기기에서 지난번에 쓴 수단을 로그인 화면에 표시한다.
export type TLoginMethod = "apple" | "kakao" | "email";

const KEY = "tod.lastLoginMethod";

export const lastLoginMethod = {
  get: (): TLoginMethod | undefined => {
    const value = storage.get(KEY);
    return value === "apple" || value === "kakao" || value === "email" ? value : undefined;
  },
  set: (method: TLoginMethod) => storage.set(KEY, method),
};
