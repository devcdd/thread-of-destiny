import { josa, josaRo } from "@/shared/lib/josa";
import type { IQuestion, IQuestionSummary } from "./api";

type TRevealState = Pick<IQuestion, "mode" | "revealed" | "mineAnswered" | "partnerAnswered">;
type TTurnState = Pick<IQuestionSummary, "mineAnswered" | "partnerAnswered" | "authorAnswers" | "awaitsMe" | "awaitsPartner" | "partnerLaterAt">;

const MINUTE_MS = 60_000;
const POKE_INTERVAL_MS = 60 * MINUTE_MS;

const isAskOnly = (q: Pick<IQuestionSummary, "authorAnswers">) => q.authorAnswers === false;
export const awaitsMe = (q: TTurnState) => q.awaitsMe ?? !q.mineAnswered;
export const awaitsPartner = (q: TTurnState) => q.awaitsPartner ?? !q.partnerAnswered;

/** 내가 답했거나 묻기만 했는데 상대의 답이 남았으면 콕 찌를 수 있다. 상대가 이따 답한다고 했으면 기다린다. 서버의 checkPoke와 맞춘다 */
export const canPoke = (q: TTurnState) => awaitsPartner(q) && !q.partnerLaterAt && (q.mineAnswered || isAskOnly(q));

/** 찌른 지 한 시간이 안 됐으면 다시 찌를 수 있는 때. 화면에 분까지만 적어서, 적힌 때에는 꼭 찌를 수 있게 분을 올린다 */
export const nextPokeAtOf = ({ myPokeAt }: Pick<IQuestion, "myPokeAt">, now: number) => {
  if (!myPokeAt) return undefined;
  const at = Math.ceil((Date.parse(myPokeAt) + POKE_INTERVAL_MS) / MINUTE_MS) * MINUTE_MS;
  return at > now ? new Date(at).toISOString() : undefined;
};

/** 각자 답하기에서 서로의 답이 언제 열리는지. 같이 정하기와 이미 열린 질문은 undefined다 */
export const revealHintOf = (q: TRevealState, partnerName: string) => {
  if (q.mode !== "each" || q.revealed) return undefined;
  if (!q.mineAnswered && !q.partnerAnswered) return "둘 다 답하면 서로의 답이 열려요.";
  if (!q.mineAnswered) return "답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.";
  return `${josa(partnerName, "이", "가")} 답하면 서로의 답이 열려요.`;
};

/** 누구의 답이 남았는지. 각자 답하기면 서로의 답이 언제 열리는지로 알린다. 내 답만 남은 같이 정하기는 내 답 칸이 알려 줘서 undefined다 */
export const waitingTextOf = (q: TRevealState & TTurnState, partnerName: string) => {
  if (awaitsPartner(q) && q.partnerLaterAt) return `${josa(partnerName, "이", "가")} 이따 답한다고 했어요.`;
  const hint = revealHintOf(q, partnerName);
  if (hint) return hint;
  if (isAskOnly(q) && awaitsMe(q)) return "내 답만 기다리는 질문이에요.";
  if (!awaitsPartner(q)) return undefined;
  return canPoke(q) ? `${josa(partnerName, "이", "가")} 아직 답하지 않았어요.` : "둘 다 아직 답하지 않았어요.";
};

/** 상대가 한 일이면 이름을 앞에 붙이고, 내가 한 일이면 붙이지 않는다 */
const byPartner = (isPartner: boolean, partnerName: string) => (isPartner ? `${josa(partnerName, "이", "가")} ` : "");

/** 목록 카드에 붙는 상태. 내가 답할 차례면 눈에 띄게 칠한다 */
export const listStatusOf = (q: TTurnState & Pick<IQuestionSummary, "matched" | "decision" | "result">, partnerName: string) => {
  if (awaitsMe(q)) return { text: "내 답을 기다려요", tone: "text-thread font-bold" };
  if (awaitsPartner(q)) return { text: q.partnerLaterAt ? `${josa(partnerName, "이", "가")} 이따 답한대요` : `${partnerName}의 답을 기다려요`, tone: "text-muted" };
  if (q.mineAnswered && q.partnerAnswered) {
    if (q.matched === true) return { text: `둘 다 ${q.result ? josa(q.result, "을", "를") : "같은 걸"} 골랐어요`, tone: "text-thread" };
    if (q.decision && q.result) return { text: `${josaRo(q.result)} 정했어요`, tone: "text-thread" };
    if (q.matched === false) return { text: "답이 갈렸어요", tone: "text-muted" };
    return { text: "둘 다 답했어요", tone: "text-muted" };
  }
  const who = byPartner(q.partnerAnswered, partnerName);
  return q.result ? { text: `${who}${josa(q.result, "을", "를")} 골랐어요`, tone: "text-thread" } : { text: `${who}답했어요`, tone: "text-muted" };
};

/**
 * 고르기 질문의 답이 다 모이면 무엇으로 정해졌는지 한 줄로 알린다. 답이 갈렸으면 결론을 고르기 전까지 정해지지 않은 것이다.
 * 묻기만 한 질문은 답하는 사람이 고른 것으로 정해진다
 */
export const resultOf = (q: TTurnState & Pick<IQuestion, "kind" | "options" | "mine" | "partner" | "decision">, partnerName: string) => {
  if (q.kind !== "choice") return undefined;
  const mine = q.mine?.optionId;
  const partner = q.partner?.optionId;
  const labelOf = (id: string) => q.options.find(option => option.id === id)?.label;
  if (!mine || !partner) {
    const picked = mine ?? partner;
    const label = isAskOnly(q) && !awaitsMe(q) && !awaitsPartner(q) && picked ? labelOf(picked) : undefined;
    return label ? { text: `${byPartner(Boolean(partner), partnerName)}${josa(label, "을", "를")} 골랐어요!`, isSettled: true } : undefined;
  }
  if (mine === partner) {
    const label = labelOf(mine);
    return { text: label ? `둘 다 ${josa(label, "을", "를")} 골랐어요!` : "둘 다 같은 걸 골랐어요!", isSettled: true };
  }
  const decided = q.decision && labelOf(q.decision.optionId);
  return decided ? { text: `${josaRo(decided)} 정했어요!`, isSettled: true } : { text: "답이 갈렸어요", isSettled: false };
};

/** 화면에 보인 대화. all은 대화 화면처럼 전부, line은 질문 화면처럼 마지막 한 줄만 다 보인 것이다 */
export type TSeenMessages = "all" | "line" | "none";

/**
 * 본 것으로 적을 새 대화가 있으면 그 대화의 마지막 메시지 id를 준다. 마지막 한 줄만 보였으면 새 대화가 하나일 때만 적는다. 여러 개면 앞의 말을 못 본 채 읽은 것이 된다.
 * 그 메시지까지 이미 보냈으면(attemptedId) 요청이 실패했어도 되풀이하지 않게 undefined다
 */
export const readMarkOf = (q: Pick<IQuestion, "unreadCount" | "messages"> | undefined, attemptedId: string | undefined, seen: TSeenMessages) => {
  const lastId = q?.messages.at(-1)?.id;
  const unread = q?.unreadCount ?? 0;
  const isSeen = seen === "all" ? unread > 0 : seen === "line" && unread === 1;
  return isSeen && lastId !== attemptedId ? lastId : undefined;
};
