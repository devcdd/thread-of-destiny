import { useCallback, useEffect, useState } from "react";

// 쓰던 글을 브라우저에 남겨 둔다. 새 버전이 나와 화면을 새로 불러오거나 앱이 꺼져도 다시 열면 이어 쓸 수 있다.
const PREFIX = "tod.draft.";
// 오래된 초안이 쌓이지 않게 일주일 넘은 것은 버린다.
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

interface IStored {
  value: string;
  savedAt: number;
}

const readStored = (key: string) => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const stored = JSON.parse(raw) as IStored;
    return Date.now() - stored.savedAt < KEEP_MS ? stored : undefined;
  } catch {
    return undefined;
  }
};

const read = (key: string) => readStored(key)?.value;

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ value, savedAt: Date.now() } satisfies IStored));
  } catch {
    // 저장할 수 없으면 초안 보존만 빠진다.
  }
};

/** 화면 밖에서 초안을 남긴다. 예를 들어 다른 기기와 부딪힌 글을 고치기 초안으로 옮길 때 쓴다 */
export const saveDraft = (key: string, value: string) => write(key, value);

export const clearDraft = (key: string) => {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 위와 같다.
  }
};

/** 저장된 초안이 처음 값과 다르면 그 초안 */
export const peekDraft = (key: string, initial = "") => {
  const value = read(key);
  return value !== undefined && value !== initial ? value : undefined;
};

const prune = () => {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX) && read(key.slice(PREFIX.length)) === undefined) localStorage.removeItem(key);
    }
  } catch {
    // 위와 같다.
  }
};
prune();

/**
 * useState처럼 쓰되 값을 key로 브라우저에 남긴다. 처음 값과 같거나 비면 지운다.
 * 보내기에 성공하면 clear를 불러 남은 초안을 지운다.
 * initialAt을 주면 그보다 먼저 남긴 초안은 버리고 처음 값을 쓴다. 다른 기기에서 더 나중에 임시저장한 글을 살리려는 것이다.
 */
export const useDraft = (key: string, initial = "", initialAt?: number) => {
  const [value, setValue] = useState(() => {
    const stored = readStored(key);
    return stored && (initialAt === undefined || stored.savedAt > initialAt) ? stored.value : initial;
  });
  useEffect(() => {
    if (value.trim() && value !== initial) write(key, value);
    else clearDraft(key);
  }, [key, value, initial]);
  const clear = useCallback(() => clearDraft(key), [key]);
  return [value, setValue, clear] as const;
};
