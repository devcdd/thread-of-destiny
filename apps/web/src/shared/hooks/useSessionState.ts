import { useState } from "react";

const read = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * 이 창이 닫힐 때까지 남는 상태. 탭을 오가면 화면을 버리고 새로 그려서, 고른 거르기처럼 다시 왔을 때 이어서 볼 것을 여기에 둔다.
 * 값은 String()으로 바꿔 저장해서 배열은 쉼표로 이어진다. parse는 그 글자를 다시 값으로 바꾸고, 저장한 적이 없으면 null을 받는다
 */
export const useSessionState = <T>(key: string, parse: (raw: string | null) => T) => {
  const [value, setValue] = useState(() => parse(read(key)));
  const save = (next: T) => {
    setValue(next);
    try {
      sessionStorage.setItem(key, String(next));
    } catch {
      // 남기지 못하면 다음에 처음 값으로 열릴 뿐이다.
    }
  };
  return [value, save] as const;
};
