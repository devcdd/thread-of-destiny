import type { IFrame, IFrameText, TLayoutId } from "@/features/booth/frames";
import { countNoteOf, CUT_COUNTS, fillCells, firstLayoutOf, LAYOUT_CHOICES, type TCutCount } from "@/features/booth/layouts";
import type { IBoothPhoto } from "@/features/booth/photos";
import { cx } from "@/shared/ui/ui";
import { BottomPanel, ICONS, NextButton } from "./parts";
import { Sheet } from "./Sheet";

/** 2단계. 컷 수와 배열을 고른다. 담은 사진이 모자라면 더 담으러 돌아간다 */
export const LayoutStep = ({
  picks,
  count,
  layout,
  frame,
  tone,
  text,
  onCount,
  onLayout,
  onMore,
  onNext,
}: {
  picks: IBoothPhoto[];
  count: TCutCount;
  layout: TLayoutId;
  frame: IFrame;
  tone: number;
  text: IFrameText;
  onCount: (count: TCutCount, layout: TLayoutId) => void;
  onLayout: (layout: TLayoutId) => void;
  onMore: () => void;
  onNext: () => void;
}) => {
  const short = Math.max(0, count - picks.length);
  const choices = LAYOUT_CHOICES.filter(choice => choice.count === count);
  return (
    <>
      <div className="mx-auto w-full max-w-md shrink-0 px-5 pt-0.5">
        <div role="group" aria-label="컷 수" className="grid grid-cols-3 gap-1 rounded-[1.25rem] border border-line bg-line/60 p-1">
          {CUT_COUNTS.map(each => (
            <button
              key={each}
              type="button"
              aria-pressed={each === count}
              onClick={() => onCount(each, firstLayoutOf(each))}
              className={cx("flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors", each === count ? "bg-ink text-paper" : "text-ink/80")}
            >
              <strong className="text-[1.15rem] leading-tight">{each}컷</strong>
              <span className="text-[0.82rem] leading-tight">{countNoteOf(each, picks.length)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-wrap content-center items-end justify-center gap-x-5 gap-y-5 overflow-y-auto px-5 py-5">
        {choices.map(choice => {
          const isOn = choice.id === layout;
          const box = choice.id === "s4" ? { w: 130, h: 300 } : { w: 200, h: 300 };
          return (
            <button key={choice.id} type="button" aria-label={`${count}컷 ${choice.name}`} aria-pressed={isOn} onClick={() => onLayout(choice.id)} className="flex flex-col items-center gap-2.5">
              <span className={cx("relative block rounded-sm transition-[outline-color]", isOn ? "outline-[2.5px] outline-offset-[5px] outline-ink outline-solid" : "outline-transparent")}>
                <Sheet frame={frame} layout={choice.id} tone={tone} text={text} cells={fillCells(choice.id, picks)} srcOf={photo => photo.thumb} showsHoles max={box} />
                {isOn && choices.length > 1 && <span className="absolute -top-3.5 -right-3.5 flex size-7 items-center justify-center rounded-full bg-ink text-paper [&_svg]:size-4">{ICONS.check}</span>}
              </span>
              <span className={cx("text-[1.02rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{choice.name}</span>
            </button>
          );
        })}
      </div>
      <BottomPanel>
        <NextButton className="w-full" onClick={short ? onMore : onNext}>{short ? `${short}장 더 담으러 가기` : "이 모양으로 만들기"}</NextButton>
      </BottomPanel>
    </>
  );
};
