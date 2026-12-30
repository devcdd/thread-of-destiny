import { Fragment, memo } from "react";
import type { IChatMessage } from "@/features/chat/api";
import { attachedQuestionOf, outgoingQuestionOf } from "@/features/chat/attachedQuestion";
import type { CHAT_SIZES } from "@/features/chat/chatSize";
import type { IOutgoing } from "@/features/chat/chatState";
import type { TChatEffect } from "@/features/chat/effects/chatEffects";
import { replyToOf } from "@/features/chat/reply";
import { isSoloEmoji } from "@/features/chat/soloEmoji";
import { chatLayoutOf, messageMetaOf } from "@/features/questions/chatLayout";
import { MessageText } from "@/features/questions/components/MessageText";
import { fillOf } from "@/shared/lib/colors";
import { formatDayLabel } from "@/shared/lib/dates";
import { Button, cx, HeartIcon, TAP_AREA, TAP_AREA_Y } from "@/shared/ui/ui";
import { AttachedQuestionLabel } from "./AttachedQuestion";
import { GameCard, GiftCard, GoneCard, NoticeCard, QuestionCard } from "./ChatCards";
import { EffectIcon } from "./ChatIcons";
import { OutgoingPhoto, OutgoingVoice, PhotoBubble, VoiceBubble } from "./ChatMedia";
import { MessageRow } from "./MessageRow";
import { ReplyQuote } from "./ReplyQuote";

interface IPerson {
  name: string;
  color: string;
}

interface IMessageListProps {
  messages: readonly IChatMessage[];
  /** 보내는 중이거나 보내지 못한 메시지. 맨 아래에 보인다 */
  outbox: readonly IOutgoing[];
  people: { mine: IPerson; partner: IPerson };
  myId: string;
  partnerReadSeq: number;
  size: (typeof CHAT_SIZES)[number];
  onOpen: (opened: { name: "notice" } | { name: "photo"; photoId: string } | { name: "menu"; id: string }) => void;
  onReply: (id: string) => void;
  onLike: (input: { id: string; liked: boolean }) => void;
  onPlay: (effect: TChatEffect) => void;
  onGoTo: (id: string) => void;
  onResend: (outgoing: IOutgoing) => void;
  onDrop: (id: string) => void;
}

export const messageElementId = (id: string) => `chat-${id}`;

/**
 * 채팅의 메시지 목록. 지난 대화를 많이 받아 두면 다시 그리는 데 오래 걸려서, 입력칸에 글자를 칠 때는 그리지 않게 memo로 감싼다.
 * 넘기는 배열과 객체, 함수가 그릴 때마다 새로 만들어지면 memo가 소용없다
 */
