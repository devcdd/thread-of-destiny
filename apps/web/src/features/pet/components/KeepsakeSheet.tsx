import { useId, useLayoutEffect, useRef, useState } from "react";
import { isUnreadLetter, KEEPSAKES, type IKeepsake, type TKeepsakeKind } from "@/features/pet/meet/keepsakes";
import { useDeleteKeepsakeMutation, useLeaveKeepsakeMutation, useReadLetterMutation } from "@/features/pet/mutations";
import { useMeetKeepsakeCounts, useMeetKeepsakes } from "@/features/pet/queries";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { formatWrittenAt, formatWrittenDay } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { isEnterToHandle } from "@/shared/lib/keyboard";
import { newId } from "@/shared/lib/newId";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CountedTextarea } from "@/shared/ui/CountedTextarea";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { BackIcon, Button, cx, Modal } from "@/shared/ui/ui";
import { KeepsakeIcon } from "./KeepsakeIcons";

interface IWords {
  title: string;
  unit: string;
  write: string;
  formTitle: string;
  placeholder: string;
  hint?: string;
  submit: string;
  working: string;
  /** 누가 언제 뒤에 붙는 말 */
  did: string;
  emptyTitle: string;
  emptyText: string;
  deleteTitle: string;
  deleteText: string;
}

const wordsOf = (kind: TKeepsakeKind, partnerName: string): IWords =>
  ({
    wish: {
      title: "소원 쪽지",
      unit: "장",
      write: "소원 쪽지 쓰기",
      formTitle: "어떤 소원을 빌까요?",
      placeholder: "예: 올해는 같이 바다 보러 가기",
      submit: "달기",
      working: "다는 중",
      did: "달았어요",
      emptyTitle: "아직 달린 쪽지가 없어요",
      emptyText: `첫 소원을 적어서 나무에 달아 보세요. ${josa(partnerName, "이", "가")} 와도 같은 쪽지가 달려 있어요.`,
      deleteTitle: "소원 쪽지를 지울까요?",
      deleteText: `나무에서 떼어 내고, ${partnerName}의 화면에서도 사라져요. 되돌릴 수 없어요.`,
    },
    lock: {
      title: "자물쇠",
      unit: "개",
      write: "자물쇠에 글 쓰기",
      formTitle: "자물쇠에 무엇을 적을까요?",
      placeholder: "예: 내년에도 여기 같이 오기",
      submit: "걸기",
      working: "거는 중",
      did: "걸었어요",
      emptyTitle: "아직 걸린 자물쇠가 없어요",
      emptyText: `둘의 약속을 적어서 첫 자물쇠를 걸어 보세요. ${josa(partnerName, "이", "가")} 와도 같은 자물쇠가 걸려 있어요.`,
      deleteTitle: "자물쇠를 지울까요?",
      deleteText: `철망에서 떼어 내고, ${partnerName}의 화면에서도 사라져요. 되돌릴 수 없어요.`,
    },
    letter: {
      title: "편지",
      unit: "통",
      write: "편지 쓰기",
      formTitle: `${partnerName}에게 편지 쓰기`,
      placeholder: "하고 싶은 말을 적어 주세요",
      hint: "편지가 왔다는 알림만 가고, 쓴 내용은 알림에 보이지 않아요.",
      submit: "보내기",
      working: "보내는 중",
      did: "보냈어요",
      emptyTitle: "아직 주고받은 편지가 없어요",
      emptyText: `첫 편지를 써 보세요. ${josa(partnerName, "이", "가")} 우체통을 열면 읽을 수 있어요.`,
      deleteTitle: "편지를 지울까요?",
      deleteText: `${partnerName}의 우체통에서도 사라져요. 되돌릴 수 없어요.`,
    },
  })[kind];

const BUTTON = "game-key h-12 w-full rounded-full text-[1rem] font-bold [--key:#ffb65c]";

