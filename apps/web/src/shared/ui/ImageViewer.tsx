import { useEffect, useRef, useState, type ReactNode, type TouchList as TReactTouchList } from "react";
import { haptic } from "@/shared/lib/haptics";
import { nativeApp, supports } from "@/shared/lib/nativeApp";
import { HAS_NATIVE_BRIDGE, IS_ANDROID_SHELL } from "@/shared/lib/shell";
import { keepInView, NO_ZOOM, ZOOM_DOUBLE_TAP, zoomBetween, type IPoint, type IZoom } from "@/shared/lib/zoom";
import { useToast } from "./Toast";
import { cx, useScrollLock } from "./ui";
import { errorText } from "@/shared/lib/errorText";
import { topOverlay } from "@/shared/lib/overlays";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

/** 더보기 메뉴의 한 줄. 지금 보는 사진의 순서를 받고, shows가 false를 주는 사진에서는 숨긴다 */
export interface IViewerMenuItem {
  label: string;
  icon: ReactNode;
  isDanger?: boolean;
  disabled?: boolean;
  onClick: (index: number) => void;
  shows?: (index: number) => boolean;
}

export interface IViewerImage {
  id: string;
  url: string;
  /** 브라우저에서 내려받을 때의 파일 이름. 앱에서 사진 보관함에 저장할 때는 쓰지 않는다 */
  fileName: string;
}

// 터치 화면에서는 손가락으로 넘기고 화살표가 사진을 가려서, 스크린 리더만 읽게 남긴다.
const ARROW =
  "group absolute inset-y-0 my-auto flex h-32 w-20 items-center justify-center text-white opacity-80 transition-opacity hover:opacity-100 active:opacity-60 [@media(hover:none)]:sr-only";
const HEADER_BUTTON = "flex size-10 items-center justify-center rounded-full hover:bg-white/15 enabled:active:opacity-60 disabled:opacity-50";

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

/** 바탕 없이 사진 위에 놓여서, 흰 사진에서도 보이게 어두운 선을 밑에 깐다 */
const ArrowIcon = ({ direction }: { direction: "left" | "right" }) => {
  const path = direction === "left" ? "M14.5 5l-6 7 6 7" : "M9.5 5l6 7-6 7";
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("size-12 motion-safe:transition-transform", direction === "left" ? "group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5")}
      aria-hidden
    >
      <path d={path} className="stroke-black/55" strokeWidth={2.75} />
      <path d={path} stroke="currentColor" strokeWidth={1.5} />
    </svg>
  );
};

const SaveIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </svg>
);

const MoreIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="size-5" aria-hidden>
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

/** 앱이면 사진 보관함에, 브라우저면 파일로 내려받는다. 앱에서 보관함 권한을 거절했으면 "denied"로 reject된다 */
const saveImage = async (image: IViewerImage) => {
  if (HAS_NATIVE_BRIDGE && (await supports("saveImage"))) {
    await nativeApp.saveImage(image.url);
    return IS_ANDROID_SHELL ? "갤러리에 저장했어요" : "사진 보관함에 저장했어요";
  }
  // 이미지 주소가 같은 출처(/api/…)라 download 속성으로 바로 내려받는다.
  const link = document.createElement("a");
  link.href = image.url;
  link.download = image.fileName;
  link.click();
  return "사진을 내려받았어요";
};

const pointOf = (touch: { clientX: number; clientY: number }): IPoint => ({ x: touch.clientX, y: touch.clientY });
const middleOf = (a: IPoint, b: IPoint): IPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distanceOf = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 큰 이미지 보기. 화살표 버튼, 키보드 좌우, 스와이프로 넘기고 끝에서는 처음으로 돌아간다. 뒤에 받을 것이 남았으면 끝에서 멈춘다. 핀치와 두 번 탭으로 확대한다.
 * 저장, 닫기 버튼은 이미지 위가 아니라 위쪽 머리줄에 두어서 세로로 긴 이미지와 겹치지 않는다.
 * menu를 주면 머리줄에 더보기 버튼을 두고, 사진 저장도 그 메뉴의 첫 줄로 옮긴다
 */
