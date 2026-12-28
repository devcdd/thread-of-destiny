import { goUpTo } from "@/app/router";
import { goBack, underPath } from "@/app/screenStack";

const LIST_PATHS = ["/decide", "/decide/questions", "/decide/questions?view=archived"];

/**
 * 질문 화면에서 목록으로 돌아간다. 목록이나 채팅의 카드에서 들어왔으면 그사이 보관하거나 꺼냈어도 들어온 곳으로 뒤로 간다.
 * 알림이나 다른 화면에서 건너왔으면 지금 질문이 있는 목록으로 올라간다
 */
export const backToQuestionList = (archived: boolean) => {
  const under = underPath();
  if (under !== undefined && LIST_PATHS.includes(under)) goBack();
  else goUpTo(archived ? "/decide/questions?view=archived" : "/decide/questions");
};
