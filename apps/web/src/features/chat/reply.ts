import type { IChatMessage, IReplyTo } from "./api";

/** 이만큼(px) 밀고 놓으면 답장한다 */
export const REPLY_PULL_PX = 48;
const PULL_MAX_PX = 68;

/** 손가락이 가로로 dx만큼 움직였을 때 메시지를 당긴 거리. 내 메시지는 왼쪽, 상대 메시지는 오른쪽만 세고, 답장할 만큼 당긴 뒤로는 덜 따라온다 */
export const replyPullOf = (dx: number, isMine: boolean) => {
  const pull = Math.max(0, isMine ? -dx : dx);
  return pull <= REPLY_PULL_PX ? pull : Math.min(PULL_MAX_PX, REPLY_PULL_PX + (pull - REPLY_PULL_PX) * 0.3);
};

export const replyToOf = ({ id, authorId, kind, body, photo, deletedAt }: IChatMessage): IReplyTo => ({
  id,
  authorId,
  kind,
  body,
  isDeleted: Boolean(deletedAt),
  thumbUrl: photo?.thumbUrl ?? null,
});

const KIND_TEXTS: Partial<Record<IReplyTo["kind"], string>> = { question: "정하자 질문", game: "밸런스게임", gift: "선물", photo: "사진", voice: "음성 메시지" };

export const replyTextOf = ({ kind, body, isDeleted }: IReplyTo) => {
  if (isDeleted) return "삭제된 메시지입니다";
  return KIND_TEXTS[kind] ?? (body || "공지사항을 내렸어요");
};