export const MessageList = memo(({ messages, outbox, people, myId, partnerReadSeq, size, onOpen, onReply, onLike, onPlay, onGoTo, onResend, onDrop }: IMessageListProps) => {
  const entries = [
    ...messages.map(message => ({ message, outgoing: undefined, id: message.id, authorId: message.authorId, createdAt: message.createdAt, questionId: attachedQuestionOf(message) })),
    ...outbox.map(outgoing => ({ message: undefined, outgoing, id: outgoing.id, authorId: myId, createdAt: outgoing.createdAt, questionId: outgoingQuestionOf(outgoing) })),
  ];
  const layout = chatLayoutOf(entries);
  const personOf = (authorId: string) => (authorId === myId ? people.mine : people.partner);

  const contentOf = (message: IChatMessage) => {
    if (message.kind === "question") return message.questionId && !message.deletedAt ? <QuestionCard id={message.questionId} partnerName={people.partner.name} /> : <GoneCard text="지운 질문이에요" />;
    if (message.deletedAt) return <GoneCard text="삭제된 메시지입니다" />;
    if (message.kind === "game") return message.gameId && <GameCard id={message.gameId} me={people.mine} partner={people.partner} />;
    if (message.kind === "gift") {
      const isMine = message.authorId === myId;
      const [from, to] = isMine ? [people.mine, people.partner] : [people.partner, people.mine];
      return <GiftCard items={message.giftItems ?? []} note={message.body} from={from.name} to={to.name} isMine={isMine} />;
    }
    if (message.kind === "notice") return <NoticeCard body={message.body} onOpen={() => onOpen({ name: "notice" })} />;
    const { photo, voice } = message;
    if (photo) return <PhotoBubble photo={photo} scale={size.scale} onOpen={() => onOpen({ name: "photo", photoId: photo.id })} />;
    if (voice) return <VoiceBubble {...voice} color={personOf(message.authorId).color} />;
    return <Bubble body={message.body} color={personOf(message.authorId).color} />;
  };
  const outgoingContentOf = (outgoing: IOutgoing) => {
    const { gameId, questionId, photo, voice, body, status } = outgoing;
    const isDim = status === "sending";
    if (gameId) return <GameCard id={gameId} me={people.mine} partner={people.partner} />;
    if (questionId && !outgoingQuestionOf(outgoing)) return <QuestionCard id={questionId} partnerName={people.partner.name} />;
    if (photo) return <OutgoingPhoto file={photo} isDim={isDim} />;
    if (voice) return <OutgoingVoice recording={voice} color={people.mine.color} isDim={isDim} />;
    return <Bubble body={body ?? ""} color={people.mine.color} isDim={isDim} />;
  };

  return (
    <ul className={cx("mt-2 flex flex-col", size.id === "small" ? "gap-1" : "gap-1.5")} style={{ fontSize: `${size.scale}rem` }}>
      {entries.map(({ id, authorId, message, outgoing, questionId: attachedId }, index) => {
        const isMine = authorId === myId;
        const { day, showTime } = layout[index]!;
        const meta = message && messageMetaOf(message, showTime);
        // 같은 질문을 두고 이어 말하면 첫 말풍선에만 적는다.
        const labelId = day || entries[index - 1]?.questionId !== attachedId ? attachedId : undefined;
        const isUnread = isMine && message && !message.deletedAt && message.seq > partnerReadSeq;
        const shownEffect = message && !message.deletedAt ? message.effect : undefined;
        const canAct = message && !message.deletedAt;
        const openMenu = () => onOpen({ name: "menu", id });
        const like = (liked: boolean) => {
          if (message && message.liked !== liked) onLike({ id, liked });
        };
        const originalId = message ? message.replyTo?.id : outgoing.replyToId;
        // 받아 둔 메시지면 그것을 보여 준다. 방금 수정하거나 지운 것이 답장 위에도 바로 바뀐다.
        const original = originalId ? messages.find(item => item.id === originalId) : undefined;
        const replyTo = original ? replyToOf(original) : message?.replyTo;
        return (
          <Fragment key={id}>
            {day && (
              <li className="my-2 flex items-center gap-2 text-[0.8em] text-muted">
                <span aria-hidden className="h-px flex-1 bg-line" />
                {formatDayLabel(day)}
                <span aria-hidden className="h-px flex-1 bg-line" />
              </li>
            )}
            <li id={messageElementId(id)} className={cx("flex flex-col", isMine ? "items-end" : "items-start")}>
              {labelId && <AttachedQuestionLabel id={labelId} />}
              {replyTo && <ReplyQuote replyTo={replyTo} person={personOf(replyTo.authorId)} onOpen={() => onGoTo(replyTo.id)} />}
              <MessageRow
                isMine={isMine}
                onHold={canAct ? openMenu : undefined}
                onReply={canAct ? () => onReply(id) : undefined}
                onDoubleTap={canAct && !isMine ? () => like(true) : undefined}
                side={
                  <>
                    {canAct && message.liked && <Heart onDrop={isMine ? undefined : () => like(false)} />}
                    {isUnread && (
                      <span className="shrink-0 px-0.5 font-sans text-[0.75em] font-bold text-thread">
                        <span aria-hidden>1</span>
                        <span className="sr-only">아직 읽지 않았어요</span>
                      </span>
                    )}
                    {/* 키보드와 스크린 리더로는 길게 누를 수 없어서, 초점이 왔을 때만 보이는 버튼을 둔다. */}
                    {canAct && (
                      <button
                        type="button"
                        onClick={openMenu}
                        className="sr-only focus-visible:not-sr-only focus-visible:shrink-0 focus-visible:rounded-full focus-visible:border focus-visible:border-line focus-visible:px-2 focus-visible:text-[0.75em] focus-visible:text-muted"
                      >
                        메시지 메뉴
                      </button>
                    )}
                  </>
                }
              >
                {message ? contentOf(message) : outgoingContentOf(outgoing)}
              </MessageRow>
              {shownEffect && (
                <button
                  type="button"
                  onClick={() => onPlay(shownEffect)}
                  className={cx("mt-1 flex h-7 items-center gap-1 rounded-full border border-line bg-card pr-2.5 pl-1.5 text-[0.75em] text-muted active:opacity-60", TAP_AREA_Y)}
                >
                  <EffectIcon effect={shownEffect} className="size-4" />
                  다시 보기
                </button>
              )}
              {meta && <span className="mt-0.5 px-1 text-[0.75em] text-muted">{meta}</span>}
              {outgoing?.status === "failed" && (
                <span role="alert" className="mt-1 flex items-center gap-1 text-[0.8rem] text-thread">
                  보내지 못했어요
                  <Button size="sm" onClick={() => onResend(outgoing)}>
                    다시 보내기
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDrop(id)}>
                    지우기
                  </Button>
                </span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
});

const Bubble = ({ body, color, isDim = false }: { body: string; color: string; isDim?: boolean }) =>
  isSoloEmoji(body) ? (
    <p className={cx("text-[2.75em] leading-tight transition-opacity select-text", isDim && "opacity-60")}>{body}</p>
  ) : (
    <p
      className={cx("max-w-[80%] min-w-0 rounded-2xl px-[0.875em] py-[0.5em] leading-snug break-keep wrap-break-word whitespace-pre-wrap transition-opacity select-text", isDim && "opacity-60")}
      style={fillOf(color)}
    >
      <MessageText body={body} />
    </p>
  );

/** 말풍선 옆의 하트. 내가 누른 하트면 onDrop으로 뺀다 */
const Heart = ({ onDrop }: { onDrop?: () => void }) => {
  const icon = <HeartIcon filled className="size-[1.1em] animate-[like-pop_220ms_ease-out]" />;
  if (!onDrop)
    return (
      <span className="shrink-0 py-0.5 text-thread">
        {icon}
        <span className="sr-only">상대가 하트를 눌렀어요</span>
      </span>
    );
  return (
    <button type="button" aria-label="하트 빼기" onClick={onDrop} className={cx("shrink-0 px-1 py-0.5 text-thread active:opacity-60", TAP_AREA)}>
      {icon}
    </button>
  );
};
