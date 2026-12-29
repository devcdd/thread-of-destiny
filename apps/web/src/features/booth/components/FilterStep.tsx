import { gradeOf, isPlainGrade, LOOKS, type IFilterChoice, type ILook } from "@/features/booth/looks";
import { useGradedPhotos, type IBoothPhoto } from "@/features/booth/photos";
import { cx } from "@/shared/ui/ui";
import { Slider } from "@/shared/ui/Slider";
import { FilterPreview, type IPreviewPage } from "./FilterPreview";
import { BottomPanel, ICONS, NextButton, ScrollRow } from "./parts";

/** 룩 견본의 긴 변. 동그란 칸이 56px이라 3배 화면에서도 흐리지 않게 넉넉히 둔다 */
const SAMPLE_SIDE = 200;

const LookButton = ({ look, sample, filter, isOn, onPick }: { look: ILook; sample: IBoothPhoto; filter: IFilterChoice; isOn: boolean; onPick: () => void }) => {
  const srcOf = useGradedPhotos([sample], gradeOf({ look: look.id, strength: look.id === filter.look ? filter.strength : 0.8, smooth: look.smooth }), SAMPLE_SIDE);
  return (
    <button type="button" aria-pressed={isOn} onClick={onPick} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
      <span className={cx("block size-14 overflow-hidden rounded-2xl transition-shadow", isOn ? "shadow-[0_0_0_2px_var(--color-card),0_0_0_4.5px_var(--color-ink)]" : "shadow-[0_0_0_1px_var(--color-line)]")}>
        <img src={srcOf(sample)} alt="" draggable={false} className="size-full object-cover" />
      </span>
      <span className={cx("text-[0.85rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{look.name}</span>
    </button>
  );
};

/**
 * 4단계. 사진 전체에 입힐 룩을 고르고 세기를 맞춘다. 피부 보정은 룩과 따로 맞추고, 룩을 바꾸면 그 룩에 어울리는 값으로 옮겨 둔다.
 * 보정이 잘 보이게 칸 사진을 한 장씩 크게 보여 주고, 넘겨 보는 칸이 selected가 된다. WebGL을 못 쓰는 기기에서는 원본만 고를 수 있다
 */
export const FilterStep = ({
  pages,
  selected,
  isGray,
  srcOf,
  filter,
  isAvailable,
  onSelect,
  onChange,
  onNext,
}: {
  pages: IPreviewPage[];
  selected: number;
  isGray: boolean;
  srcOf: (photo: IBoothPhoto) => string;
  filter: IFilterChoice;
  isAvailable: boolean;
  onSelect: (index: number) => void;
  onChange: (filter: IFilterChoice) => void;
  onNext: () => void;
}) => {
  const page = Math.max(0, pages.findIndex(each => each.index === selected));
  const sample = pages[page]!.photo;
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col pb-3">
        <FilterPreview
          pages={pages}
          page={page}
          isGray={isGray}
          canCompare={isAvailable && !isPlainGrade(gradeOf(filter))}
          srcOf={srcOf}
          onPage={next => onSelect(pages[next]!.index)}
        />
      </div>
      <BottomPanel>
        {isAvailable ? (
          <>
            <ScrollRow label="필터" className="pb-2">
              {LOOKS.map(look => (
                <LookButton
                  key={look.id}
                  look={look}
                  sample={sample}
                  filter={filter}
                  isOn={look.id === filter.look}
                  onPick={() => onChange({ ...filter, look: look.id, smooth: look.smooth })}
                />
              ))}
            </ScrollRow>
            <Slider
              label="세기"
              icon={ICONS.sparkle}
              min={0}
              max={1}
              step={0.05}
              value={filter.strength}
              valueText={`${Math.round(filter.strength * 100)}%`}
              disabled={filter.look === "plain"}
              onChange={strength => onChange({ ...filter, strength })}
            />
            <Slider
              label="피부 보정"
              icon={ICONS.face}
              min={0}
              max={1}
              step={0.05}
              value={filter.smooth}
              valueText={`${Math.round(filter.smooth * 100)}%`}
              onChange={smooth => onChange({ ...filter, smooth })}
            />
          </>
        ) : (
          <p className="py-6 text-center text-[0.95rem] text-muted">이 기기에서는 필터를 쓸 수 없어서 원본으로 만들어요</p>
        )}
        <NextButton className="mt-3 w-full" onClick={onNext}>
          프레임 고르기
        </NextButton>
      </BottomPanel>
    </>
  );
};
