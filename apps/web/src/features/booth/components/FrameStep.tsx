import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ISheetZoom } from "@/features/booth/sheetZoom";
import { CAPTION_PHRASES, CUSTOM_CAPTION_MAX, type ICaption } from "@/features/booth/caption";
import { loadTypefaces } from "@/features/booth/fonts";
import { FRAMES, GROUPS, type IFrame, type IFrameText, type IFrameTone, type TLayoutId } from "@/features/booth/frames";
import type { IBoothPhoto } from "@/features/booth/photos";
import type { IPlacement } from "@/features/booth/placement";
import { EN_TYPEFACES, KO_TYPEFACES, type IFontChoice } from "@/features/booth/typefaces";
import { YarnCount } from "@/features/pet/components/shop/YarnCount";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { Toggle } from "@/shared/ui/Toggle";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { BottomPanel, NextButton, ScrollRow } from "./parts";
import { Sheet } from "./Sheet";
import { ZoomStage } from "./ZoomStage";

/** 색을 고르는 동그라미의 색. 프레임마다 색 값 이름이 달라서 처음 나오는 색 값을 쓴다 */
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
      "flex min-w-[4.75rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-3.5 py-1.5 transition-shadow",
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
    <p className="text-[0.8rem] font-bold text-muted">한글 글꼴</p>
    <ScrollRow label="한글 글꼴" className="gap-2 py-1.5">
      <TypefaceChip name="기본" mood="프레임 글꼴" isOn={!font.ko} onPick={() => onChange({ ...font, ko: null })} />
      {KO_TYPEFACES.map(face => (
        <TypefaceChip key={face.id} name={face.name} mood={face.mood} family={face.family} isOn={font.ko === face.id} onPick={() => onChange({ ...font, ko: face.id })} />
      ))}
    </ScrollRow>
    <p className="mt-1 text-[0.8rem] font-bold text-muted">영문과 숫자 글꼴</p>
    <ScrollRow label="영문과 숫자 글꼴" className="gap-2 py-1.5">
      <TypefaceChip name="기본" mood="한글 글꼴 따라" isOn={!font.en} onPick={() => onChange({ ...font, en: null })} />
      {EN_TYPEFACES.map(face => (
        <TypefaceChip key={face.id} name={face.name} mood={face.mood} family={face.family} isOn={font.en === face.id} onPick={() => onChange({ ...font, en: face.id })} />
      ))}
    </ScrollRow>
  </>
);

