import { useRef, useState } from "react";
import type { IBoothPhoto } from "@/features/booth/photos";
import { fromServerPhoto } from "@/features/booth/photos";
import { cellAspectOf, shotChoicesOf } from "@/features/booth/camera";
import type { TLayoutId } from "@/features/booth/frames";
import { countOf, firstLayoutOf, MAX_PICKS, nextStopOf, reachOf, type TCutCount } from "@/features/booth/layouts";
import { shelfSections, type TShelfSource } from "@/features/booth/shelf";
import { useBucket } from "@/features/bucket/queries";
import { useFoods } from "@/features/foods/queries";
import { useStatsPhotos } from "@/features/stats/queries";
import { HEIC_ACCEPT } from "@/shared/lib/heic";
import { LoadMore } from "@/shared/ui/LoadMore";
import { cx } from "@/shared/ui/ui";
import { BoothCamera } from "./BoothCamera";
import { Clothesline } from "./Clothesline";
import { BottomPanel, Dropdown, ICONS, NextButton } from "./parts";

const SOURCES: { id: TShelfSource; name: string }[] = [
  { id: "all", name: "전체" },
  { id: "diary", name: "끄적끄적" },
  { id: "food", name: "먹도감" },
  { id: "bucket", name: "버킷리스트" },
  { id: "mine", name: "가져온 사진" },
];

