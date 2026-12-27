import { useState, type ReactNode } from "react";
import { CAPTION_PHRASES, CUSTOM_CAPTION_MAX, type ICaption } from "@/features/booth/caption";
import { FRAMES, GROUPS, type IFrame, type IFrameText, type IFrameTone, type TLayoutId } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import type { IPlacement } from "@/features/booth/placement";
import { cx } from "@/shared/ui/ui";
import { BottomPanel, Chip, NextButton, ScrollRow } from "./parts";
import { Sheet } from "./Sheet";

/** 색 이름 옆에 찍을 점. 프레임마다 색 값 이름이 달라서 처음 나오는 색 값을 쓴다 */
const swatchOf = (tone: IFrameTone) => Object.values(tone).find((value): value is string => typeof value === "string" && value.startsWith("#")) ?? "#ffffff";

const SectionTitle = ({ children }: { children: ReactNode }) => <h2 className="mt-3 mb-0.5 text-[1rem] font-bold">{children}</h2>;

/**
 * 5단계. 프레임과 그 색, 하단 멘트를 고른다. 단색 프레임은 사진에서 뽑은 색이 색 목록 뒤에 붙는다.
 * 멘트는 프레임 기본 글, 함께한 날, 준비한 말, 직접 쓴 말 가운데 고르거나 뺄 수 있고 날짜 줄은 따로 켜고 끈다
 */
export const FrameStep = ({
  sheet,
  frame,
  tone,
  layout,
  text,
  cells,
  places,
  srcOf,
  caption,
  daysText,
  frameOf,
  onFrame,
  onTone,
  onCaption,
  onNext,
}: {
  sheet: ReactNode;
  frame: IFrame;
  tone: number;
  layout: TLayoutId;
  text: IFrameText;
  cells: IBoothPhoto[];
  places: IPlacement[];
  srcOf: (photo: IBoothPhoto) => string;
  caption: ICaption;
  daysText?: string;
  /** 단색처럼 색 목록을 화면에서 늘리는 프레임을 바꿔 끼운다 */
  frameOf: (frame: IFrame) => IFrame;
  onFrame: (id: string) => void;
  onTone: (tone: number) => void;
  onCaption: (caption: ICaption) => void;
  onNext: () => void;
}) => {
  const [group, setGroup] = useState(frame.group);
  const groups = GROUPS.filter(each => FRAMES.some(item => item.group === each.id));
  const thumb = layout === "s4" ? { w: 40, h: 120 } : { w: 72, h: 108 };
  const pickCaption = (next: Partial<ICaption>) => onCaption({ ...caption, ...next });
  return (
    <>
      <div className="flex min-h-0 flex-1 items-center justify-center px-6 py-3">{sheet}</div>
      <BottomPanel className="pt-2">
        <div className="max-h-[46dvh] overflow-y-auto overscroll-contain">
          <ScrollRow label="프레임 묶음">
            {groups.map(each => (
              <Chip key={each.id} isOn={each.id === group} onClick={() => setGroup(each.id)}>
                {each.name}
              </Chip>
            ))}
          </ScrollRow>
          <ScrollRow label="프레임" className="items-end gap-3 pt-2.5">
            {FRAMES.filter(item => item.group === group).map(item => {
              const isOn = item.id === frame.id;
              return (
                <button key={item.id} type="button" aria-pressed={isOn} onClick={() => onFrame(item.id)} className="flex shrink-0 flex-col items-center gap-1.5">
                  <span className={cx("block rounded-[3px] outline-offset-[3px]", isOn ? "outline-[2.5px] outline-ink outline-solid" : "outline-0")}>
                    <Sheet frame={frameOf(item)} layout={layout} tone={isOn ? tone : 0} text={text} cells={cells} places={places} srcOf={srcOf} max={thumb} />
                  </span>
                  <span className={cx("text-[0.82rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{item.name}</span>
                </button>
              );
            })}
          </ScrollRow>
          {frame.tones.length > 1 && (
            <>
              <SectionTitle>색</SectionTitle>
              <ScrollRow label="프레임 색">
                {frame.tones.map((each, i) => (
                  <Chip key={`${each.name}-${i}`} isOn={i === tone} onClick={() => onTone(i)}>
                    <span aria-hidden className="size-3.5 rounded-full border border-ink/15" style={{ background: swatchOf(each) }} />
                    {each.name}
                  </Chip>
                ))}
              </ScrollRow>
            </>
          )}
          <SectionTitle>하단 멘트</SectionTitle>
          <div role="group" aria-label="하단 멘트" className="flex flex-wrap gap-1.5 py-1.5">
            <Chip isOn={caption.kind === "frame"} onClick={() => pickCaption({ kind: "frame" })}>
              프레임 기본
            </Chip>
            {daysText && (
              <Chip isOn={caption.kind === "days"} onClick={() => pickCaption({ kind: "days" })}>
                {daysText}
              </Chip>
            )}
            {CAPTION_PHRASES.map(phrase => (
              <Chip key={phrase} isOn={caption.kind === "phrase" && caption.phrase === phrase} onClick={() => pickCaption({ kind: "phrase", phrase })}>
                {phrase}
              </Chip>
            ))}
            <Chip isOn={caption.kind === "custom"} onClick={() => pickCaption({ kind: "custom" })}>
              직접 쓰기
            </Chip>
            <Chip isOn={caption.kind === "none"} onClick={() => pickCaption({ kind: "none" })}>
              빼기
            </Chip>
          </div>
          {caption.kind === "custom" && (
            <input
              value={caption.custom}
              maxLength={CUSTOM_CAPTION_MAX}
              placeholder="프레임에 넣을 말"
              enterKeyHint="done"
              aria-label="하단 멘트 직접 쓰기"
              autoFocus
              onChange={event => pickCaption({ custom: event.target.value })}
              onKeyDown={event => event.key === "Enter" && event.currentTarget.blur()}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[1rem] outline-none focus:border-ink/40"
            />
          )}
          <div className="flex items-center justify-between py-2">
            <span className="text-[0.95rem]">날짜 넣기</span>
            <Chip isOn={caption.date} onClick={() => pickCaption({ date: !caption.date })}>
              {caption.date ? text.date : "넣지 않음"}
            </Chip>
          </div>
        </div>
        <NextButton className="mt-2 w-full" onClick={onNext}>
          완성하기
        </NextButton>
      </BottomPanel>
    </>
  );
};
