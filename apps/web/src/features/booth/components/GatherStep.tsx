import { useRef, useState } from "react";
import type { IBoothPhoto } from "@/features/booth/photos";
import { fromServerPhoto } from "@/features/booth/photos";
import { MAX_PICKS, nextStopOf, reachOf, type TCutCount } from "@/features/booth/layouts";
import { useBucket } from "@/features/bucket/queries";
import { useFoods } from "@/features/foods/queries";
import { useStatsPhotos } from "@/features/stats/queries";
import { HEIC_ACCEPT } from "@/shared/lib/heic";
import { LoadMore } from "@/shared/ui/LoadMore";
import { cx } from "@/shared/ui/ui";
import { BottomPanel, Chip, ICONS, NextButton, ScrollRow } from "./parts";

type TSource = "all" | "diary" | "food" | "bucket" | "mine";

const SOURCES: { id: TSource; name: string }[] = [
  { id: "all", name: "전체" },
  { id: "diary", name: "끄적끄적" },
  { id: "food", name: "먹도감" },
  { id: "bucket", name: "버킷리스트" },
  { id: "mine", name: "가져온 사진" },
];

// 빨랫줄에 거는 집게 9개. 4, 6, 9번째 뒤를 조금 띄워 컷 수 묶음이 보이게 한다.
const PEGS = [0, 10.6, 21.2, 31.8, 45.2, 55.8, 69.2, 79.8, 90.4];
const PEG_TILT = [-3, 2, -1, 3, -2, 2, -3, 1, 3];
const STOPS: Record<number, TCutCount> = { 3: 4, 5: 6, 8: 9 };

const Clothesline = ({ picks }: { picks: IBoothPhoto[] }) => (
  <div className="relative h-[5.4rem]">
    <svg viewBox="0 0 350 24" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-6 w-full" fill="none" aria-hidden>
      <path d="M-20 4 Q175 34 370 4" stroke="var(--color-thread)" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
    {PEGS.map((left, i) => {
      const photo = picks[i];
      const t = (left + 5) / 100;
      const stop = STOPS[i];
      return (
        <div key={i} className="absolute flex w-[9.7%] flex-col items-center" style={{ left: `${left}%`, top: `${1 + 60 * t * (1 - t)}px` }}>
          <span className={cx("relative z-10 h-[11px] w-[5px] rounded-[2px]", photo ? "bg-[#b98757]" : "bg-line")} />
          <div
            className={cx("-mt-[5px] aspect-[34/38] w-full overflow-hidden rounded-[3px]", photo ? "border-2 border-white shadow-[0_1px_4px_rgba(45,43,40,0.28)]" : "border-[1.5px] border-dashed border-ink/25")}
            style={photo ? { transform: `rotate(${PEG_TILT[i]}deg)` } : undefined}
          >
            {photo && <img src={photo.thumb} alt="" draggable={false} className="size-full object-cover" />}
          </div>
          <span className={cx("mt-0.5 h-5 text-[0.85rem] leading-5 whitespace-nowrap", stop && picks.length >= stop ? "font-bold text-thread-strong" : "text-muted")}>{stop ? `${stop}컷` : ""}</span>
        </div>
      );
    })}
  </div>
);

const Tile = ({ photo, order, onClick }: { photo: IBoothPhoto; order: number; onClick: () => void }) => (
  <button
    type="button"
    aria-label={order > 0 ? `사진, ${order}번째로 담음` : "사진 담기"}
    aria-pressed={order > 0}
    onClick={onClick}
    className={cx("relative aspect-square overflow-hidden rounded-xl bg-line transition-shadow", order > 0 && "shadow-[0_0_0_3px_var(--color-thread)]")}
  >
    <img src={photo.thumb} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
    {order > 0 && (
      <span className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-thread text-[1.05rem] font-bold text-white tabular-nums">{order}</span>
    )}
  </button>
);

