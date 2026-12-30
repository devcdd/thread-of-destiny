import type { InfiniteData } from "@tanstack/react-query";
import type { IMeetTalk, IMeetTalkPage } from "@/features/pet/api";
import { MEET_LINE_MAX } from "./meetSync";

/** 대화에 한 번에 쓸 수 있는 글자 수. 서버의 meetTalkMaxRunes와 같다 */
export const MEET_TALK_MAX = 100;

/** 캐릭터의 말풍선에 띄울 글. 긴 말은 장면을 덮지 않게 앞만 띄우고, 나머지는 대화에서 읽는다 */
export const bubbleTextOf = (body: string) => {
  const chars = [...body];
  return chars.length <= MEET_LINE_MAX ? body : `${chars.slice(0, MEET_LINE_MAX - 1).join("").trimEnd()}…`;
};

export type TTalkPages = InfiniteData<IMeetTalkPage>;

/** 받아 둔 말을 오래된 것부터 늘어놓는다 */
export const talksOf = (data: TTalkPages | undefined) => (data ? [...data.pages].reverse().flatMap(page => page.talks) : []);

/** 방금 남긴 말을 가장 최근 쪽에 넣는다. 다시 받기로 먼저 와 있으면 한 번만 둔다 */
export const withTalk = (data: TTalkPages, talk: IMeetTalk): TTalkPages => {
  const [latest, ...older] = data.pages;
  if (!latest) return data;
  const talks = [...latest.talks.filter(({ id }) => id !== talk.id), talk].sort((a, b) => a.seq - b.seq);
  return { ...data, pages: [{ ...latest, talks }, ...older] };
};

/** seen까지 본 사람에게 새로 온 상대의 말 수 */
export const unreadOf = (talks: readonly IMeetTalk[], myId: string, seen: number) => talks.filter(({ authorId, seq }) => authorId !== myId && seq > seen).length;
