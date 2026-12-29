import { useEffect, useLayoutEffect, useRef, useState, type DOMAttributes, type PointerEvent, type ReactNode } from "react";
import type { ICalendarDeco, TDecoKind } from "@/features/calendar/api";
import { DECO_STYLES, decosTouching, findDecoStyle, strokeRange, type IDecoPiece } from "@/features/calendar/decos";
import { useAddDecosMutation, useRemoveDecosMutation } from "@/features/calendar/mutations";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { countDays, formatDayLabel, formatMonthLabel } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { newId } from "@/shared/lib/newId";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, Segmented, useScrollLock } from "@/shared/ui/ui";

/** 긋는 동안 미리 보여 주는 꾸미기의 id */
export const GHOST_ID = "ghost";

const KINDS: { id: TDecoKind; label: string }[] = [
  { id: "tape", label: "테이프" },
  { id: "fill", label: "배경" },
];

const ERASER = "eraser";

/** 꾸미기 화면이 달력 칸에 넘기는 것 */
export interface IDecorating {
  ghost?: ICalendarDeco;
  handlers: DOMAttributes<HTMLElement> & { style: { touchAction: string } };
  /** 지우려고 그은 날이나 키보드로 고른 시작 날 */
  isMarked: (day: string) => boolean;
  onKeyPick: (day: string) => void;
}

export const decoLabel = (deco: ICalendarDeco) => `${findDecoStyle(deco)?.name ?? ""} ${deco.kind === "tape" ? "테이프" : "배경"}`.trim();

const TORN_LEFT = "3px 0, 0 17%, 3px 33%, 0 50%, 3px 67%, 0 83%, 3px 100%";
const TORN_RIGHT =
  "calc(100% - 3px) 100%, 100% 83%, calc(100% - 3px) 67%, 100% 50%, calc(100% - 3px) 33%, 100% 17%, calc(100% - 3px) 0";

const tornEdges = (isStart: boolean, isEnd: boolean) => `polygon(${isStart ? TORN_LEFT : "0 0, 0 100%"}, ${isEnd ? TORN_RIGHT : "100% 100%, 100% 0"})`;

/** 달력 한 주에 놓이는 꾸미기 한 조각. 날짜 칸과 같은 grid 안에서 칸 뒤에 깔린다 */
export const DecoPiece = ({ piece: { deco, from, to, isStart, isEnd }, row, isGhost }: { piece: IDecoPiece; row: number; isGhost: boolean }) => {
  const style = findDecoStyle(deco);
  if (!style) return null;
  const isTape = deco.kind === "tape";
  return (
    <span
      aria-hidden
      className={cx("pointer-events-none", isTape ? "mt-0.5 h-3 self-start" : "self-stretch", isTape && isStart && "ml-0.5", isTape && isEnd && "mr-0.5", isGhost && "opacity-75")}
      style={{ gridRow: row, gridColumn: `${from + 1} / ${to + 2}`, background: style.background, clipPath: isTape ? tornEdges(isStart, isEnd) : undefined }}
    />
  );
};

export const TapeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <path d="M3 7.5h18L19.5 9.75 21 12l-1.5 2.25L21 16.5H3l1.5-2.25L3 12l1.5-2.25zM9.5 7.5v9M14.5 7.5v9" />
  </svg>
);

const UndoIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />
  </svg>
);

const EraserIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5.5" aria-hidden>
    <path d="M4 15l9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-7 7H8zM9 10l7 7" />
  </svg>
);

const ICON_BUTTON = "flex size-11 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60 disabled:opacity-35";

const dayAtPoint = (event: PointerEvent) =>
  document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-day]")?.dataset.day;

type TStep = { kind: "add" | "remove"; decos: ICalendarDeco[] };

interface IDecorateScreenProps {
  month: string;
  decos: ICalendarDeco[];
  onMoveMonth: (delta: number) => void;
  renderMonth: (decorating: IDecorating) => ReactNode;
  onClose: () => void;
}

