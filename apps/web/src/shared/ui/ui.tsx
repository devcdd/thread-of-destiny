import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { IUser } from "@/shared/api/types";
import { inkOf } from "@/shared/lib/colors";
import { focusNextOnEnter, isTextField } from "@/shared/lib/keyboard";
import { useIsScreenActive } from "@/app/screenStack";
import { lockBody } from "@/shared/lib/bodyLock";
import { closeOverlay, isOverlayOpen, openOverlay, subscribeOverlays, topOverlay, type IOverlay, type TOverlayKind } from "@/shared/lib/overlays";
import { useBackButton, useEscapeKey } from "@/shared/hooks/useEscapeKey";

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

/** 움직임 줄이기를 켠 기기에서는 스크롤을 부드럽게 옮기지 않고 바로 옮긴다 */
export const smoothScroll = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * FormRow 안에 놓는 날짜와 시각 칸. 보이는 높이는 36px로 두고 투명한 위아래 테두리로 누르는 자리만 44px까지 넓힌다.
 * PC 브라우저의 달력 아이콘은 자리를 많이 차지해서, 숨긴 채 칸 전체로 넓혀 어디를 눌러도 고르는 창이 뜨게 한다
 */
export const PICKER_PILL =
  "relative h-11 border-y-4 border-transparent bg-paper bg-clip-padding px-1 text-center leading-9 outline-none [&::-webkit-date-and-time-value]:text-center [&::-webkit-datetime-edit]:flex [&::-webkit-datetime-edit]:justify-center [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0";

type TPickerProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** FormRow 오른쪽에 놓는 작은 칸으로 그린다 */
  isPill?: boolean;
};

/** 비어 있는 칸에 쓰는 "+ 이름" */
export const PlusLabel = ({ children }: { children: ReactNode }) => (
  <span className="flex min-w-0 items-center justify-center gap-1.5 text-[0.9rem]">
    <span aria-hidden className="text-[1.2rem] leading-none">
      +
    </span>
    {children}
  </span>
);

/**
 * 날짜 칸과 시각 칸의 뼈대. iOS Safari는 기본 모양일 때 최소 폭이 있어서 화면 밖으로 넘치고, 모양을 끄면 값이 위로 붙는다.
 * 그래서 모양을 끄고 최소 폭을 푼 뒤, 줄 높이를 칸 안쪽 높이(h-12에서 테두리 2px를 뺀 값)에 맞춰 가운데에 둔다.
 * h-12는 글꼴 설정에 따라 바뀌는 rem이라 줄 높이도 rem으로 맞춘다.
 * 빈 칸은 iOS Safari에서 글자 없는 상자로 보여서 emptyLabel을 겹쳐 둔다. PC 브라우저가 그리는 연-월-일 자리는 초점이 없는 동안 숨긴다.
 * isOptional이면 비어 있는 동안 AddBox처럼 점선으로 그려서 안 적어도 되는 칸임을 알린다. className은 칸을 감싼 상자에 붙는다
 */
const PickerInput = ({ type, emptyLabel, isOptional = false, className, isPill = false, ...props }: TPickerProps & { type: "date" | "time"; emptyLabel: ReactNode; isOptional?: boolean }) => {
  const isEmpty = !props.value;
  return (
    <span className={cx("relative block min-w-0", className)}>
      <input
        type={type}
        className={cx(
          "peer block w-full min-w-0 appearance-none rounded-xl text-ink",
          isPill ? PICKER_PILL : "h-12 border border-line bg-card px-4 text-left leading-[calc(3rem-2px)] [&::-webkit-date-and-time-value]:text-left",
          isEmpty && "[&:not(:focus)]:text-transparent",
          isEmpty && isOptional && "[&:not(:focus)]:border-dashed",
        )}
        {...props}
      />
      {isEmpty && (
        <span
          aria-hidden
          className={cx("pointer-events-none absolute inset-y-0 flex items-center text-muted peer-focus:hidden", isPill || isOptional ? "inset-x-0 justify-center" : "left-4")}
        >
          {emptyLabel}
        </span>
      )}
    </span>
  );
};

export const DateInput = ({ className, ...props }: TPickerProps) => (
  <PickerInput type="date" emptyLabel="날짜 고르기" className={cx(props.isPill ? "w-[7.25rem]" : "w-full", className)} {...props} />
);