/** 프레임 묶음과 멘트를 고르는 알약 버튼 */
const Chip = ({ isOn, onPick, children }: { isOn: boolean; onPick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={isOn}
    onClick={onPick}
    className={cx(
      TAP_AREA_Y,
      "h-8 shrink-0 rounded-full px-3.5 text-[0.88rem] whitespace-nowrap transition-colors",
      isOn ? "bg-ink font-bold text-paper" : "bg-paper text-ink/80 shadow-[0_0_0_1px_var(--color-line)]",
    )}
  >
    {children}
  </button>
);

type TTab = "frame" | "tone" | "caption" | "font";

const TAB_NAMES: Record<TTab, string> = { frame: "프레임", tone: "색", caption: "멘트", font: "글꼴" };

/**
 * 5단계. 완성본을 크게 보여 주고, 아래 작은 시트에서 프레임, 색, 멘트, 글꼴을 차례로 고른다. 탭을 눌러 아무 단계로나 건너뛰고 언제든 완성한다.
 * 미리보기는 두 손가락이나 두 번 눌러 키운다. 단색 프레임은 사진에서 뽑은 색이 색 목록 뒤에 붙고, 색이 하나뿐인 프레임은 색 단계를 건너뛴다.
 * 멘트는 직접 쓴 말, 준비한 말, 프레임 기본 글, 함께한 날 가운데 고르거나 뺄 수 있고 날짜 줄은 따로 켜고 끈다.
 * 직접 쓰는 동안 키보드가 올라오면 멘트 칸만 남겨서 위의 네컷에 쓰는 글이 바로 보이게 한다.
 * price가 있으면 완성할 때 실타래가 들어서 완성하기 버튼에 값을 붙인다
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
  price,
  onNext,
}: {
  sheet: (zoom: ISheetZoom) => ReactNode;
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
  /** 이번 완성에 드는 실타래. 앞서 넣은 내 네컷을 바꾸는 완성이면 0이다 */
  price: number;
  onNext: () => void;
}) => {
  const [group, setGroup] = useState(frame.group);
  const [picked, setPicked] = useState<TTab>("frame");
  const [isWriting, setIsWriting] = useState(false);
  // 직접 쓰기를 골랐을 때만 입력칸에 바로 커서를 둔다. 탭을 오가며 입력칸이 다시 생길 때마다 키보드가 올라오면 안 된다.
  const focusesInputRef = useRef(false);
  useEffect(loadTypefaces, []);
  const isKeyboardOpen = useKeyboardOpen();
  const isTyping = isWriting && isKeyboardOpen;
  const groups = GROUPS.filter(each => FRAMES.some(item => item.group === each.id));
  const tabs: TTab[] = ["frame", ...(frame.tones.length > 1 ? (["tone"] as const) : []), "caption", "font"];
  const tab = tabs.includes(picked) ? picked : "frame";
  const nextTab = tabs[tabs.indexOf(tab) + 1];
  const thumb = layout === "s4" ? { w: 30, h: 90 } : { w: 60, h: 90 };
  const phrases = CAPTION_PHRASES.map((phrase, i) => ({ id: `${PHRASE_PREFIX}${i}`, name: phrase }));
  // 대부분 직접 쓰거나 기본 멘트를 그대로 둬서 그 둘을 앞에 둔다.
  const captions = [
    { id: "custom", name: "직접 쓰기" },
    ...phrases.slice(0, 1),
    { id: "frame", name: "프레임 기본" },
    ...(daysText ? [{ id: "days", name: daysText }] : []),
    ...phrases.slice(1),
    { id: "none", name: "빼기" },
  ];
  const hasUserText = text.line !== "" || text.sub !== "";
  const finishLabel = (
    <>
      완성하기
      {price > 0 && <YarnCount value={price} className="text-[0.9rem] font-semibold opacity-80" />}
    </>
  );
  const pickCaption = (next: Partial<ICaption>) => onCaption({ ...caption, ...next });
  const pickCaptionId = (id: string) => {
    if (id.startsWith(PHRASE_PREFIX)) pickCaption({ kind: "phrase", phrase: CAPTION_PHRASES[Number(id.slice(PHRASE_PREFIX.length))] ?? caption.phrase });
    else {
      focusesInputRef.current = id === "custom";
      pickCaption({ kind: id as ICaption["kind"] });
    }
  };

  const customInput = caption.kind === "custom" && (
    <input
      ref={element => {
        if (!element || !focusesInputRef.current) return;
        focusesInputRef.current = false;
        element.focus();
      }}
      value={caption.custom}
      maxLength={CUSTOM_CAPTION_MAX}
      placeholder="프레임에 넣을 말"
      enterKeyHint="done"
      aria-label="하단 멘트 직접 쓰기"
      onFocus={() => setIsWriting(true)}
      onBlur={() => setIsWriting(false)}
      onChange={event => pickCaption({ custom: event.target.value })}
      onKeyDown={event => event.key === "Enter" && event.currentTarget.blur()}
      className="h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[1rem] outline-none focus:border-ink/40"
    />
  );

  // 쓰는 동안에는 입력칸 말고 다 숨긴다. 입력칸은 늘 같은 자리에 둬야 새로 그려지지 않아서, 숨기는 것만 조건으로 뺀다.
  return (
    <>
      <ZoomStage hasText={hasUserText && !isTyping} resetKey={`${frame.id}:${tone}:${layout}`}>
        {sheet}
      </ZoomStage>
      <BottomPanel className="pt-3">
        {!isTyping && (
          <div role="tablist" aria-label="꾸미는 단계" className="flex gap-1 rounded-full bg-paper p-1">
            {tabs.map((each, i) => (
              <button
                key={each}
                type="button"
                role="tab"
                aria-selected={each === tab}
                onClick={() => setPicked(each)}
                className={cx(
                  "flex h-9 flex-1 items-center justify-center gap-1 rounded-full text-[0.88rem] transition-colors",
                  each === tab ? "bg-card font-bold shadow-[0_1px_3px_rgba(45,43,40,0.14)]" : "text-ink/70",
                )}
              >
                <span className={cx("text-[0.72rem] tabular-nums", each === tab ? "text-thread" : "text-muted")}>{i + 1}</span>
                {TAB_NAMES[each]}
              </button>
            ))}
          </div>
        )}
        {/* 단계마다 높이를 같게 둬서 탭을 바꿔도 위의 미리보기 크기가 흔들리지 않는다. */}
        <div role="tabpanel" aria-label={TAB_NAMES[tab]} className={cx("flex flex-col justify-center", !isTyping && "h-[10.25rem]")}>
          {tab === "frame" && (
            <>
              <ScrollRow label="프레임 묶음" className="gap-1.5 py-1.5">
                {groups.map(each => (
                  <Chip key={each.id} isOn={each.id === group} onPick={() => setGroup(each.id)}>
                    {each.name}
                  </Chip>
                ))}
              </ScrollRow>
              <ScrollRow key={group} label="프레임" className="items-end gap-3 pt-2 pb-1">
                {FRAMES.filter(item => item.group === group).map(item => {
                  const isOn = item.id === frame.id;
                  return (
                    <button key={item.id} type="button" aria-pressed={isOn} onClick={() => onFrame(item.id)} className="flex shrink-0 flex-col items-center gap-1">
                      <span className={cx("block rounded-[3px] outline-offset-[3px]", isOn ? "outline-[2.5px] outline-ink outline-solid" : "outline-0")}>
                        <Sheet frame={frameOf(item)} layout={layout} tone={isOn ? tone : 0} text={text} cells={cells} places={places} srcOf={srcOf} max={thumb} />
                      </span>
                      <span className={cx("text-[0.78rem] whitespace-nowrap", isOn ? "font-bold" : "text-muted")}>{item.name}</span>
                    </button>
                  );
                })}
              </ScrollRow>
            </>
          )}
          {tab === "tone" && (
            <ScrollRow label="색" className="gap-3 py-2">
              {frame.tones.map((each, i) => (
                <button key={`${i}-${each.name}`} type="button" aria-pressed={i === tone} onClick={() => onTone(i)} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                  <span
                    className={cx("block size-11 rounded-full border border-ink/15 outline-offset-[3px]", i === tone ? "outline-[2.5px] outline-ink outline-solid" : "outline-0")}
                    style={{ background: swatchOf(each) }}
                  />
                  <span className={cx("w-full truncate text-center text-[0.78rem]", i === tone ? "font-bold" : "text-muted")}>{each.name}</span>
                </button>
              ))}
            </ScrollRow>
          )}
          {tab === "caption" && (
            <div className="flex flex-col gap-2">
              {!isTyping && (
                <ScrollRow label="하단 멘트" className="gap-1.5 py-1.5">
                  {captions.map(each => (
                    <Chip key={each.id} isOn={each.id === captionIdOf(caption)} onPick={() => pickCaptionId(each.id)}>
                      {each.name}
                    </Chip>
                  ))}
                </ScrollRow>
              )}
              {customInput}
              {!isTyping && <Toggle label="날짜" hint={caption.date ? text.date : "넣지 않음"} checked={caption.date} onChange={() => pickCaption({ date: !caption.date })} />}
            </div>
          )}
          {tab === "font" && <TypefacePicker font={caption.font} onChange={font => pickCaption({ font })} />}
        </div>
        {!isTyping && (
          <div className="mt-1 flex gap-2">
            {nextTab ? (
              <>
                <NextButton isLine className="flex-1 gap-1.5 px-3" onClick={onNext}>
                  {finishLabel}
                </NextButton>
                <NextButton className="flex-1" onClick={() => setPicked(nextTab)}>
                  {TAB_NAMES[nextTab]} 고르기
                </NextButton>
              </>
            ) : (
              <NextButton className="w-full gap-1.5" onClick={onNext}>
                {finishLabel}
              </NextButton>
            )}
          </div>
        )}
      </BottomPanel>
    </>
  );
};
