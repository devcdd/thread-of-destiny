import { useEffect, useState, type ReactNode } from "react";
import { CAPTION_PHRASES, CUSTOM_CAPTION_MAX, type ICaption } from "@/features/booth/caption";
import { loadTypefaces } from "@/features/booth/fonts";
import { FRAMES, GROUPS, type IFrame, type IFrameText, type IFrameTone, type TLayoutId } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import type { IPlacement } from "@/features/booth/placement";
import { EN_TYPEFACES, KO_TYPEFACES, type IFontChoice } from "@/features/booth/typefaces";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { Toggle } from "@/shared/ui/Toggle";
import { cx, TAP_AREA } from "@/shared/ui/ui";
import { BottomPanel, Dropdown, NextButton, ScrollRow } from "./parts";
import { Sheet } from "./Sheet";

/** 색 이름 옆에 찍을 점. 프레임마다 색 값 이름이 달라서 처음 나오는 색 값을 쓴다 */
const swatchOf = (tone: IFrameTone | undefined) =>
  Object.values(tone ?? {}).find((value): value is string => typeof value === "string" && value.startsWith("#")) ?? "#ffffff";

const PHRASE_PREFIX = "phrase:";

const captionIdOf = (caption: ICaption) => (caption.kind === "phrase" ? `${PHRASE_PREFIX}${CAPTION_PHRASES.indexOf(caption.phrase)}` : caption.kind);

