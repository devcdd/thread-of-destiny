import { request } from "@/shared/api/client";

/** 상대를 count번 콕 찌른다. delivered가 false면 상대 기기에 알림이 가지 않았다 */
export const pokePartner = (count: number, keepalive = false) =>
  request<{ delivered: boolean }>("/api/couple/poke", { method: "POST", body: JSON.stringify({ count }), keepalive });

/** 상대가 마지막으로 나를 찌른 때와 그때 찌른 횟수. 찌른 적이 없으면 receivedAt이 null */
export const getReceivedPoke = () => request<{ receivedAt: string | null; count: number }>("/api/couple/poke");

export interface IReceivedSuperPoke {
  id: string;
  count: number;
  createdAt: string;
}

/** left는 오늘 더 보낼 수 있는 슈퍼 찌르기 수, unseen은 받고 아직 흔들림을 받지 못한 슈퍼 찌르기다 */
export const getSuperPoke = () => request<{ left: number; resetPrice: number; unseen: IReceivedSuperPoke[] }>("/api/couple/super-poke");

export const sendSuperPoke = (count: number) =>
  request<{ left: number }>("/api/couple/super-poke", { method: "POST", body: JSON.stringify({ count }) });

/** 오늘 슈퍼 찌르기를 다 썼을 때 실타래로 한 번 더 할 수 있게 한다. points는 사고 남은 실타래다 */
export const buySuperPokeReset = () => request<{ left: number; points: number }>("/api/couple/super-poke/reset", { method: "POST" });

/** 흔들림을 받은 슈퍼 찌르기를 표시한다. 표시하지 않으면 다음에 앱을 열 때 다시 흔든다 */
export const seeSuperPokes = (ids: string[]) =>
  request<void>("/api/couple/super-poke/seen", { method: "POST", body: JSON.stringify({ ids }) });
