import { useState, type ReactNode } from "react";
import { goUpTo, navigate } from "@/app/router";
import type { IChatMessage } from "@/features/chat/api";
import type { IQuestion } from "@/features/questions/api";
import { inkOf } from "@/shared/lib/colors";
import { formatDateTime } from "@/shared/lib/dates";
import { Button, ChevronIcon } from "@/shared/ui/ui";
import { MessageText } from "./MessageText";

// 길게 이야기한 질문은 최근 것만 먼저 보여 준다.
const RECENT_COUNT = 10;

type TPersonOf = (authorId: string) => { name: string; color: string };

const textOf = ({ kind, body }: IChatMessage) => (kind === "photo" ? "사진" : kind === "voice" ? "음성 메시지" : body);

const TalkList = <T extends { id: string; authorId: string; createdAt: string }>({
  title,
  items,
  personOf,
  onOpen,
  children,
}: {
  title: string;
  items: T[];
  personOf: TPersonOf;
  /** 주면 줄을 눌러서 연다 */
  onOpen?: (item: T) => void;
  children: (item: T) => ReactNode;
}) => {
  const [showsAll, setShowsAll] = useState(false);
  if (items.length === 0) return null;
  const hiddenCount = showsAll ? 0 : Math.max(0, items.length - RECENT_COUNT);
  return (
    <section className="mt-4">
      <h3 className="mb-2 px-1 text-[0.9rem] text-muted">
        {title} <span className="font-bold">{items.length}</span>
      </h3>
      {hiddenCount > 0 && (
        <Button size="sm" className="mb-2" onClick={() => setShowsAll(true)}>
          앞의 대화 {hiddenCount}개 더 보기
        </Button>
      )}
      <ul className="divide-y divide-line rounded-3xl border border-line bg-card px-4">
        {items.slice(hiddenCount).map(item => {
          const { name, color } = personOf(item.authorId);
          const content = (
            <>
              <span className="flex items-center justify-between gap-2 text-[0.8rem] text-muted">
                <span className="min-w-0 truncate font-bold" style={{ color: inkOf(color) }}>
                  {name}
                </span>
                <span className="shrink-0">{formatDateTime(item.createdAt)}</span>
              </span>
              <span className="mt-0.5 block leading-snug break-keep wrap-break-word whitespace-pre-wrap">{children(item)}</span>
            </>
          );
          return (
            <li key={item.id}>
              {onOpen ? (
                <button type="button" onClick={() => onOpen(item)} className="w-full py-2.5 text-left active:opacity-60">
                  {content}
                </button>
              ) : (
                <div className="py-2.5 select-text">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/** 이 질문을 두고 채팅에서 나눈 메시지를 모아 보여 준다. 쓰는 것은 채팅에서만 하고, 채팅이 생기기 전의 대화는 읽기만 한다 */
export const QuestionTalk = ({ question: q, personOf }: { question: IQuestion; personOf: TPersonOf }) => (
  <>
    <button
      type="button"
      onClick={() => goUpTo(`/decide?question=${q.id}`)}
      className="mt-4 flex w-full items-center gap-3 rounded-3xl border border-line bg-card p-4 text-left hover:border-ink/30 active:opacity-70"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-bold">채팅에서 이야기하기</span>
        <span className="mt-0.5 block text-[0.9rem] break-keep text-muted">이 질문을 붙여서 메시지를 보내요</span>
      </span>
      <span className="shrink-0 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
    <TalkList title="채팅에서 나눈 대화" items={q.chats ?? []} personOf={personOf} onOpen={({ id }) => navigate(`/decide?message=${id}`)}>
      {textOf}
    </TalkList>
    <TalkList title="예전 대화" items={q.messages} personOf={personOf}>
      {({ body, editedAt }) => (
        <>
          <MessageText body={body} />
          {editedAt && <span className="ml-1.5 text-[0.75rem] text-muted">수정됨</span>}
        </>
      )}
    </TalkList>
  </>
);
