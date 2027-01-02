import { useRef, useState, type KeyboardEvent } from "react";
import { useDismiss } from "@/shared/hooks/useDismiss";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { cx, INK_BUTTON_OFF, TAP_AREA, TAP_AREA_Y } from "@/shared/ui/ui";

export const COMMENT_TEXTAREA =
  "w-full resize-none rounded-2xl border border-line bg-paper/60 px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-ink/40";

export const COMMENT_INPUT =
  "min-h-9 min-w-0 flex-1 resize-none rounded-[1.125rem] border border-line bg-card/70 px-3 py-[0.4rem] text-[max(0.9rem,16px)] leading-[1.4] outline-none placeholder:text-muted/70 focus:border-ink/40";

/** PC는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰 키보드의 Enter는 줄바꿈으로 둔다 */
export const isSubmitEnter = (event: KeyboardEvent) =>
  // 한글 조합 중의 Enter까지 받으면 마지막 글자가 한 번 더 들어가서 조합이 끝난 뒤에만 보낸다.
  event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && IS_FINE_POINTER;

export const COMMENT_SEND_BUTTON = cx(
  "flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper enabled:active:opacity-60",
  INK_BUTTON_OFF,
  TAP_AREA_Y,
);

// 서버 commentMaxRunes와 맞춘다.
export const COMMENT_MAX_LENGTH = 500;

/** 댓글 남기기 버튼의 화살표 */
export const CommentSendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

const MoreIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden>
    <circle cx="5" cy="12" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="19" cy="12" r="1.6" />
  </svg>
);

const MENU_ITEM = "px-4 py-3 text-left text-[0.9rem] hover:bg-ink/5";

/** 내 댓글의 고치기와 지우기를 묶은 메뉴. 밖을 누르거나 Esc를 누르면 닫힌다 */
export const CommentMenu = ({ onEdit, onDelete }: { onEdit?: () => void; onDelete: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, isOpen, () => setIsOpen(false), { escape: true });
  const pick = (action: () => void) => () => {
    setIsOpen(false);
    action();
  };
  return (
    // 버튼은 누르기 쉽게 32px로 두고, 음수 여백으로 이름 줄 높이 안에 맞춘다.
    <div ref={ref} className="relative -my-1.5 -ml-1 shrink-0">
      <button
        type="button"
        aria-label="댓글 메뉴"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className={cx("flex size-8 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink active:opacity-60", TAP_AREA)}
      >
        <MoreIcon />
      </button>
      {isOpen && (
        <div role="menu" className="absolute top-full left-0 z-20 mt-1 flex w-28 flex-col rounded-2xl border border-line bg-card py-1 shadow-lg shadow-ink/5">
          {onEdit && (
            <button type="button" role="menuitem" onClick={pick(onEdit)} className={MENU_ITEM}>
              수정하기
            </button>
          )}
          <button type="button" role="menuitem" onClick={pick(onDelete)} className={cx(MENU_ITEM, "text-thread")}>
            지우기
          </button>
        </div>
      )}
    </div>
  );
};
