import { navigate } from "@/app/router";
import { Button } from "@/shared/ui/ui";

/** 답이 갈린 게임을 정하자의 새 질문으로 옮겨서 이야기한다 */
export const TalkButton = ({ gameId, isSmall = false }: { gameId: string; isSmall?: boolean }) => (
  <Button size={isSmall ? "sm" : undefined} variant={isSmall ? "ghost" : undefined} onClick={() => navigate(`/decide/new?game=${gameId}`)}>
    정하자에서 이야기하기
  </Button>
);
