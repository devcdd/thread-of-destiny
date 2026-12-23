import { request } from "@/shared/api/client";

export type TBalanceChoice = "a" | "b";

export interface IBalanceGame {
  id: string;
  a: string;
  b: string;
  mine: TBalanceChoice | null;
  mineAt: string | null;
  partnerAnswered: boolean;
  /** 나도 고르기 전에는 null이다. 둘 다 고르면 열리고 그 뒤에는 바꿀 수 없다 */
  partner: TBalanceChoice | null;
  /** 둘 다 골라서 답이 열린 때 */
  openedAt: string | null;
}

export const listBalanceGames = () => request<{ games: IBalanceGame[] }>("/api/balance").then(({ games }) => games);

/** 내가 먼저 고른 게임을 같이 하자고 상대에게 알린다. 한 시간에 한 번만 보낼 수 있다 */
export const inviteToBalance = () => request<void>("/api/balance/invite", { method: "POST" });

export const answerBalanceGame = (id: string, choice: TBalanceChoice) =>
  request<IBalanceGame>(`/api/balance/${id}/answer`, { method: "PUT", body: JSON.stringify({ choice }) });
