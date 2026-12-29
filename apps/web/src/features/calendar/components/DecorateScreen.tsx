import { useEffect, useLayoutEffect, useRef, useState, type DOMAttributes, type PointerEvent, type ReactNode } from "react";
import type { ICalendarDeco, TDecoKind } from "@/features/calendar/api";
import { DECO_STYLES, decosTouching, findDecoStyle, presetStyle, strokeRange, type IDecoPiece } from "@/features/calendar/decos";
import { useDecoPresets } from "@/features/calendar/queries";
import { useAddDecosMutation, useRemoveDecosMutation } from "@/features/calendar/mutations";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { countDays, formatDayLabel, formatMonthLabel } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { newId } from "@/shared/lib/newId";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, cx, Segmented, useScrollLock } from "@/shared/ui/ui";
import { FillEditor, type IFillDraft } from "./FillEditor";
import { TapeRoll } from "./TapeRoll";

/** 긋는 동안 미리 보여 주는 꾸미기의 id */
export const GHOST_ID = "ghost";

const KINDS: { id: TDecoKind; label: string }[] = [
  { id: "tape", label: "테이프" },
  { id: "fill", label: "배경" },
];

const ERASER = "eraser";

const TRAY = "grid gap-y-1 pt-1";
const SHORT_ROW =
  "[@media(max-height:740px)]:-mx-3 [@media(max-height:740px)]:auto-cols-[4.5rem] [@media(max-height:740px)]:grid-flow-col [@media(max-height:740px)]:grid-cols-none [@media(max-height:740px)]:grid-rows-1 [@media(max-height:740px)]:overflow-x-auto [@media(max-height:740px)]:px-3";
const TAPE_TRAY = cx(TRAY, "grid-cols-5", SHORT_ROW);
// 저장한 배경이 늘어도 높이가 그대로라 달력을 가리지 않게, 두 줄로 두고 옆으로 민다. 다섯 칸 반이 보여서 더 있다는 것을 알 수 있다.
const FILL_TRAY = cx(TRAY, "-mx-3 auto-cols-[18%] grid-flow-col grid-rows-2 overflow-x-auto px-3 pb-0.5", SHORT_ROW);

/** 꾸미기 화면이 달력 칸에 넘기는 것 */
export interface IDecorating {
  ghost?: ICalendarDeco;
  handlers: DOMAttributes<HTMLElement> & { style: { touchAction: string } };
  /** 지우려고 그은 날이나 키보드로 고른 시작 날 */
  isMarked: (day: string) => boolean;
  onKeyPick: (day: string) => void;
}

export const decoLabel = (deco: ICalendarDeco) => `${findDecoStyle(deco)?.name ?? ""} ${deco.kind === "tape" ? "테이프" : "배경"}`.trim();

/** 테이프의 한쪽 끝을 위에서 아래로 따라가는 점. inward는 테이프 안쪽 방향이다 */
const tapeEdge = (weekday: number, isTorn: boolean, inward: 1 | -1) => {
  const at = (offset: number, y: number) => `calc(${(weekday / 7) * 100}% + ${offset * inward}px) ${y}%`;
  // 이어지는 쪽은 칸 너비가 소수점 픽셀이라 틈이 비치지 않게 옆 조각과 조금 겹친다.
  return isTorn ? [at(3.5, 0), at(1.5, 25), at(3.5, 50), at(1.5, 75), at(3.5, 100)] : [at(-0.5, 0), at(-0.5, 100)];
};

/**
 * 달력 한 주에 놓이는 꾸미기 한 조각. 날짜 칸과 같은 grid 안에서 칸 뒤에 깔린다.
 * 나란히 붙은 같은 무늬가 어긋나지 않게, 조각마다 한 주 너비로 무늬를 그리고 제 칸만 남겨 자른다
 */
