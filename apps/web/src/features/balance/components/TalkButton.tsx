import { newMessageId } from "@/features/chat/chatState";
import { useSendChatMutation } from "@/features/chat/mutations";
import { goUpTo } from "@/app/router";
import { Button } from "@/shared/ui/ui";

/** 답이 갈린 게임을 채팅에 카드로 올리고 채팅으로 가서 이야기한다 */
export const TalkButton = ({ gameId, isSmall = false }: { gameId: string; isSmall?: boolean }) => {
  const { mutate } = useSendChatMutation();
  return (
    <Button
      size={isSmall ? "sm" : undefined}
      variant={isSmall ? "ghost" : undefined}
      onClick={() => {
        mutate({ id: newMessageId(), gameId });
        goUpTo("/decide");
      }}
    >
      채팅에서 이야기하기
    </Button>
  );
};
