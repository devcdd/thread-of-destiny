import { useMemo, useRef, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useMapWeather } from "@/features/map/queries";
import type { useDraftHistory } from "@/features/pet/draftHistory";
import { FURNITURE_LABELS, HOME_LABELS } from "@/features/pet/home";
import { editHome, HOME_ROOM, inOldSpots, itemsIn, type IFurnishedHome } from "@/features/pet/room/homePlan";
import { lookOf, type IRoom } from "@/features/pet/room/roomPlan";
import type { TSheetPhase } from "@/features/pet/sheetPhase";
import { itemId } from "@/features/pet/wardrobe";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { ChevronIcon, cx } from "@/shared/ui/ui";
import { BackIcon, DoodleButton } from "./PetIcons";
import { FloatButton, RoomEditor, type TRoomGroup } from "./RoomEditor";
import type { IShopStart } from "./ShopPanel";

const SURFACES = ["wall", "pattern", "floor", "curtain"] as const;

/** 상점에서 같은 것을 파는 분류 */
const SHOP_STARTS: Record<TRoomGroup, IShopStart> = {
  "put:floor": { label: "가구" },
  "put:rug": { label: "가구", kind: "rug" },
  "put:small": { label: "오브제", kind: "small" },
  "put:wall": { label: "오브제", kind: "wall" },
  "put:ceiling": { label: "오브제", kind: "ceiling" },
  wall: { label: "벽지" },
  pattern: { label: "벽지" },
  floor: { label: "바닥" },
  curtain: { label: "커튼" },
};

/** 집 꾸미기. 우리 방과 같은 판에서 가구를 끌어다 놓지만, 저장을 눌러야 서버에 남는다. 같은 가구는 하나씩만 놓아서 이름이 id다 */
export const HomeEditor = ({
  history,
  knowsSpots,
  canUse,
  gifted,
  isSaving,
  phase,
  openShop,
  onOurRoom,
  onSave,
  onClose,
}: {
  history: ReturnType<typeof useDraftHistory<IFurnishedHome>>;
  /** 서버가 놓은 자리를 저장하는지. 아니면 예전처럼 자리마다 하나씩, 정해진 자리에만 놓는다 */
  knowsSpots: boolean;
  canUse: (id: string) => boolean;
  gifted: string[];
  isSaving: boolean;
  phase: Exclude<TSheetPhase, "closed">;
  openShop?: (start: IShopStart) => void;
  /** 만나기의 우리 방으로 간다 */
  onOurRoom: () => void;
  onSave: () => void;
  onClose: () => void;
}) => {
  const isActive = useIsScreenActive();
  const weather = useMapWeather(undefined, undefined);
  const isClosing = phase === "closing";
  // 버리고 나가면 고치던 방이 바로 원래대로 돌아가서, 사라지는 동안에는 나갈 때의 방을 그대로 보여 준다.
  const heldRef = useRef(history);
  if (!isClosing) heldRef.current = history;
  const { draft, change, undo, canUndo, isDirty, revert } = heldRef.current;
  const names = Object.keys(FURNITURE_LABELS).filter(name => canUse(itemId("home", name)));
  const looks = SURFACES.flatMap(slot => Object.keys(HOME_LABELS[slot]).map(part => itemId(slot, part))).filter(canUse);
  // 원래 자리로 되돌아가 전과 같은 방이 되어도, 판이 끌어다 놓은 모습을 버리고 다시 그리게 한다.
  const [returned, setReturned] = useState(0);
  // PetGame이 1초마다 다시 그려져서, 바뀐 것이 없으면 같은 방을 넘겨 판이 다시 그리지 않게 한다.
  const room = useMemo<IRoom>(
    () => ({ look: lookOf(draft), items: itemsIn(draft), stock: Object.fromEntries(names.map(name => [name, 1])), looks }),
    [draft, returned, names.join(), looks.join()],
  );
  return (
    <div inert={isClosing} className={cx("absolute inset-0 z-30", isClosing ? "animate-[fade-out_260ms_ease-in-out_forwards]" : "motion-safe:animate-[fade-in_220ms_ease-out]")}>
      <RoomEditor
        label="집 꾸미기"
        phase={phase}
        plan={HOME_ROOM}
        room={room}
        edit={edit => {
          if (isClosing) return;
          const next = editHome(draft, edit);
          if (knowsSpots) return change(next);
          change(inOldSpots(next));
          setReturned(count => count + 1);
        }}
        undo={undo}
        canUndo={canUndo && !isSaving}
        sky={weather?.partner}
        isOn={isActive && !isClosing}
        gifted={gifted}
        idOf={name => name}
        lead={
          <DoodleButton autoFocus={IS_FINE_POINTER} label="돌보기로 돌아가기" onClick={onClose}>
            <BackIcon className="size-7" />
          </DoodleButton>
        }
        done={
          <button
            type="button"
            disabled={!isDirty || isSaving}
            onClick={onSave}
            className="game-key ml-auto h-11 min-w-0 truncate rounded-full px-5 text-[1rem] font-bold outline-offset-2 transition-opacity [--key:#ffb65c] disabled:opacity-60 max-[359px]:px-1.5 max-[359px]:text-[0.8125rem]"
          >
            {isSaving ? "저장하는 중" : "저장하기"}
          </button>
        }
        side={
          <>
            {isDirty ? <FloatButton onClick={revert}>처음으로</FloatButton> : <span />}
            <FloatButton onClick={onOurRoom}>
              <span className="flex items-center gap-0.5">
                우리 방 꾸미러 가기
                <ChevronIcon direction="right" />
              </span>
            </FloatButton>
          </>
        }
        onShop={openShop && (group => openShop(SHOP_STARTS[group]))}
        onEscape={() => !isClosing && onClose()}
      />
    </div>
  );
};
