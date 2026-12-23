import { useEffect, useMemo, useRef, useState } from "react";
import { type IEntry, type IEntryDraft, type IEntryPhotoChange, type IPhoto } from "@/features/diary/api";
import { formatDayLabel, formatTime, isFreeToWrite } from "@/shared/lib/dates";
import { useDraftPhotos } from "@/features/diary/draftPhotos";
import { asidesBeside, isSameText, isUnseenRemote, remoteOfDraft, type IAsideText, type IRemoteText } from "@/features/diary/entryDrafts";
import { clearDraft, peekDraft, saveDraft as keepDraft, useDraft } from "@/shared/lib/drafts";
import { moveItem, sortByKeys } from "@/shared/lib/reorder";
import { haptic } from "@/shared/lib/haptics";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { useDeleteEntryDraftMutation } from "@/features/diary/mutations";
import { decodeRich, EMPTY_RICH, encodeRich, lengthOf, trimRich, type IRichText, type TMarkType } from "@/features/diary/richText";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { CharCount, ENTRY_MAX_LENGTH } from "@/shared/ui/CountedTextarea";
import { AsideNotice } from "./AsideNotice";
import { DraftNotice } from "./DraftNotice";
import { PhotoPicker, type IPickedPhoto } from "./Photos";
import { FormatBar, RichTextInput, type IRichTextInputHandle } from "./RichTextInput";
import { useToast } from "@/shared/ui/Toast";
import { Button, CloseIcon, cx, KeyboardHideIcon, TAP_AREA_Y, useScrollLock } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { ApiError } from "@/shared/api/client";
import { copyText } from "@/shared/lib/nativeApp";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";

const NO_PHOTOS: IPhoto[] = [];