/** 만나기에 남긴 소원 쪽지나 자물쇠, 편지를 둘이 같이 보고 새로 적는 시트. 글을 남기면 onLeft를 부르고 닫힌다 */
export const KeepsakeSheet = ({ kind, partnerName, onLeft, onClose }: { kind: TKeepsakeKind; partnerName: string; onLeft: () => void; onClose: () => void }) => {
  const words = wordsOf(kind, partnerName);
  const query = useMeetKeepsakes(kind);
  const count = useMeetKeepsakeCounts().data?.[kind].count;
  const items = query.data?.pages.flatMap(page => page.items);
  const [isWriting, setIsWriting] = useState(false);
  const [deletingId, setDeletingId] = useState<string>();
  const [readingId, setReadingId] = useState<string>();
  const reading = items?.find(({ id }) => id === readingId);
  const read = useReadLetterMutation();
  const remove = useDeleteKeepsakeMutation(kind);
  const closeRef = useRef<() => void>(undefined);
  const bodyRef = useRef<HTMLDivElement>(null);
  const listTopRef = useRef(0);
  const isReading = !!reading;
  // 읽으러 온 사람에게 쓰기 버튼보다 새 편지가 먼저 보이게 한 통을 위로 올린다.
  const fresh = items?.find(isUnreadLetter);

  // 목록과 편지가 시트의 스크롤을 같이 써서, 편지는 처음부터 보이고 목록은 보던 자리로 돌아오게 한다.
  useLayoutEffect(() => {
    const scroller = bodyRef.current?.parentElement;
    if (scroller) scroller.scrollTop = isReading ? 0 : listTopRef.current;
  }, [isReading]);

  const openLetter = (letter: IKeepsake) => {
    haptic("selection");
    listTopRef.current = bodyRef.current?.parentElement?.scrollTop ?? 0;
    setReadingId(letter.id);
    if (isUnreadLetter(letter)) read.mutate(letter.id);
    else read.reset();
  };
  const write = () => {
    haptic("selection");
    setIsWriting(true);
  };

  return (
    <>
      <BottomSheet label={words.title} onClose={onClose} onBack={reading && (() => setReadingId(undefined))}>
        {close => {
          closeRef.current = close;
          return reading ? (
            <div ref={bodyRef}>
              <LetterView
                letter={reading}
                partnerName={partnerName}
                error={read.error}
                onRetry={() => read.mutate(reading.id)}
                onBack={() => setReadingId(undefined)}
                onWrite={write}
                onDelete={() => setDeletingId(reading.id)}
              />
            </div>
          ) : (
            <div ref={bodyRef}>
              <div className="sticky top-0 z-10 -mx-4 bg-card px-5 pb-3">
                <div className="flex items-baseline justify-between gap-3 pb-2.5">
                  <h2 className="text-[1.05rem] font-bold">{words.title}</h2>
                  {!!count && (
                    <p className="text-[0.95rem] font-bold text-muted tabular-nums">
                      <span className="text-[1.25rem] text-ink">{count}</span>
                      {words.unit}
                    </p>
                  )}
                </div>
                {fresh && (
                  <div className="game-tile mb-2.5 game-corner">
                    <LetterRow letter={fresh} partnerName={partnerName} onOpen={() => openLetter(fresh)} />
                  </div>
                )}
                <button type="button" onClick={write} className={BUTTON}>
                  {words.write}
                </button>
              </div>
              {!items ? (
                <LoadState query={query} />
              ) : items.length === 0 ? (
                <div className="flex items-center gap-3 px-1 pt-1 pb-3">
                  <KeepsakeIcon kind={kind} id="3" className="size-18 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[1rem] font-bold break-keep">{words.emptyTitle}</p>
                    <p className="mt-0.5 text-[0.85rem] leading-snug break-keep wrap-break-word text-muted">{words.emptyText}</p>
                  </div>
                </div>
              ) : (
                <>
                  <ul className="flex flex-col gap-2 px-1 pt-0.5">
                    {items.filter(item => item !== fresh).map(item => (
                      <li key={item.id} className="game-tile game-corner">
                        {kind === "letter" ? (
                          <LetterRow letter={item} partnerName={partnerName} onOpen={() => openLetter(item)} />
                        ) : (
                          <div className="flex min-h-15 items-center gap-2.5 py-2 pr-1.5 pl-2.5">
                            <KeepsakeIcon kind={kind} id={item.id} className="size-11 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[0.98rem] leading-snug font-bold break-keep wrap-break-word select-text">{item.body}</p>
                              <p className="mt-0.5 text-[0.78rem] break-keep wrap-break-word text-muted">
                                {item.mine ? "내가" : josa(partnerName, "이", "가")} {formatWrittenDay(item.createdAt)}에 {words.did}
                              </p>
                            </div>
                            {item.mine && <DeleteButton label={`${item.body} 지우기`} onClick={() => setDeletingId(item.id)} />}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  <LoadMore query={query} />
                </>
              )}
            </div>
          );
        }}
      </BottomSheet>
      {/* 시트는 transform으로 움직여서, 안에 두면 창이 화면이 아니라 시트에 맞춰 놓인다. */}
      {isWriting && (
        <KeepsakeForm
          kind={kind}
          words={words}
          onLeft={() => {
            onLeft();
            setIsWriting(false);
            closeRef.current?.();
          }}
          onClose={() => setIsWriting(false)}
        />
      )}
      {deletingId && (
        <ConfirmDialog
          title={words.deleteTitle}
          description={words.deleteText}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await remove.mutateAsync(deletingId);
            haptic("light");
            setReadingId(undefined);
          }}
          onClose={() => setDeletingId(undefined)}
        />
      )}
    </>
  );
};

const DeleteButton = ({ label, onClick }: { label?: string; onClick: () => void }) => (
  <button type="button" aria-label={label} onClick={onClick} className="h-11 shrink-0 rounded-full px-2.5 text-[0.82rem] font-bold text-muted active:opacity-60">
    지우기
  </button>
);

const LetterRow = ({ letter, partnerName, onOpen }: { letter: IKeepsake; partnerName: string; onOpen: () => void }) => {
  const isNew = isUnreadLetter(letter);
  const partner = josa(partnerName, "이", "가");
  return (
    <button type="button" onClick={onOpen} className={cx("flex min-h-15 w-full items-center gap-2.5 game-corner py-2 pr-3 pl-2.5 text-left active:opacity-70", isNew && "game-float game-tile [--tile:#ffe1e9]")}>
      <KeepsakeIcon kind="letter" id={letter.id} isOpened={letter.readAt !== undefined} className="size-11 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className={cx("line-clamp-2 text-[0.98rem] leading-snug break-keep wrap-break-word", isNew && "font-bold")}>{isNew ? "새 편지가 왔어요" : letter.body}</span>
        <span className="mt-0.5 block text-[0.78rem] break-keep wrap-break-word text-muted">
          {letter.mine ? "내가" : partner} {formatWrittenDay(letter.createdAt)}에 보냈어요
          {letter.mine && <span className="block">{letter.readAt ? `${partner} 읽었어요` : `${partner} 아직 안 읽었어요`}</span>}
        </span>
      </span>
      {isNew && <span className="game-key shrink-0 rounded-full px-3 text-[0.82rem] leading-7 font-bold [--key:#ffb65c]">열기</span>}
    </button>
  );
};

/** 편지 한 통. 받은 편지는 여는 동안 잠깐 내용이 없다 */
const LetterView = ({
  letter,
  partnerName,
  error,
  onRetry,
  onBack,
  onWrite,
  onDelete,
}: {
  letter: IKeepsake;
  partnerName: string;
  error: Error | null;
  onRetry: () => void;
  onBack: () => void;
  onWrite: () => void;
  onDelete: () => void;
}) => {
  const partner = josa(partnerName, "이", "가");
  return (
    <div className="pb-1">
      <div className="flex items-center gap-1 pb-2">
        <button type="button" aria-label="편지 목록" onClick={onBack} className="-ml-1.5 flex size-11 shrink-0 items-center justify-center rounded-full active:opacity-60">
          <BackIcon />
        </button>
        <h2 className="min-w-0 truncate text-[1.05rem] font-bold">{letter.mine ? "내가 쓴 편지" : `${partner} 보낸 편지`}</h2>
      </div>
      <div className="game-tile game-corner mx-1 min-h-40 px-4.5 py-4">
        {letter.body !== undefined ? (
          <p className="text-[1rem] leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text">{letter.body}</p>
        ) : (
          <LoadState query={{ error, isFetching: !error, refetch: onRetry }} loadingText="편지를 여는 중" className="py-10" />
        )}
      </div>
      <p className="px-2 pt-2 text-[0.8rem] leading-relaxed break-keep text-muted">
        {formatWrittenAt(letter.createdAt)}에 {letter.mine ? "보냈어요" : "왔어요"}
        {letter.mine && <span className="block">{letter.readAt ? `${partner} ${formatWrittenAt(letter.readAt)}에 읽었어요` : `${partner} 아직 안 읽었어요`}</span>}
      </p>
      {letter.mine ? (
        <div className="flex justify-end pt-1">
          <DeleteButton onClick={onDelete} />
        </div>
      ) : (
        <div className="px-1 pt-3">
          <button type="button" onClick={onWrite} className={BUTTON}>
            편지 쓰기
          </button>
        </div>
      )}
    </div>
  );
};

const KeepsakeForm = ({ kind, words, onLeft, onClose }: { kind: TKeepsakeKind; words: IWords; onLeft: () => void; onClose: () => void }) => {
  const [text, setText] = useState("");
  const [attempt, setAttempt] = useState<{ id: string; body?: string }>(() => ({ id: newId() }));
  const leave = useLeaveKeepsakeMutation(kind);
  const isLetter = kind === "letter";
  const body = text.trim();
  const submit = () => {
    if (!body || leave.isPending) return;
    // 답만 못 받고 이미 남았을 수 있어서 같은 글은 같은 id로 다시 보낸다. 고친 글까지 그 id로 보내면 서버가 앞의 글을 돌려주고 고친 글은 버린다.
    const next = { id: attempt.body === undefined || attempt.body === body ? attempt.id : newId(), body };
    setAttempt(next);
    leave.mutate(next, {
      onSuccess: () => {
        haptic("success");
        onLeft();
      },
      onError: () => haptic("error"),
    });
  };
  // 낮은 화면에서 키보드가 올라오면 아래에 붙인 버튼이 남은 높이를 다 써서 입력칸이 사라진다. 그런 화면에서는 입력칸 옆에 둔다.
  const isShort = useMediaQuery("(max-height: 600px)");
  const formId = useId();
  const submitButton = (
    <Button type="submit" form={formId} variant="primary" size="lg" disabled={!body || leave.isPending} className={isShort ? undefined : "w-full"}>
      {leave.isPending ? words.working : words.submit}
    </Button>
  );
  return (
    <Modal label={words.write} title={words.formTitle} footer={isShort ? undefined : submitButton} isDirty={body !== ""} dismissible={!leave.isPending} onClose={onClose} className="lying:max-w-xl">
      <form
        id={formId}
        onSubmit={event => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex items-start gap-2">
          {!isLetter && <KeepsakeIcon kind={kind} id={attempt.id} className={cx("-ml-1.5 size-14 shrink-0", isShort && "max-[359px]:hidden")} />}
          <div className="min-w-0 flex-1">
            <CountedTextarea
              aria-label={words.title}
              autoFocus
              value={text}
              rows={{ wish: 3, lock: 2, letter: isShort ? 6 : 9 }[kind]}
              maxLength={KEEPSAKES[kind].maxLength}
              placeholder={words.placeholder}
              enterKeyHint={isLetter ? "enter" : "done"}
              onKeyDown={event => {
                if (isLetter || !isEnterToHandle(event.nativeEvent)) return;
                event.preventDefault();
                event.currentTarget.blur();
              }}
              onChange={event => setText(isLetter ? event.target.value : event.target.value.replace(/\s*\n\s*/g, " "))}
              className="w-full resize-none rounded-2xl border-[1.5px] border-(--game-line) bg-paper px-3.5 py-2.5 text-base leading-relaxed outline-none placeholder:text-ink/65 focus-visible:ring-2 focus-visible:ring-[#f5a55a]"
            />
          </div>
          {isShort && submitButton}
        </div>
        {words.hint && <p className="mt-1 px-0.5 text-[0.8rem] leading-snug break-keep text-muted">{words.hint}</p>}
        {leave.error && (
          <p role="alert" className="mt-2 px-0.5 text-[0.85rem] break-keep text-thread">
            {errorText(leave.error)}
          </p>
        )}
      </form>
    </Modal>
  );
};
