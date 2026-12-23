import { useSyncExternalStore } from "react";
import type { IRecording } from "./voice";

/** 보내지 않은 녹음. url은 미리 듣기 주소다 */
export interface IUnsentVoice {
  recording: IRecording;
  url: string;
}

// 글 댓글의 초안처럼 날짜나 탭을 옮겼다 돌아올 때까지 둔다. localStorage에 담기에는 커서 앱을 닫으면 사라진다.
const voices = new Map<string, IUnsentVoice>();
const listeners = new Set<() => void>();

const replace = (key: string, next: IUnsentVoice | undefined) => {
  const previous = voices.get(key);
  if (previous) URL.revokeObjectURL(previous.url);
  if (next) voices.set(key, next);
  else voices.delete(key);
  listeners.forEach(listener => listener());
};

/** 사람까지 넣어서, 같은 기기에서 다른 사람으로 로그인해도 앞사람의 녹음이 나오지 않는다 */
export const unsentVoiceKey = (userId: string, entryId: string) => `${userId}:${entryId}`;

export const readUnsentVoice = (key: string) => voices.get(key);

export const keepUnsentVoice = (key: string, recording: IRecording) => replace(key, { recording, url: URL.createObjectURL(recording.blob) });

export const dropUnsentVoice = (key: string) => replace(key, undefined);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useUnsentVoice = (key: string) => useSyncExternalStore(subscribe, () => voices.get(key));
