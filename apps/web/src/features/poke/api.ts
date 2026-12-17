import { request } from "@/shared/api/client";

/** 상대를 count번 콕 찌른다. delivered가 false면 상대 기기에 알림이 가지 않았다 */
export const pokePartner = (count: number, keepalive = false) =>
  request<{ delivered: boolean }>("/api/couple/poke", { method: "POST", body: JSON.stringify({ count }), keepalive });

/** 상대가 마지막으로 나를 찌른 때와 그때 찌른 횟수. 찌른 적이 없으면 receivedAt이 null */
export const getReceivedPoke = () => request<{ receivedAt: string | null; count: number }>("/api/couple/poke");
