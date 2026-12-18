import { useEffect, useMemo, useRef, useState } from "react";
import { type IEntryDraft, type IEntryPhotoChange, type IPhoto } from "@/features/diary/api";
import { formatDayLabel, formatTime } from "@/shared/lib/dates";
import { useDraftPhotos } from "@/features/diary/draftPhotos";
import { useDraft } from "@/shared/lib/drafts";
import { haptic } from "@/shared/lib/haptics";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { useDeleteEntryDraftMutation } from "@/features/diary/mutations";
import { decodeRich, encodeRich, lengthOf, sameRich, trimRich, type IRichText, type TMarkType } from "@/features/diary/richText";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CharCount, ENTRY_MAX_LENGTH } from "@/shared/ui/CountedTextarea";
import { PhotoPicker } from "./Photos";
import { FormatBar, RichTextInput, type IRichTextInputHandle } from "./RichTextInput";
import { useToast } from "@/shared/ui/Toast";
import { Button, CloseIcon, cx, KeyboardHideIcon, TAP_AREA_Y, useScrollLock } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { ApiError } from "@/shared/api/client";
import { copyText } from "@/shared/lib/nativeApp";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";

const NO_PHOTOS: IPhoto[] = [];

const richOf = (draft: IEntryDraft): IRichText => ({ body: draft.body, marks: draft.marks ?? [] });

// 작은 글자 버튼. 음수 여백으로 줄 높이는 두고 누르는 자리만 넓힌다.
const TEXT_BUTTON = cx("-my-2 px-1 py-2 hover:text-ink active:opacity-60", TAP_AREA_Y);
// 안내 줄 안의 밑줄 글자 버튼
const NOTICE_BUTTON = cx("-my-2 px-1 py-2 font-bold underline underline-offset-2 active:opacity-60", TAP_AREA_Y);

/**
 * 끄적끄적 글을 쓰고 고치는 화면. 휴대폰에서는 화면 전체를, PC에서는 가운데 큰 패널을 쓴다.
 * 새 글은 닫아도 쓰던 내용이 기기에 남고, 고치는 글(onSaveDraft가 없을 때)은 닫으면 고친 내용을 버린다
 */