export const DecoPiece = ({ piece: { deco, from, to, isStart, isEnd }, row, isGhost }: { piece: IDecoPiece; row: number; isGhost: boolean }) => {
  const style = findDecoStyle(deco);
  if (!style) return null;
  const isTape = deco.kind === "tape";
  const clipPath = isTape
    ? `polygon(${[...tapeEdge(from, isStart, 1), ...tapeEdge(to + 1, isEnd, -1).reverse()].join(", ")})`
    : `inset(0 ${((6 - to) / 7) * 100}% 0 ${(from / 7) * 100}%)`;
  return (
    <span
      aria-hidden
      className={cx("pointer-events-none col-span-full", isTape ? "mt-px h-1.5 self-start [--tape-scale:0.6]" : "self-stretch", isGhost && "opacity-75")}
      style={{ gridRow: row, background: style.background, clipPath }}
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
  // 달마다 주 수가 달라서 그릴 때마다 잰다.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) setIsScrollable(box.scrollHeight > box.clientHeight + 1);
  });
  useEscapeKey(() => (stroke ? setStroke(undefined) : onClose()), true, overlay);

  const isErasing = tool === ERASER;
  const presets = useDecoPresets().data ?? [];
  const [editing, setEditing] = useState<IFillDraft>();
  const styles = kind === "tape" ? DECO_STYLES.tape : [...presets.map(presetStyle), ...DECO_STYLES.fill];
  // 고른 배경을 상대가 지웠으면 첫 기본 무늬로 돌아간다.
  const picked = isErasing ? undefined : (styles.find(style => style.id === tool) ?? DECO_STYLES[kind][0]!);
  const isPreset = presets.some(preset => preset.id === picked?.id);
  /** 저장한 배경은 id 대신 값을 붙여서, 나중에 고치거나 지워도 깐 것이 그대로 남는다 */
  const newDeco = (id: string, days: { startsOn: string; endsOn: string }): ICalendarDeco => ({
    id,
    kind,
    ...(isPreset && picked?.paint ? picked.paint : { style: picked?.id ?? "" }),
    ...days,
    ownerId: null,
  });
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
      : { kind: "add", decos: [newDeco(newId(), days)] };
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
    ghost: range && !isErasing ? newDeco(GHOST_ID, range) : undefined,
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
      : `${kind === "tape" ? "테이프를 붙일 날을 손가락으로" : "배경을 깔 날을"} 쭉 그어 보세요`;

  const eraser = (
    <ToolButton name="지우기" isOn={isErasing} onPick={() => pickTool(ERASER)}>
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-card">
        <EraserIcon />
      </span>
    </ToolButton>
  );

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
          <div className="mb-1 flex h-9 items-center gap-1.5 px-1">
            <p aria-live="polite" className="min-w-0 flex-1 truncate text-[0.9rem]">
              {hint}
            </p>
            {picked?.paint && !range && (
              <>
                {isPreset && (
                  <Button size="sm" onClick={() => picked.paint && setEditing({ id: picked.id, paint: picked.paint })}>
                    수정하기
                  </Button>
                )}
                <Button size="sm" onClick={() => picked.paint && setEditing({ paint: picked.paint })}>
                  복제
                </Button>
              </>
            )}
          </div>
          {/* 키가 작은 휴대폰에서는 달력이 가려지지 않게 한 줄로 두고 옆으로 민다. */}
          <div className={kind === "tape" ? TAPE_TRAY : FILL_TRAY}>
            {kind === "fill" && (
              <ToolButton name="만들기" isOn={false} onPick={() => setEditing({ paint: DECO_STYLES.fill[0]!.paint! })}>
                <span className="flex size-11 items-center justify-center rounded-xl border border-dashed border-ink/40 text-[1.4rem] leading-none">+</span>
              </ToolButton>
            )}
            {kind === "fill" && eraser}
            {styles.map(style => (
              <ToolButton key={style.id} name={style.name} isOn={picked?.id === style.id} onPick={() => pickTool(style.id)}>
                {kind === "tape" ? <TapeRoll style={style} /> : <span className="block size-11 rounded-xl border border-line" style={{ background: style.background }} />}
              </ToolButton>
            ))}
            {kind === "tape" && eraser}
          </div>
        </div>
      </section>
      {editing && (
        <FillEditor
          draft={editing}
          onSaved={id => {
            setEditing(undefined);
            setTool(id);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
};

const ToolButton = ({ name, isOn, onPick, children }: { name: string; isOn: boolean; onPick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={isOn}
    onClick={onPick}
    className={cx(
      "flex flex-col items-center gap-2 rounded-2xl border pt-2.5 pb-1.5 transition-colors active:opacity-60",
      isOn ? "border-ink/60 bg-card font-bold text-ink shadow-sm" : "border-transparent text-muted",
    )}
  >
    {children}
    <span className="text-[0.75rem] whitespace-nowrap">{name}</span>
  </button>
);