/** 달력 꾸미기. 테이프나 배경을 고르고 날짜 위를 그으면 손을 떼는 순간 저장한다. 달력을 옆으로 밀어 달을 넘기는 동작과 겹치지 않게 화면을 따로 덮는다 */
export const DecorateScreen = ({ month, decos, onMoveMonth, renderMonth, onClose }: IDecorateScreenProps) => {
  const overlay = useScrollLock("sheet");
  const toast = useToast();
  const [kind, setKind] = useState<TDecoKind>("tape");
  const [tool, setTool] = useState(DECO_STYLES.tape[0]!.id);
  const [stroke, setStroke] = useState<{ from: string; to: string; isKeyboard?: boolean }>();
  const [steps, setSteps] = useState<TStep[]>([]);
  const addMutation = useAddDecosMutation();
  const removeMutation = useRemoveDecosMutation();
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isScrollable, setIsScrollable] = useState(false);
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);
  // 달마다 주 수가 다르고 테이프가 붙으면 줄이 높아져서 그릴 때마다 잰다.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) setIsScrollable(box.scrollHeight > box.clientHeight + 1);
  });
  useEscapeKey(() => (stroke ? setStroke(undefined) : onClose()), true, overlay);

  const isErasing = tool === ERASER;
  const range = stroke && strokeRange(stroke.from, stroke.to);

  const apply = ({ kind: action, decos: targets }: TStep) => {
    const { mutateAsync } = action === "add" ? addMutation : removeMutation;
    // mutate에 넘긴 onError는 연달아 부르면 마지막 것만 불려서 promise로 받는다.
    mutateAsync(targets).catch((reason: unknown) => {
      toast(errorText(reason), "error");
      // 저장하지 못한 것은 되돌릴 것도 없다.
      setSteps(list => list.filter(step => step.decos !== targets));
    });
  };
  const commit = (from: string, to: string) => {
    setStroke(undefined);
    const days = strokeRange(from, to);
    const step: TStep = isErasing
      ? { kind: "remove", decos: decosTouching(decos, kind, days) }
      : { kind: "add", decos: [{ id: newId(), kind, style: tool, ...days, ownerId: null }] };
    if (step.decos.length === 0) return;
    haptic("light");
    setSteps(list => [...list, step]);
    apply(step);
  };
  const undo = () => {
    const last = steps.at(-1);
    if (!last) return;
    haptic("selection");
    setSteps(steps.slice(0, -1));
    apply({ kind: last.kind === "add" ? "remove" : "add", decos: last.decos });
  };

  const pickKind = (next: TDecoKind) => {
    haptic("selection");
    setStroke(undefined);
    setKind(next);
    if (!isErasing) setTool(DECO_STYLES[next][0]!.id);
  };
  const pickTool = (next: string) => {
    haptic("selection");
    setStroke(undefined);
    setTool(next);
  };
  const moveMonth = (delta: number) => {
    setStroke(undefined);
    onMoveMonth(delta);
  };

  const decorating: IDecorating = {
    ghost: range && !isErasing ? { id: GHOST_ID, kind, style: tool, ...range, ownerId: null } : undefined,
    isMarked: day => Boolean(isErasing && range && range.startsOn <= day && day <= range.endsOn),
    onKeyPick: day => (stroke?.isKeyboard ? commit(stroke.from, day) : setStroke({ from: day, to: day, isKeyboard: true })),
    handlers: {
      // 달력이 화면보다 길면 위아래로는 스크롤하게 두고 옆으로 시작한 손짓만 받는다.
      style: { touchAction: isScrollable ? "pan-y" : "none" },
      onPointerDown: event => {
        const day = dayAtPoint(event);
        if (!event.isPrimary || event.button !== 0 || !day) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        haptic("selection");
        setStroke({ from: day, to: day });
      },
      onPointerMove: event => {
        if (!stroke || stroke.isKeyboard) return;
        const day = dayAtPoint(event);
        if (!day || day === stroke.to) return;
        haptic("selection");
        setStroke({ ...stroke, to: day });
      },
      onPointerUp: event => {
        if (stroke && !stroke.isKeyboard) commit(stroke.from, dayAtPoint(event) ?? stroke.to);
      },
      onPointerCancel: () => setStroke(undefined),
    },
  };

  const kindName = kind === "tape" ? "테이프" : "배경";
  const hint = range
    ? range.startsOn === range.endsOn
      ? formatDayLabel(range.startsOn)
      : `${formatDayLabel(range.startsOn)}부터 ${formatDayLabel(range.endsOn)}까지 ${countDays(range.startsOn, range.endsOn)}일`
    : isErasing
      ? `${kind === "tape" ? "테이프를" : "배경을"} 지울 날을 누르세요`
      : `${kind === "tape" ? "테이프를 붙일" : "배경을 깔"} 날을 손가락으로 쭉 그어 보세요`;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal
      aria-label="달력 꾸미기"
      tabIndex={-1}
      className="fixed inset-0 z-[45] flex flex-col bg-card outline-none select-none [-webkit-touch-callout:none]"
    >
      <header className="shrink-0 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-1 px-3 sm:px-6">
          <div className="flex">
            <Segmented label="꾸미기 종류" options={KINDS} value={kind} onChange={pickKind} />
          </div>
          <button type="button" aria-label="되돌리기" disabled={steps.length === 0} onClick={undo} className={cx(ICON_BUTTON, "ml-auto")}>
            <UndoIcon />
          </button>
          <Button variant="primary" onClick={onClose}>
            완료
          </Button>
        </div>
      </header>
      <div ref={scrollRef} className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto overscroll-contain px-1 py-2 sm:px-4">
        <div className="mb-1 flex items-center">
          <button type="button" aria-label="이전 달" onClick={() => moveMonth(-1)} className={ICON_BUTTON}>
            <ChevronIcon direction="left" />
          </button>
          <h2 className="min-w-28 text-center text-[1.1rem] font-bold">{formatMonthLabel(month)}</h2>
          <button type="button" aria-label="다음 달" onClick={() => moveMonth(1)} className={ICON_BUTTON}>
            <ChevronIcon direction="right" />
          </button>
        </div>
        {renderMonth(decorating)}
      </div>
      <section aria-label={`${kindName} 고르기`} className="shrink-0 border-t border-line bg-paper pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl px-3 pt-3 sm:px-6">
          <p aria-live="polite" className="mb-2 truncate px-1 text-[0.9rem]">
            {hint}
          </p>
          {/* 키가 작은 휴대폰에서는 달력이 가려지지 않게 한 줄로 두고 옆으로 민다. */}
          <div className="grid grid-cols-5 gap-y-1 pt-1 [@media(max-height:740px)]:-mx-3 [@media(max-height:740px)]:auto-cols-[4.5rem] [@media(max-height:740px)]:grid-flow-col [@media(max-height:740px)]:grid-cols-none [@media(max-height:740px)]:overflow-x-auto [@media(max-height:740px)]:px-3">
            {DECO_STYLES[kind].map(style => (
              <ToolButton key={style.id} name={style.name} isOn={tool === style.id} onPick={() => pickTool(style.id)}>
                <span
                  className={cx("flex size-12 items-center justify-center", kind === "tape" ? "rounded-full" : "rounded-2xl border border-line")}
                  style={{ background: style.background }}
                >
                  {kind === "tape" && <span className="size-5 rounded-full border-[3px] border-[#d9c9ae] bg-paper" />}
                </span>
              </ToolButton>
            ))}
            <ToolButton name="지우기" isOn={isErasing} onPick={() => pickTool(ERASER)}>
              <span className="flex size-12 items-center justify-center rounded-full border border-line bg-card">
                <EraserIcon />
              </span>
            </ToolButton>
          </div>
        </div>
      </section>
    </div>
  );
};

const ToolButton = ({ name, isOn, onPick, children }: { name: string; isOn: boolean; onPick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={isOn} onClick={onPick} className={cx("flex flex-col items-center gap-1 pt-1 pb-1.5 active:opacity-60", isOn ? "font-bold text-ink" : "text-muted")}>
    <span className={cx("rounded-full p-0.5", isOn && "ring-2 ring-ink")}>{children}</span>
    <span className="text-[0.75rem] whitespace-nowrap">{name}</span>
  </button>
);
