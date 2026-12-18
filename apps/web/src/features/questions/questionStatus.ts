import { josa } from "@/shared/lib/josa";
import type { IQuestion } from "./api";

type TRevealState = Pick<IQuestion, "mode" | "revealed" | "mineAnswered" | "partnerAnswered">;

/** 각자 답하기에서 서로의 답이 언제 열리는지. 같이 정하기와 이미 열린 질문은 undefined다 */
export const revealHintOf = (q: TRevealState, partnerName: string) => {
  if (q.mode !== "each" || q.revealed) return undefined;
  if (!q.mineAnswered && !q.partnerAnswered) return "둘 다 답하면 서로의 답이 열려요.";
  if (!q.mineAnswered) return "답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.";
  return `${josa(partnerName, "이", "가")} 답하면 서로의 답이 열려요.`;
};
