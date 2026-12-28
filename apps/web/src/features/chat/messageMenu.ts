import type { IChatMessage } from "./api";

/** 메시지에 할 수 있는 일. 수정하고 지우는 것은 내 메시지만 되고, 공유한 카드는 누가 올렸든 다시 공유한다 */
export const messageActionsOf = (message: IChatMessage, myId: string) => {
  const isMine = message.authorId === myId;
  const isAlive = !message.deletedAt;
  return {
    canEdit: isAlive && isMine && message.kind === "text",
    canCopy: isAlive && message.kind === "text",
    // 질문을 만들 때 저절로 올라온 카드는 질문을 지울 때 같이 지워진다. 공지사항과 선물은 기록이라 지우지 않는다.
    canDelete: isAlive && isMine && (["text", "game", "photo", "voice"].includes(message.kind) || message.isShared),
    canShare: isAlive && (message.kind === "question" || message.kind === "game"),
  };
};

export const hasMessageMenu = (message: IChatMessage, myId: string) => {
  const { canEdit, canDelete, canShare } = messageActionsOf(message, myId);
  return canEdit || canDelete || canShare;
};
