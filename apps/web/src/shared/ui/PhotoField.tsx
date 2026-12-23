import { useRef } from "react";
import { PHOTO_ACCEPT } from "@/features/diary/components/Photos";
import { Button } from "./ui";

/** 폼에서 사진 한 장을 넣고 바꾸고 빼는 칸. url이 없으면 넣는 버튼만 그린다 */
export const PhotoField = ({
  url,
  isConverting,
  onPick,
  onRemove,
  onView,
}: {
  url: string | undefined;
  /** 고른 사진을 줄이는 중인지 */
  isConverting: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
  onView: () => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = () => fileRef.current?.click();
  return (
    <>
      {url ? (
        <div className="relative overflow-hidden rounded-2xl bg-line">
          <button type="button" aria-label="사진 크게 보기" onClick={onView} className="block w-full">
            <img src={url} alt="" className="aspect-[4/3] w-full object-cover" />
          </button>
          <div className="absolute right-2 bottom-2 flex gap-1.5">
            <Button size="sm" disabled={isConverting} onClick={choose}>
              {isConverting ? "바꾸는 중" : "바꾸기"}
            </Button>
            <Button size="sm" onClick={onRemove}>
              빼기
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={isConverting}
          onClick={choose}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[0.9rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
        >
          {isConverting ? (
            "사진 바꾸는 중"
          ) : (
            <>
              <span aria-hidden className="text-[1.2rem] leading-none">
                +
              </span>
              사진 한 장
            </>
          )}
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </>
  );
};
