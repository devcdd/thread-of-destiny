import { storage } from "@/shared/lib/storage";
export type TWhisperView = "decide" | "bucket";

// 소곤소곤 탭에서 마지막으로 본 화면. 탭을 다시 누르면 그 화면부터 연다.
const KEY = "tod.whisperView";

export const WHISPER_PATHS: Record<TWhisperView, string> = { decide: "/decide", bucket: "/decide/bucket" };

/** 저장한 값이 없거나 모르는 값이면 정하자를 연다 */
export const whisperPathOf = (stored: string | null) => (stored === "bucket" ? WHISPER_PATHS.bucket : WHISPER_PATHS.decide);

export const lastWhisperPath = () => whisperPathOf(storage.get(KEY));

export const rememberWhisperView = (view: TWhisperView) => storage.set(KEY, view);