/** 1단계. 앱에 있는 사진과 기기 사진에서 9장까지 담는다. 담은 장수가 4컷, 6컷, 9컷을 정한다 */
export const GatherStep = ({
  picks,
  localPhotos,
  isReading,
  onToggle,
  onFiles,
  onNext,
}: {
  picks: IBoothPhoto[];
  localPhotos: IBoothPhoto[];
  isReading: boolean;
  onToggle: (photo: IBoothPhoto) => void;
  onFiles: (files: File[]) => void;
  onNext: (count: TCutCount) => void;
}) => {
  const [source, setSource] = useState<TSource>("all");
  const diaryQuery = useStatsPhotos();
  const foods = useFoods().data?.items;
  const bucket = useBucket().data?.items;
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const diary = diaryQuery.data?.pages.flatMap(page => page.photos.map(fromServerPhoto)) ?? [];
  const foodPhotos = (foods ?? []).flatMap(item => (item.photo ? [fromServerPhoto(item.photo)] : []));
  const bucketPhotos = (bucket ?? []).flatMap(item => (item.photo ? [fromServerPhoto(item.photo)] : []));
  // 전체에서는 끄적끄적을 끝까지 넘겨 봐야 먹도감과 버킷리스트 사진이 나온다. 끄적끄적이 더 있는 동안은 아래에서 이어 받는다.
  const shelf: IBoothPhoto[] = {
    all: [...localPhotos, ...diary, ...(diaryQuery.hasNextPage ? [] : [...foodPhotos, ...bucketPhotos])],
    diary,
    food: foodPhotos,
    bucket: bucketPhotos,
    mine: localPhotos,
  }[source];
  const seen = new Set<string>();
  const unique = shelf.filter(photo => !seen.has(photo.key) && seen.add(photo.key));

  const count = picks.length;
  const reach = reachOf(count);
  const next = nextStopOf(count);
  const orderOf = (photo: IBoothPhoto) => picks.findIndex(pick => pick.key === photo.key) + 1;
  const pickFiles = (input: HTMLInputElement) => {
    if (input.files?.length) onFiles([...input.files]);
    // 같은 사진을 다시 골라도 change가 오게 비운다.
    input.value = "";
  };

  return (
    <>
      <div className="mx-auto w-full max-w-md shrink-0 px-5">
        <ScrollRow label="사진이 있는 곳">
          {SOURCES.map(each => (
            <Chip key={each.id} isOn={each.id === source} onClick={() => setSource(each.id)}>
              {each.name}
            </Chip>
          ))}
        </ScrollRow>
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
          {unique.map(photo => (
            <Tile key={photo.key} photo={photo} order={orderOf(photo)} onClick={() => onToggle(photo)} />
          ))}
        </div>
        {(source === "all" || source === "diary") && (
          <div className="mx-auto max-w-md px-5">
            <LoadMore query={diaryQuery} />
          </div>
        )}
        {unique.length === 0 && source !== "all" && (
          <p className="px-5 pb-8 text-center text-[0.95rem] text-muted">{source === "mine" ? "가져오기나 바로 찍기로 기기 사진을 담아요" : "아직 사진이 없어요"}</p>
        )}
        <input ref={fileRef} type="file" accept={`image/*${HEIC_ACCEPT}`} multiple hidden onChange={event => pickFiles(event.target)} />
        <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={event => pickFiles(event.target)} />
      </div>
      <BottomPanel>
        <Clothesline picks={picks} />
        <div className="flex items-center gap-3 pt-2">
          <div className="min-w-0 flex-1">
            <strong className="block text-[1.15rem] leading-snug">{count ? `${count}장 담았어요` : "사진을 담아 주세요"}</strong>
            <span className="text-[0.9rem] text-muted">{next ? `${next - count}장 더 담으면 ${next}컷${reach ? "도 돼요" : "이에요"}` : `${MAX_PICKS}컷까지 다 채웠어요`}</span>
          </div>
          <NextButton className="min-w-32 shrink-0" disabled={!reach} onClick={() => reach && onNext(reach)}>
            {reach ? `${reach}컷 만들기` : "4장부터"}
          </NextButton>
        </div>
      </BottomPanel>
    </>
  );
};
