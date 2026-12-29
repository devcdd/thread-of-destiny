import { useEffect, useLayoutEffect, useRef, useState, type DOMAttributes, type PointerEvent, type ReactNode } from "react";
import type { ICalendarDeco, TDecoKind } from "@/features/calendar/api";
import { applySteps, changesOf, cutDecos, FILL_STYLES, findDecoStyle, parseHex, presetStyle, strokeRange, TAPE_COLORS, TAPE_PATTERNS, tapeStyle, type IDecoPiece, type TDecoStep } from "@/features/calendar/decos";
import { useDecoPresets } from "@/features/calendar/queries";
import { useSaveDecosMutation } from "@/features/calendar/mutations";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { countDays, formatDayLabel, formatMonthLabel } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { newId } from "@/shared/lib/newId";
import { useDecoPicks } from "@/shared/lib/settings";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useToast } from "@/shared/ui/Toast";
import { Button, ChevronIcon, CloseIcon, cx, Segmented, useScrollLock } from "@/shared/ui/ui";
import { ColorSwatches } from "./ColorSwatches";
import { FillEditor, type IFillDraft } from "./FillEditor";
import { TapeRoll } from "./TapeRoll";

/** 긋는 동안 미리 보여 주는 꾸미기의 id */
export const GHOST_ID = "ghost";

const KINDS: { id: TDecoKind; label: string }[] = [
  { id: "tape", label: "테이프" },
  { id: "fill", label: "배경" },
];

