import { useCallback, useEffect, useState } from "react";

// 쓰던 글을 브라우저에 남겨 둔다. 새 버전이 나와 화면을 새로 불러오거나 앱이 꺼져도 다시 열면 이어 쓸 수 있다.
const PREFIX = "tod.draft.";
// 오래된 초안이 쌓이지 않게 일주일 넘은 것은 버린다.
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

interface IStored {
  value: string;
  savedAt: number;
  /** 서버에 있던 글에서 이어 쓴 초안이면 그 글의 시각. 서버 글의 시각이 이 값과 다르면 이 기기에서 아직 보지 못한 글이다 */
  base?: string;
}

// 한 기기에서 계정을 바꿔 들어와도 앞사람의 초안이 뜨지 않게 키에 사용자 id를 넣는다.
let owner: string | undefined;

/** App이 로그인한 사람을 알게 되면 화면을 그리기 전에 부른다 */
export const setDraftOwner = (userId: string | undefined) => {
  owner = userId;
};

/** 예전 키(tod.draft.<key>)와 겹치지 않게 사용자 id 뒤에 콜론을 붙인다 */
export const draftStorageKey = (userId: string | undefined, key: string) => (userId ? `${PREFIX}${userId}:${key}` : PREFIX + key);

const parseStored = (raw: string | null) => {
  if (!raw) return undefined;
  const stored = JSON.parse(raw) as IStored;
  return Date.now() - stored.savedAt < KEEP_MS ? stored : undefined;
};

const readStored = (key: string) => {
  try {
    const own = parseStored(localStorage.getItem(draftStorageKey(owner, key)));
    if (own || !owner) return own;
    // 사용자 id를 넣기 전에 남긴 초안은 지금 사람의 것으로 옮긴다. 새 버전을 받는 순간 쓰던 글이 사라지지 않게 하려는 것이다.
    const legacy = parseStored(localStorage.getItem(PREFIX + key));
    localStorage.removeItem(PREFIX + key);
    if (legacy) localStorage.setItem(draftStorageKey(owner, key), JSON.stringify(legacy));
    return legacy;
  } catch {
    return undefined;
  }
};

/** 저장된 초안을 남긴 때와 함께 읽는다. 다른 기기의 글과 견줄 때 쓴다 */
export const readDraft = (key: string) => readStored(key);

const read = (key: string) => readStored(key)?.value;

const write = (key: string, value: string, base?: string) => {
  try {
    // 입력칸을 다시 열기만 했으면 쓴 때를 그대로 둔다. 다른 기기의 글과 어느 쪽이 나중인지 이 값으로 견준다.
    const stored = readStored(key);
    const savedAt = stored?.value === value ? stored.savedAt : Date.now();
    localStorage.setItem(draftStorageKey(owner, key), JSON.stringify({ value, savedAt, base } satisfies IStored));
  } catch {
    // 저장할 수 없으면 초안 보존만 빠진다.
  }
};

/** 입력칸 밖에서 초안을 남긴다. 예를 들어 다른 기기와 겹친 글을 따로 둘 때 쓴다 */
export const saveDraft = (key: string, value: string, base?: string) => write(key, value, base);

export const clearDraft = (key: string) => {
  try {
    localStorage.removeItem(draftStorageKey(owner, key));
  } catch {
    // 위와 같다.
  }
};

/** 저장된 초안이 처음 값과 다르면 그 초안 */
export const peekDraft = (key: string, initial = "") => {
  const value = read(key);
  return value !== undefined && value !== initial ? value : undefined;
};

/** 저장된 초안이 있으면 그 초안. initialAt을 주면 그보다 먼저 남긴 초안은 버리고 처음 값을 쓴다 */
export const pickDraft = (key: string, initial = "", initialAt?: number) => {
  const stored = readStored(key);
  return stored && (initialAt === undefined || stored.savedAt > initialAt) ? stored.value : initial;
};

const prune = () => {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      let stored;
      try {
        stored = parseStored(localStorage.getItem(key));
      } catch {
        stored = undefined;
      }
      if (!stored) localStorage.removeItem(key);
    }
  } catch {
    // 위와 같다.
  }
};
prune();

/** 이 기기에 아직 버리지 않은 초안이 있는지. 로그아웃하면 지워진다고 미리 알릴 때 쓴다 */
export const hasAnyDraft = () => {
  try {
    return Object.keys(localStorage).some(key => key.startsWith(PREFIX) && parseStored(localStorage.getItem(key)) !== undefined);
  } catch {
    return false;
  }
};

/** 로그아웃, 탈퇴, 테스트 모드 전환 때 이 기기에 남은 모든 사람의 초안을 지운다 */
export const clearAllDrafts = () => {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // 위와 같다.
  }
};

/**
 * useState처럼 쓰되 값을 key로 브라우저에 남긴다. 처음 값과 같거나 비면 지운다.
 * 보내기에 성공하면 clear를 불러 남은 초안을 지운다. 서버에 있던 글에서 이어 쓰면 그 글의 시각을 base로 준다.
 */
export const useDraft = (key: string, initial = "", base?: string) => {
  const [value, setValue] = useState(() => pickDraft(key, initial));
  useEffect(() => {
    if (value.trim() && value !== initial) write(key, value, base);
    else clearDraft(key);
  }, [key, value, initial, base]);
  const clear = useCallback(() => clearDraft(key), [key]);
  return [value, setValue, clear] as const;
};
