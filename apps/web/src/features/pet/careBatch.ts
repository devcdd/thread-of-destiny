import type { TPetAction } from "./api";

/** 기다림 없이 이어서 누르는 돌보기. 누를 때마다 반응하고, 서버에는 손을 멈춘 뒤 모아서 한 번만 보낸다 */
export const RAPID_ACTIONS: ReadonlySet<TPetAction> = new Set<TPetAction>(["hug", "pat", "love"]);
export const RAPID_DEBOUNCE_MS = 700;
// 서버 maxCareCount와 같다.
export const RAPID_MAX = 30;

/** 아직 서버에 보내지 않고 모아 둔 연타 */
export interface ICareBatch {
  action: TPetAction;
  count: number;
  /** 이 묶음이 올릴 게이지. 서버가 답하면 그만큼은 stats에 들어간다 */
  raised: number;
}

/**
 * 연타 한 번을 묶음에 더한다. 다른 돌보기로 넘어갔으면 앞서 모은 것(flushed)을 먼저 보내고 새로 센다.
 * 묶음이 RAPID_MAX에 닿으면(isFull) 손이 멈추기를 기다리지 않고 보낸다
 */
export const addToBatch = (batch: ICareBatch | undefined, action: TPetAction, raised: number): { flushed?: ICareBatch; batch: ICareBatch; isFull: boolean } => {
  const kept = batch?.action === action ? batch : undefined;
  const next = { action, count: (kept?.count ?? 0) + 1, raised: (kept?.raised ?? 0) + raised };
  return { flushed: kept ? undefined : batch, batch: next, isFull: next.count >= RAPID_MAX };
};
