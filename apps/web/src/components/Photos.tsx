import { useEffect, useRef, useState, type TouchList as TReactTouchList } from "react";
import type { IPhoto } from "../api";
import { haptic } from "../haptics";
import { HEIC_ACCEPT, heicToJpeg, isHeicFile } from "../heic";
import { nativeApp, supports } from "../nativeApp";
import { shrinkPhoto } from "../resizePhoto";
import { HAS_NATIVE_BRIDGE } from "../shell";
import { keepInView, NO_ZOOM, ZOOM_DOUBLE_TAP, zoomBetween, type IPoint, type IZoom } from "../zoom";
import { useToast } from "./Toast";
import { ChevronIcon, cx, useScrollLock } from "./ui";

/** 사람마다 하루(글 하나)에 올릴 수 있는 사진 수. 서버의 photosPerEntry와 맞춘다 */
export const PHOTOS_PER_ENTRY = 2;
/** 한 장의 최대 크기. 서버의 photoMaxBytes와 맞춘다. 브라우저에서 줄인 뒤의 크기로 본다 */
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;
// 아이폰 사진(HEIC)은 고를 수 있는 형식을 이렇게 좁혀 두면 기기가 JPEG로 바꿔서 넘긴다. PC는 HEIC를 골라 브라우저에서 바꾼다.
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp" + HEIC_ACCEPT;

/** 한 장이면 원래 비율로, 두 장이면 정사각형 두 칸으로 보여 준다. 누르면 크게 연다 */
export const PhotoGrid = ({ photos }: { photos: IPhoto[] }) => {
  const [openedIndex, setOpenedIndex] = useState<number>();
  if (photos.length === 0) return null;
  return (
    <>
      <div className={cx("mt-3 grid gap-1.5", photos.length > 1 && "grid-cols-2")}>
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            aria-label="사진 크게 보기"
            onClick={() => setOpenedIndex(index)}
            className="overflow-hidden rounded-2xl bg-line"
          >
            <img
              src={photo.thumbUrl}
              alt=""
              loading="lazy"
              className={cx("w-full object-cover", photos.length > 1 ? "aspect-square" : "max-h-80")}
              style={photos.length > 1 ? undefined : { aspectRatio: `${photo.width} / ${photo.height}` }}
            />
          </button>
        ))}
      </div>
      {openedIndex !== undefined && (
        <PhotoViewer photos={photos} index={openedIndex} onIndexChange={setOpenedIndex} onClose={() => setOpenedIndex(undefined)} />
      )}
    </>
  );
};

const ARROW =
  "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/65 active:opacity-60";

// 두 번 탭으로 볼 간격과 거리
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;
// 이만큼 움직이지 않고 뗐으면 탭으로 본다.
const TAP_SLOP_PX = 10;
// 손을 뗐을 때 배율이 이보다 작으면 원래 크기로 돌린다.
const SNAP_BACK_SCALE = 1.05;

type TGesture =
  | { kind: "swipe"; from: IPoint }
  | { kind: "pan"; zoom: IZoom; from: IPoint }
  | { kind: "pinch"; zoom: IZoom; from: IPoint; distance: number };

const SaveIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </svg>
);

/** 앱이면 사진 보관함에, 브라우저면 파일로 내려받는다. 앱에서 보관함 권한을 거절했으면 "denied"로 reject된다 */
const savePhoto = async (photo: IPhoto) => {
  if (HAS_NATIVE_BRIDGE && (await supports("saveImage"))) {
    await nativeApp.saveImage(photo.url);
    return "사진 보관함에 저장했어요";
  }
  // 사진 주소가 같은 출처(/api/photos/…)라 download 속성으로 바로 내려받는다.
  const link = document.createElement("a");
  link.href = photo.url;
  link.download = `운명의실-${photo.id}.jpg`;
  link.click();
  return "사진을 내려받았어요";
};

