import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { FURNITURE_LABELS, HOME_LABELS } from "@/features/pet/home";
import { createRoomBoard, type TRoomBoard } from "@/features/pet/room/roomBoard";
import { freeSpotOf, leftOf, movedTo, placeOf, removalOf, withLook, type IRoom, type IRoomEdit, type IRoomPlan, type TPlace } from "@/features/pet/room/roomPlan";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { petSound } from "@/features/pet/sound/player";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import type { TSky } from "@/features/pet/stageRoom";
import { FULL_VIEW_MS } from "@/features/pet/useFullView";
import { itemId, splitItem } from "@/features/pet/wardrobe";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";
import { isTextField } from "@/shared/lib/keyboard";
import { topOverlay } from "@/shared/lib/overlays";
import { LoadState, type ILoadQuery } from "@/shared/ui/LoadState";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { ChipRow } from "./ChipRow";
import { FurnitureThumb } from "./FurnitureThumb";
import { HomeItemArt } from "./HomeItemArt";
import { DoodleButton, ShopIcon, UndoIcon } from "./PetIcons";
import { LazyArt, PickTile } from "./PickTile";

type TSurface = "wall" | "pattern" | "floor" | "curtain";
export type TRoomGroup = `put:${TPlace}` | TSurface;

const GROUPS: { key: TRoomGroup; label: string }[] = [
  { key: "put:floor", label: "가구" },
  { key: "put:small", label: "소품" },
  { key: "put:rug", label: "러그" },
  { key: "put:wall", label: "벽 장식" },
  { key: "put:ceiling", label: "천장" },
  { key: "wall", label: "벽지" },
  { key: "pattern", label: "무늬" },
  { key: "floor", label: "바닥" },
  { key: "curtain", label: "커튼" },
];

/** 상품이 들어 있는 분류 */
const groupOf = (id: string): TRoomGroup => {
  const { slot, part } = splitItem(id);
  return slot === "home" ? `put:${placeOf(part)}` : (slot as TSurface);
};

const placeIn = (group: TRoomGroup) => (group.startsWith("put:") ? (group.slice(4) as TPlace) : undefined);

/** 방향키 한 번에 옮기는 거리. Shift를 누르면 크게 옮긴다 */
const NUDGE = 8;
const BIG_NUDGE = 48;
const NUDGES: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** 칸을 누른 손가락이 이만큼 움직이면 꺼내는 것으로 본다. 옆으로 미는 것은 브라우저가 먼저 가져간다 */
const TAKE_SLOP = 7;

const HINT_MS = 7000;

const reducesMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 가구를 끌어다 놓는 방 꾸미기. 화면을 통째로 덮는다. 바꾼 것은 edit으로 넘기고, 언제 저장할지는 부르는 쪽이 정한다 */
export const RoomEditor = ({
  label,
  plan,
  room,
  edit,
  undo,
  canUndo,
  loading,
  sky,
  isOn,
  gifted = [],
  idOf,
  lead,
  done,
  side,
  phase = "open",
  onShop,
  onEscape,
}: {
  label: string;
  plan: IRoomPlan;
  room: IRoom;
  edit: (change: IRoomEdit) => void;
  undo: () => void;
  canUndo: boolean;
  /** 방을 아직 받지 못했으면 기다리는 쿼리를 넘긴다 */
  loading?: ILoadQuery;
  sky: TSky | null | undefined;
  /** 화면이 보이는 동안만 그린다 */
  isOn: boolean;
  /** 꾸미러 온 받은 선물의 상품 id. 처음에 그 분류를 펼치고 놓기 전까지 칸에 표시한다 */
  gifted?: readonly string[];
  /** 새로 놓을 가구의 id */
  idOf: (name: string) => string;
  /** 위 버튼 줄의 맨 앞과 맨 끝에 두는 버튼 */
  lead?: ReactNode;
  done: ReactNode;
  /** 위 버튼 줄 아래에 양 끝으로 벌려 두는 버튼. 가구를 고르거나 끄는 동안에는 가리지 않게 숨긴다 */
  side?: ReactNode;
  /** 드나드는 단계. 돌보기 화면 위에 열 때만 넘긴다. 방은 다가오고 아래 칸은 화면 밑에서 올라온다 */
  phase?: Exclude<TSheetPhase, "closed">;
  /** 상점으로 간다. 상점이 없는 예전 서버면 넘기지 않는다 */
  onShop?: (group: TRoomGroup) => void;
  onEscape: () => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<TRoomBoard>(undefined);
  const [group, setGroup] = useState<TRoomGroup>(() => (gifted[0] ? groupOf(gifted[0]) : "put:floor"));
  const [selectedId, setSelectedId] = useState<string>();
  const [drag, setDrag] = useState<{ isNew: boolean; isOut: boolean }>();
  const [isWhole, setIsWhole] = useState(false);
  const [hasHint, setHasHint] = useState(true);
  const isReady = !loading;
  const selected = room.items.find(item => item.id === selectedId);

  const editRef = useRef(edit);
  useLayoutEffect(() => {
    editRef.current = edit;
  }, [edit]);

  useEffect(() => {
    const timer = setTimeout(() => setHasHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const board = createRoomBoard(
      plan,
      canvas,
      () => trayRef.current,
      () => barRef.current,
      {
        onSelect: setSelectedId,
        onEdit: change => {
          editRef.current(change);
          petSound.play(change.remove ? "whisk" : "thud");
        },
        onHaptic: haptic,
        onDrag: setDrag,
        onZoom: setIsWhole,
      },
      reducesMotion(),
    );
    boardRef.current = board;
    const measure = () => board.resize(canvas.clientWidth, canvas.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      board.destroy();
      boardRef.current = undefined;
    };
  }, [plan]);

  useLayoutEffect(() => {
    if (isReady) boardRef.current?.set(room, sky);
  }, [isReady, room, sky?.kind, sky?.night, sky?.golden]);

  useEffect(() => boardRef.current?.setPaused(!isOn), [isOn]);

  useEscapeKey(() => (selectedId ? boardRef.current?.select(undefined) : onEscape()));

  const change = (next: IRoomEdit) => {
    haptic("light");
    edit(next);
  };
  const flip = () => selected && change({ put: [{ ...selected, flip: !selected.flip }] });
  const remove = () => {
    if (!selected) return;
    boardRef.current?.select(undefined);
    petSound.play("whisk");
    change(removalOf(plan, room.items, selected.id));
  };
  const add = (name: string) => {
    const id = idOf(name);
    petSound.play("thud");
    change({ put: [{ id, name, flip: false, ...freeSpotOf(plan, room.items, name, boardRef.current!.middle) }] });
    // 바뀐 방을 판이 받은 뒤라야 놓은 자리를 안다.
    requestAnimationFrame(() => boardRef.current?.select(id));
  };
  /** 이미 다 놓은 가구의 칸을 누르면 방에서 그 가구를 찾아 준다. 여럿이면 누를 때마다 다음 것이다 */
  const find = (name: string) => {
    const placed = room.items.filter(item => item.name === name);
    const next = placed[(placed.findIndex(item => item.id === selectedId) + 1) % placed.length];
    if (next) boardRef.current?.select(next.id);
    haptic("selection");
    petSound.play("tap");
  };

  const keys = useRef<(event: KeyboardEvent) => void>(undefined);
  useLayoutEffect(() => {
    keys.current = event => {
      // 버릴지 묻는 창이 떠 있는 동안에 누른 키는 그 창의 것이다.
      if (!selected || topOverlay() || event.metaKey || event.ctrlKey || event.altKey || isTextField(document.activeElement)) return;
      const step = NUDGES[event.key];
      if (step) {
        event.preventDefault();
        const size = event.shiftKey ? BIG_NUDGE : NUDGE;
        edit({ put: movedTo(plan, room.items, selected.id, selected.x + step[0] * size, selected.y + step[1] * size) });
        boardRef.current?.select(selected.id);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove();
      }
    };
  });
  useEffect(() => {
    const down = (event: KeyboardEvent) => keys.current?.(event);
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const place = placeIn(group);
  const isTakingOut = !!drag && !drag.isNew;

  return (
    <section role="dialog" aria-modal aria-label={label} className={cx("absolute inset-0 z-30 flex flex-col text-ink lying:flex-row", phase === "open" && "bg-paper")}>
      <div className={cx("relative min-h-0 min-w-0 flex-1 overflow-hidden", phase === "open" && "bg-[#bfe0f6]")}>
        <canvas
          ref={canvasRef}
          aria-hidden
          className={cx(
            "absolute inset-0 size-full touch-none select-none [-webkit-touch-callout:none]",
            phase === "opening" && "animate-[room-near_cubic-bezier(0.32,0.72,0,1)_backwards]",
            phase === "closing" && "animate-[room-far_cubic-bezier(0.32,0.72,0,1)_forwards]",
          )}
          style={{ animationDuration: `${FULL_VIEW_MS}ms` }}
        />
        <p className="sr-only">가구를 고른 뒤 방향키로 옮기고, Shift와 함께 누르면 크게 옮겨요. Delete로 치워요.</p>
        <ul className="sr-only">
          {room.items.map(item => (
            <li key={item.id}>
              <button type="button" aria-pressed={item.id === selectedId} onFocus={() => boardRef.current?.select(item.id)} onClick={() => boardRef.current?.select(item.id)}>
                {FURNITURE_LABELS[item.name]} 고르기
              </button>
            </li>
          ))}
        </ul>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] *:pointer-events-auto">
          {lead}
          <DoodleButton label="되돌리기" disabled={!canUndo} onClick={() => (haptic("light"), undo())} className="text-(--game-line-day) transition-opacity disabled:opacity-45">
            <UndoIcon className="size-7" />
          </DoodleButton>
          <FloatButton onClick={() => (haptic("selection"), boardRef.current?.toggleWhole())}>{isWhole ? "크게 보기" : "전체 보기"}</FloatButton>
          {done}
        </div>
        {side && !selected && !drag && (
          <div className="pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 flex items-center justify-between px-3 *:pointer-events-auto">{side}</div>
        )}

        {hasHint && isReady && !canUndo && !drag && (
          <p className={cx("pointer-events-none absolute inset-x-0 z-10 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full bg-(--game-ink-day)/80 px-3.5 py-1.5 text-center text-[0.85rem] font-bold break-keep text-white", side ? "top-[calc(max(0.75rem,env(safe-area-inset-top))+7rem)]" : "top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)]")}>
            가구를 방으로 끌어다 놓아요
          </p>
        )}

        <div ref={barRef} role="group" aria-label={selected && `${FURNITURE_LABELS[selected.name]} 다루기`} style={{ visibility: "hidden" }} className="game-key absolute top-0 left-0 z-10 flex rounded-full p-0.5 text-[0.88rem] font-bold whitespace-nowrap">
          <button type="button" onClick={flip} className="flex h-11 items-center gap-1.5 rounded-full pr-3.5 pl-3.5 active:bg-[#4a3a34]/10">
            <FlipIcon />
            뒤집기
          </button>
          <span className="my-2.5 w-px bg-[#4a3a34]/20" aria-hidden />
          <button type="button" {...OWN_SOUND} onClick={remove} className="flex h-11 items-center gap-1.5 rounded-full pr-3.5 pl-3.5 active:bg-[#4a3a34]/10">
            <PutAwayIcon />
            치우기
          </button>
        </div>
      </div>

      <div
        ref={trayRef}
        className={cx(
          "relative z-10 -mt-4 shrink-0 rounded-t-3xl bg-paper pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)]",
          "lying:mt-0 lying:flex lying:w-72 lying:flex-col lying:rounded-none lying:pr-[env(safe-area-inset-right)]",
          phase === "opening" && "animate-[sheet-up_cubic-bezier(0.32,0.72,0,1)_backwards]",
          phase === "closing" && "animate-[sheet-down_cubic-bezier(0.32,0.72,0,1)_forwards]",
        )}
        style={{ animationDuration: `${FULL_VIEW_MS}ms` }}
      >
        {!loading ? (
          <>
            <div className="shrink-0 px-4 sm:px-6">
              <ChipRow label="꾸미기 분류" items={GROUPS} value={group} onChange={setGroup} />
            </div>
            {place ? (
              <FurnitureTray key={group} place={place} room={room} gifted={gifted} selectedName={selected?.name} boardRef={boardRef} idOf={idOf} onAdd={add} onFind={find} onShop={onShop && (() => onShop(group))} />
            ) : (
              <SurfaceTray key={group} slot={group as TSurface} room={room} gifted={gifted} onPick={part => change({ look: withLook(room.look, group as TSurface, part) })} onShop={onShop && (() => onShop(group))} />
            )}
          </>
        ) : (
          <LoadState query={loading} className="py-10" />
        )}
        {isTakingOut && (
          <div aria-hidden className={cx("pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-t-3xl text-[0.95rem] font-bold lying:rounded-none", drag.isOut ? "bg-thread text-paper" : "bg-paper/92 text-muted")}>
            <PutAwayIcon />
            {drag.isOut ? "손을 떼면 치워져요" : "여기로 가져오면 치워져요"}
          </div>
        )}
      </div>
    </section>
  );
};

export const FloatButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className={cx("game-key h-9 shrink-0 rounded-full px-3.5 text-[0.88rem] font-bold", TAP_AREA_Y)}>
    {children}
  </button>
);

// 줄의 여백까지 밀 수 있게 여백을 스크롤 칸 안에 둔다.
const ROW = "flex gap-2 overflow-x-auto overscroll-contain px-4 pt-1 pb-1.5 [scrollbar-width:none] sm:px-6 lying:min-h-0 lying:flex-1 lying:flex-wrap lying:content-start lying:overflow-x-hidden lying:overflow-y-auto";

const ART_SIZE = 58;

const FurnitureTray = ({
  place,
  room,
  gifted,
  selectedName,
  boardRef,
  idOf,
  onAdd,
  onFind,
  onShop,
}: {
  place: TPlace;
  room: IRoom;
  gifted: readonly string[];
  selectedName?: string;
  boardRef: { current: TRoomBoard | undefined };
  idOf: (name: string) => string;
  onAdd: (name: string) => void;
  onFind: (name: string) => void;
  onShop?: () => void;
}) => {
  const press = useRef<{ pointerId: number; x: number; y: number; isTaken: boolean }>(undefined);
  const isGifted = (name: string) => gifted.includes(itemId("home", name));
  const names = Object.keys(FURNITURE_LABELS)
    .filter(name => (room.stock[name] ?? 0) > 0 && placeOf(name) === place)
    // 받은 선물이 줄 밖에 있으면 꾸미러 와서도 찾지 못한다.
    .sort((a, b) => Number(isGifted(b)) - Number(isGifted(a)));

  const move = (event: PointerEvent<HTMLButtonElement>, name: string) => {
    const now = press.current;
    if (now?.pointerId !== event.pointerId) return;
    if (now.isTaken) return boardRef.current?.drag(event);
    if (leftOf(room, name) <= 0 || Math.hypot(event.clientX - now.x, event.clientY - now.y) < TAKE_SLOP) return;
    now.isTaken = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    boardRef.current?.take({ id: idOf(name), name, x: 0, y: 0, flip: false }, event);
  };
  const end = (event: PointerEvent<HTMLButtonElement>, isDropped: boolean) => {
    if (press.current?.pointerId !== event.pointerId) return;
    if (press.current.isTaken) boardRef.current?.drop(event, isDropped);
    else if (!isDropped) press.current = undefined;
  };

  return (
    <div className={cx(ROW, "[touch-action:pan-x] lying:[touch-action:pan-y]")}>
      {names.map(name => {
        const left = leftOf(room, name);
        const isAllPlaced = left <= 0;
        const isGift = isGifted(name) && !isAllPlaced;
        return (
          <button
            key={name}
            type="button"
            {...OWN_SOUND}
            aria-label={isAllPlaced ? `${FURNITURE_LABELS[name]}, 다 놓았어요. 방에서 찾기` : `${FURNITURE_LABELS[name]} 놓기, ${isGift ? "받은 선물이에요" : `${left}개 남음`}`}
            onPointerDown={event => {
              if (event.pointerType !== "mouse" || event.button === 0) press.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, isTaken: false };
            }}
            onPointerMove={event => move(event, name)}
            onPointerUp={event => end(event, true)}
            onPointerCancel={event => end(event, false)}
            onClick={() => {
              // 끌어다 놓은 뒤에도 click이 온다.
              const wasTaken = press.current?.isTaken;
              press.current = undefined;
              if (!wasTaken) (isAllPlaced ? onFind : onAdd)(name);
            }}
            className={cx(
              "relative flex w-20 shrink-0 flex-col items-center game-corner pt-1.5 pb-1 transition-transform select-none [-webkit-touch-callout:none] active:translate-y-0.5 lying:w-[calc((100%-1rem)/3)]",
              isAllPlaced ? "bg-ink/8" : "game-tile",
              selectedName === name && "ring-2 ring-thread",
            )}
          >
            <span className={cx(isAllPlaced && "opacity-35")}>
              <FurnitureThumb name={name} size={ART_SIZE} />
            </span>
            <span className={cx("w-full truncate px-1 text-center text-[0.72rem] leading-5", isAllPlaced && "text-muted")}>{isAllPlaced ? "놓았어요" : FURNITURE_LABELS[name]}</span>
            {isGift && <span className="absolute top-1 left-1 rounded-full bg-thread px-1.5 text-[0.65rem] leading-4 font-bold text-paper">선물</span>}
            {left > 1 && <span className="absolute top-1 right-1 min-w-5 rounded-full bg-[#e8695a] px-1.5 text-center text-[0.72rem] leading-5 font-bold text-white">{left}</span>}
          </button>
        );
      })}
      {names.length === 0 && <p className="flex h-22 items-center px-1 text-[0.85rem] break-keep text-muted">아직 놓을 것이 없어요</p>}
      {onShop && <ShopTile onClick={onShop} />}
    </div>
  );
};

const SurfaceTray = ({ slot, room, gifted, onPick, onShop }: { slot: TSurface; room: IRoom; gifted: readonly string[]; onPick: (part: string) => void; onShop?: () => void }) => {
  const parts = Object.keys(HOME_LABELS[slot]).filter(part => room.looks.includes(itemId(slot, part)) || room.look[slot] === part);
  return (
    <div role="group" aria-label={GROUPS.find(({ key }) => key === slot)?.label} className={ROW}>
      {parts.map(part => {
        const isOn = room.look[slot] === part;
        return (
          <div key={part} className="flex w-22 shrink-0 flex-col lying:w-[calc((100%-0.5rem)/2)]">
            <PickTile label={HOME_LABELS[slot][part]!} isOn={isOn} isGifted={gifted.includes(itemId(slot, part))} onClick={() => !isOn && onPick(part)}>
              <LazyArt isEager className="aspect-[12/8]">
                <HomeItemArt home={{ ...room.look, furniture: [] }} slot={slot} part={part} />
              </LazyArt>
              <span className={cx("w-full truncate px-1 py-0.5 text-center text-[0.72rem]", isOn && "font-bold")}>{HOME_LABELS[slot][part]}</span>
            </PickTile>
          </div>
        );
      })}
      {onShop && <ShopTile onClick={onShop} />}
    </div>
  );
};

const ShopTile = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-22 w-20 shrink-0 flex-col items-center justify-center gap-0.5 game-corner border-(length:--game-line-width) border-dashed border-(--game-line) text-[0.72rem] leading-tight text-muted active:scale-95 lying:w-[calc((100%-1rem)/3)]"
  >
    <ShopIcon className="size-7" />
    상점 가기
  </button>
);

const FlipIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-4.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
    <path d="M9.5 6 3 18h6.5ZM14.5 6 21 18h-6.5Z" />
    <path d="M14.5 6 21 18h-6.5Z" fill="currentColor" />
  </svg>
);

const PutAwayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-4.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
    <path d="M4 13v6.5h16V13M12 4v10M8 10.5l4 4 4-4" />
  </svg>
);