const Tile = ({ photo, day, order, onClick }: { photo: IBoothPhoto; day?: string; order: number; onClick: () => void }) => (
  <button
    type="button"
    aria-label={`${day ? `${Number(day.slice(8))}일 ` : ""}사진${order > 0 ? `, ${order}번째로 담음` : " 담기"}`}
    aria-pressed={order > 0}
    onClick={onClick}
    className={cx("relative aspect-square overflow-hidden rounded-xl bg-line transition-shadow", order > 0 && "shadow-[0_0_0_3px_var(--color-thread)]")}
  >
    <img src={photo.thumb} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
    {day && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/45 px-1.5 py-px text-[0.75rem] text-white tabular-nums">{Number(day.slice(8))}일</span>}
    {order > 0 && (
      <span className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-thread text-[1.05rem] font-bold text-white tabular-nums">{order}</span>
    )}
  </button>
);

/**
 * 1단계. 앱에 있는 사진과 기기 사진, 연속 촬영으로 찍은 사진에서 9장까지 담는다. 담은 장수가 4컷, 6컷, 9컷을 정한다.
 * 저장한 세팅으로 만들면 preset의 배열을 따라서, 더 담아도 컷 수를 올리지 않고 남는 사진은 바꿔 넣을 사진으로 둔다
 */
export const GatherStep = ({
  picks,
  localPhotos,
  isReading,
  onToggle,
  onReorder,
  onRemove,
  onFiles,
  onNext,
  preset,
}: {
  preset?: TLayoutId;
  picks: IBoothPhoto[];
  localPhotos: IBoothPhoto[];
  isReading: boolean;
  onToggle: (photo: IBoothPhoto) => void;
  onReorder: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onFiles: (files: File[]) => void;
  onNext: (count: TCutCount) => void;
}) => {
  const [source, setSource] = useState<TShelfSource>("all");
  const diaryQuery = useStatsPhotos();
  const foods = useFoods().data?.items;
  const bucket = useBucket().data?.items;
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const diary = diaryQuery.data?.pages.flatMap(page => page.photos.map(photo => ({ photo: fromServerPhoto(photo), day: photo.day }))) ?? [];
  const sections = shelfSections(source, {
    local: localPhotos,
    diary,
    food: (foods ?? []).flatMap(item => (item.photo ? [fromServerPhoto(item.photo)] : [])),
    bucket: (bucket ?? []).flatMap(item => (item.photo ? [fromServerPhoto(item.photo)] : [])),
    hasMoreDiary: Boolean(diaryQuery.hasNextPage),
  });

  const count = picks.length;
  const shotChoices = shotChoicesOf(count);
  const fixed = preset && countOf(preset);
  const reach = fixed ? (count >= fixed ? fixed : 0) : reachOf(count);
  const next = fixed ? (count < fixed ? fixed : undefined) : nextStopOf(count);
  const nextText = next ? `${next - count}장 더 담으면 ${next}컷${reach ? "도 돼요" : "이에요"}` : fixed ? `세팅대로 ${fixed}컷을 만들어요` : `${MAX_PICKS}컷까지 다 채웠어요`;
  const orderOf = (photo: IBoothPhoto) => picks.findIndex(pick => pick.key === photo.key) + 1;
  const pickFiles = (input: HTMLInputElement) => {
    if (input.files?.length) onFiles([...input.files]);
    // 같은 사진을 다시 골라도 change가 오게 비운다.
    input.value = "";
  };

  return (
    <>
      <div className="mx-auto w-full max-w-md shrink-0 px-5 pt-1 pb-2">
        <Dropdown label="앨범" value={source} options={SOURCES} onChange={setSource} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto grid w-full max-w-md grid-cols-3 gap-[7px] px-5 pt-1 pb-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={isReading}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-ink/25 bg-card text-[0.95rem] disabled:opacity-60"
          >
            {ICONS.photo}
            {isReading ? "읽는 중" : "가져오기"}
          </button>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={isReading}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-ink/25 bg-card text-[0.95rem] disabled:opacity-60"
          >
            {ICONS.camera}
            바로 찍기
          </button>
          <button
            type="button"
            onClick={() => setIsCameraOpen(true)}
            disabled={isReading || shotChoices.length === 0}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl bg-ink text-[0.95rem] text-paper disabled:opacity-40"
          >
            {ICONS.timer}
            연속 촬영
          </button>
        </div>
        {sections.map(section => (
          <section key={section.key} className="mx-auto w-full max-w-md px-5 pb-4">
            {section.title && <h2 className="mb-1.5 px-1 text-[0.85rem] text-muted">{section.title}</h2>}
            <div className="grid grid-cols-3 gap-[7px]">
              {section.photos.map(({ photo, day }) => (
                <Tile key={photo.key} photo={photo} day={day} order={orderOf(photo)} onClick={() => onToggle(photo)} />
              ))}
            </div>
          </section>
        ))}
        {(source === "all" || source === "diary") && (
          <div className="mx-auto max-w-md px-5">
            <LoadMore query={diaryQuery} />
          </div>
        )}
        {sections.length === 0 && source !== "all" && (
          <p className="px-5 pb-8 text-center text-[0.95rem] text-muted">{source === "mine" ? "가져오기나 바로 찍기로 기기 사진을 담아요" : "아직 사진이 없어요"}</p>
        )}
        <input ref={fileRef} type="file" accept={`image/*${HEIC_ACCEPT}`} multiple hidden onChange={event => pickFiles(event.target)} />
        <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={event => pickFiles(event.target)} />
      </div>
      <BottomPanel>
        <p className={cx("-mt-1 mb-0.5 text-right text-[0.8rem] text-muted", count < 1 && "invisible")}>{count < 2 ? "누르면 빼요" : "끌어서 순서를 바꾸고, 누르면 빼요"}</p>
        <Clothesline picks={picks} onReorder={onReorder} onRemove={onRemove} />
        <div className="flex items-center gap-3 pt-2">
          <div className="min-w-0 flex-1">
            <strong className="block text-[1.15rem] leading-snug">{count ? `${count}장 담았어요` : "사진을 담아 주세요"}</strong>
            <span className="text-[0.9rem] text-muted">{nextText}</span>
          </div>
          <NextButton className="min-w-32 shrink-0" disabled={!reach} onClick={() => reach && onNext(reach)}>
            {reach ? `${reach}컷 만들기` : "4장부터"}
          </NextButton>
        </div>
      </BottomPanel>
      {isCameraOpen && (
        <BoothCamera
          choices={shotChoices}
          aspectOf={shots => cellAspectOf(preset ?? firstLayoutOf(reachOf(count + shots) || 4))}
          onDone={shots => {
            setIsCameraOpen(false);
            onFiles(shots.map((blob, i) => new File([blob], `연속촬영-${i + 1}.jpg`, { type: "image/jpeg" })));
          }}
          onFallback={() => {
            setIsCameraOpen(false);
            cameraRef.current?.click();
          }}
          onClose={() => setIsCameraOpen(false)}
        />
      )}
    </>
  );
};
