// 다른 로그인 수단으로 들어오면 빈 새 계정이 생겨서, 이 기기에서 지난번에 쓴 수단을 로그인 화면에 표시한다.
export type TLoginMethod = "apple" | "kakao" | "email";

const KEY = "tod.lastLoginMethod";

export const lastLoginMethod = {
  get: (): TLoginMethod | undefined => {
    try {
      const value = localStorage.getItem(KEY);
      return value === "apple" || value === "kakao" || value === "email" ? value : undefined;
    } catch {
      return undefined;
    }
  },
  set: (method: TLoginMethod) => {
    try {
      localStorage.setItem(KEY, method);
    } catch {
      // 저장소를 못 쓰면 표시만 빠진다.
    }
  },
};
