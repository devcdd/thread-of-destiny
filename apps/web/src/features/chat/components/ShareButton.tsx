import { goUpTo } from "@/app/router";
import type { IChatInput } from "@/features/chat/api";
import { newMessageId } from "@/features/chat/chatState";
import { useSendChatMutation } from "@/features/chat/mutations";
import { Button } from "@/shared/ui/ui";

/** 밸런스게임이나 질문을 채팅에 카드로 올리고 채팅으로 간다. 이미 올린 것도 몇 번이든 다시 올린다 */
export const ShareButton = ({ card, isGhost = false }: { card: Pick<IChatInput, "gameId" | "questionId">; isGhost?: boolean }) => {
  const { mutate } = useSendChatMutation();
  return (
    <Button
      variant={isGhost ? "ghost" : undefined}
      onClick={() => {
        mutate({ id: newMessageId(), ...card });
        goUpTo("/decide");
      }}
    >
      채팅에 공유하기
    </Button>
  );
};
