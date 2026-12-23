import { josa, josaRo } from "@/shared/lib/josa";
import type { IQuestion, IQuestionSummary } from "./api";

type TRevealState = Pick<IQuestion, "mode" | "revealed" | "mineAnswered" | "partnerAnswered">;

/** 각자 답하기에서 서로의 답이 언제 열리는지. 같이 정하기와 이미 열린 질문은 undefined다 */
export const revealHintOf = (q: TRevealState, partnerName: string) => {
  if (q.mode !== "each" || q.revealed) return undefined;
  if (!q.mineAnswered && !q.partnerAnswered) return "둘 다 답하면 서로의 답이 열려요.";
  if (!q.mineAnswered) return "답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.";
  return `${josa(partnerName, "이", "가")} 답하면 서로의 답이 열려요.`;
};

/** 누구의 답이 남았는지. 각자 답하기면 서로의 답이 언제 열리는지로 알린다. 내 답만 남은 같이 정하기는 내 답 칸이 알려 줘서 undefined다 */
export const waitingTextOf = (q: TRevealState, partnerName: string) => {
  const hint = revealHintOf(q, partnerName);
  if (hint || q.partnerAnswered) return hint;
  return q.mineAnswered ? `${josa(partnerName, "이", "가")} 아직 답하지 않았어요.` : "둘 다 아직 답하지 않았어요.";
};

/** 목록 카드에 붙는 상태. 내가 답할 차례면 눈에 띄게 칠한다 */
export const listStatusOf = (q: Pick<IQuestionSummary, "mineAnswered" | "partnerAnswered" | "matched" | "decision" | "result">, partnerName: string) => {
  if (q.mineAnswered && q.partnerAnswered) {
    if (q.matched === true) return { text: "둘 다 같은 걸 골랐어요", tone: "text-thread" };
    if (q.decision && q.result) return { text: `${josaRo(q.result)} 정했어요`, tone: "text-thread" };
    if (q.matched === false) return { text: "답이 갈렸어요", tone: "text-muted" };
    return { text: "둘 다 답했어요", tone: "text-muted" };
  }
  if (q.mineAnswered) return { text: `${partnerName}의 답을 기다려요`, tone: "text-muted" };
  return { text: "내 답을 기다려요", tone: "text-thread font-bold" };
};

/** 고르기 질문의 두 답이 보이면 무엇으로 정해졌는지 한 줄로 알린다. 답이 갈렸으면 결론을 고르기 전까지 정해지지 않은 것이다 */
export const resultOf = (q: Pick<IQuestion, "kind" | "options" | "mine" | "partner" | "decision">) => {
  const mine = q.mine?.optionId;
  if (q.kind !== "choice" || !mine || !q.partner?.optionId) return undefined;
  const labelOf = (id: string) => q.options.find(option => option.id === id)?.label;
  if (mine === q.partner.optionId) {
    const label = labelOf(mine);
    return { text: label ? `둘 다 ${josa(label, "을", "를")} 골랐어요!` : "둘 다 같은 걸 골랐어요!", isSettled: true };
  }
  const decided = q.decision && labelOf(q.decision.optionId);
  return decided ? { text: `${josaRo(decided)} 정했어요!`, isSettled: true } : { text: "답이 갈렸어요", isSettled: false };
};

/**
 * 본 것으로 적을 새 대화가 있으면 그 대화의 마지막 메시지 id를 준다.
 * 그 메시지까지 이미 보냈으면(attemptedId) 요청이 실패했어도 되풀이하지 않게 undefined다
 */
export const readMarkOf = (q: Pick<IQuestion, "unreadCount" | "messages"> | undefined, attemptedId: string | undefined) => {
  const lastId = q?.messages.at(-1)?.id;
  return q && (q.unreadCount ?? 0) > 0 && lastId !== attemptedId ? lastId : undefined;
};