export const ImageViewer = ({
  images,
  index,
  total = images.length,
  title,
  actions = [],
  menu,
  onIndexChange,
  onClose,
}: {
  images: IViewerImage[];
  index: number;
  /** 아직 받지 않은 것까지 더한 수. 목록을 나눠 받는 화면만 준다 */
  total?: number;
  /** 머리줄 왼쪽에 보일 이름 */
  title?: string;
  /** 머리줄 저장 버튼 앞에 두는 글자 버튼들. 지금 보는 사진의 순서를 받고, shows가 false를 주는 사진에서는 숨긴다 */
  actions?: { label: string; onClick: (index: number) => void; shows?: (index: number) => boolean }[];
  menu?: IViewerMenuItem[];
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}) => {
  const image = images[index]!;
  const hasMany = images.length > 1;
  const [zoom, setZoom] = useState<IZoom>(NO_ZOOM);
  // 손을 뗀 뒤 제자리로 돌아가거나 두 번 탭으로 확대할 때만 부드럽게 움직인다.
  const [isSettling, setIsSettling] = useState(false);
  // 넘길 때뿐 아니라 보던 사진을 빼거나 바꿔서 다른 사진이 와도 원래 크기로 보인다.
  const [zoomedId, setZoomedId] = useState(image.id);
  if (image.id !== zoomedId) {
    setZoomedId(image.id);
    setIsSettling(false);
    setZoom(NO_ZOOM);
  }
  const zoomRef = useLatestRef(zoom);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const gestureRef = useRef<TGesture>(undefined);
  const touchStartRef = useRef<IPoint>(undefined);
  const hadPinchRef = useRef(false);
  const hasMovedRef = useRef(false);
  const lastTapRef = useRef<{ at: number; point: IPoint }>(undefined);

  const go = (step: number) => {
    if (!hasMany) return;
    const next = index + step;
    if (total > images.length && (next < 0 || next >= images.length)) return;
    haptic("selection");
    onIndexChange?.((next + images.length) % images.length);
  };
  const goRef = useLatestRef(go);
  const overlay = useScrollLock("photo");
  const rootRef = useRef<HTMLDivElement>(null);
  // 렌더 중에 잡아야 뷰어가 초점을 가져가기 전의 요소를 기억한다. 닫으면 거기로 돌려준다.
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // 메뉴가 뷰어보다 나중에 걸려서 Esc를 먼저 받는다.
  useEscapeKey(() => setIsMenuOpen(false), isMenuOpen);
  useEscapeKey(onClose, true, overlay);
  const toast = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isDenied, setIsDenied] = useState(false);
  const save = () => {
    setIsSaving(true);
    saveImage(images[index]!)
      .then(done => toast(done))
      .catch((reason: unknown) => {
        const message = errorText(reason);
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
      // 뷰어 위에 뜬 팝업이 좌우 키를 쓰는 동안에는 사진을 넘기지 않는다.
      if (topOverlay() !== overlay) return;
      if (event.key === "ArrowRight") goRef.current(1);
      if (event.key === "ArrowLeft") goRef.current(-1);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [overlay]);

  // 가장자리는 머리줄 아래 영역으로, 확대 기준은 그 안에서 이미지가 놓인 자리의 가운데로 잡는다.
  const stageBox = () => stageRef.current?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  /** 확대하기 전 이미지 가운데가 영역 가운데에서 떨어진 거리. offsetTop은 transform을 빼고 재서 확대 중에도 같다 */
  const restY = () => {
    const image = imageRef.current;
    const frame = image?.offsetParent;
    if (!image || !(frame instanceof HTMLElement)) return 0;
    return frame.offsetTop + image.offsetTop + image.offsetHeight / 2 - stageBox().height / 2;
  };
  const imageCenter = (): IPoint => {
    const box = stageBox();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 + restY() };
  };
  const fit = (next: IZoom) => {
    const image = imageRef.current;
    if (!image) return next;
    const box = stageBox();
    return keepInView(next, { width: image.offsetWidth, height: image.offsetHeight }, { width: box.width, height: box.height }, restY());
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
    settle(zoomRef.current.scale > 1 ? NO_ZOOM : fit(zoomBetween(NO_ZOOM, point, point, ZOOM_DOUBLE_TAP, imageCenter())));
  };

  const closeOnBackdrop = (event: { target: EventTarget; currentTarget: EventTarget }) => {
    if (event.target === event.currentTarget) onClose();
  };

  // 방금 고른 사진은 이 기기에 이미 있고, 앱은 blob 주소를 읽지 못해서 저장하지 못한다.
  const canSave = !image.url.startsWith("blob:");
  const menuItems: IViewerMenuItem[] = menu
    ? [...(canSave ? [{ label: "사진 저장", icon: <SaveIcon />, disabled: isSaving, onClick: save }] : []), ...menu.filter(item => item.shows?.(index) ?? true)]
    : [];
  const counter = hasMany ? `${index + 1} / ${Math.max(total, images.length)}` : "";
  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal
      aria-label={[title ?? "사진", counter].filter(Boolean).join(" ")}
      tabIndex={-1}
      // 앱은 viewport 확대를 막아 두었고, 웹에서도 페이지 대신 이미지만 커지게 브라우저 제스처를 끈다.
      className="fixed inset-0 z-[60] flex touch-none flex-col bg-black/90 font-sans text-white outline-none select-none motion-safe:animate-[fade-in_150ms_ease-out]"
      // 뷰어는 화면 안쪽에 그려져서 터치가 일기 화면의 좌우 넘기기까지 올라간다.
      onTouchStart={event => event.stopPropagation()}
      onTouchMove={event => event.stopPropagation()}
      onTouchEnd={event => event.stopPropagation()}
    >
      <header className="relative z-20 flex shrink-0 items-center gap-2 bg-black/40 pr-2 pb-1.5 pl-4 pt-[max(0.375rem,env(safe-area-inset-top))]">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          {title && <span className="truncate text-[15px] font-bold">{title}</span>}
          {counter && <span className="shrink-0 text-[13px] tabular-nums opacity-80">{counter}</span>}
        </span>
        {/* 권한을 허용하고 돌아오면 저장 버튼을 다시 누를 수 있게 둘 다 둔다. */}
        {isDenied && (
          <button type="button" onClick={() => void nativeApp.openSettings("app")} className="h-10 shrink-0 rounded-full px-3 text-[14px] hover:bg-white/15 active:opacity-60">
            설정 열기
          </button>
        )}
        {actions
          .filter(action => action.shows?.(index) ?? true)
          .map(action => (
            <button key={action.label} type="button" onClick={() => action.onClick(index)} className="h-10 shrink-0 rounded-full px-3 text-[14px] hover:bg-white/15 active:opacity-60">
              {action.label}
            </button>
          ))}
        {canSave && !menu && (
          <button type="button" aria-label="사진 저장" disabled={isSaving} onClick={save} className={HEADER_BUTTON}>
            <SaveIcon />
          </button>
        )}
        {menuItems.length > 0 && (
          <div className="relative">
            <button type="button" aria-label="더보기" aria-haspopup="menu" aria-expanded={isMenuOpen} onClick={() => setIsMenuOpen(!isMenuOpen)} className={HEADER_BUTTON}>
              <MoreIcon />
            </button>
            {isMenuOpen && (
              <div role="menu" className="absolute top-full right-0 z-20 mt-1.5 flex min-w-44 flex-col overflow-hidden rounded-2xl bg-[#2c2a27] py-1 shadow-xl ring-1 ring-white/10">
                {menuItems.map(item => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setIsMenuOpen(false);
                      item.onClick(index);
                    }}
                    className={cx("flex h-12 items-center gap-3 px-4 text-left text-[15px] hover:bg-white/10 active:bg-white/10 disabled:opacity-50", item.isDanger && "text-[#ff9b8f]")}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button type="button" aria-label="닫기" onClick={onClose} className={cx(HEADER_BUTTON, "text-[22px]")}>
          ×
        </button>
      </header>
      {/* 메뉴 바깥을 누르면 메뉴만 닫는다. 이게 없으면 그 탭이 바탕에 닿아 크게 보기까지 닫힌다. */}
      {isMenuOpen && <button type="button" aria-label="메뉴 닫기" tabIndex={-1} onClick={() => setIsMenuOpen(false)} className="fixed inset-0 z-10 cursor-default" />}
      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        onClick={closeOnBackdrop}
        onTouchStart={event => {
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
          const gesture = gestureRef.current;
          const [first, second] = [event.touches[0], event.touches[1]];
          if (!gesture || !first) return;
          const start = touchStartRef.current;
          if (start && distanceOf(start, pointOf(first)) > TAP_SLOP_PX) hasMovedRef.current = true;
          if (gesture.kind === "pinch" && second) {
            const a = pointOf(first);
            const b = pointOf(second);
            const scale = (gesture.zoom.scale * distanceOf(a, b)) / gesture.distance;
            setZoom(zoomBetween(gesture.zoom, gesture.from, middleOf(a, b), scale, imageCenter()));
          } else if (gesture.kind === "pan") {
            const point = pointOf(first);
            setZoom(fit({ ...gesture.zoom, x: gesture.zoom.x + point.x - gesture.from.x, y: gesture.zoom.y + point.y - gesture.from.y }));
          }
        }}
        onTouchEnd={event => {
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
        {/* 머리줄만큼 영역이 내려와 있어서 가운데에 두면 낮아 보인다. 남는 여백을 위아래 1:2로 나눠 올리고, 꽉 차는 이미지는 그대로 둔다. */}
        <div
          className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-bottom))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col items-center before:grow after:grow-2"
          onClick={closeOnBackdrop}
        >
          <img
            ref={imageRef}
            key={image.id}
            src={image.url}
            alt=""
            draggable={false}
            className="max-h-full max-w-full shrink-0 rounded-xl object-contain will-change-transform"
            style={{
              transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`,
              transition: isSettling ? "transform 200ms ease-out" : undefined,
            }}
          />
        </div>
        {hasMany && (
          <>
            <button type="button" aria-label="이전 사진" onClick={() => go(-1)} className={cx(ARROW, "left-0")}>
              <ArrowIcon direction="left" />
            </button>
            <button type="button" aria-label="다음 사진" onClick={() => go(1)} className={cx(ARROW, "right-0")}>
              <ArrowIcon direction="right" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