/** isOptional이면 비어 있는 동안 "+ 시각"만 점선 칸에 보인다 */
export const TimeInput = ({ className, isOptional, ...props }: TPickerProps & { isOptional?: boolean }) => (
  // PC에서 시각을 적고 Enter를 누르면 나머지 칸을 채우기 전에 등록되지 않게 한다.
  <PickerInput
    type="time"
    emptyLabel={isOptional ? <PlusLabel>시각</PlusLabel> : "시각 고르기"}
    isOptional={isOptional}
    className={cx(props.isPill ? "w-[5.75rem]" : "w-full", className)}
    onKeyDown={focusNextOnEnter}
    {...props}
  />
);

/** thread는 지우기처럼 되돌릴 수 없는 일이나 눈에 띄어야 하는 일에 쓴다 */
type TButtonVariant = "primary" | "thread" | "ghost" | "line";

/** 꺼진 검은 버튼. 켜려면 무엇을 해야 하는지 적기도 하는 자리라, 바탕만 옅게 하고 글자는 읽히게 둔다 */
export const INK_BUTTON_OFF = "disabled:bg-ink/10 disabled:text-ink/70";

// btn-으로 시작하는 클래스는 index.css의 game-page가 게임 버튼으로 바꿔 입힐 때 찾는 이름이다.
const BUTTON_VARIANTS: Record<TButtonVariant, string> = {
  primary: cx("btn-primary bg-ink text-paper hover:bg-ink/85", INK_BUTTON_OFF),
  thread: "btn-thread bg-thread text-paper hover:bg-thread/85 disabled:bg-thread/15 disabled:text-ink/70",
  line: "btn-line border border-line bg-card hover:border-ink/40 disabled:text-muted",
  ghost: "text-muted hover:text-ink disabled:text-muted/70",
};

// 아래 TAP_AREA 묶음은 보이는 크기를 그대로 두고 누르는 자리만 after 가상 요소로 넓힌다. 붙인 요소는 relative가 되고 after를 따로 쓰지 못한다.
// 넓힌 만큼 이웃과 떨어져 있지 않으면 누르는 자리가 겹쳐 뒤에 오는 요소가 가져간다. 붙인 요소에 overflow-hidden이나 truncate가 있으면 넓힌 자리가 잘린다.

/** 사방으로 0.5rem. 28~32px짜리 아이콘 버튼이 44px 남짓이 된다 */
export const TAP_AREA = "relative after:absolute after:-inset-2";
/** 위아래로 0.375rem. 가로로 늘어선 h-8(2rem) 버튼이나 칩이 2.75rem이 된다 */
export const TAP_AREA_Y = "relative after:absolute after:inset-x-0 after:-inset-y-1.5";
/** 위아래로 0.75rem. 체크박스를 감싼 label처럼 1.25rem 남짓한 줄이 2.75rem이 된다. 줄 사이가 gap-3보다 좁으면 겹친다 */
export const TAP_AREA_ROW = "relative after:absolute after:inset-x-0 after:-inset-y-3";

type TButtonSize = "sm" | "md" | "lg";

// cx는 클래스를 이어 붙이기만 해서 className으로 h-8, px-2를 덧붙이면 기본 h-9, px-4에 진다. 높이와 좌우 여백은 size로 고른다.
// sm과 md는 누르는 자리를 위아래로 2.75rem까지 넓힌다.
const BUTTON_SIZES: Record<TButtonSize, string> = {
  sm: "h-8 px-2.5 after:absolute after:inset-x-0 after:-inset-y-1.5",
  md: "h-9 px-4 after:absolute after:inset-x-0 after:-inset-y-1",
  lg: "h-12 px-5",
};

export const Button = ({
  variant = "line",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: TButtonVariant; size?: TButtonSize }) => (
  <button
    type="button"
    className={cx(
      "relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-[0.9rem] whitespace-nowrap transition-[color,background-color,border-color,opacity] enabled:active:opacity-60 disabled:cursor-not-allowed",
      BUTTON_SIZES[size],
      BUTTON_VARIANTS[variant],
      className,
    )}
    {...props}
  />
);