const pointOf = (touch: { clientX: number; clientY: number }): IPoint => ({ x: touch.clientX, y: touch.clientY });
const middleOf = (a: IPoint, b: IPoint): IPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distanceOf = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);
// 뷰어가 화면을 다 덮고 사진을 가운데 두므로 사진의 원래 가운데는 화면 가운데다.
const viewCenter = (): IPoint => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });

/** 큰 사진 보기. 화살표 버튼, 키보드 좌우, 스와이프로 넘기고 끝에서는 처음으로 돌아간다. 핀치와 두 번 탭으로 확대한다 */
export const PhotoViewer = ({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: IPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) => {
  const hasMany = photos.length > 1;
  const [zoom, setZoom] = useState<IZoom>(NO_ZOOM);
  // 손을 뗀 뒤 제자리로 돌아가거나 두 번 탭으로 확대할 때만 부드럽게 움직인다.
  const [isSettling, setIsSettling] = useState(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const imageRef = useRef<HTMLImageElement>(null);
  const gestureRef = useRef<TGesture>(undefined);
  const touchStartRef = useRef<IPoint>(undefined);
  const hadPinchRef = useRef(false);
  const hasMovedRef = useRef(false);
  const lastTapRef = useRef<{ at: number; point: IPoint }>(undefined);

  const go = (step: number) => {
    haptic("selection");
    setIsSettling(false);
    setZoom(NO_ZOOM);
    onIndexChange((index + step + photos.length) % photos.length);
  };
  const goRef = useRef(go);
  goRef.current = go;
  useScrollLock("photo");
  const toast = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isDenied, setIsDenied] = useState(false);
  const save = () => {
    setIsSaving(true);
    savePhoto(photos[index]!)
      .then(done => toast(done))
      .catch((reason: unknown) => {
        const message = reason instanceof Error ? reason.message : String(reason);
        if (message === "denied") {
          setIsDenied(true);
          toast("사진 보관함 접근이 꺼져 있어요. 설정에서 사진 접근을 허용해 주세요", "warning");
          return;
        }
        toast(message, "error");
      })
      .finally(() => setIsSaving(false));
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") goRef.current(1);
      if (event.key === "ArrowLeft") goRef.current(-1);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const fit = (next: IZoom) => {
    const image = imageRef.current;
    if (!image) return next;
    return keepInView(next, { width: image.offsetWidth, height: image.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
  };

  const settle = (next: IZoom) => {
    setIsSettling(true);
    setZoom(next);
  };

  // 손가락 수가 바뀔 때마다 지금 상태에서 제스처를 새로 시작한다.
  const begin = (touches: TReactTouchList) => {
    const current = zoomRef.current;
    const [first, second] = [touches[0], touches[1]];
    if (first && second) {
      const a = pointOf(first);
      const b = pointOf(second);
      gestureRef.current = { kind: "pinch", zoom: current, from: middleOf(a, b), distance: distanceOf(a, b) };
    } else if (first) {
      gestureRef.current = current.scale > 1 ? { kind: "pan", zoom: current, from: pointOf(first) } : { kind: "swipe", from: pointOf(first) };
    } else {
      gestureRef.current = undefined;
    }
  };

  const handleTap = (point: IPoint) => {
    const last = lastTapRef.current;
    const now = Date.now();
    if (!last || now - last.at > DOUBLE_TAP_MS || distanceOf(last.point, point) > DOUBLE_TAP_PX) {
      lastTapRef.current = { at: now, point };
      return;
    }
    lastTapRef.current = undefined;
    haptic("light");
    settle(zoomRef.current.scale > 1 ? NO_ZOOM : fit(zoomBetween(NO_ZOOM, point, point, ZOOM_DOUBLE_TAP, viewCenter())));
  };

  const photo = photos[index]!;
  return (
    <div
      role="dialog"
      aria-modal
      aria-label={`사진 ${index + 1} / ${photos.length}`}
      // 앱은 viewport 확대를 막아 두었고, 웹에서도 페이지 대신 사진만 커지게 브라우저 제스처를 끈다.
      className="fixed inset-0 z-[60] flex motion-safe:animate-[fade-in_150ms_ease-out] touch-none items-center justify-center overflow-hidden bg-black/90 p-3 select-none"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
      // 뷰어는 글 칸 안에 그려져서 터치가 일기 화면의 좌우 넘기기까지 올라간다.
      onTouchStart={event => {
        event.stopPropagation();
        setIsSettling(false);
        if (event.touches.length === 1) {
          touchStartRef.current = pointOf(event.touches[0]!);
          hadPinchRef.current = false;
          hasMovedRef.current = false;
        } else {
          hadPinchRef.current = true;
        }
        begin(event.touches);
      }}
      onTouchMove={event => {
        event.stopPropagation();
        const gesture = gestureRef.current;
        const [first, second] = [event.touches[0], event.touches[1]];
        if (!gesture || !first) return;
        const start = touchStartRef.current;
        if (start && distanceOf(start, pointOf(first)) > TAP_SLOP_PX) hasMovedRef.current = true;
        if (gesture.kind === "pinch" && second) {
          const a = pointOf(first);
          const b = pointOf(second);
          const scale = (gesture.zoom.scale * distanceOf(a, b)) / gesture.distance;
          setZoom(zoomBetween(gesture.zoom, gesture.from, middleOf(a, b), scale, viewCenter()));
        } else if (gesture.kind === "pan") {
          const point = pointOf(first);
          setZoom(fit({ ...gesture.zoom, x: gesture.zoom.x + point.x - gesture.from.x, y: gesture.zoom.y + point.y - gesture.from.y }));
        }
      }}
      onTouchEnd={event => {
        event.stopPropagation();
        if (event.touches.length > 0) {
          begin(event.touches);
          return;
        }
        const gesture = gestureRef.current;
        gestureRef.current = undefined;
        const touch = event.changedTouches[0];
        if (hadPinchRef.current) {
          const current = zoomRef.current;
          settle(current.scale < SNAP_BACK_SCALE ? NO_ZOOM : fit(current));
          return;
        }
        if (!touch) return;
        if (!hasMovedRef.current) {
          if (event.target === imageRef.current) handleTap(pointOf(touch));
          return;
        }
        if (gesture?.kind !== "swipe" || !hasMany) return;
        const dx = touch.clientX - gesture.from.x;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(touch.clientY - gesture.from.y) * 1.5) return;
        go(dx < 0 ? 1 : -1);
      }}
    >
      <img
        ref={imageRef}
        key={photo.id}
        src={photo.url}
        alt=""
        draggable={false}
        className="max-h-full max-w-full rounded-xl object-contain will-change-transform"
        style={{
          transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`,
          transition: isSettling ? "transform 200ms ease-out" : undefined,
        }}
      />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] font-sans text-white">
        <span className="text-[13px] tabular-nums opacity-80">{hasMany ? `${index + 1} / ${photos.length}` : ""}</span>
        <span className="flex items-center gap-1">
          {/* 권한을 허용하고 돌아오면 저장 버튼을 다시 누를 수 있게 둘 다 둔다. */}
          {isDenied && (
            <button
              type="button"
              onClick={() => void nativeApp.openSettings("app")}
              className="h-10 rounded-full px-3 text-[14px] hover:bg-white/15 active:opacity-60"
            >
              설정 열기
            </button>
          )}
          <button
            type="button"
            aria-label="사진 저장"
            disabled={isSaving}
            onClick={save}
            className="flex size-10 items-center justify-center rounded-full hover:bg-white/15 enabled:active:opacity-60 disabled:opacity-50"
          >
            <SaveIcon />
          </button>
          <button type="button" aria-label="닫기" onClick={onClose} className="flex size-10 items-center justify-center rounded-full text-[22px] hover:bg-white/15 active:opacity-60">
            ×
          </button>
        </span>
      </div>
      {hasMany && (
        <>
          <button type="button" aria-label="이전 사진" onClick={() => go(-1)} className={cx(ARROW, "left-3")}>
            <ChevronIcon direction="left" />
          </button>
          <button type="button" aria-label="다음 사진" onClick={() => go(1)} className={cx(ARROW, "right-3")}>
            <ChevronIcon direction="right" />
          </button>
        </>
      )}
    </div>
  );
};

export interface IPhotoDraft {
  /** 새로 고른 사진 */
  add: File[];
  /** 지우기로 한 기존 사진 id */
  remove: string[];
}

/** 글쓰기 칸 아래에서 사진을 고르고 빼는 줄. 저장은 부모가 한다 */
export const PhotoPicker = ({
  existing,
  draft,
  onChange,
  onError,
}: {
  existing: IPhoto[];
  draft: IPhotoDraft;
  onChange: (draft: IPhotoDraft) => void;
  onError: (message: string) => void;
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [converting, setConverting] = useState(false);
  const kept = existing.filter(photo => !draft.remove.includes(photo.id));
  const count = kept.length + draft.add.length;
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = draft.add.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [draft.add]);

  const tile = "relative size-16 shrink-0 overflow-hidden rounded-xl bg-line";
  const removeButton =
    "absolute top-0 right-0 flex size-7 items-center justify-center rounded-full bg-black/60 font-sans text-[12px] text-white active:opacity-60";
  return (
    <div className="flex items-center gap-2">
      {kept.map(photo => (
        <div key={photo.id} className={tile}>
          <img src={photo.thumbUrl} alt="" className="size-full object-cover" />
          <button type="button" aria-label="사진 빼기" className={removeButton} onClick={() => onChange({ ...draft, remove: [...draft.remove, photo.id] })}>
            ×
          </button>
        </div>
      ))}
      {previews.map((url, index) => (
        <div key={url} className={tile}>
          <img src={url} alt="" className="size-full object-cover" />
          <button
            type="button"
            aria-label="사진 빼기"
            className={removeButton}
            onClick={() => onChange({ ...draft, add: draft.add.filter((_, i) => i !== index) })}
          >
            ×
          </button>
        </div>
      ))}
      {count < PHOTOS_PER_ENTRY && (
        <button
          type="button"
          disabled={converting}
          onClick={() => fileRef.current?.click()}
          className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-line text-[0.75rem] text-muted hover:border-ink/40 hover:text-ink disabled:opacity-60"
        >
          {converting ? (
            "바꾸는 중"
          ) : (
            <>
              <span className="text-[1.2rem] leading-none">+</span>
              사진
            </>
          )}
        </button>
      )}
      <span className="ml-auto self-end font-sans text-[11px] text-muted tabular-nums">
        사진 {count} / {PHOTOS_PER_ENTRY}
      </span>
      <input
        ref={fileRef}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={async event => {
          const picked = [...(event.target.files ?? [])];
          event.target.value = "";
          const room = PHOTOS_PER_ENTRY - count;
          let ready = picked.slice(0, room);
          if (ready.length > 0) {
            setConverting(true);
            try {
              // 여러 장을 한꺼번에 디코딩하면 휴대폰 메모리가 모자랄 수 있어서 한 장씩 줄인다.
              const shrunk: File[] = [];
              for (const file of ready) shrunk.push(await shrinkPhoto(isHeicFile(file) ? await heicToJpeg(file) : file));
              ready = shrunk;
            } catch (reason) {
              haptic("warning");
              onError(reason instanceof Error ? reason.message : "HEIC 사진을 읽지 못했어요.");
              return;
            } finally {
              setConverting(false);
            }
          }
          if (ready.some(file => file.size > PHOTO_MAX_BYTES)) {
            haptic("warning");
            onError("사진은 한 장에 20MB까지 올릴 수 있어요.");
            return;
          }
          if (picked.length > room) haptic("warning");
          else if (picked.length > 0) haptic("soft");
          if (picked.length > room) onError(`사진은 하루에 ${PHOTOS_PER_ENTRY}장까지라서 ${room}장만 담았어요.`);
          onChange({ ...draft, add: [...draft.add, ...ready] });
        }}
      />
    </div>
  );
};
