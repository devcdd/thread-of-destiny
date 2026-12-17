import { ApiError } from "@/shared/api/client";
import { pokePartner } from "./api";

// 연타가 끝나고 이만큼 지나면 모은 횟수를 한 번에 보낸다.
const FLUSH_MS = 700;
// 서버가 한 번에 받는 최대 횟수
const BATCH_MAX = 200;
// 서버가 찌르기 사이를 3초 띄우게 해서, 너무 빨리 보낸 묶음은 횟수를 돌려놓고 이만큼 뒤에 다시 보낸다.
const RETRY_MS = 3_000;

export type TPokeResult = { count: number } & ({ delivered: boolean } | { error: unknown });

// 페이지마다 머리가 새로 그려져도 모은 횟수를 잃지 않게 모듈에 둔다.
let pending = 0;
let isSending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let onResult: ((result: TPokeResult) => void) | undefined;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach(listener => listener());

let retryAt = 0;

const schedule = () => {
  clearTimeout(timer);
  if (pending === 0 || isSending) return;
  const wait = Math.max(pending >= BATCH_MAX ? 0 : FLUSH_MS, retryAt - Date.now());
  timer = setTimeout(flush, wait);
};

const flush = (keepalive = false) => {
  clearTimeout(timer);
  if (pending === 0 || isSending) return;
  const count = Math.min(pending, BATCH_MAX);
  pending -= count;
  isSending = true;
  notify();
  void pokePartner(count, keepalive)
    .then(({ delivered }) => onResult?.({ count, delivered }))
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 429) {
        pending += count;
        retryAt = Date.now() + RETRY_MS;
        notify();
        return;
      }
      onResult?.({ count, error });
    })
    .finally(() => {
      isSending = false;
      schedule();
    });
};

// 창을 닫을 때 모아 둔 찌르기를 버리지 않는다.
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => flush(true));
}

export const addPoke = () => {
  pending += 1;
  notify();
  schedule();
};

/** 아직 보내지 않고 모아 둔 횟수 */
export const getPendingPokes = () => pending;

export const subscribePokes = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 보낸 결과를 받을 곳을 정한다. 머리가 바뀌면 새 머리가 이어받는다 */
export const setPokeResultHandler = (handler: (result: TPokeResult) => void) => {
  onResult = handler;
  return () => {
    if (onResult === handler) onResult = undefined;
  };
};
