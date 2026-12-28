import type { IChatInput, IChatMessage } from "./api";

/** 메시지에 붙은 질문의 id. 질문 카드는 카드가 곧 질문이라 undefined다 */
export const attachedQuestionOf = ({ kind, questionId, deletedAt }: IChatMessage) => (kind === "question" || deletedAt ? undefined : (questionId ?? undefined));

/** 아직 보내는 중인 메시지에 붙은 질문의 id. 글도 사진도 녹음도 없으면 질문 카드다 */
export const outgoingQuestionOf = ({ questionId, body, photo, voice }: IChatInput) => (body || photo || voice ? questionId : undefined);