export const EntryEditor = ({
  draftKey,
  day,
  today,
  initial,
  photos = NO_PHOTOS,
  draftPhotos,
  submitLabel,
  placeholder,
  onSubmit,
  onClose,
  savedDraft = null,
  onSaveDraft,
  onDiscardDraft,
  question,
}: {
  /** 쓰던 글을 브라우저에 남겨 둘 이름 */
  draftKey: string;
  day: string;
  today: string;
  /** 고치는 글. 새 글이면 빈 글 */
  initial: IRichText;
  /** 고치는 글에 이미 붙은 사진 */
  photos?: IPhoto[];
  /** 그날 미리 올려 둔 사진 */
  draftPhotos: IPhoto[];
  submitLabel: string;
  placeholder: string;
  onSubmit: (text: IRichText, photos: IEntryPhotoChange) => Promise<void>;
  onClose: () => void;
  /** 서버에 임시저장해 둔 글. 이 기기에 남은 글이 더 나중 것이면 그쪽을 보여 준다 */
  savedDraft?: IEntryDraft | null;
  /** 주면 임시저장 버튼을 보여 준다. 사진은 고르는 대로 올라가서 따로 임시저장하지 않는다 */
  onSaveDraft?: (text: IRichText) => Promise<IEntryDraft>;
  onDiscardDraft?: () => Promise<void>;
  /** 그날 오늘의 질문. 주면 머리에 답하기 체크를 두고, 켜면 질문을 머리 아래에 보여 준다 */
  question?: { text: string; answers: boolean; onAnswersChange: (answers: boolean) => void };
}) => {
  useScrollLock();
  const [encoded, setEncoded, clearLocal] = useDraft(
    draftKey,
    encodeRich(savedDraft ? richOf(savedDraft) : initial),
    savedDraft ? Date.parse(savedDraft.savedAt) : undefined,
  );
  const text = useMemo(() => decodeRich(encoded), [encoded]);
  // 입력칸은 처음 값만 받아서, 불러오기나 비우기처럼 밖에서 내용을 바꿀 때는 새로 만든다.
  const [inputKey, setInputKey] = useState(0);
  const replaceText = (next: IRichText) => {
    setEncoded(encodeRich(next));
    setInputKey(key => key + 1);
  };
  const inputRef = useRef<IRichTextInputHandle>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // 키보드가 올라오거나 아래에 안내 줄이 생겨 본문이 줄어들면, 커서가 있던 줄이 가려지지 않게 따라간다.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let lastHeight = scroller.clientHeight;
    const observer = new ResizeObserver(() => {
      const height = scroller.clientHeight;
      if (height < lastHeight) inputRef.current?.revealCaret(scroller);
      lastHeight = height;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);
  const [active, setActive] = useState<TMarkType[]>([]);
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([]);
  const [saved, setSaved] = useState(savedDraft);
  // 화면을 열어 둔 사이 다른 기기에서 새로 임시저장한 글. 쓰던 게 없으면 바로 받고, 있으면 불러올지 묻는다.
  const [seenRemoteAt, setSeenRemoteAt] = useState(savedDraft?.savedAt);
  const [incoming, setIncoming] = useState<IEntryDraft>();
  if (savedDraft && savedDraft.savedAt !== seenRemoteAt) {
    setSeenRemoteAt(savedDraft.savedAt);
    if (sameRich(text, richOf(savedDraft))) {
      // 이 화면에서 임시저장한 글이 다시 들어온 것이라 안내 없이 저장 시각만 맞춘다.
      setSaved(savedDraft);
    } else if (!saved || Date.parse(savedDraft.savedAt) > Date.parse(saved.savedAt)) {
      const isUntouched = !text.body.trim() || sameRich(text, saved ? richOf(saved) : initial);
      if (isUntouched) {
        replaceText(richOf(savedDraft));
        setSaved(savedDraft);
      } else {
        setIncoming(savedDraft);
      }
    }
  }
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [dialog, setDialog] = useState<"discard-draft" | "discard-edit">();
  const deleteDraft = useDeleteEntryDraftMutation(day);
  const [error, setError] = useState<string>();
  // 쓴 날이 지났거나 이용권이 없어 저장이 거절되면(403) 다시 눌러도 안 되니 쓰던 글을 복사할 길을 둔다.
  const [isRejected, setIsRejected] = useState(false);
  const toast = useToast();
  const draftPhotoState = useDraftPhotos(day, draftPhotos, setError);
  const isUploading = draftPhotoState.tiles.some(tile => tile.status === "uploading");
  const trimmed = trimRich(text);
  const isBlank = !trimmed.body;
  const isTooLong = lengthOf(trimmed.body) > ENTRY_MAX_LENGTH;
  const isEdit = !onSaveDraft;
  const isEdited = isEdit && (!sameRich(text, initial) || removedPhotoIds.length > 0 || draftPhotoState.tiles.length > 0);

  const submit = () => {
    if (draftPhotoState.tiles.some(tile => tile.status === "failed")) {
      haptic("warning");
      setError("올리지 못한 사진이 있어요. 다시 올리거나 빼고 남겨 주세요.");
      return;
    }
    setIsSaving(true);
    setError(undefined);
    setIsRejected(false);
    onSubmit(trimmed, { removePhotoIds: removedPhotoIds, draftPhotoIds: draftPhotoState.tiles.flatMap(tile => (tile.photo ? [tile.photo.id] : [])) })
      .then(clearLocal)
      .catch(reason => {
        setError(errorText(reason));
        setIsRejected(reason instanceof ApiError && reason.status === 403);
      })
      .finally(() => setIsSaving(false));
  };
  const copyWriting = () => {
    copyText(trimmed.body).then(
      () => toast("쓰던 글을 복사했어요"),
      () => toast("복사하지 못했어요. 본문을 길게 눌러 골라 주세요", "error"),
    );
  };
  const saveDraft = () => {
    if (!onSaveDraft) return;
    setIsSavingDraft(true);
    setError(undefined);
    onSaveDraft(trimmed)
      .then(next => {
        setSaved(next);
        toast("임시저장했어요");
      })
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsSavingDraft(false));
  };
  const close = () => {
    if (isSaving) return;
    if (isEdited) {
      setDialog("discard-edit");
      return;
    }
    if (isEdit) clearLocal();
    onClose();
  };
  const isKeyboardOpen = useKeyboardOpen();
  const hasDialog = dialog !== undefined;
  // 안쪽 확인 창이 열려 있으면 그 창이 Esc를 받는다.
  useEscapeKey(close, !hasDialog);

  const label = isEdit ? "글 고치기" : "글쓰기";
  return (
    <div
      className="fixed inset-0 z-[45] flex motion-safe:animate-[fade-in_150ms_ease-out] items-start justify-center overscroll-contain bg-card sm:bg-black/40 sm:pt-[6dvh] dark:sm:bg-black/60"
      onMouseDown={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal
        aria-label={label}
        // 키보드가 올라오면 --kb만큼 줄여서 서식 막대가 키보드 바로 위에 온다.
        className="flex h-[calc(100dvh-var(--kb,0px))] w-full flex-col bg-card pt-[env(safe-area-inset-top)] sm:h-[min(46rem,calc(88dvh-var(--kb,0px)))] sm:max-w-2xl sm:overflow-hidden sm:rounded-3xl sm:border sm:border-line sm:pt-0 sm:shadow-lg sm:shadow-ink/5"
      >
        <header className="flex shrink-0 items-center gap-1 border-b border-line py-1.5 pr-3 pl-1.5">
          <button
            type="button"
            aria-label={isKeyboardOpen ? "키보드 내리기" : "닫기"}
            // 누르는 순간 입력칸이 포커스를 잃으면 키보드가 먼저 내려가서, 손을 뗄 때 이 버튼이 닫기로 바뀌어 있다.
            onMouseDown={event => {
              if (isKeyboardOpen) event.preventDefault();
            }}
            onClick={() => {
              if (!isKeyboardOpen) return close();
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
            }}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink active:opacity-60"
          >
            {isKeyboardOpen ? <KeyboardHideIcon /> : <CloseIcon />}
          </button>
          {question ? (
            <>
              <h2 className="sr-only">
                {formatDayLabel(day, today)} {label}
              </h2>
              <QuestionCheckbox
                label={day === today ? "오늘의 질문 답하기" : "이 날 질문 답하기"}
                checked={question.answers}
                onChange={question.onAnswersChange}
              />
            </>
          ) : (
            <h2 className="min-w-0 flex-1 truncate font-bold">
              {formatDayLabel(day, today)}
              <span className="sr-only"> {label}</span>
            </h2>
          )}
          {onSaveDraft && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isSaving || isSavingDraft || isBlank || isTooLong || Boolean(saved && sameRich(trimmed, richOf(saved)))}
              onClick={saveDraft}
            >
              {isSavingDraft ? "임시저장하는 중" : "임시저장"}
            </Button>
          )}
          <Button variant="primary" disabled={isSaving || isSavingDraft || isUploading || isBlank || isTooLong} onClick={submit}>
            {isUploading ? "사진 올리는 중" : isSaving ? "저장하는 중" : submitLabel}
          </Button>
        </header>
        {question?.answers && (
          <p className="shrink-0 border-b border-thread/15 bg-thread/10 px-4 py-1.5 text-[0.9rem] leading-snug break-keep">
            <span className="font-bold text-thread">Q.</span>
            <span className="sr-only">{day === today ? "오늘의 질문" : `${formatDayLabel(day, today)} 질문`}</span> {question.text}
          </p>
        )}
        <div
          ref={scrollerRef}
          data-keeps-keyboard
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-3"
          onClick={event => {
            if (event.target === event.currentTarget) inputRef.current?.focusEnd();
          }}
        >
          <RichTextInput
            key={inputKey}
            ref={inputRef}
            aria-label="끄적끄적"
            autoFocus
            initial={text}
            placeholder={placeholder}
            onChange={next => setEncoded(encodeRich(next))}
            onActiveChange={setActive}
            // 16px보다 작으면 iOS가 입력할 때 화면을 확대한다.
            // 글이 짧아도 본문이 1px은 스크롤되게 해서, 본문을 끌 때 화면 전체가 아니라 본문이 받게 한다.
            className="min-h-[calc(100%+1px)] shrink-0 text-[max(1rem,16px)] leading-relaxed"
          />
        </div>
        <div className="flex shrink-0 flex-col gap-2 px-4 pt-1 pb-2">
          {incoming && (
            <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-thread/10 px-3 py-2 text-[0.8rem] text-thread">
              <span>다른 기기에서 {formatTime(incoming.savedAt)}에 임시저장한 글이 있어요</span>
              <button
                type="button"
                className={NOTICE_BUTTON}
                onClick={() => {
                  replaceText(richOf(incoming));
                  setSaved(incoming);
                  setIncoming(undefined);
                }}
              >
                불러오기
              </button>
            </p>
          )}
          {error && (
            <p className="flex flex-wrap items-center gap-x-2 text-[0.85rem] break-keep text-thread">
              <span>{error}</span>
              {isRejected && !isBlank && (
                <button type="button" className={NOTICE_BUTTON} onClick={copyWriting}>
                  쓰던 글 복사하기
                </button>
              )}
            </p>
          )}
          {isTooLong && <p className="text-[0.85rem] text-thread">{ENTRY_MAX_LENGTH}자까지 남길 수 있어요. 조금 줄여 주세요.</p>}
          <PhotoPicker
            existing={photos}
            removedIds={removedPhotoIds}
            onRemoveExisting={photoId => setRemovedPhotoIds(current => [...current, photoId])}
            drafts={draftPhotoState}
            onError={setError}
          />
          {saved && (
            <p className="flex items-center gap-2 text-[0.8rem] text-muted">
              <span>{formatTime(saved.savedAt)}에 임시저장함</span>
              {onDiscardDraft && (
                <button type="button" onClick={() => setDialog("discard-draft")} className={TEXT_BUTTON}>
                  지우기
                </button>
              )}
            </p>
          )}
        </div>
        {/* 키보드가 올라와 있으면 홈 막대 여백은 키보드 밑에 가려서 빼 준다. */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-2 pt-1 pb-[max(0.25rem,calc(env(safe-area-inset-bottom)-var(--kb,0px)))] sm:pb-1">
          <FormatBar active={active} onToggle={type => inputRef.current?.toggle(type)} />
          <CharCount length={lengthOf(text.body)} className="pr-2" />
        </div>
      </div>
      {dialog === "discard-draft" && onDiscardDraft && (
        <ConfirmDialog
          title="임시저장한 글을 지울까요?"
          description="지금 쓰던 내용과 올려 둔 사진도 함께 비워져요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onClose={() => setDialog(undefined)}
          onConfirm={() =>
            onDiscardDraft().then(() => {
              draftPhotoState.forget();
              setSaved(null);
              replaceText({ body: "", marks: [] });
              toast("임시저장한 글을 지웠어요");
            })
          }
        />
      )}
      {dialog === "discard-edit" && (
        <ConfirmDialog
          title="고친 내용을 버릴까요?"
          description="닫으면 고치던 내용과 새로 올린 사진이 사라져요."
          confirmLabel="버리기"
          onClose={() => setDialog(undefined)}
          onConfirm={() => {
            clearLocal();
            if (draftPhotoState.tiles.length > 0) {
              deleteDraft.mutate();
              draftPhotoState.forget();
            }
            onClose();
          }}
        />
      )}
    </div>
  );
};

/** 에디터 머리의 날짜 자리에 두는 오늘의 질문 체크. 진짜 체크박스는 숨기고 그린 상자를 보여 준다 */
const QuestionCheckbox = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) => (
  <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 pl-1 select-none">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="peer sr-only" />
    <span
      aria-hidden
      className="flex size-5.5 shrink-0 items-center justify-center rounded-[7px] border-2 border-muted/60 bg-card text-card peer-checked:border-thread peer-checked:bg-thread peer-focus-visible:ring-2 peer-focus-visible:ring-ink/40"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
    <span className="truncate font-bold">{label}</span>
  </label>
);