/** 글꼴 하나. 인스타 스토리처럼 이름을 그 글꼴로 써서 보여 주고, 글꼴 이름을 몰라도 고르게 느낌을 아래에 붙인다 */
const TypefaceChip = ({ name, mood, family, isOn, onPick }: { name: string; mood: string; family?: string; isOn: boolean; onPick: () => void }) => (
  <button
    type="button"
    aria-pressed={isOn}
    aria-label={`${name}, ${mood}`}
    onClick={onPick}
    className={cx(
      "flex min-w-[4.75rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-3.5 py-2 transition-shadow",
      isOn ? "bg-card shadow-[0_0_0_2px_var(--color-ink)]" : "bg-paper shadow-[0_0_0_1px_var(--color-line)]",
    )}
  >
    <span className="text-[1.15rem] leading-tight whitespace-nowrap" style={family ? { fontFamily: `'${family}', sans-serif` } : undefined}>
      {name}
    </span>
    <span className={cx("text-[0.72rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{mood}</span>
  </button>
);

/** 이름과 멘트, 날짜 줄의 글꼴. 영문 글꼴을 고르면 영문과 숫자만 그 글꼴로 바뀌고 한글은 한글 글꼴로 남는다 */
const TypefacePicker = ({ font, onChange }: { font: IFontChoice; onChange: (font: IFontChoice) => void }) => (
  <>
    <p className="mt-3 text-[0.82rem] font-bold text-muted">한글 글꼴</p>
    <ScrollRow label="한글 글꼴" className="gap-2 py-2">
      <TypefaceChip name="기본" mood="프레임 글꼴" isOn={!font.ko} onPick={() => onChange({ ...font, ko: null })} />
      {KO_TYPEFACES.map(face => (
        <TypefaceChip key={face.id} name={face.name} mood={face.mood} family={face.family} isOn={font.ko === face.id} onPick={() => onChange({ ...font, ko: face.id })} />
      ))}
    </ScrollRow>
    <p className="mt-1 text-[0.82rem] font-bold text-muted">영문과 숫자 글꼴</p>
    <ScrollRow label="영문과 숫자 글꼴" className="gap-2 py-2">
      <TypefaceChip name="기본" mood="한글 글꼴 따라" isOn={!font.en} onPick={() => onChange({ ...font, en: null })} />
      {EN_TYPEFACES.map(face => (
        <TypefaceChip key={face.id} name={face.name} mood={face.mood} family={face.family} isOn={font.en === face.id} onPick={() => onChange({ ...font, en: face.id })} />
      ))}
    </ScrollRow>
  </>
);

/**
 * 5단계. 프레임과 그 색, 하단 멘트와 글꼴을 고른다. 단색 프레임은 사진에서 뽑은 색이 색 목록 뒤에 붙는다.
 * 멘트는 프레임 기본 글, 함께한 날, 준비한 말, 직접 쓴 말 가운데 고르거나 뺄 수 있고 날짜 줄은 따로 켜고 끈다.
 * 직접 쓰는 동안 키보드가 올라오면 멘트 칸만 남겨서 위의 네컷에 쓰는 글이 바로 보이게 한다.
 * 멘트나 글꼴을 바꾸면 미리보기가 글자 자리로 다가가고, 프레임이나 색을 바꾸면 한 장 전체로 돌아온다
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
  sheet: (zoomsText: boolean) => ReactNode;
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
  const [isWriting, setIsWriting] = useState(false);
  const [zoomsText, setZoomsText] = useState(false);
  useEffect(loadTypefaces, []);
  const isKeyboardOpen = useKeyboardOpen();
  const isTyping = isWriting && isKeyboardOpen;
  const groups = GROUPS.filter(each => FRAMES.some(item => item.group === each.id));
  const tones = frame.tones.map((each, i) => ({ id: String(i), name: each.name }));
  const thumb = layout === "s4" ? { w: 40, h: 120 } : { w: 72, h: 108 };
  const captions = [
    { id: "frame", name: "프레임 기본" },
    ...(daysText ? [{ id: "days", name: daysText }] : []),
    ...CAPTION_PHRASES.map((phrase, i) => ({ id: `${PHRASE_PREFIX}${i}`, name: phrase })),
    { id: "custom", name: "직접 쓰기" },
    { id: "none", name: "빼기" },
  ];
  const hasUserText = text.line !== "" || text.sub !== "";
  const pickCaption = (next: Partial<ICaption>) => {
    onCaption({ ...caption, ...next });
    setZoomsText(true);
  };
  const pickFrame = (id: string) => {
    onFrame(id);
    setZoomsText(false);
  };
  const pickTone = (next: number) => {
    onTone(next);
    setZoomsText(false);
  };
  const pickCaptionId = (id: string) => {
    if (id.startsWith(PHRASE_PREFIX)) pickCaption({ kind: "phrase", phrase: CAPTION_PHRASES[Number(id.slice(PHRASE_PREFIX.length))] ?? caption.phrase });
    else pickCaption({ kind: id as ICaption["kind"] });
  };

  return (
    <>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-6 py-3">
        {sheet(zoomsText && hasUserText)}
        {hasUserText && !isTyping && (
          <div className="absolute top-1 right-4">
            <button
              type="button"
              aria-pressed={zoomsText}
              onClick={() => setZoomsText(!zoomsText)}
              className={cx(TAP_AREA, "rounded-full bg-card/90 px-3 py-1.5 text-[0.8rem] font-bold shadow-[0_0_0_1px_var(--color-line)]")}
            >
              {zoomsText ? "전체 보기" : "글자 크게"}
            </button>
          </div>
        )}
      </div>
      <BottomPanel className="pt-3">
        {/* 세로 스크롤 칸은 가로로 넘친 것도 스크롤해서, 줄을 조작판 끝까지 늘이는 음수 여백만큼 칸 자체를 넓혀 둔다. */}
        <div className="-mx-5 max-h-[50dvh] overflow-y-auto overscroll-contain px-5">
          {!isTyping && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Dropdown label="프레임 묶음" value={group} options={groups} onChange={setGroup} className={cx(tones.length < 2 && "col-span-2")} />
                {tones.length > 1 && <Dropdown label="색" value={String(tone)} options={tones} swatch={swatchOf(frame.tones[tone])} onChange={next => pickTone(Number(next))} />}
              </div>
              <ScrollRow label="프레임" className="items-end gap-3 pt-3">
                {FRAMES.filter(item => item.group === group).map(item => {
                  const isOn = item.id === frame.id;
                  return (
                    <button key={item.id} type="button" aria-pressed={isOn} onClick={() => pickFrame(item.id)} className="flex shrink-0 flex-col items-center gap-1.5">
                      <span className={cx("block rounded-[3px] outline-offset-[3px]", isOn ? "outline-[2.5px] outline-ink outline-solid" : "outline-0")}>
                        <Sheet frame={frameOf(item)} layout={layout} tone={isOn ? tone : 0} text={text} cells={cells} places={places} srcOf={srcOf} max={thumb} />
                      </span>
                      <span className={cx("text-[0.82rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{item.name}</span>
                    </button>
                  );
                })}
              </ScrollRow>
            </>
          )}
          <div className={cx("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3", !isTyping && "mt-2")}>
            <Dropdown label="하단 멘트" value={captionIdOf(caption)} options={captions} onChange={pickCaptionId} className={cx(isTyping && "col-span-2")} />
            {!isTyping && (
              <div className="min-w-32">
                <Toggle label="날짜" hint={caption.date ? text.date : "넣지 않음"} checked={caption.date} onChange={() => pickCaption({ date: !caption.date })} />
              </div>
            )}
          </div>
          {caption.kind === "custom" && (
            <input
              value={caption.custom}
              maxLength={CUSTOM_CAPTION_MAX}
              placeholder="프레임에 넣을 말"
              enterKeyHint="done"
              aria-label="하단 멘트 직접 쓰기"
              autoFocus
              onFocus={() => setIsWriting(true)}
              onBlur={() => setIsWriting(false)}
              onChange={event => pickCaption({ custom: event.target.value })}
              onKeyDown={event => event.key === "Enter" && event.currentTarget.blur()}
              className="mt-2 h-12 w-full rounded-xl border border-line bg-paper px-3.5 text-[1rem] outline-none focus:border-ink/40"
            />
          )}
          {!isTyping && <TypefacePicker font={caption.font} onChange={font => pickCaption({ font })} />}
        </div>
        {!isTyping && (
          <NextButton className="mt-2 w-full" onClick={onNext}>
            완성하기
          </NextButton>
        )}
      </BottomPanel>
    </>
  );
};