/** 꾸미기 화면이 달력 칸에 넘기는 것 */
export interface IDecorating {
  /** 저장하지 않은 것과 지금 긋거나 지우는 것까지 얹은 꾸미기 */
  decos: ICalendarDeco[];
  handlers: DOMAttributes<HTMLElement> & { style: { touchAction: string } };
  /** 지우려고 그은 날 */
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
      className={cx("pointer-events-none col-span-full", isTape ? "mt-px h-[0.425rem] self-start [--tape-scale:0.7]" : "self-stretch", isGhost && "opacity-75")}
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

interface IDecorateScreenProps {
  /** 개인 꾸미기의 주인이 될 내 id */
  userId: string;
  month: string;
  /** 저장된 꾸미기 */
  saved: ICalendarDeco[];
  onMoveMonth: (delta: number) => void;
  renderMonth: (decorating: IDecorating) => ReactNode;
  onClose: () => void;
}

/** 달력 꾸미기. 테이프나 배경을 고르고 날짜 위를 긋는다. 저장을 누르기 전에는 이 화면에만 있고, 나가면 버린다. 달력을 옆으로 밀어 달을 넘기는 동작과 겹치지 않게 화면을 따로 덮는다 */
export const DecorateScreen = ({ userId, month, saved, onMoveMonth, renderMonth, onClose }: IDecorateScreenProps) => {
  const overlay = useScrollLock("sheet");
  const toast = useToast();
  const [kind, setKind] = useState<TDecoKind>("tape");
  const [picks, setPicks] = useDecoPicks();
  const [isErasing, setIsErasing] = useState(false);
  const [isPickingColor, setIsPickingColor] = useState(false);
  // 상대에게 보일 것은 그때마다 고르게, 켜 둔 것을 기억하지 않는다.
  const [isShared, setIsShared] = useState(false);
  const [stroke, setStroke] = useState<{ from: string; to: string; isKeyboard?: boolean }>();
  const [steps, setSteps] = useState<TDecoStep[]>([]);
  const decos = applySteps(saved, steps);
  const saveMutation = useSaveDecosMutation();
  const isSaving = saveMutation.isPending;
  const [isAskingLeave, setIsAskingLeave] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const [isScrollable, setIsScrollable] = useState(false);
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);
  // 달마다 주 수가 달라서 그릴 때마다 잰다.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) setIsScrollable(box.scrollHeight > box.clientHeight + 1);
  });
  const leave = () => {
    if (isSaving) return;
    if (steps.length > 0) setIsAskingLeave(true);
    else onClose();
  };
  useEscapeKey(() => (stroke ? setStroke(undefined) : leave()), true, overlay);

  const presets = useDecoPresets().data ?? [];
  const [editing, setEditing] = useState<IFillDraft>();
  const styles =
    kind === "tape"
      ? TAPE_PATTERNS.flatMap(({ id, color }) => tapeStyle(id, parseHex(picks.tapeColors?.[id] ?? "") ?? color) ?? [])
      : [...presets.map(presetStyle), ...FILL_STYLES];
  // 아직 고른 적이 없거나 고른 배경을 상대가 지웠으면 맨 앞의 것을 쓴다.
  const picked = isErasing ? undefined : (styles.find(style => style.id === picks[kind]) ?? styles[0]!);
  const isPreset = presets.some(preset => preset.id === picked?.id);
  const tapeColor = picked?.color;
  /** 저장한 배경은 id 대신 값을 붙여서, 나중에 고치거나 지워도 깐 것이 그대로 남는다 */
  const newDeco = (id: string, days: { startsOn: string; endsOn: string }): ICalendarDeco => ({
    id,
    kind,
    ...(isPreset && picked?.paint ? picked.paint : { style: picked?.id ?? "", color: tapeColor }),
    ...days,
    ownerId: isShared ? null : userId,
  });
  const range = stroke && strokeRange(stroke.from, stroke.to);
  const cutting = isErasing && range ? cutDecos(decos, kind, range, (from, index) => `${from.id}/${index}`) : [];
  // 기억해 둔 무늬나 새로 저장한 배경이 줄 밖에 있으면 보이게 민다.
  useEffect(() => {
    trayRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [kind, picked?.id]);

  const save = () =>
    saveMutation.mutate(changesOf(steps), {
      onSuccess: () => {
        haptic("success");
        onClose();
      },
      onError: reason => toast(errorText(reason), "error"),
    });
  const commit = (from: string, to: string) => {
    setStroke(undefined);
    const days = strokeRange(from, to);
    const step: TDecoStep = isErasing ? { kind: "cut", cuts: cutDecos(decos, kind, days, newId) } : { kind: "add", deco: newDeco(newId(), days) };
    if (step.kind === "cut" && step.cuts.length === 0) return;
    haptic("light");
    setSteps(list => [...list, step]);
  };
  const undo = () => {
    haptic("selection");
    setSteps(steps.slice(0, -1));
  };

  const pickKind = (next: TDecoKind) => {
    haptic("selection");
    setStroke(undefined);
    setIsPickingColor(false);
    setKind(next);
  };
  const pickStyle = (next: string) => {
    haptic("selection");
    setStroke(undefined);
    // 이미 고른 테이프를 한 번 더 누르면 색을 고른다.
    setIsPickingColor(kind === "tape" && picked?.id === next && !isPickingColor);
    setIsErasing(false);
    setPicks({ ...picks, [kind]: next });
  };
  const pickColor = (color: string) => {
    if (!picked) return;
    setPicks({ ...picks, tape: picked.id, tapeColors: { ...picks.tapeColors, [picked.id]: color } });
  };
  const pickEraser = () => {
    haptic("selection");
    setStroke(undefined);
    setIsPickingColor(false);
    setIsErasing(true);
  };
  const moveMonth = (delta: number) => {
    setStroke(undefined);
    onMoveMonth(delta);
  };

  const decorating: IDecorating = {
    decos: range ? applySteps(decos, [isErasing ? { kind: "cut", cuts: cutting } : { kind: "add", deco: newDeco(GHOST_ID, range) }]) : decos,
    isMarked: day => Boolean(isErasing && range && range.startsOn <= day && day <= range.endsOn),
    onKeyPick: day => {
      if (isSaving) return;
      if (stroke?.isKeyboard) commit(stroke.from, day);
      else setStroke({ from: day, to: day, isKeyboard: true });
    },
    handlers: {
      // 달력이 화면보다 길면 위아래로는 스크롤하게 두고 옆으로 시작한 손짓만 받는다.
      style: { touchAction: isScrollable ? "pan-y" : "none" },
      onPointerDown: event => {
        const day = dayAtPoint(event);
        if (isSaving || !event.isPrimary || event.button !== 0 || !day) return;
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
  const hintOf = () => {
    if (!range) {
      if (isErasing) return `${josa(kindName, "을", "를")} 지울 날을 누르거나 그어 보세요`;
      return `${kind === "tape" ? "테이프를 붙일" : "배경을 깔"} 날을 쭉 그어 보세요`;
    }
    if (isErasing && cutting.length === 0) return `여기에는 ${josa(kindName, "이", "가")} 없어요`;
    const days =
      range.startsOn === range.endsOn
        ? formatDayLabel(range.startsOn)
        : `${formatDayLabel(range.startsOn)}부터 ${formatDayLabel(range.endsOn)}까지 ${countDays(range.startsOn, range.endsOn)}일`;
    return isErasing ? `${days}만 지워요` : days;
  };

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
          <button type="button" aria-label="나가기" disabled={isSaving} onClick={leave} className={cx(ICON_BUTTON, "-ml-1.5 shrink-0")}>
            <CloseIcon />
          </button>
          <div className="flex min-w-0">
            <Segmented label="꾸미기 종류" options={KINDS} value={kind} onChange={pickKind} />
          </div>
          <button type="button" aria-label="되돌리기" disabled={steps.length === 0 || isSaving} onClick={undo} className={cx(ICON_BUTTON, "ml-auto shrink-0")}>
            <UndoIcon />
          </button>
          <Button variant="primary" className="shrink-0" disabled={steps.length === 0 || isSaving} onClick={save}>
            {isSaving ? "저장하는 중" : "저장"}
          </Button>
        </div>
      </header>
      <div ref={scrollRef} className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto overscroll-contain px-1 py-2 sm:px-4">
        <div className="mb-1 flex shrink-0 items-center">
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
      <label className={cx("shrink-0 border-t border-line bg-paper", isErasing && "opacity-40")}>
        <span className="mx-auto flex h-10 max-w-3xl items-center gap-2 px-4 text-[0.9rem] sm:px-7">
          <input type="checkbox" checked={isShared} disabled={isErasing} onChange={event => setIsShared(event.target.checked)} className="size-4 shrink-0 accent-ink" />
          둘이 같이 보기
          <span className="ml-auto text-[0.8rem] text-muted">{isShared ? "상대 달력에도 보여요" : "내 달력에만 보여요"}</span>
        </span>
      </label>
      <section aria-label={`${kindName} 고르기`} className="shrink-0 border-t border-line bg-paper pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl px-3 pt-3 sm:px-6">
          <div className="mb-1 flex h-9 items-center gap-1.5 px-1">
            {isPickingColor && tapeColor && !range ? (
              <ColorSwatches
                colors={TAPE_COLORS}
                value={tapeColor}
                onPick={pickColor}
                className="flex min-w-0 flex-1 items-center justify-between sm:justify-start sm:gap-3"
                swatchClassName="aspect-square w-7 min-w-0 after:-inset-x-0.5 after:-inset-y-2"
              />
            ) : (
              <p aria-live="polite" className="min-w-0 flex-1 truncate text-[0.9rem]">
                {hintOf()}
              </p>
            )}
            {tapeColor && !range && !isPickingColor && (
              <Button size="sm" onClick={() => setIsPickingColor(true)}>
                색 바꾸기
              </Button>
            )}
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
          {/* 여섯 주인 달도 스크롤 없이 다 보이게 한 줄로 두고 옆으로 민다. 지우기는 밀어도 늘 보이게 줄 밖에 둔다. */}
          <div className="flex pt-1">
            <div className="grid w-[4.25rem] shrink-0 border-r border-line pr-1.5 pb-0.5">
              <ToolButton name="지우기" isOn={isErasing} onPick={pickEraser}>
                <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-card">
                  <EraserIcon />
                </span>
              </ToolButton>
            </div>
            <div key={kind} ref={trayRef} className="-mr-3 grid min-w-0 flex-1 scroll-px-6 auto-cols-[4.5rem] grid-flow-col overflow-x-auto pr-3 pb-0.5 pl-1.5 sm:-mr-6 sm:pr-6">
              {kind === "fill" && (
                <ToolButton name="만들기" isOn={false} onPick={() => setEditing({ paint: FILL_STYLES[0]!.paint! })}>
                  <span className="flex size-11 items-center justify-center rounded-xl border border-dashed border-ink/40 text-[1.4rem] leading-none">+</span>
                </ToolButton>
              )}
              {styles.map(style => (
                <ToolButton key={style.id} name={style.label ?? style.name} label={style.name} isOn={picked?.id === style.id} onPick={() => pickStyle(style.id)}>
                  {kind === "tape" ? <TapeRoll style={style} /> : <span className="block size-11 rounded-xl border border-line" style={{ background: style.background }} />}
                </ToolButton>
              ))}
            </div>
          </div>
        </div>
      </section>
      {editing && (
        <FillEditor
          draft={editing}
          onSaved={id => {
            setEditing(undefined);
            pickStyle(id);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
      {isAskingLeave && (
        <ConfirmDialog
          title="저장하지 않고 나갈까요?"
          description="이번에 꾸민 것이 사라지고 달력은 들어오기 전으로 돌아가요."
          confirmLabel="나가기"
          onConfirm={onClose}
          onClose={() => setIsAskingLeave(false)}
        />
      )}
    </div>
  );
};

/** label은 보이는 이름만으로 모자랄 때 스크린 리더가 읽는 이름이다 */
const ToolButton = ({ name, label, isOn, onPick, children }: { name: string; label?: string; isOn: boolean; onPick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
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