/** 새 글에서 바꾼 사진 차례를 이 기기에 남기는 이름. 값은 사진 id를 쉼표로 이은 것이다 */
const photoOrderKey = (day: string) => `photo-order.${day}`;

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
  remote,
  photos = NO_PHOTOS,
  draftPhotos,
  submitLabel,
  placeholder,
  onSubmit,
  onClose,
  asides,
  onAside,
  onDropAside,
  onSaveDraft,
  onDiscardDraft,
  isLocked = false,
}: {
  /** 쓰던 글을 브라우저에 남겨 둘 이름 */
  draftKey: string;
  day: string;
  /** 서버의 오늘. 열어 둔 사이 자정이 지나면 바뀐다 */
  today: string;
  /** 서버에 있는 글. 고치는 중이면 남긴 글이고, 새 글이면 임시저장한 글이다. 이 기기에 남은 글이 있으면 그쪽을 먼저 보여 준다 */
  remote?: IRemoteText;
  /** 고치는 글에 이미 붙은 사진 */
  photos?: IPhoto[];
  /** 그날 미리 올려 둔 사진 */
  draftPhotos: IPhoto[];
  submitLabel: string;
  placeholder: string;
  onSubmit: (text: IRichText, photos: IEntryPhotoChange) => Promise<IEntry>;
  onClose: () => void;
  /** 다른 기기의 글과 겹쳐서 따로 둔 글 */
  asides: IAsideText[];
  onAside: (aside: IAsideText) => void;
  onDropAside: (aside: IAsideText) => void;
  /** 주면 임시저장 버튼을 보여 준다. 사진은 고르는 대로 올라가서 따로 임시저장하지 않는다 */
  onSaveDraft?: (text: IRichText) => Promise<IEntryDraft>;
  onDiscardDraft?: () => Promise<void>;
  /** 고치는 사이 쓴 날이 지나서 더는 저장할 수 없는지 */
  isLocked?: boolean;
}) => {
  const overlay = useScrollLock();
  const isEdit = !onSaveDraft;
  const remoteKind = isEdit ? "entry" : "draft";
  // 열기 전에 다른 기기에서 저장해서, 이 기기의 초안이 아직 보지 못한 글이 있는지
  const [isUnseenAtOpen] = useState(() => isUnseenRemote(draftKey, remote));
  // 지금 글이 이어받은 서버 글. 보지 못한 글이 따로 있으면 그 글은 incoming에 둔다.
  const [base, setBase] = useState(isUnseenAtOpen ? undefined : remote);
  const [incoming, setIncoming] = useState(isUnseenAtOpen ? remote : undefined);
  const [encoded, setEncoded, clearLocal] = useDraft(draftKey, encodeRich(remote?.text ?? EMPTY_RICH), base?.at);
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
  // 화면을 열어 둔 사이 다른 기기에서 저장한 글. 쓰던 게 없으면 바로 받고, 있으면 불러올지 묻는다.
  const [seenRemoteAt, setSeenRemoteAt] = useState(remote?.at);
  if (remote && remote.at !== seenRemoteAt) {
    setSeenRemoteAt(remote.at);
    if (isSameText(text, remote.text)) {
      // 이 화면에서 임시저장한 글이 다시 들어온 것이라 안내 없이 저장 시각만 맞춘다.
      setBase(remote);
    } else if (!base || Date.parse(remote.at) > Date.parse(base.at)) {
      const isUntouched = !text.body.trim() || (base !== undefined && isSameText(text, base.text));
      if (isUntouched) {
        replaceText(remote.text);
        setBase(remote);
      } else {
        setIncoming(remote);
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
  // 끌어서 바꾼 차례(칸의 key). 바꾼 적이 없으면 비어 있고, 뒤에 더한 사진은 맨 뒤에 온다.
  const [order, setOrder] = useState<string[]>(() => (onSaveDraft ? (peekDraft(photoOrderKey(day))?.split(",") ?? []) : []));
  const unsortedItems: IPickedPhoto[] = [
    ...photos.filter(photo => !removedPhotoIds.includes(photo.id)).map(photo => ({ key: photo.id, photo })),
    ...draftPhotoState.tiles.map(tile => ({ key: tile.key, photo: tile.photo, tile })),
  ];
  const photoItems = sortByKeys(unsortedItems, order);
  const isReordered = photoItems.some((item, index) => item.key !== unsortedItems[index]?.key);
  const photoOrder = photoItems.flatMap(({ photo }) => (photo ? [photo.id] : []));
  // 새 글은 닫아도 올려 둔 사진이 남아서 바꾼 차례도 같이 남긴다. 고치는 글은 닫으면 버린다.
  const keptOrder = onSaveDraft && order.length > 0 ? photoOrder.join(",") : "";
  useEffect(() => {
    if (keptOrder) keepDraft(photoOrderKey(day), keptOrder);
  }, [day, keptOrder]);
  const isUploading = draftPhotoState.tiles.some(tile => tile.status === "uploading");
  const trimmed = trimRich(text);
  const isBlank = !trimmed.body;
  const isTooLong = lengthOf(trimmed.body) > ENTRY_MAX_LENGTH;
  const [todayAtOpen] = useState(today);
  const hasDayPassed = !isEdit && today !== todayAtOpen;
  // 지난 날을 골라서 열었으면 어느 날에 남는지 이미 안다. 열어 둔 사이 달라진 것만 알린다.
  const dayNotice =
    hasDayPassed && day === todayAtOpen
      ? `자정이 지났어요. ${formatDayLabel(day, today)} 이야기로 남아요`
      : hasDayPassed && isFreeToWrite(day, todayAtOpen) && !isFreeToWrite(day, today)
        ? "자정이 지나서 이용권을 써야 남길 수 있어요"
        : undefined;
  const isEdited = isEdit && (!isSameText(text, remote?.text ?? EMPTY_RICH) || removedPhotoIds.length > 0 || isReordered || draftPhotoState.tiles.length > 0);

  /** 저장하면서 서버 글을 덮어썼을 때 부른다. 이 기기에서 본 적이 없는 글이면 버리지 않고 따로 두고 true를 돌려준다 */
  const keepOverwritten = (overwritten: IRemoteText | undefined) => {
    if (!overwritten || overwritten.at === base?.at || isSameText(overwritten.text, trimmed)) return false;
    onAside({ text: overwritten.text, at: Date.parse(overwritten.at), kind: remoteKind });
    return true;
  };
  /** 지금 글을 따로 두고 다른 글로 바꾼다 */
  const swapText = (next: IRichText) => {
    if (base && isSameText(trimmed, base.text)) onAside({ text: base.text, at: Date.parse(base.at), kind: remoteKind });
    else onAside({ text: trimmed, at: Date.now(), kind: "device" });
    setError(undefined);
    replaceText(next);
  };
  const submit = () => {
    if (draftPhotoState.tiles.some(tile => tile.status === "failed")) {
      haptic("warning");
      setError("올리지 못한 사진이 있어요. 다시 올리거나 빼고 남겨 주세요.");
      return;
    }
    setIsSaving(true);
    setError(undefined);
    setIsRejected(false);
    onSubmit(trimmed, { removePhotoIds: removedPhotoIds, draftPhotoIds: draftPhotoState.tiles.flatMap(tile => (tile.photo ? [tile.photo.id] : [])), photoOrder })
      .then(entry => {
        clearLocal();
        clearDraft(photoOrderKey(day));
        keepOverwritten(isEdit ? incoming : remoteOfDraft(entry.replacedDraft));
      })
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
        const isKept = keepOverwritten(remoteOfDraft(next.replaced));
        setBase(remoteOfDraft(next));
        setIncoming(undefined);
        toast(isKept ? "임시저장했어요. 다른 기기에서 쓰던 글은 따로 두었어요" : "임시저장했어요");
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
  useEscapeKey(close, !hasDialog, overlay);

  const label = isEdit ? "글 수정하기" : "글쓰기";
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
          <h2 className="min-w-0 flex-1 truncate font-bold">
            {formatDayLabel(day, today)}
            <span className="sr-only"> {label}</span>
          </h2>
          {onSaveDraft && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isSaving || isSavingDraft || isBlank || isTooLong || Boolean(base && !incoming && isSameText(trimmed, base.text))}
              onClick={saveDraft}
            >
              {isSavingDraft ? "임시저장하는 중" : "임시저장"}
            </Button>
          )}
          <Button variant="primary" disabled={isSaving || isSavingDraft || isUploading || isBlank || isTooLong || isLocked} onClick={submit}>
            {isUploading ? "사진 올리는 중" : isSaving ? "저장하는 중" : submitLabel}
          </Button>
        </header>
        {dayNotice && <DraftNotice className="mx-4 mt-3 shrink-0">{dayNotice}</DraftNotice>}
        {isLocked && (
          <DraftNotice action={isEdited && !isBlank ? "복사하기" : undefined} onAction={copyWriting} className="mx-4 mt-3 shrink-0">
            자정이 지나서 수정할 수 없어요{isEdited && !isBlank && ". 쓰던 내용을 복사해 두세요"}
          </DraftNotice>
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
            <DraftNotice
              action="불러오기"
              onAction={() => {
                swapText(incoming.text);
                setBase(incoming);
                setIncoming(undefined);
                toast(isBlank ? "글을 불러왔어요" : "글을 불러왔어요. 쓰던 글은 따로 두었어요");
              }}
            >
              다른 기기에서 {formatTime(incoming.at)}에 {isEdit ? "수정한" : "임시저장한"} 글이 있어요
            </DraftNotice>
          )}
          <AsideNotice
            asides={asidesBeside(asides, trimmed)}
            swapLabel={isBlank ? "이어 쓰기" : undefined}
            onSwap={aside => {
              swapText(aside.text);
              onDropAside(aside);
            }}
            onDrop={onDropAside}
          />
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
            items={photoItems}
            onMove={(from, to) => setOrder(moveItem(photoItems, from, to).map(({ key }) => key))}
            onRemoveExisting={photoId => setRemovedPhotoIds(current => [...current, photoId])}
            drafts={draftPhotoState}
            onError={setError}
          />
          {base && !incoming && !isEdit && (
            <p className="flex items-center gap-2 text-[0.8rem] text-muted">
              <span>{formatTime(base.at)}에 임시저장함</span>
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
              setOrder([]);
              clearDraft(photoOrderKey(day));
              setBase(undefined);
              replaceText(EMPTY_RICH);
              toast("임시저장한 글을 지웠어요");
            })
          }
        />
      )}
      {dialog === "discard-edit" && (
        <ConfirmDialog
          title="수정한 내용을 버릴까요?"
          description="닫으면 수정하던 내용과 새로 올린 사진이 사라져요."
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
