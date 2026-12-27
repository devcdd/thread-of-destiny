import type { ReactNode } from "react";
import type { IBoothPhoto } from "@/features/booth/photos";
import { DEFAULT_PLACEMENT, ZOOM, type IPlacement } from "@/features/booth/placement";
import { Button } from "@/shared/ui/ui";
import { BottomPanel, ICONS, NextButton, Slider, ToolButton } from "./parts";

/**
 * 3단계. 칸을 눌러 고르고 끌어서 사진 자리를 맞춘다. 크기와 좌우 반전, 자리 바꾸기, 빼기를 칸마다 한다.
 * 담았지만 칸에 들어가지 않은 사진은 아래 줄에서 눌러 고른 칸에 넣는다
 */
export const PlaceStep = ({
  sheet,
  cells,
  places,
  rest,
  selected,
  isSwapping,
  onZoom,
  onFlip,
  onSwapToggle,
  onTakeOut,
  onUseRest,
  onMore,
  onNext,
}: {
  sheet: ReactNode;
  cells: (IBoothPhoto | null)[];
  places: IPlacement[];
  rest: IBoothPhoto[];
  selected: number;
  isSwapping: boolean;
  onZoom: (zoom: number) => void;
  onFlip: () => void;
  onSwapToggle: () => void;
  onTakeOut: () => void;
  onUseRest: (photo: IBoothPhoto) => void;
  onMore: () => void;
  onNext: () => void;
}) => {
  const holes = cells.filter(cell => !cell).length;
  const place = places[selected] ?? DEFAULT_PLACEMENT;
  const isHole = !cells[selected];
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-3">
        <div className="min-h-0 w-full flex-1">{sheet}</div>
        {!isSwapping && <p className="mt-2 shrink-0 text-[0.85rem] text-muted">칸을 눌러 고르고, 끌어서 사진 자리를 맞춰요</p>}
      </div>
      <BottomPanel>
        {isSwapping ? (
          <div className="flex h-28 flex-col items-center justify-center gap-2.5">
            <strong className="text-[1.1rem]">{selected + 1}번과 바꿀 칸을 눌러 주세요</strong>
            <Button onClick={onSwapToggle}>그만두기</Button>
          </div>
        ) : isHole ? (
          <div className="flex h-28 flex-col items-center justify-center gap-2.5">
            <strong className="text-[1.1rem]">{selected + 1}번 칸이 비었어요</strong>
            <Button onClick={onMore}>
              <span className="[&_svg]:size-5">{ICONS.photo}</span>
              사진 더 담기
            </Button>
          </div>
        ) : (
          <div>
            <Slider
              label="크기"
              icon={ICONS.zoom}
              isLabelFit
              min={ZOOM.min}
              max={ZOOM.max}
              step={ZOOM.step}
              value={place.zoom}
              valueText={`${Math.round(place.zoom * 100)}%`}
              onChange={onZoom}
            />
            <div className="grid grid-cols-4 gap-1">
              <ToolButton icon={ICONS.swap} label="자리 바꾸기" onClick={onSwapToggle} />
              <ToolButton icon={ICONS.flip} label="좌우 반전" aria-pressed={place.flip} onClick={onFlip} />
              <ToolButton icon={ICONS.photo} label="사진 더 담기" onClick={onMore} />
              <ToolButton icon={ICONS.remove} label="빼기" onClick={onTakeOut} />
            </div>
          </div>
        )}
        <div className="my-3 flex h-16 items-center gap-2 overflow-x-auto rounded-2xl bg-paper px-2.5 [scrollbar-width:none]">
          <span className="shrink-0 pr-1 text-[0.9rem] text-muted">{rest.length ? "안 쓴 사진" : "담은 사진을 모두 썼어요"}</span>
          {rest.map(photo => (
            <button
              key={photo.key}
              type="button"
              aria-label={`이 사진을 ${selected + 1}번 칸에 넣기`}
              onClick={() => onUseRest(photo)}
              className="size-12 shrink-0 overflow-hidden rounded-lg"
            >
              <img src={photo.thumb} alt="" draggable={false} className="size-full object-cover" />
            </button>
          ))}
        </div>
        <NextButton className="w-full" disabled={holes > 0} onClick={onNext}>
          {holes ? `${holes}칸이 비었어요` : "필터 고르기"}
        </NextButton>
      </BottomPanel>
    </>
  );
};