export const Segmented = <T extends string>({
  options,
  value,
  onChange,
  label,
  isWide = false,
}: {
  /** badge는 이름 옆에 붙는 숫자. 0이면 붙이지 않는다. news를 주면 점을 붙이고, 그 글은 스크린 리더가 읽는다. color는 사람을 가리키는 이름 앞에 붙는 점의 색이다 */
  options: { id: T; label: string; badge?: number; news?: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 무엇을 고르는지 스크린 리더에 알려 준다 */
  label?: string;
  /** 칸 폭을 다 쓰고 선택지를 똑같은 폭으로 나눈다 */
  isWide?: boolean;
}) => (
  // 세로 flex 안에 놓여도 늘어나지 않고 선택지 폭만큼만 차지한다.
  <div role="group" aria-label={label} className={cx("max-w-full rounded-full border border-line bg-paper p-0.5", isWide ? "flex w-full" : "inline-flex self-start")}>
    {options.map(({ id, label, badge = 0, news, color }) => (
      <button
        key={id}
        type="button"
        aria-pressed={id === value}
        onClick={() => onChange(id)}
        // 좁은 화면에서는 최소 폭을 풀어 글자 폭만큼만 차지한다. 80px씩 고집하면 팝업처럼 좁은 칸에서 버튼이 밖으로 밀려난다.
        // 버튼에 truncate를 걸면 넓힌 누르는 자리까지 잘려서 글자에만 건다.
        className={cx(
          "flex h-8 items-center justify-center rounded-full text-[0.9rem] transition-colors",
          isWide ? "min-w-0 flex-1 px-1.5" : "min-w-20 px-3 max-[400px]:min-w-0",
          TAP_AREA_Y,
          id === value ? "bg-ink text-paper" : "text-muted hover:text-ink",
        )}
      >
        {color && <span aria-hidden className="mr-1.5 size-2 shrink-0 rounded-full" style={{ background: color }} />}
        <span className="truncate">{label}</span>
        {badge > 0 && (
          <span className="ml-1.5 min-w-4.5 shrink-0 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">{badge}</span>
        )}
        {news && (
          <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-thread">
            <span className="sr-only">, {news}</span>
          </span>
        )}
      </button>
    ))}
  </div>
);

export { isOverlayOpen, type TOverlayKind } from "@/shared/lib/overlays";

/**
 * 창 대신 안쪽 칸만 스크롤하는 화면이 쓴다. 키보드가 올라오면 iOS가 창 스크롤을 밀어 올려 머리까지 화면 밖으로 나가서, 팝업처럼 화면을 붙잡는다.
 * 쌓아 두고 숨긴 화면은 잡지 않는다. 화면이 바뀌기 전에 풀어야 앞 화면의 스크롤을 되돌릴 수 있어서 layout effect에서 잡는다
 */
export const usePinnedScreen = () => {
  const isActive = useIsScreenActive();
  useLayoutEffect(() => (isActive ? lockBody() : undefined), [isActive]);
};

/**
 * 팝업이 열린 동안 뒤 화면이 스크롤되지 않게 body를 붙잡고, 열린 팝업 목록에 올린다. 돌려준 팝업은 useEscapeKey의 owner로 넘긴다.
 * 팝업을 그리기 전에 알려야 앱 탭바가 팝업보다 한 박자 늦게 바뀌지 않아서 layout effect에서 잠근다.
 * 팝업을 연 채 다른 화면으로 가면 그 화면이 숨은 동안 풀어 두고, 돌아오면 다시 잠근다
 */
export const useScrollLock = (kind: TOverlayKind = "modal") => {
  const isActive = useIsScreenActive();
  const [overlay] = useState<IOverlay>(() => ({ kind, order: 0 }));
  useLayoutEffect(() => {
    if (!isActive) return;
    const unlock = lockBody();
    openOverlay(overlay);
    return () => {
      unlock();
      closeOverlay(overlay);
    };
  }, [overlay, isActive]);
  return overlay;
};

/** 팝업이 하나라도 열려 있는지. 열린 동안 하단 앱바를 숨기는 데 쓴다 */
export const useIsOverlayOpen = () => useSyncExternalStore(subscribeOverlays, isOverlayOpen);

/** 맨 위 팝업의 종류. 열린 팝업이 없으면 undefined다 */
export const useTopOverlay = () => useSyncExternalStore(subscribeOverlays, () => topOverlay()?.kind);

/** 패널 안 입력칸에 초점이 있으면 그 입력칸 */
const focusedFieldIn = (panel: HTMLElement | null) => {
  const focused = document.activeElement;
  return panel && isTextField(focused) && panel.contains(focused) ? focused : undefined;
};

/**
 * 바깥을 누르거나 Esc를 누르면 닫힌다. title을 주면 위에 제목과 닫기 버튼을 그린다.
 * 키보드가 올라온 채 바깥을 누르면 키보드만 내리고 닫지 않는다. 앱은 키보드 완료 막대를 없애서 바깥을 눌러 키보드를 내리는데, 그 탭에 창까지 닫히면 쓰던 내용이 사라진다.
 * 쓰던 내용이 있으면 isDirty를 넘긴다. 바깥 탭과 Esc로 닫히지 않고, 제목 줄의 닫기 버튼은 버릴지 묻는다. Android의 뒤로 가기는 이 닫기 버튼을 누른 것과 같다.
 * dismissible이 false면 바깥 탭과 Esc로 닫히지 않는다. 크게 보기(ImageViewer) 위에서 열 때는 isAboveViewer를 켠다.
 * footer를 주면 스크롤되는 자리 아래에 늘 보이게 붙이고, 그 자리 위아래를 줄로 가른다.
 * isCentered면 화면 가운데에 둔다. 키보드가 올라오면 아래쪽이 가려져서 입력칸이 없는 창에만 쓴다
 */
export const Modal = ({
  label,
  title,
  footer,
  onClose,
  dismissible = true,
  isDirty = false,
  isAboveViewer = false,
  isCentered = false,
  children,
  className,
}: {
  label: string;
  title?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  isDirty?: boolean;
  isAboveViewer?: boolean;
  isCentered?: boolean;
  children: ReactNode;
  className?: string;
}) => {
  const overlay = useScrollLock();
  const panelRef = useRef<HTMLDivElement>(null);
  // 렌더 중에 잡아야 안쪽 입력칸의 autoFocus가 초점을 가져가기 전의 요소를 기억한다.
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  const closesOutside = dismissible && !isDirty;
  useEscapeKey(onClose, closesOutside, overlay);
  const [isAskingDiscard, setIsAskingDiscard] = useState(false);
  const pressClose = isDirty ? () => setIsAskingDiscard(true) : onClose;
  useBackButton(pressClose, title !== undefined && !closesOutside, overlay);
  // 터치에서는 mousedown이 손을 뗀 뒤에 와서, 그 사이 watchKeyboardDismiss가 입력칸을 이미 내려 둔다. 눌렀을 때 입력 중이었는지 따로 적는다.
  const wasTypingRef = useRef(false);
  return (
    <>
      <div
        className={cx(
          "fixed inset-0 flex motion-safe:animate-[fade-in_150ms_ease-out] justify-center overscroll-contain bg-black/40 dark:bg-black/60",
          // 위아래 여백을 더하면 어느 쪽이든 패널의 max-h에서 빼는 5.5rem이다.
          isCentered ? "items-center py-11" : "items-start pt-16 pb-6",
          "game:lying:py-3",
          isAboveViewer ? "z-[65]" : "z-[45]",
        )}
        onPointerDown={event => {
          if (event.target === event.currentTarget) wasTypingRef.current = focusedFieldIn(panelRef.current) !== undefined;
        }}
        onMouseDown={event => {
          if (event.target !== event.currentTarget) return;
          const field = focusedFieldIn(panelRef.current);
          if (wasTypingRef.current || field) {
            wasTypingRef.current = false;
            field?.blur();
            return;
          }
          if (closesOutside) onClose();
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal
          aria-label={label}
          tabIndex={-1}
          className={cx(
            // 키보드가 올라오면 --kb만큼 줄여서 아래쪽 버튼이 키보드에 가리지 않게 한다. 폭은 화면에 비례해서 넓히고 PC에서만 상한을 둔다.
            "flex max-h-[calc(100dvh-5.5rem-var(--kb,0px))] w-[94%] max-w-md flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-lg shadow-ink/5 outline-none game:border-[1.5px] game:lying:max-h-[calc(100dvh-1.5rem-var(--kb,0px))] game:border-(--game-line) game:shadow-none",
            className,
          )}
        >
          {title !== undefined && (
            <div className={cx("flex shrink-0 items-start gap-2 pt-3 pr-3 pl-5", footer !== undefined && "border-b border-line pb-3")}>
              <h2 className="min-w-0 flex-1 pt-2 text-[1.1rem] leading-snug font-bold break-keep">{title}</h2>
              <button
                type="button"
                aria-label="닫기"
                onClick={pressClose}
                className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-muted after:absolute after:-inset-1 hover:bg-paper hover:text-ink active:opacity-60"
              >
                <CloseIcon />
              </button>
            </div>
          )}
          <div
            className={cx(
              "min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] p-5",
              title !== undefined && (footer === undefined ? "pt-2" : "pt-3.5"),
              // 높이를 정해 둔 창에서 내용이 짧아도 footer가 맨 아래에 붙게 남는 자리를 채운다.
              footer !== undefined && "flex-1",
            )}
          >
            {children}
          </div>
          {footer !== undefined && <div className="shrink-0 border-t border-line px-5 pt-3 pb-4">{footer}</div>}
        </div>
      </div>
      {isAskingDiscard && (
        <ConfirmPrompt
          title="쓰던 내용을 버릴까요?"
          description="이 창을 닫으면 쓰던 내용이 사라져요."
          confirmLabel="버리기"
          onConfirm={onClose}
          onClose={() => setIsAskingDiscard(false)}
        />
      )}
    </>
  );
};

export type TConfirmTone = "danger" | "neutral";

/**
 * ConfirmDialog가 그리는 창. 확인을 기다리는 동안의 상태와 실패는 ConfirmDialog가 맡아서, 화면에서는 ConfirmDialog를 쓴다.
 * Modal의 버릴지 묻는 창도 이것을 써서, ConfirmDialog를 부르면 생기는 순환 import 없이 같은 모양을 낸다
 */
export const ConfirmPrompt = ({
  title,
  description,
  confirmLabel,
  cancelLabel = "취소",
  tone = "danger",
  isWorking = false,
  isAboveViewer,
  error,
  children,
  onConfirm,
  onCancel,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: TConfirmTone;
  isWorking?: boolean;
  isAboveViewer?: boolean;
  error?: string;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel?: () => void;
  onClose: () => void;
}) => (
  <Modal label={title} isAboveViewer={isAboveViewer} onClose={onClose}>
    <h2 className="text-[1.1rem] font-bold">{title}</h2>
    <p className="mt-1 text-[0.9rem] break-keep text-muted">{description}</p>
    {children}
    {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
    <div className="mt-4 flex justify-end gap-1">
      <Button variant="ghost" disabled={isWorking && onCancel !== undefined} onClick={onCancel ?? onClose}>
        {cancelLabel}
      </Button>
      <Button variant={tone === "danger" ? "thread" : "primary"} disabled={isWorking} onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  </Modal>
);

export const Avatar = ({
  user,
  color,
  size = 36,
  className,
}: {
  user: Pick<IUser, "nickname" | "avatarUrl">;
  color: string;
  size?: number;
  className?: string;
}) => (
  <span
    className={cx("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-card font-bold", className)}
    style={{ width: size, height: size, borderColor: color, color: inkOf(color) }}
  >
    {user.avatarUrl ? (
      <img src={user.avatarUrl} alt="" className="size-full object-cover" />
    ) : (
      <span style={{ fontSize: size * 0.45 }}>{[...user.nickname][0] ?? "?"}</span>
    )}
  </span>
);

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    {children}
  </svg>
);

export const InstagramIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="3.8" />
    <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
  </svg>
);

export const CalendarIcon = () => (
  <Icon>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Icon>
);

export const GearIcon = () => (
  <Icon>
    <path d="M10.3 4.3a1.7 1.7 0 0 1 3.4 0l.2.9a1.7 1.7 0 0 0 2.5 1l.8-.5a1.7 1.7 0 0 1 2.4 2.4l-.5.8a1.7 1.7 0 0 0 1 2.5l.9.2a1.7 1.7 0 0 1 0 3.4l-.9.2a1.7 1.7 0 0 0-1 2.5l.5.8a1.7 1.7 0 0 1-2.4 2.4l-.8-.5a1.7 1.7 0 0 0-2.5 1l-.2.9a1.7 1.7 0 0 1-3.4 0l-.2-.9a1.7 1.7 0 0 0-2.5-1l-.8.5a1.7 1.7 0 0 1-2.4-2.4l.5-.8a1.7 1.7 0 0 0-1-2.5l-.9-.2a1.7 1.7 0 0 1 0-3.4l.9-.2a1.7 1.7 0 0 0 1-2.5l-.5-.8a1.7 1.7 0 0 1 2.4-2.4l.8.5a1.7 1.7 0 0 0 2.5-1z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

/** 누가 남겼는지 보여 주는 작은 점. 나, 상대 순서로 남긴 사람만 찍는다. 달력과 질문 목록이 같이 쓴다 */
export const PersonDots = ({ mine, partner, className }: { mine?: string; partner?: string; className?: string }) => (
  <span className={cx("flex h-1.5 gap-0.5", className)}>
    {mine && <span aria-hidden className="size-1.5 rounded-full" style={{ background: mine }} />}
    {partner && <span aria-hidden className="size-1.5 rounded-full" style={{ background: partner }} />}
    {(mine || partner) && <span className="sr-only">{mine && partner ? "둘 다 남김" : mine ? "나 남김" : "상대 남김"}</span>}
  </span>
);

export const SearchIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className={className} aria-hidden>
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m15.5 15.5 4.5 4.5" />
  </svg>
);

export const BackIcon = () => <ChevronIcon direction="left" />;

export const CloseIcon = () => (
  <Icon>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Icon>
);

export const KeyboardHideIcon = () => (
  <Icon>
    <rect x="3" y="3.5" width="18" height="11.5" rx="2" />
    <path d="M7 7.5h.01M10.3 7.5h.01M13.7 7.5h.01M17 7.5h.01M8.5 11h7M9 18.5l3 2.5 3-2.5" />
  </Icon>
);

/** 좋아요와 캘린더 기념일이 같이 쓰는 하트 */
export const HeartIcon = ({ filled, className = "size-[18px]" }: { filled: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" className={className} aria-hidden>
    <path d="M12 21C6 16.5 2.5 13 2.5 8.8 2.5 6 4.6 4 7.2 4c2.4 0 4.4 2.6 4.8 7 .4-4.4 2.4-7 4.8-7 2.6 0 4.7 2 4.7 4.8 0 4.2-3.5 7.7-9.5 12.2Z" />
  </svg>
);

export const CheckIcon = ({ className = "size-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M5 12.6l4.6 4.6L19 7.6" />
  </svg>
);

export const PencilIcon = ({ className = "size-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M4.5 19.5l1-4.4L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.9 18.5Z" />
    <path d="M13.8 6.8l3.4 3.4" />
  </svg>
);

export const PinIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M9 4h6l-1 5 3.5 3.5v1.5h-11v-1.5L10 9z" />
    <path d="M12 14v6.5" />
  </svg>
);

export const PokeIcon = () => (
  <Icon>
    <path d="M10 9.5V4a2 2 0 0 0-4 0v10" />
    <path d="M10 10V9a2 2 0 0 1 4 0v1M14 10a2 2 0 0 1 4 0v1" />
    <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15" />
  </Icon>
);

export const BellIcon = () => (
  <Icon>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </Icon>
);

/** 실타래. 선물을 사는 재화라서 개수 옆에 붙인다. 실 색으로 칠하고 감긴 실은 밝게 긋는다 */
export const YarnIcon = ({ className = "size-[18px]" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className={cx("shrink-0", className)} aria-hidden>
    <path d="M16.4 16.6c1.4 1.3 1.6 3 3.3 3.6 1 .4 1.9 0 2.3-.6" stroke="var(--color-thread)" strokeWidth={1.7} />
    <circle cx="10.5" cy="10.5" r="8" fill="var(--color-thread)" />
    <path
      d="M3.6 7.4c3.3 1.6 9.4 1.4 13.4-1.4M2.8 11.6c3.6 2.3 11 2.1 15.6-2.2M5 16.4c2.9-4.6 7.8-9.6 12.2-11.2M8.6 18.3c1.3-4.9 4.6-10.1 8.9-12.1"
      stroke="var(--color-paper)"
      strokeOpacity={0.7}
      strokeWidth={1.2}
    />
  </svg>
);

export const ChevronIcon = ({ direction }: { direction: "left" | "right" }) => (
  <Icon>
    <path d={direction === "left" ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} />
  </Icon>
);
